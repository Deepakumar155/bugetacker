"""update user name fields

Revision ID: 8f12a34b5c6d
Revises: 732d5ef7dac0
Create Date: 2026-11-20 12:15:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '8f12a34b5c6d'
down_revision: Union[str, Sequence[str], None] = '732d5ef7dac0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop old username indexes
    op.drop_index('uq_users_tenant_username_lower', table_name='users', postgresql_where=sa.text('tenant_id IS NOT NULL'))
    op.drop_index('uq_users_global_username_lower', table_name='users', postgresql_where=sa.text('tenant_id IS NULL'))

    # Drop username column
    op.drop_column('users', 'username')

    # Add first_name, last_name, phone_number
    op.add_column('users', sa.Column('first_name', sa.String(length=100), nullable=False, server_default=''))
    op.add_column('users', sa.Column('last_name', sa.String(length=100), nullable=False, server_default=''))
    op.add_column('users', sa.Column('phone_number', sa.String(length=20), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'phone_number')
    op.drop_column('users', 'last_name')
    op.drop_column('users', 'first_name')

    op.add_column('users', sa.Column('username', sa.String(length=100), nullable=False, server_default=''))
    op.create_index('uq_users_global_username_lower', 'users', [sa.literal_column('lower(username)')], unique=True, postgresql_where=sa.text('tenant_id IS NULL'))
    op.create_index('uq_users_tenant_username_lower', 'users', ['tenant_id', sa.literal_column('lower(username)')], unique=True, postgresql_where=sa.text('tenant_id IS NOT NULL'))
