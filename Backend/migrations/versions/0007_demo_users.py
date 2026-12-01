"""add demo user flags and expiry timestamp to users

Revision ID: 0007_demo_users
Revises: 0006_audit_logs_enhancements
Create Date: 2026-12-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0007_demo_users'
down_revision: Union[str, Sequence[str], None] = '0006_audit_logs_enhancements'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_cols = {col['name'] for col in inspector.get_columns('users')}
    existing_indexes = {idx['name'] for idx in inspector.get_indexes('users')}

    if 'is_demo' not in existing_cols:
        op.add_column(
            'users',
            sa.Column('is_demo', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        )
    if 'demo_expires_at' not in existing_cols:
        op.add_column(
            'users',
            sa.Column('demo_expires_at', sa.DateTime(timezone=True), nullable=True),
        )
    if 'demo_notes' not in existing_cols:
        op.add_column(
            'users',
            sa.Column('demo_notes', sa.String(length=500), nullable=True),
        )
    if 'ix_users_demo_expires' not in existing_indexes:
        op.create_index('ix_users_demo_expires', 'users', ['is_demo', 'demo_expires_at'])


def downgrade() -> None:
    op.drop_index('ix_users_demo_expires', table_name='users')
    op.drop_column('users', 'demo_notes')
    op.drop_column('users', 'demo_expires_at')
    op.drop_column('users', 'is_demo')
