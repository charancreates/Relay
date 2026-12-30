"""add notification excerpt

Revision ID: b7f3e5c9d124
Revises: a6e2d4b8c013
Create Date: 2026-12-30 21:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b7f3e5c9d124"
down_revision: Union[str, Sequence[str], None] = "a6e2d4b8c013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Keep the start of the comment that a notification is about."""
    op.add_column("notifications", sa.Column("excerpt", sa.String(length=200), nullable=True))


def downgrade() -> None:
    """Drop the comment text from notifications."""
    op.drop_column("notifications", "excerpt")
