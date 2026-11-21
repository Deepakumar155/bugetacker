"""align tenants email and role name

Revision ID: 9f12b34c5d6e
Revises: 8f12a34b5c6d
Create Date: 2026-11-21 00:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9f12b34c5d6e'
down_revision: Union[str, Sequence[str], None] = '8f12a34b5c6d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    # 1. Ensure email column exists on tenants
    tenant_cols = [c['name'] for c in inspector.get_columns('tenants')]
    if 'email' not in tenant_cols:
        op.add_column('tenants', sa.Column('email', sa.String(length=255), nullable=True))

    # 2. Rename Role_name to role_name if needed
    role_cols = [c['name'] for c in inspector.get_columns('roles')]
    if 'Role_name' in role_cols:
        op.alter_column('roles', 'Role_name', new_column_name='role_name')

        # Drop case-sensitive indexes
        role_indexes = [idx['name'] for idx in inspector.get_indexes('roles')]
        if 'uq_roles_global_name_lower' in role_indexes:
            op.drop_index('uq_roles_global_name_lower', table_name='roles')
        if 'uq_roles_tenant_name_lower' in role_indexes:
            op.drop_index('uq_roles_tenant_name_lower', table_name='roles')

        # Create standardized indexes with role_name
        op.create_index(
            'uq_roles_global_name_lower',
            'roles',
            [sa.literal_column('lower(role_name)')],
            unique=True,
            postgresql_where=sa.text('tenant_id IS NULL')
        )
        op.create_index(
            'uq_roles_tenant_name_lower',
            'roles',
            ['tenant_id', sa.literal_column('lower(role_name)')],
            unique=True,
            postgresql_where=sa.text('tenant_id IS NOT NULL')
        )


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    role_cols = [c['name'] for c in inspector.get_columns('roles')]
    if 'role_name' in role_cols:
        op.alter_column('roles', 'role_name', new_column_name='Role_name')
        op.drop_index('uq_roles_global_name_lower', table_name='roles')
        op.drop_index('uq_roles_tenant_name_lower', table_name='roles')
        op.create_index(
            'uq_roles_global_name_lower',
            'roles',
            [sa.literal_column('lower("Role_name")')],
            unique=True,
            postgresql_where=sa.text('tenant_id IS NULL')
        )
        op.create_index(
            'uq_roles_tenant_name_lower',
            'roles',
            ['tenant_id', sa.literal_column('lower("Role_name")')],
            unique=True,
            postgresql_where=sa.text('tenant_id IS NOT NULL')
        )
