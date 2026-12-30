from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, contains_eager

from app.models.project_member import ProjectMember
from app.models.user import User


class ProjectMemberRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_for_project(self, project_id: int, organization_id: int) -> list[ProjectMember]:
        stmt = (
            select(ProjectMember)
            .join(ProjectMember.user)
            .where(
                ProjectMember.project_id == project_id,
                ProjectMember.organization_id == organization_id,
            )
            .options(contains_eager(ProjectMember.user))
            .order_by(User.full_name.asc(), User.id.asc())
        )
        return list(self.db.scalars(stmt).all())

    def add(self, *, project_id: int, user_id: int, organization_id: int) -> bool:
        """Add a member. Return False if the user was already one."""
        stmt = (
            insert(ProjectMember)
            .values(project_id=project_id, user_id=user_id, organization_id=organization_id)
            .on_conflict_do_nothing(index_elements=["project_id", "user_id"])
            .returning(ProjectMember.user_id)
        )
        return self.db.scalar(stmt) is not None

    def remove(self, *, project_id: int, user_id: int, organization_id: int) -> bool:
        """Remove a member. Return False if the user was not one."""
        stmt = (
            delete(ProjectMember)
            .where(
                ProjectMember.project_id == project_id,
                ProjectMember.user_id == user_id,
                ProjectMember.organization_id == organization_id,
            )
            .returning(ProjectMember.user_id)
        )
        return self.db.scalar(stmt) is not None
