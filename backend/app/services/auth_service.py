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
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import TokenResponse, UserLoginRequest, UserRegisterRequest, UserResponse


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
        if self.users.get_by_email(normalized_email) is not None:
            raise ConflictError("An account with this email already exists")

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
                return self._reload_user(user.id)
            except IntegrityError as exc:
                # Re-check email first so duplicate email races return a clear 409.
                if self.users.get_by_email(normalized_email) is not None:
                    raise ConflictError("An account with this email already exists") from exc
                if attempt == 2:
                    raise ConflictError("Could not register workspace due to a conflict") from exc

        raise ConflictError("Could not register workspace due to a conflict")

    def authenticate(self, payload: UserLoginRequest) -> User:
        normalized_email = payload.email.strip().lower()
        user = self.users.get_by_email(normalized_email)
        if user is None:
            verify_dummy_password(payload.password)
            raise UnauthorizedError("Invalid email or password")
        if not verify_password(payload.password, user.hashed_password):
            raise UnauthorizedError("Invalid email or password")
        if not user.is_active:
            raise ForbiddenError("User account is inactive")
        return user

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
