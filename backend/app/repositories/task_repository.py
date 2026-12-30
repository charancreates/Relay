from datetime import date

from sqlalchemy import case, exists, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import SortOrder, TaskPriority, TaskSortBy, TaskStatus
from app.models.task import Task


def _escape_like(value: str) -> str:
    """Escape SQL LIKE metacharacters so user input matches literally."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class TaskRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_tasks(
        self,
        *,
        organization_id: int,
        project_id: int | None = None,
        status: TaskStatus | None = None,
        priority: TaskPriority | None = None,
        assignee_id: int | None = None,
        unassigned: bool = False,
        search: str | None = None,
        sort_by: TaskSortBy = TaskSortBy.CREATED_AT,
        sort_order: SortOrder = SortOrder.DESC,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[list[Task], int]:
        base_stmt = select(Task).where(Task.organization_id == organization_id)

        if project_id is not None:
            base_stmt = base_stmt.where(Task.project_id == project_id)
        if status is not None:
            base_stmt = base_stmt.where(Task.status == status)
        if priority is not None:
            base_stmt = base_stmt.where(Task.priority == priority)
        if unassigned:
            base_stmt = base_stmt.where(Task.assignee_id.is_(None))
        elif assignee_id is not None:
            base_stmt = base_stmt.where(Task.assignee_id == assignee_id)
        if search:
            trimmed = search.strip()
            if trimmed:
                pattern = f"%{_escape_like(trimmed)}%"
                base_stmt = base_stmt.where(
                    or_(
                        Task.title.ilike(pattern, escape="\\"),
                        Task.description.ilike(pattern, escape="\\"),
                    )
                )

        count_stmt = select(func.count()).select_from(base_stmt.subquery())
        total = int(self.db.scalar(count_stmt) or 0)

        items_stmt = base_stmt.options(joinedload(Task.assignee), joinedload(Task.project))

        if sort_by == TaskSortBy.PRIORITY:
            sort_expr = case(
                (Task.priority == TaskPriority.URGENT, 4),
                (Task.priority == TaskPriority.HIGH, 3),
                (Task.priority == TaskPriority.MEDIUM, 2),
                (Task.priority == TaskPriority.LOW, 1),
                else_=0,
            )
            order_cols = (
                (sort_expr.asc(), Task.id.asc())
                if sort_order == SortOrder.ASC
                else (sort_expr.desc(), Task.id.desc())
            )
        elif sort_by == TaskSortBy.DUE_DATE:
            # Always keep NULL due dates at the end regardless of direction.
            nulls_last = case((Task.due_date.is_(None), 1), else_=0)
            date_order = (
                Task.due_date.asc() if sort_order == SortOrder.ASC else Task.due_date.desc()
            )
            id_order = Task.id.asc() if sort_order == SortOrder.ASC else Task.id.desc()
            order_cols = (nulls_last.asc(), date_order, id_order)
        elif sort_by == TaskSortBy.ESTIMATED_HOURS:
            # Always keep unestimated tasks at the end regardless of direction.
            nulls_last = case((Task.estimated_hours.is_(None), 1), else_=0)
            est_order = (
                Task.estimated_hours.asc()
                if sort_order == SortOrder.ASC
                else Task.estimated_hours.desc()
            )
            id_order = Task.id.asc() if sort_order == SortOrder.ASC else Task.id.desc()
            order_cols = (nulls_last.asc(), est_order, id_order)
        else:
            order_cols = (
                (Task.created_at.asc(), Task.id.asc())
                if sort_order == SortOrder.ASC
                else (Task.created_at.desc(), Task.id.desc())
            )

        items_stmt = items_stmt.order_by(*order_cols).limit(limit).offset(offset)
        return list(self.db.scalars(items_stmt).all()), total

    def get_by_id(self, task_id: int, organization_id: int) -> Task | None:
        stmt = (
            select(Task)
            .where(Task.id == task_id, Task.organization_id == organization_id)
            .options(joinedload(Task.assignee), joinedload(Task.project))
        )
        return self.db.scalar(stmt)

    def has_open_tasks(
        self, *, project_id: int, assignee_id: int, organization_id: int
    ) -> bool:
        stmt = select(
            exists().where(
                Task.project_id == project_id,
                Task.assignee_id == assignee_id,
                Task.organization_id == organization_id,
                Task.status != TaskStatus.DONE,
            )
        )
        return bool(self.db.scalar(stmt))

    def create(
        self,
        *,
        organization_id: int,
        title: str,
        description: str | None,
        status: TaskStatus,
        priority: TaskPriority,
        due_date: date | None,
        estimated_hours: object = None,
        project_id: int,
        assignee_id: int | None,
    ) -> Task:
        task = Task(
            organization_id=organization_id,
            title=title,
            description=description,
            status=status,
            priority=priority,
            due_date=due_date,
            estimated_hours=estimated_hours,
            project_id=project_id,
            assignee_id=assignee_id,
        )
        self.db.add(task)
        self.db.flush()
        return task

    def update(self, task: Task, changes: dict[str, object]) -> Task:
        for field, value in changes.items():
            setattr(task, field, value)
        self.db.add(task)
        self.db.flush()
        return task

    def delete(self, task: Task) -> None:
        self.db.delete(task)
        self.db.flush()
