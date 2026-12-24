"""harden tenant constraints email lower and add task activities

Revision ID: a8c4e2f19b30
Revises: 793c8a9bb3fd
Create Date: 2026-12-24 23:10:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a8c4e2f19b30"
down_revision: Union[str, Sequence[str], None] = "793c8a9bb3fd"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema with DB-level tenant isolation, checks, and task activities."""
    # 1. Normalize existing emails so lower(email) unique index succeeds.
    op.execute(sa.text("UPDATE users SET email = lower(btrim(email))"))

    # 2. Functional case-insensitive email uniqueness and composite tenant keys.
    op.create_index(
        "uq_users_email_lower",
        "users",
        [sa.text("lower(email)")],
        unique=True,
    )
    op.create_unique_constraint("uq_users_id_org", "users", ["id", "organization_id"])
    op.create_unique_constraint("uq_projects_id_org", "projects", ["id", "organization_id"])

    # 3. Replace projects.owner_id FK with tenant-scoped composite FK (PG 15+ column-list SET NULL).
    op.execute(
        sa.text(
            "ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_owner_id_fkey"
        )
    )
    op.create_foreign_key(
        "fk_projects_owner_org",
        "projects",
        "users",
        ["owner_id", "organization_id"],
        ["id", "organization_id"],
        ondelete="SET NULL (owner_id)",
    )

    # 4. Add tasks.organization_id, backfill from projects, enforce NOT NULL & composite FKs.
    op.add_column("tasks", sa.Column("organization_id", sa.Integer(), nullable=True))
    op.execute(
        sa.text(
            """
            UPDATE tasks
            SET organization_id = projects.organization_id
            FROM projects
            WHERE tasks.project_id = projects.id
            """
        )
    )
    op.alter_column("tasks", "organization_id", existing_type=sa.Integer(), nullable=False)
    op.create_index(op.f("ix_tasks_organization_id"), "tasks", ["organization_id"], unique=False)
    op.create_foreign_key(
        "fk_tasks_organization_id",
        "tasks",
        "organizations",
        ["organization_id"],
        ["id"],
        ondelete="CASCADE",
    )

    op.execute(sa.text("ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_project_id_fkey"))
    op.execute(sa.text("ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_assignee_id_fkey"))
    op.create_foreign_key(
        "fk_tasks_project_org",
        "tasks",
        "projects",
        ["project_id", "organization_id"],
        ["id", "organization_id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_tasks_assignee_org",
        "tasks",
        "users",
        ["assignee_id", "organization_id"],
        ["id", "organization_id"],
        ondelete="SET NULL (assignee_id)",
    )
    op.create_index("ix_tasks_org_status", "tasks", ["organization_id", "status"], unique=False)
    op.create_index("ix_tasks_org_due_date", "tasks", ["organization_id", "due_date"], unique=False)

    # 5. Trim/length check constraints across core string fields.
    op.create_check_constraint(
        "ck_organizations_name_len",
        "organizations",
        "char_length(btrim(name)) >= 2",
    )
    op.create_check_constraint(
        "ck_users_full_name_len",
        "users",
        "char_length(btrim(full_name)) >= 2",
    )
    op.create_check_constraint(
        "ck_projects_name_len",
        "projects",
        "char_length(btrim(name)) >= 2",
    )
    op.create_check_constraint(
        "ck_tasks_title_len",
        "tasks",
        "char_length(btrim(title)) >= 2",
    )

    # 6. Task activity / audit log table.
    op.create_table(
        "task_activities",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("organization_id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column(
            "action",
            sa.Enum(
                "created",
                "updated",
                "status_changed",
                "assigned",
                "unassigned",
                name="task_activity_action",
            ),
            nullable=False,
        ),
        sa.Column("field_name", sa.String(length=40), nullable=True),
        sa.Column("old_value", sa.Text(), nullable=True),
        sa.Column("new_value", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_task_activities_task_created",
        "task_activities",
        ["task_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_task_activities_org_created",
        "task_activities",
        ["organization_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index("ix_task_activities_org_created", table_name="task_activities")
    op.drop_index("ix_task_activities_task_created", table_name="task_activities")
    op.drop_table("task_activities")
    sa.Enum(name="task_activity_action").drop(op.get_bind(), checkfirst=True)

    op.drop_constraint("ck_tasks_title_len", "tasks", type_="check")
    op.drop_constraint("ck_projects_name_len", "projects", type_="check")
    op.drop_constraint("ck_users_full_name_len", "users", type_="check")
    op.drop_constraint("ck_organizations_name_len", "organizations", type_="check")

    op.drop_index("ix_tasks_org_due_date", table_name="tasks")
    op.drop_index("ix_tasks_org_status", table_name="tasks")
    op.drop_constraint("fk_tasks_assignee_org", "tasks", type_="foreignkey")
    op.drop_constraint("fk_tasks_project_org", "tasks", type_="foreignkey")
    op.create_foreign_key(
        "tasks_assignee_id_fkey",
        "tasks",
        "users",
        ["assignee_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "tasks_project_id_fkey",
        "tasks",
        "projects",
        ["project_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.drop_constraint("fk_tasks_organization_id", "tasks", type_="foreignkey")
    op.drop_index(op.f("ix_tasks_organization_id"), table_name="tasks")
    op.drop_column("tasks", "organization_id")

    op.drop_constraint("fk_projects_owner_org", "projects", type_="foreignkey")
    op.create_foreign_key(
        "projects_owner_id_fkey",
        "projects",
        "users",
        ["owner_id"],
        ["id"],
        ondelete="SET NULL",
    )

    op.drop_constraint("uq_projects_id_org", "projects", type_="unique")
    op.drop_constraint("uq_users_id_org", "users", type_="unique")
    op.drop_index("uq_users_email_lower", table_name="users")
