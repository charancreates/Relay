import re
import secrets

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import TokenResponse, UserLoginRequest, UserRegisterRequest, UserResponse


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "org"


class AuthService:
    def __init__(self, db: Session) -> None:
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
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists",
            )

        org_name = payload.organization_name.strip()
        if len(org_name) < 2:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Organization name must be at least 2 characters",
            )

        slug = self._generate_unique_slug(org_name)
        return self.users.create_organization_with_admin(
            organization_name=org_name,
            organization_slug=slug,
            full_name=payload.full_name.strip(),
            email=normalized_email,
            hashed_password=hash_password(payload.password),
        )

    def authenticate(self, payload: UserLoginRequest) -> User:
        normalized_email = payload.email.strip().lower()
        user = self.users.get_by_email(normalized_email)
        if user is None or not verify_password(payload.password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is inactive",
            )
        return user

    def build_token_response(self, user: User) -> TokenResponse:
        token = create_access_token(subject=user.id, role=user.role.value)
        return TokenResponse(
            access_token=token,
            user=UserResponse.model_validate(user),
        )
