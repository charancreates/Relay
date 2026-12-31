from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.security import hash_password
from app.db.uow import transaction
from app.models.enums import AuditCategory, UserRole
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.common import PaginatedResponse
from app.schemas.user import TeamMemberCreate, TeamMemberResponse, TeamMemberUpdate
from app.services.audit_log_service import AuditLogService


class TeamService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.audit = AuditLogService(db)

    @staticmethod
    def _describe_updates(member: User, changes: dict[str, object]) -> list[str]:
        """Read this before the changes are applied, while the old values are still there."""
        messages = []
        name, role = changes.get("full_name"), changes.get("role")
        if name is not None and name != member.full_name:
            messages.append(f"renamed {member.full_name} to {name}")
        if isinstance(role, UserRole) and role != member.role:
            messages.append(
                f"changed the role of {member.full_name} "
                f"from {member.role.value} to {role.value}"
            )
        if "is_active" in changes and changes["is_active"] != member.is_active:
            verb = "reactivated" if changes["is_active"] else "deactivated"
            messages.append(f"{verb} the account of {member.full_name}")
        return messages

    def list_members(
        self,
        *,
        organization_id: int,
        active_only: bool = False,
        limit: int = 100,
        offset: int = 0,
    ) -> PaginatedResponse[TeamMemberResponse]:
        items, total = self.users.list_in_org(
            organization_id,
            active_only=active_only,
            limit=limit,
            offset=offset,
        )
        return PaginatedResponse(
            items=[TeamMemberResponse.model_validate(user) for user in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    def add_member(self, payload: TeamMemberCreate, *, current_user: User) -> User:
        if current_user.role == UserRole.MANAGER and payload.role != UserRole.EMPLOYEE:
            raise ForbiddenError("Managers can only add Employee accounts")

        normalized_email = payload.email.strip().lower()
        if (
            self.users.get_by_email_in_org(normalized_email, current_user.organization_id)
            is not None
        ):
            raise ConflictError("Someone in this organization already uses this email")

        try:
            with transaction(self.db):
                user = self.users.create(
                    full_name=payload.full_name,
                    email=normalized_email,
                    hashed_password=hash_password(payload.password),
                    role=payload.role,
                    organization_id=current_user.organization_id,
                )
                self.audit.record(
                    current_user,
                    AuditCategory.TEAM,
                    f"added {user.full_name} to the team as {user.role.value}",
                )
        except IntegrityError as exc:
            raise ConflictError("Someone in this organization already uses this email") from exc

        reloaded = self.users.get_by_id_in_org(user.id, current_user.organization_id)
        if reloaded is None:
            raise NotFoundError("Team member not found")
        return reloaded

    def update_member(
        self,
        member_id: int,
        payload: TeamMemberUpdate,
        *,
        current_user: User,
    ) -> User:
        member = self.users.get_by_id_in_org(member_id, current_user.organization_id)
        if member is None:
            raise NotFoundError("Team member not found")

        changes = payload.model_dump(exclude_unset=True)
        if member.id == current_user.id:
            if changes.get("is_active") is False:
                raise BadRequestError("You cannot deactivate your own account")
            if "role" in changes and changes["role"] != UserRole.ADMIN:
                raise BadRequestError("You cannot demote your own admin account")

        if changes:
            messages = self._describe_updates(member, changes)
            with transaction(self.db):
                for message in messages:
                    self.audit.record(current_user, AuditCategory.TEAM, message)
                self.users.update(member, changes)

        reloaded = self.users.get_by_id_in_org(member_id, current_user.organization_id)
        if reloaded is None:
            raise NotFoundError("Team member not found")
        return reloaded

    def reset_password(self, member_id: int, password: str, *, current_user: User) -> None:
        """Set a new password for someone else and sign them out everywhere."""
        if member_id == current_user.id:
            raise BadRequestError("You cannot reset your own password here")

        member = self.users.get_by_id_in_org(member_id, current_user.organization_id)
        if member is None:
            raise NotFoundError("Team member not found")

        with transaction(self.db):
            self.users.update(
                member,
                {
                    "hashed_password": hash_password(password),
                    "token_version": member.token_version + 1,
                },
            )
            self.audit.record(
                current_user,
                AuditCategory.TEAM,
                f"reset the password of {member.full_name}",
            )

    def remove_member(self, member_id: int, *, current_user: User) -> None:
        if member_id == current_user.id:
            raise BadRequestError("You cannot remove your own account")

        member = self.users.get_by_id_in_org(member_id, current_user.organization_id)
        if member is None:
            raise NotFoundError("Team member not found")

        with transaction(self.db):
            self.audit.record(
                current_user,
                AuditCategory.TEAM,
                f"removed {member.full_name} from the team",
            )
            self.users.delete(member)
