"""enhance audit_logs for dual-level platform and tenant auditing

Revision ID: 0006_audit_logs_enhancements
Revises: 0005_test_run_cases_and_module
Create Date: 2026-12-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0006_audit_logs_enhancements'
down_revision: Union[str, Sequence[str], None] = '0005_test_run_cases_and_module'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('audit_logs', sa.Column('scope', sa.String(length=20), nullable=False, server_default='tenant'))
    op.add_column('audit_logs', sa.Column('actor_type', sa.String(length=30), nullable=False, server_default='tenant_user'))
    op.add_column('audit_logs', sa.Column('category', sa.String(length=50), nullable=False, server_default='general'))
    op.add_column('audit_logs', sa.Column('severity', sa.String(length=20), nullable=False, server_default='info'))
    op.add_column('audit_logs', sa.Column('status', sa.String(length=20), nullable=False, server_default='success'))
    op.add_column('audit_logs', sa.Column('entity_type', sa.String(length=60), nullable=True))
    op.add_column('audit_logs', sa.Column('entity_id', sa.String(length=100), nullable=True))
    op.add_column('audit_logs', sa.Column('entity_name', sa.String(length=255), nullable=True))
    op.add_column('audit_logs', sa.Column('summary', sa.Text(), nullable=True))
    op.add_column('audit_logs', sa.Column('old_values', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column('audit_logs', sa.Column('new_values', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column('audit_logs', sa.Column('request_id', sa.String(length=64), nullable=True))

    op.alter_column('audit_logs', 'method', existing_type=sa.String(length=10), nullable=True)
    op.alter_column('audit_logs', 'endpoint', existing_type=sa.String(length=255), nullable=True)

    op.create_index('ix_audit_logs_tenant_created', 'audit_logs', ['tenant_id', 'created_at'])
    op.create_index('ix_audit_logs_scope_created', 'audit_logs', ['scope', 'created_at'])
    op.create_index('ix_audit_logs_entity', 'audit_logs', ['entity_type', 'entity_id'])
    op.create_index('ix_audit_logs_category', 'audit_logs', ['category'])
    op.create_index('ix_audit_logs_severity', 'audit_logs', ['severity'])


def downgrade() -> None:
    op.drop_index('ix_audit_logs_severity', table_name='audit_logs')
    op.drop_index('ix_audit_logs_category', table_name='audit_logs')
    op.drop_index('ix_audit_logs_entity', table_name='audit_logs')
    op.drop_index('ix_audit_logs_scope_created', table_name='audit_logs')
    op.drop_index('ix_audit_logs_tenant_created', table_name='audit_logs')

    op.alter_column('audit_logs', 'endpoint', existing_type=sa.String(length=255), nullable=False)
    op.alter_column('audit_logs', 'method', existing_type=sa.String(length=10), nullable=False)

    op.drop_column('audit_logs', 'request_id')
    op.drop_column('audit_logs', 'new_values')
    op.drop_column('audit_logs', 'old_values')
    op.drop_column('audit_logs', 'summary')
    op.drop_column('audit_logs', 'entity_name')
    op.drop_column('audit_logs', 'entity_id')
    op.drop_column('audit_logs', 'entity_type')
    op.drop_column('audit_logs', 'status')
    op.drop_column('audit_logs', 'severity')
    op.drop_column('audit_logs', 'category')
    op.drop_column('audit_logs', 'actor_type')
    op.drop_column('audit_logs', 'scope')
