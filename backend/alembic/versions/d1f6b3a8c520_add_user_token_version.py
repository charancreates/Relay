"""add user token version

Revision ID: d1f6b3a8c520
Revises: c9d5a1e7f342
Create Date: 2026-12-31 09:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "d1f6b3a8c520"
down_revision: Union[str, Sequence[str], None] = "c9d5a1e7f342"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Let a password reset sign out older tokens."""
    op.add_column(
        "users", sa.Column("token_version", sa.Integer(), server_default="0", nullable=False)
    )


def downgrade() -> None:
    """Remove the token version."""
    op.drop_column("users", "token_version")
