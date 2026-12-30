"""merge issues and attachments

Both features added a migration after b4d6f0a72e91. This joins them again.

Revision ID: e5c7a1f93b26
Revises: c8a3e5d91f64, d9b4f6e82a75
Create Date: 2026-12-30 18:00:00.000000

"""

from typing import Sequence, Union


# revision identifiers, used by Alembic.
revision: str = "e5c7a1f93b26"
down_revision: Union[str, Sequence[str], None] = ("c8a3e5d91f64", "d9b4f6e82a75")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Nothing to change: both migrations have already run."""


def downgrade() -> None:
    """Nothing to change."""
