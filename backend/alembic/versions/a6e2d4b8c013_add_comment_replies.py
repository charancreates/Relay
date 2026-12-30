"""add comment replies

Revision ID: a6e2d4b8c013
Revises: e5c7a1f93b26
Create Date: 2026-12-30 20:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a6e2d4b8c013"
down_revision: Union[str, Sequence[str], None] = "e5c7a1f93b26"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COMMENT_TABLES = ("task_comments", "issue_comments")


def upgrade() -> None:
    """Let comments answer another comment, and add a notification type for replies."""
    op.execute(sa.text("ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'comment_reply'"))
    for table in COMMENT_TABLES:
        op.add_column(table, sa.Column("parent_id", sa.Integer(), nullable=True))
        op.add_column(
            table,
            sa.Column(
                "is_deleted", sa.Boolean(), server_default=sa.text("false"), nullable=False
            ),
        )
        op.create_foreign_key(
            f"fk_{table}_parent", table, table, ["parent_id"], ["id"], ondelete="CASCADE"
        )
        op.create_index(f"ix_{table}_parent_id", table, ["parent_id"])


def downgrade() -> None:
    """Turn replies into ordinary comments and remove the placeholders."""
    for table in COMMENT_TABLES:
        # The link goes first, so removing a placeholder does not remove its replies.
        op.drop_index(f"ix_{table}_parent_id", table_name=table)
        op.drop_constraint(f"fk_{table}_parent", table, type_="foreignkey")
        op.drop_column(table, "parent_id")
        op.execute(sa.text(f"DELETE FROM {table} WHERE is_deleted"))
        op.drop_column(table, "is_deleted")

    # PostgreSQL cannot drop an enum value, so the type is rebuilt without it.
    op.execute(sa.text("ALTER TYPE notification_type RENAME TO notification_type_old"))
    op.execute(
        sa.text(
            "CREATE TYPE notification_type AS ENUM ('task_assigned', 'task_status_changed', "
            "'mentioned', 'issue_raised', 'issue_assigned')"
        )
    )
    op.execute(
        sa.text(
            """
            ALTER TABLE notifications ALTER COLUMN type TYPE notification_type
            USING (
                CASE type::text WHEN 'comment_reply' THEN 'mentioned' ELSE type::text END
            )::notification_type
            """
        )
    )
    op.execute(sa.text("DROP TYPE notification_type_old"))
