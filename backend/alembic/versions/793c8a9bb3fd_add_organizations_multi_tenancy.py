"""add organizations multi tenancy

Revision ID: 793c8a9bb3fd
Revises: 6410670fb22e
Create Date: 2026-12-24 22:41:19.040667

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '793c8a9bb3fd'
down_revision: Union[str, Sequence[str], None] = '6410670fb22e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'organizations',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('slug', sa.String(length=140), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_organizations_slug'), 'organizations', ['slug'], unique=True)

    # Add columns nullable first so existing rows can be backfilled cleanly.
    op.add_column('projects', sa.Column('organization_id', sa.Integer(), nullable=True))
    op.add_column('users', sa.Column('organization_id', sa.Integer(), nullable=True))

    bind = op.get_bind()
    has_existing_users = bind.execute(sa.text("SELECT 1 FROM users LIMIT 1")).first() is not None
    has_existing_projects = bind.execute(sa.text("SELECT 1 FROM projects LIMIT 1")).first() is not None

    if has_existing_users or has_existing_projects:
        demo_org_id = bind.execute(
            sa.text(
                "INSERT INTO organizations (name, slug) VALUES ('Relay Demo', 'relay-demo') "
                "RETURNING id"
            )
        ).scalar_one()
        bind.execute(
            sa.text("UPDATE users SET organization_id = :org_id WHERE organization_id IS NULL"),
            {"org_id": demo_org_id},
        )
        bind.execute(
            sa.text("UPDATE projects SET organization_id = :org_id WHERE organization_id IS NULL"),
            {"org_id": demo_org_id},
        )

    op.alter_column('projects', 'organization_id', existing_type=sa.Integer(), nullable=False)
    op.alter_column('users', 'organization_id', existing_type=sa.Integer(), nullable=False)

    op.create_index('ix_projects_org_status', 'projects', ['organization_id', 'status'], unique=False)
    op.create_index(op.f('ix_projects_organization_id'), 'projects', ['organization_id'], unique=False)
    op.create_foreign_key(
        'fk_projects_organization_id',
        'projects',
        'organizations',
        ['organization_id'],
        ['id'],
        ondelete='CASCADE',
    )

    op.create_index(op.f('ix_users_organization_id'), 'users', ['organization_id'], unique=False)
    op.create_foreign_key(
        'fk_users_organization_id',
        'users',
        'organizations',
        ['organization_id'],
        ['id'],
        ondelete='CASCADE',
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('fk_users_organization_id', 'users', type_='foreignkey')
    op.drop_index(op.f('ix_users_organization_id'), table_name='users')
    op.drop_column('users', 'organization_id')

    op.drop_constraint('fk_projects_organization_id', 'projects', type_='foreignkey')
    op.drop_index(op.f('ix_projects_organization_id'), table_name='projects')
    op.drop_index('ix_projects_org_status', table_name='projects')
    op.drop_column('projects', 'organization_id')

    op.drop_index(op.f('ix_organizations_slug'), table_name='organizations')
    op.drop_table('organizations')
