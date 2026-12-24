from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models.enums import TaskStatus
from app.models.project import Project
from app.models.task import Task
from app.models.user import User


class DashboardRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_project_count(self, organization_id: int) -> int:
        stmt = select(func.count(Project.id)).where(Project.organization_id == organization_id)
        return int(self.db.scalar(stmt) or 0)

    def get_unassigned_task_count(self, organization_id: int) -> int:
        stmt = (
            select(func.count(Task.id))
            .join(Project, Task.project_id == Project.id)
            .where(Project.organization_id == organization_id, Task.assignee_id.is_(None))
        )
        return int(self.db.scalar(stmt) or 0)

    def get_task_counts_by_status(self, organization_id: int) -> dict[str, int]:
        stmt = (
            select(Task.status, func.count(Task.id))
            .join(Project, Task.project_id == Project.id)
            .where(Project.organization_id == organization_id)
            .group_by(Task.status)
        )
        rows = self.db.execute(stmt).all()
        counts = {status.value: 0 for status in TaskStatus}
        for task_status, count in rows:
            counts[task_status.value] = int(count)
        return counts

    def get_employee_task_distribution(self, organization_id: int) -> list[dict]:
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
                func.count(Task.id).label("total_tasks"),
                todo_sum.label("todo"),
                in_progress_sum.label("in_progress"),
                done_sum.label("done"),
            )
            .outerjoin(Task, Task.assignee_id == User.id)
            .where(User.organization_id == organization_id)
            .group_by(User.id, User.full_name, User.email, User.role)
            .order_by(func.count(Task.id).desc(), User.full_name.asc())
        )
        rows = self.db.execute(stmt).all()
        return [
            {
                "user_id": row.id,
                "full_name": row.full_name,
                "email": row.email,
                "role": row.role,
                "total_tasks": int(row.total_tasks),
                "todo": int(row.todo),
                "in_progress": int(row.in_progress),
                "done": int(row.done),
            }
            for row in rows
        ]
