from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.attachment import Attachment


class AttachmentRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_attachments(
        self, *, project_id: int, task_id: int | None, organization_id: int
    ) -> list[Attachment]:
        """Files of one task, or the project's own files when `task_id` is None."""
        stmt = (
            select(Attachment)
            .where(
                Attachment.project_id == project_id,
                Attachment.task_id == task_id,
                Attachment.organization_id == organization_id,
            )
            .options(joinedload(Attachment.uploaded_by))
            .order_by(Attachment.id.desc())
        )
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, attachment_id: int, organization_id: int) -> Attachment | None:
        stmt = select(Attachment).where(
            Attachment.id == attachment_id, Attachment.organization_id == organization_id
        )
        return self.db.scalar(stmt)

    def list_storage_keys(self, *, project_id: int, task_id: int | None = None) -> list[str]:
        """Stored files of one task, or of a project with all of its tasks."""
        stmt = select(Attachment.storage_key).where(Attachment.project_id == project_id)
        if task_id is not None:
            stmt = stmt.where(Attachment.task_id == task_id)
        return list(self.db.scalars(stmt).all())

    def add(self, attachment: Attachment) -> None:
        self.db.add(attachment)
        self.db.flush()

    def delete(self, attachment: Attachment) -> None:
        self.db.delete(attachment)
        self.db.flush()
