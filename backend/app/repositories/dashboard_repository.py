from dataclasses import dataclass
from datetime import date

from sqlalchemy import ColumnElement, case, exists, func, select
from sqlalchemy.orm import Session

from app.models.enums import ProjectStatus, TaskPriority, TaskStatus, UserRole
from app.models.project import Project
from app.models.task import Task
from app.models.user import User


@dataclass(frozen=True)
class TaskAggregates:
    total_tasks: int
    unassigned_tasks: int
    overdue_tasks: int
    total_estimated_hours: float
    remaining_estimated_hours: float
    tasks_by_status: dict[str, int]


@dataclass(frozen=True)
class EmployeeTaskRow:
    user_id: int
    full_name: str
    email: str
    role: UserRole
    is_active: bool
    total_tasks: int
    todo: int
    in_progress: int
    done: int


class DashboardRepository:
    """Dashboard and workload queries. Archived projects and their tasks are left out."""

    def __init__(self, db: Session) -> None:
        self.db = db

    @staticmethod
    def _in_open_project() -> ColumnElement[bool]:
        return exists().where(
            Project.id == Task.project_id,
            Project.status != ProjectStatus.ARCHIVED,
        )

    def get_project_count(self, organization_id: int) -> int:
        stmt = select(func.count(Project.id)).where(
            Project.organization_id == organization_id,
            Project.status != ProjectStatus.ARCHIVED,
        )
        return int(self.db.scalar(stmt) or 0)

    def get_task_aggregates(self, organization_id: int, today: date) -> TaskAggregates:
        todo_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.TODO, 1), else_=0)), 0)
        in_progress_sum = func.coalesce(
            func.sum(case((Task.status == TaskStatus.IN_PROGRESS, 1), else_=0)), 0
        )
        done_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.DONE, 1), else_=0)), 0)
        unassigned_sum = func.coalesce(
            func.sum(case((Task.assignee_id.is_(None), 1), else_=0)), 0
        )
        overdue_sum = func.coalesce(
            func.sum(
                case(
                    (
                        (Task.due_date.is_not(None))
                        & (Task.due_date < today)
                        & (Task.status != TaskStatus.DONE),
                        1,
                    ),
                    else_=0,
                )
            ),
            0,
        )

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
            func.count(Task.id).label("total"),
            todo_sum.label("todo"),
            in_progress_sum.label("in_progress"),
            done_sum.label("done"),
            unassigned_sum.label("unassigned"),
            overdue_sum.label("overdue"),
            total_est_sum.label("total_est"),
            remaining_est_sum.label("remaining_est"),
        ).where(Task.organization_id == organization_id, self._in_open_project())

        row = self.db.execute(stmt).one()
        return TaskAggregates(
            total_tasks=int(row.total),
            unassigned_tasks=int(row.unassigned),
            overdue_tasks=int(row.overdue),
            total_estimated_hours=float(row.total_est),
            remaining_estimated_hours=float(row.remaining_est),
            tasks_by_status={
                TaskStatus.TODO.value: int(row.todo),
                TaskStatus.IN_PROGRESS.value: int(row.in_progress),
                TaskStatus.DONE.value: int(row.done),
            },
        )

    def get_employee_task_distribution(self, organization_id: int) -> list[EmployeeTaskRow]:
        todo_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.TODO, 1), else_=0)), 0)
        in_progress_sum = func.coalesce(
            func.sum(case((Task.status == TaskStatus.IN_PROGRESS, 1), else_=0)), 0
        )
        done_sum = func.coalesce(func.sum(case((Task.status == TaskStatus.DONE, 1), else_=0)), 0)

        stmt = (
            select(
                User.id,
                User.full_name,
                User.email,
                User.role,
                User.is_active,
                func.count(Task.id).label("total_tasks"),
                todo_sum.label("todo"),
                in_progress_sum.label("in_progress"),
                done_sum.label("done"),
            )
            .outerjoin(
                Task,
                (Task.assignee_id == User.id)
                & (Task.organization_id == User.organization_id)
                & self._in_open_project(),
            )
            .where(User.organization_id == organization_id)
            .group_by(User.id, User.full_name, User.email, User.role, User.is_active)
            .order_by(func.count(Task.id).desc(), User.full_name.asc())
        )
        rows = self.db.execute(stmt).all()
        return [
            EmployeeTaskRow(
                user_id=int(row.id),
                full_name=str(row.full_name),
                email=str(row.email),
                role=row.role,
                is_active=bool(row.is_active),
                total_tasks=int(row.total_tasks),
                todo=int(row.todo),
                in_progress=int(row.in_progress),
                done=int(row.done),
            )
            for row in rows
        ]

    def get_active_org_tasks_with_projects(self, organization_id: int) -> list[tuple[Task, str]]:
        stmt = (
            select(Task, Project.name)
            .join(Project, Task.project_id == Project.id)
            .where(
                Task.organization_id == organization_id,
                Task.status != TaskStatus.DONE,
                Project.status != ProjectStatus.ARCHIVED,
            )
            .order_by(
                case(
                    (Task.status == TaskStatus.IN_PROGRESS, 0),
                    else_=1,
                ),
                case(
                    (Task.priority == TaskPriority.URGENT, 0),
                    (Task.priority == TaskPriority.HIGH, 1),
                    (Task.priority == TaskPriority.MEDIUM, 2),
                    else_=3,
                ),
                Task.due_date.asc().nullslast(),
                Task.id.desc(),
            )
        )
        rows = self.db.execute(stmt).all()
        return [(task, str(project_name)) for task, project_name in rows]

    def get_org_projects_basic(self, organization_id: int) -> list[tuple[int, str]]:
        stmt = (
            select(Project.id, Project.name)
            .where(
                Project.organization_id == organization_id,
                Project.status != ProjectStatus.ARCHIVED,
            )
            .order_by(Project.name.asc(), Project.id.asc())
        )
        return [(int(pid), str(name)) for pid, name in self.db.execute(stmt).all()]
