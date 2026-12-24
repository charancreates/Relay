from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.enums import UserRole
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.user import TeamMemberCreate, TeamMemberUpdate


class TeamService:
    def __init__(self, db: Session) -> None:
        self.users = UserRepository(db)

    def list_members(self, *, organization_id: int, active_only: bool = False) -> list[User]:
        return self.users.list_in_org(organization_id, active_only=active_only)

    def add_member(self, payload: TeamMemberCreate, *, current_user: User) -> User:
        # Managers can only invite Employees; Admins can invite any role.
        if current_user.role == UserRole.MANAGER and payload.role != UserRole.EMPLOYEE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Managers can only add Employee accounts",
            )

        normalized_email = payload.email.strip().lower()
        if self.users.get_by_email(normalized_email) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists",
            )

        return self.users.create(
            full_name=payload.full_name.strip(),
            email=normalized_email,
            hashed_password=hash_password(payload.password),
            role=payload.role,
            organization_id=current_user.organization_id,
        )

    def update_member(
        self,
        member_id: int,
        payload: TeamMemberUpdate,
        *,
        current_user: User,
    ) -> User:
        member = self.users.get_by_id_in_org(member_id, current_user.organization_id)
        if member is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Team member not found",
            )

        changes = payload.model_dump(exclude_unset=True)
        if member.id == current_user.id:
            if changes.get("is_active") is False:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="You cannot deactivate your own account",
                )
            if "role" in changes and changes["role"] != UserRole.ADMIN:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="You cannot demote your own admin account",
                )

        if "full_name" in changes:
            if changes["full_name"] is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Full name cannot be null",
                )
            changes["full_name"] = changes["full_name"].strip()
        if "role" in changes and changes["role"] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Role cannot be null",
            )
        if "is_active" in changes and changes["is_active"] is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="is_active cannot be null",
            )

        return self.users.update(member, changes) if changes else member

    def remove_member(self, member_id: int, *, current_user: User) -> None:
        if member_id == current_user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot remove your own account",
            )

        member = self.users.get_by_id_in_org(member_id, current_user.organization_id)
        if member is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Team member not found",
            )

        self.users.delete(member)
