"""add project archived notification type

Revision ID: c9d5a1e7f342
Revises: b7f3e5c9d124
Create Date: 2026-12-30 23:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c9d5a1e7f342"
down_revision: Union[str, Sequence[str], None] = "b7f3e5c9d124"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add a notification type for archived projects."""
    op.execute(
        sa.text("ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'project_archived'")
    )


def downgrade() -> None:
    """Remove the archive notifications and their type."""
    op.execute(sa.text("DELETE FROM notifications WHERE type = 'project_archived'"))
    # PostgreSQL cannot drop an enum value, so the type is rebuilt without it.
    op.execute(sa.text("ALTER TYPE notification_type RENAME TO notification_type_old"))
    op.execute(
        sa.text(
            "CREATE TYPE notification_type AS ENUM ('task_assigned', 'task_status_changed', "
            "'mentioned', 'issue_raised', 'issue_assigned', 'comment_reply')"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE notifications ALTER COLUMN type TYPE notification_type "
            "USING type::text::notification_type"
        )
    )
    op.execute(sa.text("DROP TYPE notification_type_old"))
