from datetime import UTC, datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.models.notification import Notification


class NotificationRepository:
    """Every query is limited to one user, so nobody can reach another user's notifications."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def add_all(self, notifications: list[Notification]) -> None:
        self.db.add_all(notifications)
        self.db.flush()

    def list_for_user(
        self, user_id: int, *, unread_only: bool, limit: int, offset: int
    ) -> tuple[list[Notification], int]:
        conditions = [Notification.user_id == user_id]
        if unread_only:
            conditions.append(Notification.read_at.is_(None))
        total = self.db.scalar(select(func.count(Notification.id)).where(*conditions))
        stmt = (
            select(Notification)
            .where(*conditions)
            .options(joinedload(Notification.actor))
            .order_by(Notification.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(self.db.scalars(stmt).all()), int(total or 0)

    def count_unread(self, user_id: int) -> int:
        stmt = select(func.count(Notification.id)).where(
            Notification.user_id == user_id, Notification.read_at.is_(None)
        )
        return int(self.db.scalar(stmt) or 0)

    def get_for_user(self, notification_id: int, user_id: int) -> Notification | None:
        stmt = (
            select(Notification)
            .where(Notification.id == notification_id, Notification.user_id == user_id)
            .options(joinedload(Notification.actor))
        )
        return self.db.scalar(stmt)

    def mark_read(self, user_id: int, notification_id: int | None = None) -> int:
        """Mark one or all of the user's unread notifications as read. Return how many changed."""
        stmt = update(Notification).where(
            Notification.user_id == user_id, Notification.read_at.is_(None)
        )
        if notification_id is not None:
            stmt = stmt.where(Notification.id == notification_id)
        result = self.db.execute(stmt.values(read_at=datetime.now(UTC)))
        return result.rowcount
