from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import UserRole
from app.models.organization import Organization
from app.models.user import User


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, user_id: int) -> User | None:
        stmt = select(User).where(User.id == user_id).options(joinedload(User.organization))
        return self.db.scalar(stmt)

    def get_by_id_in_org(self, user_id: int, organization_id: int) -> User | None:
        stmt = (
            select(User)
            .where(User.id == user_id, User.organization_id == organization_id)
            .options(joinedload(User.organization))
        )
        return self.db.scalar(stmt)

    def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email).options(joinedload(User.organization))
        return self.db.scalar(stmt)

    def list_in_org(self, organization_id: int, *, active_only: bool = True) -> list[User]:
        stmt = (
            select(User)
            .where(User.organization_id == organization_id)
            .order_by(User.full_name.asc(), User.id.asc())
        )
        if active_only:
            stmt = stmt.where(User.is_active.is_(True))
        return list(self.db.scalars(stmt).all())

    def get_org_by_slug(self, slug: str) -> Organization | None:
        return self.db.scalar(select(Organization).where(Organization.slug == slug))

    def create_organization_with_admin(
        self,
        *,
        organization_name: str,
        organization_slug: str,
        full_name: str,
        email: str,
        hashed_password: str,
    ) -> User:
        org = Organization(name=organization_name, slug=organization_slug)
        self.db.add(org)
        self.db.flush()

        user = User(
            full_name=full_name,
            email=email,
            hashed_password=hashed_password,
            role=UserRole.ADMIN,
            is_active=True,
            organization_id=org.id,
        )
        self.db.add(user)
        self.db.commit()
        return self.get_by_id(user.id)  # type: ignore[return-value]

    def create(
        self,
        *,
        full_name: str,
        email: str,
        hashed_password: str,
        organization_id: int,
        role: UserRole = UserRole.EMPLOYEE,
        is_active: bool = True,
    ) -> User:
        user = User(
            full_name=full_name,
            email=email,
            hashed_password=hashed_password,
            role=role,
            is_active=is_active,
            organization_id=organization_id,
        )
        self.db.add(user)
        self.db.commit()
        return self.get_by_id(user.id)  # type: ignore[return-value]

    def update(self, user: User, changes: dict) -> User:
        for field, value in changes.items():
            setattr(user, field, value)
        self.db.add(user)
        self.db.commit()
        return self.get_by_id(user.id)  # type: ignore[return-value]

    def delete(self, user: User) -> None:
        self.db.delete(user)
        self.db.commit()
