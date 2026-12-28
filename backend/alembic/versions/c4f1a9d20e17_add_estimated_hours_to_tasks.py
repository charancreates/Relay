"""add estimated_hours to tasks

Revision ID: c4f1a9d20e17
Revises: a8c4e2f19b30
Create Date: 2026-12-28 08:52:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c4f1a9d20e17"
down_revision: Union[str, Sequence[str], None] = "a8c4e2f19b30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add nullable estimated_hours column with range check to tasks."""
    op.add_column(
        "tasks",
        sa.Column("estimated_hours", sa.Numeric(precision=6, scale=2), nullable=True),
    )
    op.create_check_constraint(
        "ck_tasks_estimated_hours_range",
        "tasks",
        "estimated_hours IS NULL OR (estimated_hours > 0 AND estimated_hours <= 1000)",
    )


def downgrade() -> None:
    """Remove estimated_hours column and range check from tasks."""
    op.drop_constraint("ck_tasks_estimated_hours_range", "tasks", type_="check")
    op.drop_column("tasks", "estimated_hours")
