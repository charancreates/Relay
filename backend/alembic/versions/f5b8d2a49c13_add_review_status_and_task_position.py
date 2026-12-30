"""add review status and task position

Revision ID: f5b8d2a49c13
Revises: e3a91c6d7b20
Create Date: 2026-12-30 12:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "f5b8d2a49c13"
down_revision: Union[str, Sequence[str], None] = "e3a91c6d7b20"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add the Review status and a saved position for each card in its column."""
    op.execute(sa.text("ALTER TYPE task_status ADD VALUE IF NOT EXISTS 'review' BEFORE 'done'"))

    op.add_column("tasks", sa.Column("position", sa.Integer(), nullable=True))
    # Start from the order the board showed before: highest priority, then newest.
    op.execute(
        sa.text(
            """
            UPDATE tasks
            SET position = ranked.position
            FROM (
                SELECT id, row_number() OVER (
                    PARTITION BY project_id, status
                    ORDER BY array_position(
                        ARRAY['urgent', 'high', 'medium', 'low'], priority::text
                    ), id DESC
                ) - 1 AS position
                FROM tasks
            ) AS ranked
            WHERE tasks.id = ranked.id
            """
        )
    )
    op.alter_column("tasks", "position", existing_type=sa.Integer(), nullable=False)
    op.create_index(
        "ix_tasks_project_status_position", "tasks", ["project_id", "status", "position"]
    )
    # The new index starts with the same columns, so the old one is redundant.
    op.drop_index("ix_tasks_project_status", table_name="tasks")


def downgrade() -> None:
    """Remove positions and move Review tasks back to In Progress."""
    op.create_index("ix_tasks_project_status", "tasks", ["project_id", "status"])
    op.drop_index("ix_tasks_project_status_position", table_name="tasks")
    op.drop_column("tasks", "position")

    # PostgreSQL cannot drop an enum value, so the type is rebuilt without it.
    op.execute(sa.text("ALTER TABLE tasks ALTER COLUMN status DROP DEFAULT"))
    op.execute(sa.text("ALTER TYPE task_status RENAME TO task_status_old"))
    op.execute(sa.text("CREATE TYPE task_status AS ENUM ('todo', 'in_progress', 'done')"))
    op.execute(
        sa.text(
            """
            ALTER TABLE tasks ALTER COLUMN status TYPE task_status
            USING (
                CASE status::text WHEN 'review' THEN 'in_progress' ELSE status::text END
            )::task_status
            """
        )
    )
    op.execute(sa.text("ALTER TABLE tasks ALTER COLUMN status SET DEFAULT 'todo'"))
    op.execute(sa.text("DROP TYPE task_status_old"))
