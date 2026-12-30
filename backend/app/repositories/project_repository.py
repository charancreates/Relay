from dataclasses import dataclass
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import ProjectStatus, TaskStatus
from app.models.project import Project
from app.models.task import Task


@dataclass(frozen=True)
class ProjectMetrics:
    status_counts: dict[str, int]
    total_estimated_hours: float
    remaining_estimated_hours: float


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

        todo_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.TODO, 1), else_=0)), 0)
        in_progress_sum = func.coalesce(
            func.sum(case((Task.status == TaskStatus.IN_PROGRESS, 1), else_=0)), 0
        )
        done_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.DONE, 1), else_=0)), 0)
        total_est_sum = func.coalesce(func.sum(Task.estimated_hours), 0)
        remaining_est_sum = func.coalesce(
            func.sum(
                case(
                    (Task.status != TaskStatus.DONE, func.coalesce(Task.estimated_hours, 0)),
                    else_=0,
                )
            ),
            0,
        )

        stmt = (
            select(
                Project,
                todo_sum.label("todo_count"),
                in_progress_sum.label("in_progress_count"),
                done_sum.label("done_count"),
                total_est_sum.label("total_estimated_hours"),
                remaining_est_sum.label("remaining_estimated_hours"),
            )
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
        items = [
            (
                project,
                ProjectMetrics(
                    status_counts={
                        TaskStatus.TODO.value: int(todo),
                        TaskStatus.IN_PROGRESS.value: int(in_progress),
                        TaskStatus.DONE.value: int(done),
                    },
                    total_estimated_hours=float(total_est),
                    remaining_estimated_hours=float(remaining_est),
                ),
            )
            for project, todo, in_progress, done, total_est, remaining_est in rows
        ]
        return items, total

    def get_by_id(self, project_id: int, organization_id: int) -> Project | None:
        stmt = (
            select(Project)
            .where(Project.id == project_id, Project.organization_id == organization_id)
            .options(joinedload(Project.owner), joinedload(Project.archived_by))
        )
        return self.db.scalar(stmt)

    def get_metrics(self, project_id: int, organization_id: int) -> ProjectMetrics:
        todo_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.TODO, 1), else_=0)), 0)
        in_progress_sum = func.coalesce(
            func.sum(case((Task.status == TaskStatus.IN_PROGRESS, 1), else_=0)), 0
        )
        done_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.DONE, 1), else_=0)), 0)
        total_est_sum = func.coalesce(func.sum(Task.estimated_hours), 0)
        remaining_est_sum = func.coalesce(
            func.sum(
                case(
                    (Task.status != TaskStatus.DONE, func.coalesce(Task.estimated_hours, 0)),
                    else_=0,
                )
            ),
            0,
        )
        stmt = select(
            todo_sum.label("todo"),
            in_progress_sum.label("in_progress"),
            done_sum.label("done"),
            total_est_sum.label("total_est"),
            remaining_est_sum.label("remaining_est"),
        ).where(
            Task.project_id == project_id,
            Task.organization_id == organization_id,
        )
        row = self.db.execute(stmt).one()
        return ProjectMetrics(
            status_counts={
                TaskStatus.TODO.value: int(row.todo),
                TaskStatus.IN_PROGRESS.value: int(row.in_progress),
                TaskStatus.DONE.value: int(row.done),
            },
            total_estimated_hours=float(row.total_est),
            remaining_estimated_hours=float(row.remaining_est),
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
