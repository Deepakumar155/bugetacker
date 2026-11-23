"""create master data options and field definitions tables

Revision ID: a1b2c3d4e5f6
Revises: 9f12b34c5d6e
Create Date: 2026-11-21 20:25:00.000000

"""
from typing import Sequence, Union
import uuid
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = '9f12b34c5d6e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing_tables = inspector.get_table_names()

    # 1. Create master_data_options
    if 'master_data_options' not in existing_tables:
        op.create_table(
            'master_data_options',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
            sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
            sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column('category', sa.String(length=50), nullable=False),
            sa.Column('code', sa.String(length=50), nullable=False),
            sa.Column('display_name', sa.String(length=100), nullable=False),
            sa.Column('color_hex', sa.String(length=7), nullable=True),
            sa.Column('icon', sa.String(length=50), nullable=True),
            sa.Column('sort_order', sa.Integer(), nullable=False, server_default=sa.text('0')),
            sa.Column('is_system', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
            sa.CheckConstraint('tenant_id IS NOT NULL OR project_id IS NULL', name='chk_mdo_tenant_project'),
            sa.CheckConstraint(
                "category IN ('ISSUE_TYPE', 'PRIORITY', 'SEVERITY', 'TEST_STATUS', 'EXECUTION_TYPE')",
                name='chk_mdo_category'
            ),
            sa.UniqueConstraint('id', 'tenant_id', name='uq_mdo_id_tenant')
        )
        # PostgreSQL 15+ UNIQUE NULLS NOT DISTINCT
        op.execute(
            "ALTER TABLE master_data_options ADD CONSTRAINT uq_mdo_hierarchy UNIQUE NULLS NOT DISTINCT (category, code, tenant_id, project_id);"
        )
        op.create_index('idx_mdo_lookup', 'master_data_options', ['category', 'is_active', 'tenant_id', 'project_id'])
        op.create_index('idx_mdo_project_id', 'master_data_options', ['project_id'])

    # 2. Create field_definitions
    if 'field_definitions' not in existing_tables:
        op.create_table(
            'field_definitions',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
            sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
            sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=True),
            sa.Column('entity_type', sa.String(length=30), nullable=False),
            sa.Column('field_key', sa.String(length=50), nullable=False),
            sa.Column('field_label', sa.String(length=100), nullable=False),
            sa.Column('field_type', sa.String(length=30), nullable=False),
            sa.Column('is_required', sa.Boolean(), nullable=False, server_default=sa.text('false')),
            sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('default_value', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
            sa.Column('validation_rules', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
            sa.Column('sort_order', sa.Integer(), nullable=False, server_default=sa.text('0')),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
            sa.CheckConstraint('tenant_id IS NOT NULL OR project_id IS NULL', name='chk_fd_tenant_project'),
            sa.CheckConstraint(
                "field_type IN ('STRING', 'INTEGER', 'DECIMAL', 'BOOLEAN', 'DATE', 'SINGLE_SELECT', 'MULTI_SELECT', 'URL')",
                name='chk_fd_field_type'
            ),
            sa.CheckConstraint("entity_type IN ('ISSUE', 'BUG', 'TEST_CASE')", name='chk_fd_entity_type'),
            sa.CheckConstraint("field_key ~ '^[a-z][a-z0-9_]{1,49}$'", name='chk_fd_key_format'),
            sa.UniqueConstraint('id', 'tenant_id', name='uq_fd_id_tenant')
        )
        op.execute(
            "ALTER TABLE field_definitions ADD CONSTRAINT uq_fd_hierarchy UNIQUE NULLS NOT DISTINCT (entity_type, field_key, tenant_id, project_id);"
        )
        op.create_index('idx_fd_lookup', 'field_definitions', ['entity_type', 'is_active', 'tenant_id', 'project_id'])
        op.create_index('idx_fd_project_id', 'field_definitions', ['project_id'])

    # 3. Seed baseline global master data options
    mdo_table = sa.table(
        'master_data_options',
        sa.column('id', postgresql.UUID),
        sa.column('tenant_id', postgresql.UUID),
        sa.column('project_id', postgresql.UUID),
        sa.column('category', sa.String),
        sa.column('code', sa.String),
        sa.column('display_name', sa.String),
        sa.column('color_hex', sa.String),
        sa.column('sort_order', sa.Integer),
        sa.column('is_system', sa.Boolean),
        sa.column('is_active', sa.Boolean),
    )

    baseline_seeds = [
        # ISSUE_TYPE
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "TASK", "display_name": "Task", "color_hex": "#3B82F6", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "BUG", "display_name": "Bug", "color_hex": "#EF4444", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "STORY", "display_name": "User Story", "color_hex": "#10B981", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "EPIC", "display_name": "Epic", "color_hex": "#8B5CF6", "sort_order": 40, "is_system": True, "is_active": True},

        # PRIORITY
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "LOW", "display_name": "Low", "color_hex": "#10B981", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "MEDIUM", "display_name": "Medium", "color_hex": "#F59E0B", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "HIGH", "display_name": "High", "color_hex": "#EF4444", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "CRITICAL", "display_name": "Critical", "color_hex": "#7F1D1D", "sort_order": 40, "is_system": True, "is_active": True},

        # SEVERITY
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "LOW", "display_name": "Low", "color_hex": "#10B981", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "MEDIUM", "display_name": "Medium", "color_hex": "#F59E0B", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "HIGH", "display_name": "High", "color_hex": "#EF4444", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "CRITICAL", "display_name": "Critical", "color_hex": "#DC2626", "sort_order": 40, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "BLOCKER", "display_name": "Blocker", "color_hex": "#7F1D1D", "sort_order": 50, "is_system": True, "is_active": True},

        # TEST_STATUS
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "PASSED", "display_name": "Passed", "color_hex": "#10B981", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "FAILED", "display_name": "Failed", "color_hex": "#EF4444", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "BLOCKED", "display_name": "Blocked", "color_hex": "#F59E0B", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "SKIPPED", "display_name": "Skipped", "color_hex": "#6B7280", "sort_order": 40, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "UNTESTED", "display_name": "Untested", "color_hex": "#9CA3AF", "sort_order": 50, "is_system": True, "is_active": True},

        # EXECUTION_TYPE
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "EXECUTION_TYPE", "code": "MANUAL", "display_name": "Manual", "color_hex": "#3B82F6", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "EXECUTION_TYPE", "code": "AUTOMATED", "display_name": "Automated", "color_hex": "#8B5CF6", "sort_order": 20, "is_system": True, "is_active": True},
    ]

    op.bulk_insert(mdo_table, baseline_seeds)


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing_tables = inspector.get_table_names()

    if 'field_definitions' in existing_tables:
        op.drop_table('field_definitions')

    if 'master_data_options' in existing_tables:
        op.drop_table('master_data_options')
