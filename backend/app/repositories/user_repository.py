from sqlalchemy import func, select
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

    def get_by_email_in_org(self, email: str, organization_id: int) -> User | None:
        stmt = select(User).where(
            func.lower(User.email) == email.strip().lower(),
            User.organization_id == organization_id,
        )
        return self.db.scalar(stmt)

    def list_by_email(self, email: str, organization_id: int | None = None) -> list[User]:
        """Every account using this email, which can be one per organization."""
        stmt = (
            select(User)
            .where(func.lower(User.email) == email.strip().lower())
            .options(joinedload(User.organization))
            .order_by(User.id)
        )
        if organization_id is not None:
            stmt = stmt.where(User.organization_id == organization_id)
        return list(self.db.scalars(stmt).all())

    def list_in_org(
        self,
        organization_id: int,
        *,
        active_only: bool = True,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[list[User], int]:
        base_stmt = select(User).where(User.organization_id == organization_id)
        if active_only:
            base_stmt = base_stmt.where(User.is_active.is_(True))

        count_stmt = select(func.count()).select_from(base_stmt.subquery())
        total = int(self.db.scalar(count_stmt) or 0)

        items_stmt = (
            base_stmt.order_by(User.full_name.asc(), User.id.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(self.db.scalars(items_stmt).all()), total

    def list_active(self, organization_id: int) -> list[User]:
        stmt = select(User).where(
            User.organization_id == organization_id, User.is_active.is_(True)
        )
        return list(self.db.scalars(stmt).all())

    def filter_active_ids(self, user_ids: set[int], organization_id: int) -> list[int]:
        stmt = (
            select(User.id)
            .where(
                User.id.in_(user_ids),
                User.organization_id == organization_id,
                User.is_active.is_(True),
            )
            .order_by(User.id)
        )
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
        self.db.flush()
        user.organization = org
        return user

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
        self.db.flush()
        return user

    def update(self, user: User, changes: dict[str, object]) -> User:
        for field, value in changes.items():
            setattr(user, field, value)
        self.db.add(user)
        self.db.flush()
        return user

    def delete(self, user: User) -> None:
        self.db.delete(user)
        self.db.flush()
