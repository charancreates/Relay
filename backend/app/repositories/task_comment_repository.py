from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.task_comment import TaskComment
from app.repositories.comment_threads import remove_comment


class TaskCommentRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_for_task(self, task_id: int, organization_id: int) -> list[TaskComment]:
        stmt = (
            select(TaskComment)
            .where(
                TaskComment.task_id == task_id,
                TaskComment.organization_id == organization_id,
            )
            .options(joinedload(TaskComment.author))
            .order_by(TaskComment.id)
        )
        return list(self.db.scalars(stmt).all())

    def get(self, comment_id: int, *, task_id: int, organization_id: int) -> TaskComment | None:
        stmt = select(TaskComment).where(
            TaskComment.id == comment_id,
            TaskComment.task_id == task_id,
            TaskComment.organization_id == organization_id,
            TaskComment.is_deleted.is_(False),
        )
        return self.db.scalar(stmt)

    def create(
        self,
        *,
        task_id: int,
        organization_id: int,
        author_id: int,
        body: str,
        parent_id: int | None,
    ) -> TaskComment:
        comment = TaskComment(
            task_id=task_id,
            organization_id=organization_id,
            author_id=author_id,
            body=body,
            parent_id=parent_id,
        )
        self.db.add(comment)
        self.db.flush()
        return comment

    def delete(self, comment: TaskComment) -> None:
        remove_comment(self.db, comment)
