from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.db.uow import transaction
from app.models.enums import AuditCategory, UserRole
from app.models.task import Task
from app.models.task_comment import TaskComment
from app.models.user import User
from app.repositories.task_comment_repository import TaskCommentRepository
from app.repositories.task_repository import TaskRepository
from app.schemas.comment import CommentCreate
from app.services.audit_log_service import AuditLogService
from app.services.notification_service import NotificationService


class TaskCommentService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.comments = TaskCommentRepository(db)
        self.tasks = TaskRepository(db)
        self.notifications = NotificationService(db)
        self.audit = AuditLogService(db)

    def _get_task(self, task_id: int, organization_id: int, *, editable: bool = False) -> Task:
        task = self.tasks.get_by_id(task_id, organization_id)
        if task is None:
            raise NotFoundError("Task not found")
        if editable and task.project_is_archived:
            raise ConflictError("Tasks in an archived project are read-only")
        return task

    def list_comments(self, task_id: int, *, organization_id: int) -> list[TaskComment]:
        self._get_task(task_id, organization_id)
        return self.comments.list_for_task(task_id, organization_id)

    def add_comment(
        self, task_id: int, payload: CommentCreate, *, current_user: User
    ) -> TaskComment:
        org_id = current_user.organization_id
        task = self._get_task(task_id, org_id, editable=True)
        answered = (
            self._get_comment(payload.parent_id, task_id, org_id) if payload.parent_id else None
        )
        with transaction(self.db):
            comment = self.comments.create(
                task_id=task_id,
                organization_id=org_id,
                author_id=current_user.id,
                body=payload.body,
                # Answering a reply adds to the same thread.
                parent_id=(answered.parent_id or answered.id) if answered else None,
            )
            self.notifications.comment_added(
                payload.body,
                actor=current_user,
                reply_to_id=answered.author_id if answered else None,
                subject=f'"{task.title}"',
                project_id=task.project_id,
                task_id=task.id,
            )
            self.audit.record(
                current_user,
                AuditCategory.TASK,
                f'commented on the task "{task.title}"',
                project_id=task.project_id,
            )
        return comment

    def _get_comment(self, comment_id: int, task_id: int, organization_id: int) -> TaskComment:
        comment = self.comments.get(
            comment_id, task_id=task_id, organization_id=organization_id
        )
        if comment is None:
            raise NotFoundError("Comment not found")
        return comment

    def delete_comment(self, task_id: int, comment_id: int, *, current_user: User) -> None:
        org_id = current_user.organization_id
        task = self._get_task(task_id, org_id, editable=True)
        comment = self._get_comment(comment_id, task_id, org_id)
        if current_user.role == UserRole.EMPLOYEE and comment.author_id != current_user.id:
            raise ForbiddenError("Employees can only delete their own comments")
        with transaction(self.db):
            self.comments.delete(comment)
            self.audit.record(
                current_user,
                AuditCategory.TASK,
                f'deleted a comment on the task "{task.title}"',
                project_id=task.project_id,
            )
