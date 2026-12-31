"""add file uploaded notification type

Revision ID: f3a7d9c5b128
Revises: e8b2c6d4a719
Create Date: 2026-12-31 14:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "f3a7d9c5b128"
down_revision: Union[str, Sequence[str], None] = "e8b2c6d4a719"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add a notification type for uploaded files."""
    op.execute(sa.text("ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'file_uploaded'"))


def downgrade() -> None:
    """Remove the file notifications and their type."""
    op.execute(sa.text("DELETE FROM notifications WHERE type = 'file_uploaded'"))
    # PostgreSQL cannot drop an enum value, so the type is rebuilt without it.
    op.execute(sa.text("ALTER TYPE notification_type RENAME TO notification_type_old"))
    op.execute(
        sa.text(
            "CREATE TYPE notification_type AS ENUM ('task_assigned', 'task_status_changed', "
            "'mentioned', 'issue_raised', 'issue_assigned', 'comment_reply', "
            "'project_archived')"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE notifications ALTER COLUMN type TYPE notification_type "
            "USING type::text::notification_type"
        )
    )
    op.execute(sa.text("DROP TYPE notification_type_old"))
