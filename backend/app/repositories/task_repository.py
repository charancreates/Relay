from typing import Literal

from sqlalchemy import case, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import TaskPriority, TaskStatus
from app.models.task import Task

SortBy = Literal["created_at", "priority"]
SortOrder = Literal["asc", "desc"]


class TaskRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_tasks(
        self,
        *,
        project_id: int | None = None,
        status: TaskStatus | None = None,
        assignee_id: int | None = None,
        unassigned: bool = False,
        search: str | None = None,
        sort_by: SortBy = "created_at",
        sort_order: SortOrder = "desc",
    ) -> list[Task]:
        stmt = select(Task).options(joinedload(Task.assignee))

        if project_id is not None:
            stmt = stmt.where(Task.project_id == project_id)
        if status is not None:
            stmt = stmt.where(Task.status == status)
        if unassigned:
            stmt = stmt.where(Task.assignee_id.is_(None))
        elif assignee_id is not None:
            stmt = stmt.where(Task.assignee_id == assignee_id)
        if search:
            pattern = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    Task.title.ilike(pattern),
                    Task.description.ilike(pattern),
                )
            )

        if sort_by == "priority":
            # Numeric rank prevents alphabetical sorting ("high" < "low" < "medium" < "urgent").
            sort_expr = case(
                (Task.priority == TaskPriority.URGENT, 4),
                (Task.priority == TaskPriority.HIGH, 3),
                (Task.priority == TaskPriority.MEDIUM, 2),
                (Task.priority == TaskPriority.LOW, 1),
                else_=0,
            )
        else:
            sort_expr = Task.created_at

        if sort_order == "asc":
            stmt = stmt.order_by(sort_expr.asc(), Task.id.asc())
        else:
            stmt = stmt.order_by(sort_expr.desc(), Task.id.desc())

        return list(self.db.scalars(stmt).all())

    def get_by_id(self, task_id: int) -> Task | None:
        stmt = (
            select(Task)
            .where(Task.id == task_id)
            .options(joinedload(Task.assignee))
        )
        return self.db.scalar(stmt)

    def create(
        self,
        *,
        title: str,
        description: str | None,
        status: TaskStatus,
        priority: TaskPriority,
        due_date,
        project_id: int,
        assignee_id: int | None,
    ) -> Task:
        task = Task(
            title=title,
            description=description,
            status=status,
            priority=priority,
            due_date=due_date,
            project_id=project_id,
            assignee_id=assignee_id,
        )
        self.db.add(task)
        self.db.commit()
        return self.get_by_id(task.id)  # type: ignore[return-value]

    def update(self, task: Task, changes: dict) -> Task:
        for field, value in changes.items():
            setattr(task, field, value)
        self.db.add(task)
        self.db.commit()
        return self.get_by_id(task.id)  # type: ignore[return-value]

    def delete(self, task: Task) -> None:
        self.db.delete(task)
        self.db.commit()
