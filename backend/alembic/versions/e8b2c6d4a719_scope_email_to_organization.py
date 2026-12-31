"""make emails unique per organization instead of globally

Revision ID: e8b2c6d4a719
Revises: d1f6b3a8c520
Create Date: 2026-12-31 12:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "e8b2c6d4a719"
down_revision: Union[str, Sequence[str], None] = "d1f6b3a8c520"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "uq_users_org_email_lower",
        "users",
        ["organization_id", sa.text("lower(email)")],
        unique=True,
    )
    # Login looks people up by email across organizations.
    op.create_index("ix_users_email_lower", "users", [sa.text("lower(email)")])
    op.drop_index("uq_users_email_lower", table_name="users")
    op.drop_index("ix_users_email", table_name="users")


def downgrade() -> None:
    # Fails, leaving the data alone, if an email is already used in two organizations.
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("uq_users_email_lower", "users", [sa.text("lower(email)")], unique=True)
    op.drop_index("ix_users_email_lower", table_name="users")
    op.drop_index("uq_users_org_email_lower", table_name="users")
