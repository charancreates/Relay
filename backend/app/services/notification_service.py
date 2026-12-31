from collections.abc import Iterable

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.db.uow import transaction
from app.models.enums import NotificationType, TaskStatus
from app.models.notification import Notification
from app.models.project import Project
from app.models.task import Task
from app.models.user import User
from app.repositories.notification_repository import NotificationRepository
from app.repositories.user_repository import UserRepository
from app.schemas.common import PaginatedResponse
from app.schemas.notification import NotificationResponse
from app.services.mentions import find_mentioned_user_ids

TASK_STATUS_LABELS = {
    TaskStatus.TODO: "To Do",
    TaskStatus.IN_PROGRESS: "In Progress",
    TaskStatus.REVIEW: "Review",
    TaskStatus.DONE: "Completed",
}


EXCERPT_LENGTH = 140


def _make_excerpt(body: str) -> str:
    """The start of a comment on one line."""
    text = " ".join(body.split())
    if len(text) <= EXCERPT_LENGTH:
        return text
    return text[: EXCERPT_LENGTH - 3].rstrip() + "..."


class NotificationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.notifications = NotificationRepository(db)
        self.users = UserRepository(db)

    def notify(
        self,
        recipient_ids: Iterable[int | None],
        *,
        actor: User,
        type: NotificationType,
        message: str,
        project_id: int,
        task_id: int | None = None,
        issue_id: int | None = None,
        excerpt: str | None = None,
    ) -> None:
        """Save one notification per person.

        Call this inside the transaction of the change it reports, so both are saved
        or neither is. The person who made the change, inactive users and people from
        other organizations are skipped.
        """
        wanted = {user_id for user_id in recipient_ids if user_id is not None} - {actor.id}
        active_ids = self.users.filter_active_ids(wanted, actor.organization_id)
        self.notifications.add_all(
            [
                Notification(
                    organization_id=actor.organization_id,
                    user_id=user_id,
                    actor_id=actor.id,
                    type=type,
                    message=message,
                    project_id=project_id,
                    task_id=task_id,
                    issue_id=issue_id,
                    excerpt=excerpt,
                )
                for user_id in active_ids
            ]
        )

    def task_assigned(self, task: Task, *, actor: User) -> None:
        self.notify(
            [task.assignee_id],
            actor=actor,
            type=NotificationType.TASK_ASSIGNED,
            message=f'{actor.full_name} assigned you the task "{task.title}"',
            project_id=task.project_id,
            task_id=task.id,
        )

    def task_status_changed(
        self,
        task: Task,
        *,
        old_status: TaskStatus,
        recipient_ids: Iterable[int | None],
        actor: User,
    ) -> None:
        self.notify(
            recipient_ids,
            actor=actor,
            type=NotificationType.TASK_STATUS_CHANGED,
            message=(
                f'{actor.full_name} moved "{task.title}" from '
                f"{TASK_STATUS_LABELS[old_status]} to {TASK_STATUS_LABELS[task.status]}"
            ),
            project_id=task.project_id,
            task_id=task.id,
        )

    def file_uploaded(
        self,
        file_name: str,
        *,
        recipient_ids: Iterable[int | None],
        actor: User,
        project: Project,
        task: Task | None,
    ) -> None:
        subject = f'the task "{task.title}"' if task is not None else project.name
        self.notify(
            recipient_ids,
            actor=actor,
            type=NotificationType.FILE_UPLOADED,
            message=f'{actor.full_name} uploaded "{file_name}" to {subject}',
            project_id=project.id,
            task_id=task.id if task is not None else None,
        )

    def comment_added(
        self,
        body: str,
        *,
        actor: User,
        reply_to_id: int | None,
        subject: str,
        project_id: int,
        task_id: int | None = None,
        issue_id: int | None = None,
    ) -> None:
        """Tell the people mentioned, and the author of the comment being answered."""
        mentioned = (
            find_mentioned_user_ids(body, self.users.list_active(actor.organization_id))
            if "@" in body
            else set()
        )
        excerpt = _make_excerpt(body)
        self.notify(
            mentioned - {reply_to_id},
            actor=actor,
            type=NotificationType.MENTIONED,
            message=f"{actor.full_name} mentioned you in a comment on {subject}",
            project_id=project_id,
            task_id=task_id,
            issue_id=issue_id,
            excerpt=excerpt,
        )
        self.notify(
            [reply_to_id],
            actor=actor,
            type=NotificationType.COMMENT_REPLY,
            message=f"{actor.full_name} replied to your comment on {subject}",
            project_id=project_id,
            task_id=task_id,
            issue_id=issue_id,
            excerpt=excerpt,
        )

    def list_notifications(
        self, *, current_user: User, unread_only: bool, limit: int, offset: int
    ) -> PaginatedResponse[NotificationResponse]:
        items, total = self.notifications.list_for_user(
            current_user.id, unread_only=unread_only, limit=limit, offset=offset
        )
        return PaginatedResponse(
            items=[NotificationResponse.model_validate(item) for item in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    def count_unread(self, *, current_user: User) -> int:
        return self.notifications.count_unread(current_user.id)

    def mark_read(self, notification_id: int, *, current_user: User) -> Notification:
        with transaction(self.db):
            self.notifications.mark_read(current_user.id, notification_id)
        notification = self.notifications.get_for_user(notification_id, current_user.id)
        if notification is None:
            raise NotFoundError("Notification not found")
        return notification

    def mark_all_read(self, *, current_user: User) -> None:
        with transaction(self.db):
            self.notifications.mark_read(current_user.id)
