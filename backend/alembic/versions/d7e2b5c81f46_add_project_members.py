"""add project members

Revision ID: d7e2b5c81f46
Revises: c4f1a9d20e17
Create Date: 2026-12-30 10:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "d7e2b5c81f46"
down_revision: Union[str, Sequence[str], None] = "c4f1a9d20e17"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create project_members and fill it from existing owners and assignees."""
    op.create_table(
        "project_members",
        sa.Column("project_id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("user_id", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["project_id", "organization_id"],
            ["projects.id", "projects.organization_id"],
            name="fk_project_members_project_org",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id", "organization_id"],
            ["users.id", "users.organization_id"],
            name="fk_project_members_user_org",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("project_id", "user_id"),
    )
    op.create_index("ix_project_members_user_id", "project_members", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_project_members_organization_id"),
        "project_members",
        ["organization_id"],
        unique=False,
    )

    # UNION removes duplicates when an owner is also an assignee.
    op.execute(
        sa.text(
            """
            INSERT INTO project_members (project_id, user_id, organization_id)
            SELECT id, owner_id, organization_id FROM projects WHERE owner_id IS NOT NULL
            UNION
            SELECT project_id, assignee_id, organization_id
            FROM tasks WHERE assignee_id IS NOT NULL
            """
        )
    )


def downgrade() -> None:
    """Drop project_members."""
    op.drop_table("project_members")
