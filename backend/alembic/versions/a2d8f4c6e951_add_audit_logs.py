"""add audit logs

Revision ID: a2d8f4c6e951
Revises: f3a7d9c5b128
Create Date: 2026-12-31 16:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a2d8f4c6e951"
down_revision: Union[str, Sequence[str], None] = "f3a7d9c5b128"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Same wording as describe_change in the audit log service.
COPY_HISTORY = """
INSERT INTO audit_logs
    (organization_id, actor_id, actor_name, category, message, project_id, created_at)
SELECT h.organization_id, h.actor_id, coalesce(u.full_name, 'Removed user'),
       '{category}',
       CASE h.action
           WHEN 'created' THEN 'created ' || s.subject
           WHEN 'assigned' THEN 'assigned ' || s.subject || ' to ' || coalesce(h.new_value, 'none')
           WHEN 'unassigned' THEN
               'unassigned ' || coalesce(h.old_value, 'none') || ' from ' || s.subject
           WHEN 'status_changed' THEN
               'moved ' || s.subject || ' from ' || replace(coalesce(h.old_value, 'none'), '_', ' ')
               || ' to ' || replace(coalesce(h.new_value, 'none'), '_', ' ')
           ELSE
               CASE WHEN h.field_name = 'description'
                    THEN 'changed the description of ' || s.subject
                    ELSE 'changed the ' || replace(coalesce(h.field_name, 'details'), '_', ' ')
                         || ' of ' || s.subject
                         || ' from ' || coalesce(nullif(h.old_value, ''), 'none')
                         || ' to ' || coalesce(nullif(h.new_value, ''), 'none')
               END
       END,
       s.project_id, h.created_at
FROM {category}_activities h
JOIN (SELECT id, project_id, 'the {category} "' || title || '"' AS subject
      FROM {category}s) s ON s.id = h.{category}_id
LEFT JOIN users u ON u.id = h.actor_id
ORDER BY h.created_at, h.id
"""


def upgrade() -> None:
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("actor_name", sa.String(length=120), nullable=False),
        sa.Column(
            "category",
            sa.Enum("project", "task", "issue", "file", "team", name="audit_category"),
            nullable=False,
        ),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("project_id", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_audit_logs_org_created", "audit_logs", ["organization_id", "created_at", "id"]
    )
    for category in ("task", "issue"):
        op.execute(sa.text(COPY_HISTORY.format(category=category)))


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.execute(sa.text("DROP TYPE audit_category"))
