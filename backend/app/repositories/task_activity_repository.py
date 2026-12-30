from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.enums import TaskActivityAction
from app.models.task_activity import TaskActivity


class TaskActivityRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def record(
        self,
        *,
        task_id: int,
        organization_id: int,
        actor_id: int | None,
        action: TaskActivityAction,
        field_name: str | None = None,
        old_value: str | None = None,
        new_value: str | None = None,
    ) -> TaskActivity:
        entry = TaskActivity(
            task_id=task_id,
            organization_id=organization_id,
            actor_id=actor_id,
            action=action,
            field_name=field_name,
            old_value=old_value,
            new_value=new_value,
        )
        self.db.add(entry)
        self.db.flush()
        return entry

    def list_for_task(
        self,
        task_id: int,
        organization_id: int,
        *,
        limit: int = 50,
    ) -> list[TaskActivity]:
        stmt = (
            select(TaskActivity)
            .where(
                TaskActivity.task_id == task_id,
                TaskActivity.organization_id == organization_id,
            )
            .options(joinedload(TaskActivity.actor))
            .order_by(TaskActivity.created_at.desc(), TaskActivity.id.desc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).all())

    def get_creator_id(self, task_id: int) -> int | None:
        stmt = select(TaskActivity.actor_id).where(
            TaskActivity.task_id == task_id,
            TaskActivity.action == TaskActivityAction.CREATED,
        )
        return self.db.scalar(stmt.limit(1))
