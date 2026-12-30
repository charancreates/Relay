from dataclasses import dataclass

from sqlalchemy import Row, func, select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import ProjectStatus
from app.models.project import Project
from app.models.task import Task
from app.repositories.task_metrics import (
    estimated_hours_columns,
    read_status_counts,
    status_count_columns,
)


@dataclass(frozen=True)
class ProjectMetrics:
    status_counts: dict[str, int]
    total_estimated_hours: float
    remaining_estimated_hours: float


def _to_metrics(row: Row) -> ProjectMetrics:
    return ProjectMetrics(
        status_counts=read_status_counts(row),
        total_estimated_hours=float(row.total_estimated),
        remaining_estimated_hours=float(row.remaining_estimated),
    )


class ProjectRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_with_status_counts(
        self,
        *,
        organization_id: int,
        status: ProjectStatus | None = None,
        include_archived: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[tuple[Project, ProjectMetrics]], int]:
        conditions = [Project.organization_id == organization_id]
        if status is not None:
            conditions.append(Project.status == status)
        elif not include_archived:
            conditions.append(Project.status != ProjectStatus.ARCHIVED)

        count_stmt = select(func.count(Project.id)).where(*conditions)
        total = int(self.db.scalar(count_stmt) or 0)

        stmt = (
            select(Project, *status_count_columns(), *estimated_hours_columns())
            .outerjoin(
                Task,
                (Task.project_id == Project.id)
                & (Task.organization_id == Project.organization_id),
            )
            .where(*conditions)
            .options(joinedload(Project.owner), joinedload(Project.archived_by))
            .group_by(Project.id)
            .order_by(Project.created_at.desc(), Project.id.desc())
            .limit(limit)
            .offset(offset)
        )

        rows = self.db.execute(stmt).all()
        items = [(row.Project, _to_metrics(row)) for row in rows]
        return items, total

    def get_by_id(self, project_id: int, organization_id: int) -> Project | None:
        stmt = (
            select(Project)
            .where(Project.id == project_id, Project.organization_id == organization_id)
            .options(joinedload(Project.owner), joinedload(Project.archived_by))
        )
        return self.db.scalar(stmt)

    def get_metrics(self, project_id: int, organization_id: int) -> ProjectMetrics:
        stmt = select(*status_count_columns(), *estimated_hours_columns()).where(
            Task.project_id == project_id,
            Task.organization_id == organization_id,
        )
        return _to_metrics(self.db.execute(stmt).one())

    def lock(self, project_id: int, organization_id: int) -> None:
        """Hold the project row until the transaction ends, so board moves run one at a time."""
        self.db.execute(
            select(Project.id)
            .where(Project.id == project_id, Project.organization_id == organization_id)
            .with_for_update()
        )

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
        self.db.flush()
        return project

    def update(self, project: Project, changes: dict[str, object]) -> Project:
        for field, value in changes.items():
            setattr(project, field, value)
        self.db.add(project)
        self.db.flush()
        return project

    def delete(self, project: Project) -> None:
        self.db.delete(project)
        self.db.flush()
