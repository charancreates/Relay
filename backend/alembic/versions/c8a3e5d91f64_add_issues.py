"""add issues

Revision ID: c8a3e5d91f64
Revises: b4d6f0a72e91
Create Date: 2026-12-30 16:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "c8a3e5d91f64"
down_revision: Union[str, Sequence[str], None] = "b4d6f0a72e91"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _timestamp(name: str) -> sa.Column:
    return sa.Column(
        name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    )


def upgrade() -> None:
    """Create issues with comments and history, and let notifications link to them."""
    op.create_table(
        "issues",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "severity",
            sa.Enum("critical", "high", "medium", "low", name="issue_severity"),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Enum("open", "in_progress", "resolved", "closed", name="issue_status"),
            server_default="open",
            nullable=False,
        ),
        sa.Column("reporter_id", sa.Integer(), nullable=True),
        sa.Column("assignee_id", sa.Integer(), nullable=True),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.CheckConstraint("char_length(btrim(title)) >= 2", name="ck_issues_title_len"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(
            ["project_id", "organization_id"],
            ["projects.id", "projects.organization_id"],
            name="fk_issues_project_org",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["assignee_id", "organization_id"],
            ["users.id", "users.organization_id"],
            name="fk_issues_assignee_org",
            ondelete="SET NULL (assignee_id)",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_issues_organization_id"), "issues", ["organization_id"])
    op.create_index("ix_issues_project_id_id", "issues", ["project_id", "id"])
    op.create_index("ix_issues_assignee_id", "issues", ["assignee_id"])
    op.create_index("ix_issues_task_id", "issues", ["task_id"])

    op.create_table(
        "issue_comments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("issue_id", sa.Integer(), nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("author_id", sa.Integer(), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        _timestamp("created_at"),
        sa.ForeignKeyConstraint(["issue_id"], ["issues.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_issue_comments_organization_id"), "issue_comments", ["organization_id"]
    )
    op.create_index("ix_issue_comments_issue_id_id", "issue_comments", ["issue_id", "id"])

    op.create_table(
        "issue_activities",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("issue_id", sa.Integer(), nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column(
            "action",
            # Already created for the task history.
            postgresql.ENUM(name="task_activity_action", create_type=False),
            nullable=False,
        ),
        sa.Column("field_name", sa.String(length=40), nullable=True),
        sa.Column("old_value", sa.Text(), nullable=True),
        sa.Column("new_value", sa.Text(), nullable=True),
        _timestamp("created_at"),
        sa.ForeignKeyConstraint(["issue_id"], ["issues.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_issue_activities_organization_id"), "issue_activities", ["organization_id"]
    )
    op.create_index("ix_issue_activities_issue_id_id", "issue_activities", ["issue_id", "id"])

    op.add_column("notifications", sa.Column("issue_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_notifications_issue", "notifications", "issues", ["issue_id"], ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Drop issues and the notification link to them."""
    op.drop_constraint("fk_notifications_issue", "notifications", type_="foreignkey")
    op.drop_column("notifications", "issue_id")
    op.drop_table("issue_activities")
    op.drop_table("issue_comments")
    op.drop_table("issues")
    sa.Enum(name="issue_status").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="issue_severity").drop(op.get_bind(), checkfirst=True)
