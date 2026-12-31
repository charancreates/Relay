import re
import secrets

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, UnauthorizedError
from app.core.security import (
    create_access_token,
    hash_password,
    verify_dummy_password,
    verify_password,
)
from app.db.uow import transaction
from app.models.enums import AuditCategory
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    OrganizationResponse,
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)

from app.services.audit_log_service import AuditLogService


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "org"


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)

    def _generate_unique_slug(self, name: str) -> str:
        base = _slugify(name)[:120]
        candidate = base
        while self.users.get_org_by_slug(candidate) is not None:
            candidate = f"{base}-{secrets.token_hex(3)}"
        return candidate

    def register(self, payload: UserRegisterRequest) -> User:
        normalized_email = payload.email.strip().lower()
        hashed = hash_password(payload.password)
        for attempt in range(3):
            slug = self._generate_unique_slug(payload.organization_name)
            try:
                with transaction(self.db):
                    user = self.users.create_organization_with_admin(
                        organization_name=payload.organization_name,
                        organization_slug=slug,
                        full_name=payload.full_name,
                        email=normalized_email,
                        hashed_password=hashed,
                    )
                    AuditLogService(self.db).record(
                        user, AuditCategory.TEAM, "created the organization"
                    )
                return self._reload_user(user.id)
            except IntegrityError as exc:
                # The organization is new, so only its slug can clash. Try another one.
                if attempt == 2:
                    raise ConflictError("Could not register workspace due to a conflict") from exc

        raise ConflictError("Could not register workspace due to a conflict")

    def authenticate(self, payload: UserLoginRequest) -> User:
        accounts = self.users.list_by_email(payload.email, payload.organization_id)
        if not accounts:
            verify_dummy_password(payload.password)
            raise UnauthorizedError("Invalid email or password")

        matches = [
            user for user in accounts if verify_password(payload.password, user.hashed_password)
        ]
        if not matches:
            raise UnauthorizedError("Invalid email or password")

        active = [user for user in matches if user.is_active]
        if not active:
            raise ForbiddenError("User account is inactive")
        if len(active) > 1:
            # Only organizations this password opens are listed, so nothing leaks.
            raise ConflictError(
                "Choose which organization to sign in to",
                error_code="organization_required",
                details={
                    "organizations": [
                        OrganizationResponse.model_validate(user.organization).model_dump()
                        for user in active
                    ]
                },
            )
        return active[0]

    def _reload_user(self, user_id: int) -> User:
        user = self.users.get_by_id(user_id)
        if user is None:
            raise UnauthorizedError("User not found")
        return user

    def build_token_response(self, user: User) -> TokenResponse:
        token = create_access_token(
            subject=user.id, role=user.role.value, token_version=user.token_version
        )
        return TokenResponse(
            access_token=token,
            user=UserResponse.model_validate(user),
        )
