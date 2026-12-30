"""Thread rules shared by task comments and issue comments."""

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.models.issue import IssueComment
from app.models.task_comment import TaskComment


def _has_replies(db: Session, comment: TaskComment | IssueComment) -> bool:
    model = type(comment)
    return bool(db.scalar(select(exists().where(model.parent_id == comment.id))))


def remove_comment(db: Session, comment: TaskComment | IssueComment) -> None:
    """Delete a comment, but leave an empty placeholder while it still has replies."""
    if _has_replies(db, comment):
        comment.body = ""
        comment.author_id = None
        comment.is_deleted = True
        db.flush()
        return

    parent = db.get(type(comment), comment.parent_id) if comment.parent_id else None
    db.delete(comment)
    db.flush()
    if parent is not None and parent.is_deleted and not _has_replies(db, parent):
        db.delete(parent)
        db.flush()
