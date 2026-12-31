from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.enums import AuditCategory


class AuditLogRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def add(self, entry: AuditLog) -> None:
        self.db.add(entry)
        self.db.flush()

    def list_for_org(
        self,
        organization_id: int,
        *,
        category: AuditCategory | None,
        actor_id: int | None,
        limit: int,
        offset: int,
    ) -> tuple[list[AuditLog], int]:
        conditions = [AuditLog.organization_id == organization_id]
        if category is not None:
            conditions.append(AuditLog.category == category)
        if actor_id is not None:
            conditions.append(AuditLog.actor_id == actor_id)
        total = self.db.scalar(select(func.count(AuditLog.id)).where(*conditions))
        stmt = (
            select(AuditLog)
            .where(*conditions)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(self.db.scalars(stmt).all()), int(total or 0)
