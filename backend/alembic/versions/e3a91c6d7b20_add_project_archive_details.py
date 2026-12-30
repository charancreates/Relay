"""add project archive details

Revision ID: e3a91c6d7b20
Revises: d7e2b5c81f46
Create Date: 2026-12-30 11:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "e3a91c6d7b20"
down_revision: Union[str, Sequence[str], None] = "d7e2b5c81f46"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Record who archived a project and when."""
    op.add_column("projects", sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("projects", sa.Column("archived_by_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_projects_archived_by_org",
        "projects",
        "users",
        ["archived_by_id", "organization_id"],
        ["id", "organization_id"],
        ondelete="SET NULL (archived_by_id)",
    )
    # Projects archived before this change have no recorded date or person.
    # Their last update is the closest known date; the person stays unknown.
    op.execute(
        sa.text("UPDATE projects SET archived_at = updated_at WHERE status = 'archived'")
    )
    op.create_check_constraint(
        "ck_projects_archived_at_matches_status",
        "projects",
        "(status = 'archived') = (archived_at IS NOT NULL)",
    )


def downgrade() -> None:
    """Remove archive details."""
    op.drop_constraint("ck_projects_archived_at_matches_status", "projects", type_="check")
    op.drop_constraint("fk_projects_archived_by_org", "projects", type_="foreignkey")
    op.drop_column("projects", "archived_by_id")
    op.drop_column("projects", "archived_at")
