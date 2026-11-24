"""add test_run_cases table and test_runs.project_module_id

Revision ID: 0005_test_run_cases_and_module
Revises: 0004_approval_config_steps
Create Date: 2026-11-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0005_test_run_cases_and_module'
down_revision: Union[str, Sequence[str], None] = '0004_approval_config_steps'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'test_runs',
        sa.Column(
            'project_module_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('project_modules.id', name='fk_test_runs_project_module_id', ondelete='SET NULL'),
            nullable=True,
        ),
    )
    op.create_index('ix_test_runs_project_module_id', 'test_runs', ['project_module_id'])

    op.create_table(
        'test_run_cases',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column(
            'tenant_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('tenants.id', name='fk_trc_tenant', ondelete='CASCADE'),
            nullable=False,
        ),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('test_run_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('test_case_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default=sa.text('0')),
        sa.Column(
            'added_by_user_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('users.id', name='fk_trc_added_by', ondelete='SET NULL'),
            nullable=True,
        ),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ['test_run_id', 'project_id', 'tenant_id'],
            ['test_runs.id', 'test_runs.project_id', 'test_runs.tenant_id'],
            ondelete='CASCADE',
            name='fk_trc_run',
        ),
        sa.ForeignKeyConstraint(
            ['test_case_id', 'project_id', 'tenant_id'],
            ['test_cases.id', 'test_cases.project_id', 'test_cases.tenant_id'],
            ondelete='CASCADE',
            name='fk_trc_case',
        ),
        sa.UniqueConstraint('test_run_id', 'test_case_id', name='uq_trc_run_case'),
    )
    op.create_index('ix_test_run_cases_tenant_id', 'test_run_cases', ['tenant_id'])
    op.create_index('ix_test_run_cases_project_id', 'test_run_cases', ['project_id'])
    op.create_index('ix_test_run_cases_test_run_id', 'test_run_cases', ['test_run_id'])
    op.create_index('ix_test_run_cases_test_case_id', 'test_run_cases', ['test_case_id'])
    op.create_index('idx_trc_run_tenant', 'test_run_cases', ['tenant_id', 'test_run_id'])


def downgrade() -> None:
    op.drop_index('idx_trc_run_tenant', table_name='test_run_cases')
    op.drop_index('ix_test_run_cases_test_case_id', table_name='test_run_cases')
    op.drop_index('ix_test_run_cases_test_run_id', table_name='test_run_cases')
    op.drop_index('ix_test_run_cases_project_id', table_name='test_run_cases')
    op.drop_index('ix_test_run_cases_tenant_id', table_name='test_run_cases')
    op.drop_table('test_run_cases')

    op.drop_index('ix_test_runs_project_module_id', table_name='test_runs')
    op.drop_column('test_runs', 'project_module_id')
