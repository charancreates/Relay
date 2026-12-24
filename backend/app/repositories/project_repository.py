from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.enums import ProjectStatus
from app.models.project import Project
from app.models.task import Task


class ProjectRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_with_task_counts(
        self,
        *,
        organization_id: int,
        status: ProjectStatus | None = None,
    ) -> list[tuple[Project, int]]:
        task_count = func.count(Task.id).label("task_count")
        stmt = (
            select(Project, task_count)
            .outerjoin(Task, Task.project_id == Project.id)
            .where(Project.organization_id == organization_id)
            .options(joinedload(Project.owner))
            .group_by(Project.id)
            .order_by(Project.created_at.desc(), Project.id.desc())
        )
        if status is not None:
            stmt = stmt.where(Project.status == status)

        rows = self.db.execute(stmt).all()
        return [(project, int(count)) for project, count in rows]

    def get_by_id(self, project_id: int, organization_id: int) -> Project | None:
        stmt = (
            select(Project)
            .where(Project.id == project_id, Project.organization_id == organization_id)
            .options(joinedload(Project.owner))
        )
        return self.db.scalar(stmt)

    def get_detail_by_id(self, project_id: int, organization_id: int) -> Project | None:
        stmt = (
            select(Project)
            .where(Project.id == project_id, Project.organization_id == organization_id)
            .options(
                joinedload(Project.owner),
                selectinload(Project.tasks).joinedload(Task.assignee),
            )
        )
        return self.db.scalar(stmt)

    def get_task_count(self, project_id: int) -> int:
        stmt = select(func.count(Task.id)).where(Task.project_id == project_id)
        return int(self.db.scalar(stmt) or 0)

    def create(
        self,
        *,
        name: str,
        description: str | None,
        status: ProjectStatus,
        owner_id: int | None,
        organization_id: int,
    ) -> Project:
        project = Project(
            name=name,
            description=description,
            status=status,
            owner_id=owner_id,
            organization_id=organization_id,
        )
        self.db.add(project)
        self.db.commit()
        return self.get_by_id(project.id, organization_id)  # type: ignore[return-value]

    def update(self, project: Project, changes: dict) -> Project:
        org_id = project.organization_id
        for field, value in changes.items():
            setattr(project, field, value)
        self.db.add(project)
        self.db.commit()
        return self.get_by_id(project.id, org_id)  # type: ignore[return-value]

    def delete(self, project: Project) -> None:
        self.db.delete(project)
        self.db.commit()
