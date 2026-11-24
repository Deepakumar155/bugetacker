"""initial complete database schema, triggers, and baseline seeds

Revision ID: 0001_initial
Revises:
Create Date: 2026-11-23

Single clean baseline migration covering all 38 SQLAlchemy model tables,
indexes, constraints, 8 PL/pgSQL guard functions, 13 triggers, and global
seed data (plans, project master data, issue/test master data options,
4 default workflows, global platform_admin role, and default Super Admin).
"""
from typing import Sequence, Union
import uuid

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0001_initial'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()

    # =========================================================================
    # 1. Core Platform: plans, tenants, roles, users
    # =========================================================================
    op.create_table(
        'plans',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('code', sa.String(length=50), nullable=False, unique=True),
        sa.Column('description', sa.String(length=500), nullable=True),
        sa.Column('price_per_employee', sa.Numeric(precision=10, scale=2), nullable=False, server_default=sa.text('0.00')),
        sa.Column('base_price_monthly', sa.Numeric(precision=10, scale=2), nullable=False, server_default=sa.text('0.00')),
        sa.Column('base_price_yearly', sa.Numeric(precision=10, scale=2), nullable=False, server_default=sa.text('0.00')),
        sa.Column('max_employees', sa.Integer(), nullable=False, server_default=sa.text('10')),
        sa.Column('max_admins', sa.Integer(), nullable=False, server_default=sa.text('1')),
        sa.Column('trial_days', sa.Integer(), nullable=False, server_default=sa.text('0')),
        sa.Column('display_order', sa.Integer(), nullable=False, server_default=sa.text('1')),
        sa.Column('is_popular', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_custom', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('modules', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )

    op.create_table(
        'tenants',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_name', sa.String(length=200), nullable=False),
        sa.Column('slug', sa.String(length=150), nullable=False),
        sa.Column('domain', sa.String(length=255), nullable=True),
        sa.Column('industry', sa.String(length=150), nullable=True),
        sa.Column('email', sa.String(length=255), nullable=True),
        sa.Column('plan_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('max_employees', sa.Integer(), nullable=True),
        sa.Column('max_admins', sa.Integer(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('settings', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['plan_id'], ['plans.id'], name='fk_tenants_plan_id', ondelete='SET NULL'),
        sa.CheckConstraint('max_employees IS NULL OR max_employees >= 0', name='ck_tenants_max_employees_nonnegative'),
        sa.CheckConstraint('max_admins IS NULL OR max_admins >= 0', name='ck_tenants_max_admins_nonnegative'),
    )
    op.create_index('uq_tenants_slug_lower', 'tenants', [sa.literal_column('lower(slug)')], unique=True)

    op.create_table(
        'roles',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('role_name', sa.String(length=100), nullable=False),
        sa.Column('description', sa.String(length=255), nullable=True),
        sa.Column('permissions', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )
    op.create_index(
        'uq_roles_global_name_lower',
        'roles',
        [sa.literal_column('lower(role_name)')],
        unique=True,
        postgresql_where=sa.text('tenant_id IS NULL'),
    )
    op.create_index(
        'uq_roles_tenant_name_lower',
        'roles',
        ['tenant_id', sa.literal_column('lower(role_name)')],
        unique=True,
        postgresql_where=sa.text('tenant_id IS NOT NULL'),
    )

    op.create_table(
        'users',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('first_name', sa.String(length=100), nullable=False),
        sa.Column('last_name', sa.String(length=100), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('phone_number', sa.String(length=20), nullable=True),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('role_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('roles.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('is_platform_admin', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_email_verified', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('must_change_password', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint(
            '(is_platform_admin = TRUE AND tenant_id IS NULL) OR (is_platform_admin = FALSE AND tenant_id IS NOT NULL)',
            name='ck_user_platform_admin_tenant',
        ),
    )
    op.create_index(
        'uq_users_global_email_lower',
        'users',
        [sa.literal_column('lower(email)')],
        unique=True,
        postgresql_where=sa.text('tenant_id IS NULL'),
    )
    op.create_index(
        'uq_users_tenant_email_lower',
        'users',
        ['tenant_id', sa.literal_column('lower(email)')],
        unique=True,
        postgresql_where=sa.text('tenant_id IS NOT NULL'),
    )

    # =========================================================================
    # 2. Projects & Planning (9 tables)
    # =========================================================================
    for lookup_tbl in ('project_types', 'project_methodologies', 'project_statuses', 'project_priorities'):
        op.create_table(
            lookup_tbl,
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
            sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
            sa.Column('name', sa.String(length=100), nullable=False),
            sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        )

    op.create_table(
        'projects',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_code', sa.String(length=50), nullable=True),
        sa.Column('project_name', sa.String(length=200), nullable=True),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('slug', sa.String(length=100), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('project_type_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_types.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('methodology_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_methodologies.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('status_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('priority_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_priorities.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('project_owner_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('start_date', sa.Date(), nullable=True),
        sa.Column('end_date', sa.Date(), nullable=True),
        sa.Column('budget', sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column('billing_type', sa.String(length=50), nullable=True),
        sa.Column('health_status', sa.String(length=50), nullable=True),
        sa.Column('settings', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('tenant_id', 'slug', name='uq_projects_tenant_slug'),
    )
    op.create_index('ix_projects_tenant_id', 'projects', ['tenant_id'])
    op.create_index('ix_projects_tenant_active', 'projects', ['tenant_id', 'is_active'])

    op.create_table(
        'project_members',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('role_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('roles.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('project_role', sa.String(length=100), nullable=True),
        sa.Column('assigned_date', sa.DateTime(timezone=True), nullable=True, server_default=sa.text('clock_timestamp()')),
        sa.Column('is_active', sa.Boolean(), nullable=True, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True, server_default=sa.text('clock_timestamp()')),
        sa.Column('joined_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('project_id', 'user_id', name='uq_project_members_project_user'),
    )
    op.create_index('ix_project_members_project_id', 'project_members', ['project_id'])
    op.create_index('ix_project_members_role_id', 'project_members', ['role_id'])
    op.create_index('ix_project_members_tenant_id', 'project_members', ['tenant_id'])
    op.create_index('ix_project_members_tenant_user', 'project_members', ['tenant_id', 'user_id'])
    op.create_index('ix_project_members_user_id', 'project_members', ['user_id'])

    op.create_table(
        'sprints',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sprint_name', sa.String(length=200), nullable=False),
        sa.Column('goal', sa.Text(), nullable=True),
        sa.Column('start_date', sa.Date(), nullable=False),
        sa.Column('end_date', sa.Date(), nullable=False),
        sa.Column('status_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    op.create_table(
        'milestones',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('milestone_name', sa.String(length=200), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('planned_start_date', sa.Date(), nullable=False),
        sa.Column('planned_end_date', sa.Date(), nullable=False),
        sa.Column('actual_completion_date', sa.Date(), nullable=True),
        sa.Column('status_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    op.create_table(
        'project_modules',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('module_code', sa.String(length=50), nullable=True),
        sa.Column('module_name', sa.String(length=200), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('status_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('module_lead_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('start_date', sa.Date(), nullable=True),
        sa.Column('end_date', sa.Date(), nullable=True),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # =========================================================================
    # 3. Teams (3 tables)
    # =========================================================================
    op.create_table(
        'teams',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=150), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('tenant_id', 'name', name='uq_teams_tenant_name'),
    )

    op.create_table(
        'team_members',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('team_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('teams.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('is_lead', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('joined_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('team_id', 'user_id', name='uq_team_members_team_user'),
    )

    op.create_table(
        'project_teams',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('team_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('teams.id', ondelete='CASCADE'), nullable=False),
        sa.Column('assigned_date', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('project_id', 'team_id', name='uq_project_teams_project_team'),
    )
    op.create_index('idx_project_teams_project', 'project_teams', ['tenant_id', 'project_id'])
    op.create_index('idx_project_teams_team', 'project_teams', ['tenant_id', 'team_id'])

    # =========================================================================
    # 4. Master Data & Workflows (7 tables)
    # =========================================================================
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
            name='chk_mdo_category',
        ),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_mdo_id_tenant'),
    )
    op.execute(
        "ALTER TABLE master_data_options ADD CONSTRAINT uq_mdo_hierarchy UNIQUE NULLS NOT DISTINCT (category, code, tenant_id, project_id);"
    )
    op.create_index('idx_mdo_lookup', 'master_data_options', ['category', 'is_active', 'tenant_id', 'project_id'])
    op.create_index('idx_mdo_project_id', 'master_data_options', ['project_id'])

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
            name='chk_fd_field_type',
        ),
        sa.CheckConstraint("entity_type IN ('ISSUE', 'BUG', 'TEST_CASE')", name='chk_fd_entity_type'),
        sa.CheckConstraint("field_key ~ '^[a-z][a-z0-9_]{1,49}$'", name='chk_fd_key_format'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_fd_id_tenant'),
    )
    op.execute(
        "ALTER TABLE field_definitions ADD CONSTRAINT uq_fd_hierarchy UNIQUE NULLS NOT DISTINCT (entity_type, field_key, tenant_id, project_id);"
    )
    op.create_index('idx_fd_lookup', 'field_definitions', ['entity_type', 'is_active', 'tenant_id', 'project_id'])
    op.create_index('idx_fd_project_id', 'field_definitions', ['project_id'])

    op.create_table(
        'workflows',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('entity_type', sa.String(length=30), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('is_default', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.CheckConstraint('tenant_id IS NOT NULL OR project_id IS NULL', name='chk_wf_tenant_project'),
        sa.CheckConstraint("entity_type IN ('ISSUE', 'BUG', 'TEST_CASE', 'TEST_RUN')", name='chk_wf_entity_type'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_wf_id_tenant'),
        sa.UniqueConstraint('id', 'entity_type', name='uq_wf_id_entity'),
    )
    op.execute(
        "ALTER TABLE workflows ADD CONSTRAINT uq_wf_name UNIQUE NULLS NOT DISTINCT (name, tenant_id, project_id);"
    )
    op.create_index('idx_workflows_entity', 'workflows', ['entity_type', 'is_active', 'tenant_id', 'project_id'])
    op.create_index('idx_workflows_project_id', 'workflows', ['project_id'])

    op.create_table(
        'workflow_states',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('workflow_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('workflows.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('state_category', sa.String(length=30), nullable=False),
        sa.Column('color_hex', sa.String(length=7), nullable=False, server_default=sa.text("'#6B7280'")),
        sa.Column('is_initial', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_terminal', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default=sa.text('0')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.CheckConstraint("state_category IN ('OPEN', 'IN_PROGRESS', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED')", name='chk_ws_category'),
        sa.UniqueConstraint('id', 'workflow_id', name='uq_ws_id_workflow'),
        sa.UniqueConstraint('workflow_id', 'name', name='uq_ws_workflow_name'),
    )
    op.create_index('idx_ws_workflow_id', 'workflow_states', ['workflow_id'])
    op.execute("CREATE UNIQUE INDEX idx_ws_single_initial ON workflow_states (workflow_id) WHERE is_initial = TRUE;")

    op.create_table(
        'workflow_transitions',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('workflow_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('workflows.id', ondelete='CASCADE'), nullable=False),
        sa.Column('from_state_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('to_state_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('allowed_roles', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column('required_fields', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column('requires_approval', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('approval_rules', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(['from_state_id', 'workflow_id'], ['workflow_states.id', 'workflow_states.workflow_id'], name='fk_wt_from_state', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['to_state_id', 'workflow_id'], ['workflow_states.id', 'workflow_states.workflow_id'], name='fk_wt_to_state', ondelete='CASCADE'),
        sa.CheckConstraint('from_state_id != to_state_id', name='chk_wt_distinct_states'),
        sa.UniqueConstraint('workflow_id', 'from_state_id', 'to_state_id', name='uq_wt_edge'),
        sa.UniqueConstraint('id', 'workflow_id', name='uq_wt_id_workflow'),
    )
    op.create_index('idx_wt_workflow_id', 'workflow_transitions', ['workflow_id'])

    op.create_table(
        'approval_configs',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('event_name', sa.String(length=100), nullable=False),
        sa.Column('approver_role_ids', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column('require_all', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('min_approvals', sa.Integer(), nullable=False, server_default=sa.text('1')),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('tenant_id', 'entity_type', 'event_name', name='uq_approval_configs_tenant_entity_event'),
    )

    # =========================================================================
    # 5. Issues, Comments, History, Assignees & Teams (5 tables + workflow_approvals)
    # =========================================================================
    op.create_table(
        'issues',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_category', sa.String(length=20), nullable=False, server_default=sa.text("'ISSUE'")),
        sa.Column('issue_key', sa.String(length=30), nullable=False),
        sa.Column('issue_number', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('issue_type_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('priority_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('severity_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('workflow_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('workflows.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('current_state_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('reporter_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('assignee_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('sprint_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('milestone_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('project_module_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('parent_issue_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('estimated_hours', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('actual_hours', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('custom_field_values', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('steps_to_reproduce', sa.Text(), nullable=True),
        sa.Column('expected_behavior', sa.Text(), nullable=True),
        sa.Column('actual_behavior', sa.Text(), nullable=True),
        sa.Column('environment', sa.String(length=100), nullable=True),
        sa.Column('regression_flag', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('closed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(['sprint_id'], ['sprints.id'], name='fk_issues_sprint_id', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['milestone_id'], ['milestones.id'], name='fk_issues_milestone_id', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['project_module_id'], ['project_modules.id'], name='fk_issues_project_module_id', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(
            ['parent_issue_id', 'project_id', 'tenant_id'],
            ['issues.id', 'issues.project_id', 'issues.tenant_id'],
            ondelete='NO ACTION',
            name='fk_issues_parent',
        ),
        sa.ForeignKeyConstraint(
            ['current_state_id', 'workflow_id'],
            ['workflow_states.id', 'workflow_states.workflow_id'],
            ondelete='RESTRICT',
            name='fk_issues_state_workflow',
        ),
        sa.CheckConstraint("issue_category IN ('ISSUE', 'BUG')", name='chk_issues_category'),
        sa.CheckConstraint(
            "(issue_category = 'BUG' AND severity_id IS NOT NULL AND steps_to_reproduce IS NOT NULL) OR (issue_category = 'ISSUE')",
            name='chk_issues_bug_fields',
        ),
        sa.CheckConstraint('parent_issue_id != id', name='chk_issues_parent_distinct'),
        sa.UniqueConstraint('id', 'project_id', 'tenant_id', name='uq_issues_id_project_tenant'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_issues_id_tenant'),
        sa.UniqueConstraint('tenant_id', 'project_id', 'issue_number', name='uq_issues_number'),
        sa.UniqueConstraint('tenant_id', 'issue_key', name='uq_issues_key'),
    )
    op.create_index('idx_issues_proj_state', 'issues', ['tenant_id', 'project_id', 'current_state_id', 'is_deleted'])
    op.create_index('idx_issues_parent', 'issues', ['tenant_id', 'project_id', 'parent_issue_id'])
    op.execute("CREATE INDEX idx_issues_custom_fields ON issues USING GIN (custom_field_values);")

    op.create_table(
        'workflow_approvals',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('approval_batch_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('test_run_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('transition_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('workflow_transitions.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('step_order', sa.Integer(), nullable=False, server_default=sa.text('1')),
        sa.Column('rule_type', sa.String(length=20), nullable=False, server_default=sa.text("'ANY'")),
        sa.Column('approver_role_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('roles.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('approver_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('submitter_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('approval_status', sa.String(length=20), nullable=False, server_default=sa.text("'PENDING'")),
        sa.Column('decided_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('decision_notes', sa.Text(), nullable=True),
        sa.Column('decision_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(['issue_id', 'tenant_id'], ['issues.id', 'issues.tenant_id'], name='fk_wa_issue', ondelete='RESTRICT'),
        sa.CheckConstraint('num_nonnulls(issue_id, test_run_id) = 1', name='chk_wa_exclusive_target'),
        sa.CheckConstraint('num_nonnulls(approver_role_id, approver_user_id) = 1', name='chk_wa_approver_target'),
        sa.CheckConstraint('approver_user_id IS NULL OR approver_user_id != submitter_id', name='chk_wa_no_self_approval'),
        sa.CheckConstraint("approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'SUPERSEDED')", name='chk_wa_status_domain'),
        sa.CheckConstraint(
            "(approval_status IN ('APPROVED', 'REJECTED') AND decided_by_user_id IS NOT NULL AND decision_at IS NOT NULL) OR "
            "(approval_status IN ('PENDING', 'CANCELLED', 'SUPERSEDED') AND decided_by_user_id IS NULL AND decision_at IS NULL)",
            name='chk_wa_decision_audit',
        ),
    )
    op.execute(
        "ALTER TABLE workflow_approvals ADD CONSTRAINT uq_wa_batch_step_assignment UNIQUE NULLS NOT DISTINCT (approval_batch_id, step_order, approver_role_id, approver_user_id);"
    )
    op.create_index('idx_wa_batch_lookup', 'workflow_approvals', ['tenant_id', 'approval_batch_id', 'step_order', 'approval_status'])
    op.create_index('idx_wa_entity_lookup', 'workflow_approvals', ['tenant_id', 'issue_id', 'test_run_id', 'approval_status'])

    op.create_table(
        'issue_comments',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('comment_body', sa.Text(), nullable=False),
        sa.Column('is_internal', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_edited', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(['issue_id', 'tenant_id'], ['issues.id', 'issues.tenant_id'], ondelete='CASCADE', name='fk_ic_issue'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_ic_id_tenant'),
    )
    op.create_index('idx_comments_issue', 'issue_comments', ['tenant_id', 'issue_id', 'created_at'])

    op.create_table(
        'issue_history',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('changed_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('field_name', sa.String(length=50), nullable=False),
        sa.Column('old_value', sa.Text(), nullable=True),
        sa.Column('new_value', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(['issue_id', 'tenant_id'], ['issues.id', 'issues.tenant_id'], ondelete='CASCADE', name='fk_ih_issue'),
    )
    op.create_index('idx_history_issue_timeline', 'issue_history', ['tenant_id', 'issue_id', 'created_at'])

    op.create_table(
        'issue_assignees',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('issues.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('assigned_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('issue_id', 'user_id', name='uq_issue_assignees_issue_user'),
    )
    op.create_index('idx_issue_assignees_issue', 'issue_assignees', ['tenant_id', 'issue_id'])
    op.create_index('idx_issue_assignees_user', 'issue_assignees', ['tenant_id', 'user_id'])

    op.create_table(
        'issue_teams',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('issues.id', ondelete='CASCADE'), nullable=False),
        sa.Column('team_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('teams.id', ondelete='CASCADE'), nullable=False),
        sa.Column('assigned_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('issue_id', 'team_id', name='uq_issue_teams_issue_team'),
    )
    op.create_index('idx_issue_teams_issue', 'issue_teams', ['tenant_id', 'issue_id'])
    op.create_index('idx_issue_teams_team', 'issue_teams', ['tenant_id', 'team_id'])

    # =========================================================================
    # 6. Test Management & Execution (5 tables)
    # =========================================================================
    op.create_table(
        'test_suites',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_module_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('parent_suite_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default=sa.text('0')),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.UniqueConstraint('id', 'project_id', 'tenant_id', name='uq_ts_id_project_tenant'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_ts_id_tenant'),
        sa.ForeignKeyConstraint(
            ['parent_suite_id', 'project_id', 'tenant_id'],
            ['test_suites.id', 'test_suites.project_id', 'test_suites.tenant_id'],
            ondelete='NO ACTION',
            name='fk_ts_parent',
        ),
        sa.CheckConstraint('parent_suite_id != id', name='chk_ts_parent_distinct'),
        sa.UniqueConstraint('tenant_id', 'project_id', 'parent_suite_id', 'name', name='uq_ts_sibling_name', postgresql_nulls_not_distinct=True),
    )
    op.create_index('idx_ts_hierarchy', 'test_suites', ['tenant_id', 'project_id', 'parent_suite_id'])

    op.create_table(
        'test_cases',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('test_suite_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('case_key', sa.String(length=30), nullable=False),
        sa.Column('case_number', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('preconditions', sa.Text(), nullable=True),
        sa.Column('priority_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('execution_type_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('workflow_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('workflows.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('current_state_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('estimated_duration_sec', sa.Integer(), nullable=False, server_default=sa.text('300')),
        sa.Column('custom_field_values', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('created_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.UniqueConstraint('id', 'project_id', 'tenant_id', name='uq_tc_id_project_tenant'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_tc_id_tenant'),
        sa.ForeignKeyConstraint(
            ['test_suite_id', 'project_id', 'tenant_id'],
            ['test_suites.id', 'test_suites.project_id', 'test_suites.tenant_id'],
            ondelete='RESTRICT',
            name='fk_tc_suite',
        ),
        sa.ForeignKeyConstraint(
            ['current_state_id', 'workflow_id'],
            ['workflow_states.id', 'workflow_states.workflow_id'],
            ondelete='RESTRICT',
            name='fk_tc_state_workflow',
        ),
        sa.UniqueConstraint('tenant_id', 'project_id', 'case_number', name='uq_tc_number'),
        sa.UniqueConstraint('tenant_id', 'case_key', name='uq_tc_key'),
    )
    op.create_index('idx_tc_suite', 'test_cases', ['tenant_id', 'test_suite_id', 'is_deleted'])
    op.execute("CREATE INDEX idx_tc_custom_fields ON test_cases USING GIN (custom_field_values);")

    op.create_table(
        'test_steps',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('test_case_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('step_number', sa.Integer(), nullable=False),
        sa.Column('action', sa.Text(), nullable=False),
        sa.Column('expected_result', sa.Text(), nullable=False),
        sa.Column('test_data', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(
            ['test_case_id', 'tenant_id'],
            ['test_cases.id', 'test_cases.tenant_id'],
            ondelete='CASCADE',
            name='fk_tstep_case',
        ),
        sa.CheckConstraint('step_number > 0', name='chk_tstep_num_positive'),
        sa.UniqueConstraint('test_case_id', 'step_number', name='uq_tstep_order'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_tstep_id_tenant'),
    )

    op.create_table(
        'test_runs',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('sprint_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('milestone_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('run_key', sa.String(length=30), nullable=False),
        sa.Column('run_number', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=150), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('environment', sa.String(length=50), nullable=False, server_default=sa.text("'Staging'")),
        sa.Column('workflow_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('workflows.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('current_state_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('assigned_to_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('planned_start_date', sa.Date(), nullable=True),
        sa.Column('planned_end_date', sa.Date(), nullable=True),
        sa.Column('actual_start_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('actual_end_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('is_deleted', sa.Boolean(), nullable=False, server_default=sa.text('false')),
        sa.Column('created_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(
            ['current_state_id', 'workflow_id'],
            ['workflow_states.id', 'workflow_states.workflow_id'],
            ondelete='RESTRICT',
            name='fk_tr_state_workflow',
        ),
        sa.UniqueConstraint('id', 'project_id', 'tenant_id', name='uq_tr_id_project_tenant'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_tr_id_tenant'),
        sa.UniqueConstraint('tenant_id', 'project_id', 'run_number', name='uq_tr_number'),
        sa.UniqueConstraint('tenant_id', 'run_key', name='uq_tr_key'),
    )
    op.create_index('idx_tr_status', 'test_runs', ['tenant_id', 'project_id', 'current_state_id'])
    op.create_index('idx_tr_project', 'test_runs', ['tenant_id', 'project_id', 'is_deleted'])

    op.create_table(
        'test_execution_results',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('test_run_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('test_case_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('attempt_number', sa.Integer(), nullable=False, server_default=sa.text('1')),
        sa.Column('execution_status_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('executed_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('executed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('actual_duration_sec', sa.Integer(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('defect_issue_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.ForeignKeyConstraint(
            ['test_run_id', 'project_id', 'tenant_id'],
            ['test_runs.id', 'test_runs.project_id', 'test_runs.tenant_id'],
            ondelete='RESTRICT',
            name='fk_ter_run',
        ),
        sa.ForeignKeyConstraint(
            ['test_case_id', 'project_id', 'tenant_id'],
            ['test_cases.id', 'test_cases.project_id', 'test_cases.tenant_id'],
            ondelete='RESTRICT',
            name='fk_ter_case',
        ),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_ter_id_tenant'),
        sa.CheckConstraint('attempt_number > 0', name='chk_ter_attempt_positive'),
        sa.UniqueConstraint('test_run_id', 'test_case_id', 'attempt_number', name='uq_ter_attempt'),
    )
    op.execute("""
        ALTER TABLE test_execution_results
        ADD CONSTRAINT fk_ter_defect_issue
        FOREIGN KEY (defect_issue_id, project_id, tenant_id)
        REFERENCES issues(id, project_id, tenant_id)
        ON DELETE SET NULL (defect_issue_id);
    """)
    op.create_index('idx_ter_lookup', 'test_execution_results', ['tenant_id', 'test_run_id', 'execution_status_id'])
    op.create_index('idx_ter_defect', 'test_execution_results', ['defect_issue_id', 'project_id', 'tenant_id'])
    op.create_index('idx_ter_case', 'test_execution_results', ['tenant_id', 'test_case_id'])

    # =========================================================================
    # 7. Attachments, Notifications, Time Tracking & Audit Logs (5 tables)
    # =========================================================================
    op.create_table(
        'attachments',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('test_execution_result_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('file_name', sa.String(length=255), nullable=False),
        sa.Column('file_size_bytes', sa.BigInteger(), nullable=False),
        sa.Column('mime_type', sa.String(length=100), nullable=False),
        sa.Column('s3_bucket', sa.String(length=100), nullable=False),
        sa.Column('s3_key', sa.String(length=512), nullable=False, unique=True),
        sa.Column('sha256_hash', sa.String(length=64), nullable=False),
        sa.Column('uploaded_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.CheckConstraint('num_nonnulls(issue_id, test_execution_result_id) = 1', name='chk_att_exclusive_target'),
        sa.CheckConstraint('file_size_bytes > 0 AND file_size_bytes <= 26214400', name='chk_att_size_range'),
        sa.ForeignKeyConstraint(['issue_id', 'tenant_id'], ['issues.id', 'issues.tenant_id'], ondelete='CASCADE', name='fk_att_issue'),
        sa.ForeignKeyConstraint(
            ['test_execution_result_id', 'tenant_id'],
            ['test_execution_results.id', 'test_execution_results.tenant_id'],
            ondelete='CASCADE',
            name='fk_att_execution',
        ),
    )
    op.create_index('idx_att_target', 'attachments', ['tenant_id', 'issue_id', 'test_execution_result_id'])

    op.create_table(
        'notification_rules',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('event_type', sa.String(length=50), nullable=False),
        sa.Column('target_role_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('roles.id', ondelete='CASCADE'), nullable=True),
        sa.Column('target_channel', sa.String(length=20), nullable=False, server_default=sa.text("'EMAIL'")),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('template_config', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_nr_id_tenant'),
    )
    op.execute(
        "ALTER TABLE notification_rules ADD CONSTRAINT uq_nr_dispatch UNIQUE NULLS NOT DISTINCT (tenant_id, project_id, event_type, target_role_id, target_channel);"
    )
    op.create_index('idx_nr_dispatch', 'notification_rules', ['tenant_id', 'event_type', 'is_active'])

    op.create_table(
        'timesheets',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('period_start', sa.Date(), nullable=False),
        sa.Column('period_end', sa.Date(), nullable=False),
        sa.Column('total_hours', sa.Numeric(precision=7, scale=2), nullable=False, server_default=sa.text('0.00')),
        sa.Column('status', sa.String(length=30), nullable=False, server_default=sa.text("'DRAFT'")),
        sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('approved_by_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('approver_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('approver_role_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('roles.id', ondelete='SET NULL'), nullable=True),
        sa.Column('rejection_reason', sa.Text(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint('total_hours >= 0', name='chk_timesheet_hours'),
        sa.CheckConstraint('period_end >= period_start', name='chk_timesheet_period'),
        sa.UniqueConstraint('tenant_id', 'user_id', 'period_start', 'period_end', name='uq_timesheet_tenant_user_period'),
    )
    op.create_index('idx_timesheets_tenant_user', 'timesheets', ['tenant_id', 'user_id'])
    op.create_index('idx_timesheets_status', 'timesheets', ['tenant_id', 'status'])
    op.create_index('idx_timesheets_period', 'timesheets', ['tenant_id', 'period_start', 'period_end'])

    op.create_table(
        'time_logs',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('issues.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('timesheet_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('timesheets.id', ondelete='SET NULL'), nullable=True),
        sa.Column('spent_date', sa.Date(), nullable=False),
        sa.Column('hours', sa.Numeric(precision=6, scale=2), nullable=False),
        sa.Column('activity_type', sa.String(length=50), nullable=False, server_default=sa.text("'Bug Fixing'")),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint('hours > 0', name='chk_time_logs_positive_hours'),
    )
    op.create_index('idx_time_logs_tenant_date', 'time_logs', ['tenant_id', 'spent_date'])
    op.create_index('idx_time_logs_issue', 'time_logs', ['tenant_id', 'issue_id'])
    op.create_index('idx_time_logs_user', 'time_logs', ['tenant_id', 'user_id'])
    op.create_index('idx_time_logs_project', 'time_logs', ['tenant_id', 'project_id'])
    op.create_index('idx_time_logs_timesheet', 'time_logs', ['tenant_id', 'timesheet_id'])

    op.create_table(
        'audit_logs',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('tenant_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('username', sa.String(length=100), nullable=True),
        sa.Column('role', sa.String(length=100), nullable=True),
        sa.Column('action', sa.String(length=100), nullable=False),
        sa.Column('method', sa.String(length=10), nullable=False),
        sa.Column('endpoint', sa.String(length=255), nullable=False),
        sa.Column('ip_address', sa.String(length=45), nullable=True),
        sa.Column('user_agent', sa.Text(), nullable=True),
        sa.Column('status_code', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )
    op.create_index('ix_audit_logs_user_id', 'audit_logs', ['user_id'])
    op.create_index('ix_audit_logs_tenant_id', 'audit_logs', ['tenant_id'])
    op.create_index('ix_audit_logs_created_at', 'audit_logs', ['created_at'])

    # =========================================================================
    # 8. PL/pgSQL Guard Functions (8) and Triggers (13)
    # =========================================================================
    op.execute("""
    CREATE OR REPLACE FUNCTION fn_wf_activation_guard()
    RETURNS TRIGGER AS $$
    DECLARE
        initial_cnt INT;
    BEGIN
        IF NEW.is_active = TRUE THEN
            SELECT count(*) INTO initial_cnt FROM workflow_states WHERE workflow_id = NEW.id AND is_initial = TRUE;
            IF initial_cnt != 1 THEN
                RAISE EXCEPTION 'Cannot activate workflow %: must have exactly 1 initial state (found %)', NEW.id, initial_cnt;
            END IF;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_wf_activation_guard
    BEFORE UPDATE OF is_active ON workflows
    FOR EACH ROW EXECUTE FUNCTION fn_wf_activation_guard();

    CREATE OR REPLACE FUNCTION fn_wf_state_initial_guard()
    RETURNS TRIGGER AS $$
    DECLARE
        target_wf_id UUID;
        wf_is_active BOOLEAN;
        initial_cnt INT;
    BEGIN
        IF TG_OP = 'DELETE' THEN
            target_wf_id := OLD.workflow_id;
        ELSE
            target_wf_id := NEW.workflow_id;
        END IF;

        SELECT is_active INTO wf_is_active FROM workflows WHERE id = target_wf_id;
        IF wf_is_active = TRUE THEN
            SELECT count(*) INTO initial_cnt FROM workflow_states WHERE workflow_id = target_wf_id AND is_initial = TRUE;
            IF initial_cnt != 1 THEN
                RAISE EXCEPTION 'Active workflow % must have exactly 1 initial state (found %)', target_wf_id, initial_cnt;
            END IF;
        END IF;

        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        ELSE
            RETURN NEW;
        END IF;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_wf_state_initial_guard
    AFTER INSERT OR UPDATE OR DELETE ON workflow_states
    FOR EACH ROW EXECUTE FUNCTION fn_wf_state_initial_guard();
    """)

    op.execute("""
    CREATE OR REPLACE FUNCTION trg_verify_workflow_scope()
    RETURNS trigger AS $$
    DECLARE
        wf RECORD;
    BEGIN
        SELECT tenant_id, project_id, entity_type, is_active INTO wf
        FROM workflows WHERE id = NEW.workflow_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Workflow % does not exist', NEW.workflow_id USING ERRCODE = 'foreign_key_violation';
        END IF;

        IF wf.is_active = FALSE THEN
            RAISE EXCEPTION 'Assigned workflow % is inactive', NEW.workflow_id USING ERRCODE = 'check_violation';
        END IF;

        IF wf.tenant_id IS NOT NULL AND wf.tenant_id != NEW.tenant_id THEN
            RAISE EXCEPTION 'Workflow tenant mismatch: workflow % belongs to tenant %, entity belongs to %',
                NEW.workflow_id, wf.tenant_id, NEW.tenant_id USING ERRCODE = 'check_violation';
        END IF;

        IF wf.project_id IS NOT NULL AND wf.project_id != NEW.project_id THEN
            RAISE EXCEPTION 'Workflow project mismatch: workflow % belongs to project %, entity belongs to %',
                NEW.workflow_id, wf.project_id, NEW.project_id USING ERRCODE = 'check_violation';
        END IF;

        IF TG_TABLE_NAME = 'issues' THEN
            IF wf.entity_type != NEW.issue_category THEN
                RAISE EXCEPTION 'Workflow entity mismatch: Workflow % is for %, issue is %',
                    NEW.workflow_id, wf.entity_type, NEW.issue_category USING ERRCODE = 'check_violation';
            END IF;
        END IF;

        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_issues_wf_scope
    BEFORE INSERT OR UPDATE OF workflow_id, tenant_id, project_id, issue_category ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_verify_workflow_scope();

    CREATE TRIGGER trg_tc_wf_scope
    BEFORE INSERT OR UPDATE OF workflow_id, tenant_id, project_id ON test_cases
    FOR EACH ROW EXECUTE FUNCTION trg_verify_workflow_scope();

    CREATE TRIGGER trg_tr_wf_scope
    BEFORE INSERT OR UPDATE OF workflow_id, tenant_id, project_id ON test_runs
    FOR EACH ROW EXECUTE FUNCTION trg_verify_workflow_scope();
    """)

    op.execute("""
    CREATE OR REPLACE FUNCTION trg_verify_master_data_scope()
    RETURNS trigger AS $$
    DECLARE
        mdo RECORD;
        v_opt_id UUID;
        v_expected_cat VARCHAR(50);
    BEGIN
        FOR i IN 1..3 LOOP
            v_opt_id := NULL;
            v_expected_cat := NULL;

            IF i = 1 THEN
                IF TG_TABLE_NAME = 'issues' THEN
                    v_opt_id := NEW.issue_type_id;
                    v_expected_cat := 'ISSUE_TYPE';
                ELSIF TG_TABLE_NAME = 'test_cases' THEN
                    v_opt_id := NEW.priority_id;
                    v_expected_cat := 'PRIORITY';
                ELSIF TG_TABLE_NAME = 'test_execution_results' THEN
                    v_opt_id := NEW.execution_status_id;
                    v_expected_cat := 'TEST_STATUS';
                END IF;
            ELSIF i = 2 THEN
                IF TG_TABLE_NAME = 'issues' THEN
                    v_opt_id := NEW.priority_id;
                    v_expected_cat := 'PRIORITY';
                ELSIF TG_TABLE_NAME = 'test_cases' THEN
                    v_opt_id := NEW.execution_type_id;
                    v_expected_cat := 'EXECUTION_TYPE';
                END IF;
            ELSIF i = 3 THEN
                IF TG_TABLE_NAME = 'issues' THEN
                    v_opt_id := NEW.severity_id;
                    v_expected_cat := 'SEVERITY';
                END IF;
            END IF;

            IF v_opt_id IS NOT NULL THEN
                SELECT tenant_id, project_id, category, is_active INTO mdo
                FROM master_data_options WHERE id = v_opt_id;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Master data option % not found', v_opt_id USING ERRCODE = 'foreign_key_violation';
                END IF;

                IF mdo.category != v_expected_cat THEN
                    RAISE EXCEPTION 'Master data category mismatch: expected %, got %', v_expected_cat, mdo.category
                        USING ERRCODE = 'check_violation';
                END IF;

                IF TG_OP = 'INSERT' AND mdo.is_active = FALSE THEN
                    RAISE EXCEPTION 'Master data option % is inactive and cannot be newly referenced', v_opt_id
                        USING ERRCODE = 'check_violation';
                END IF;

                IF mdo.tenant_id IS NOT NULL AND mdo.tenant_id != NEW.tenant_id THEN
                    RAISE EXCEPTION 'Master data option % belongs to another tenant', v_opt_id USING ERRCODE = 'check_violation';
                END IF;

                IF mdo.project_id IS NOT NULL AND mdo.project_id != NEW.project_id THEN
                    RAISE EXCEPTION 'Master data option % belongs to another project', v_opt_id USING ERRCODE = 'check_violation';
                END IF;
            END IF;
        END LOOP;

        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_issues_mdo_guard
    BEFORE INSERT OR UPDATE OF issue_type_id, priority_id, severity_id, tenant_id, project_id ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_verify_master_data_scope();

    CREATE TRIGGER trg_tc_mdo_guard
    BEFORE INSERT OR UPDATE OF priority_id, execution_type_id, tenant_id, project_id ON test_cases
    FOR EACH ROW EXECUTE FUNCTION trg_verify_master_data_scope();

    CREATE TRIGGER trg_ter_mdo_guard
    BEFORE INSERT OR UPDATE OF execution_status_id, tenant_id, project_id ON test_execution_results
    FOR EACH ROW EXECUTE FUNCTION trg_verify_master_data_scope();
    """)

    op.execute("""
    CREATE OR REPLACE FUNCTION trg_verify_user_role_tenant()
    RETURNS trigger AS $$
    DECLARE
        u_tenant UUID;
        u_admin BOOLEAN;
        r_tenant UUID;
    BEGIN
        IF TG_TABLE_NAME = 'issues' THEN
            SELECT tenant_id, is_platform_admin INTO u_tenant, u_admin FROM users WHERE id = NEW.reporter_id;
            IF u_admin = FALSE AND u_tenant != NEW.tenant_id THEN
                RAISE EXCEPTION 'Reporter % does not belong to tenant %', NEW.reporter_id, NEW.tenant_id USING ERRCODE = 'check_violation';
            END IF;

            IF NEW.assignee_id IS NOT NULL THEN
                SELECT tenant_id, is_platform_admin INTO u_tenant, u_admin FROM users WHERE id = NEW.assignee_id;
                IF u_admin = FALSE AND u_tenant != NEW.tenant_id THEN
                    RAISE EXCEPTION 'Assignee % does not belong to tenant %', NEW.assignee_id, NEW.tenant_id USING ERRCODE = 'check_violation';
                END IF;
            END IF;
        ELSIF TG_TABLE_NAME = 'notification_rules' THEN
            IF NEW.target_role_id IS NOT NULL THEN
                SELECT tenant_id INTO r_tenant FROM roles WHERE id = NEW.target_role_id;
                IF r_tenant IS NOT NULL AND r_tenant != NEW.tenant_id THEN
                    RAISE EXCEPTION 'Notification target role % does not belong to tenant %', NEW.target_role_id, NEW.tenant_id USING ERRCODE = 'check_violation';
                END IF;
            END IF;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_issues_user_guard
    BEFORE INSERT OR UPDATE OF reporter_id, assignee_id, tenant_id ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_verify_user_role_tenant();

    CREATE TRIGGER trg_nr_role_guard
    BEFORE INSERT OR UPDATE OF target_role_id, tenant_id ON notification_rules
    FOR EACH ROW EXECUTE FUNCTION trg_verify_user_role_tenant();
    """)

    op.execute("""
    CREATE OR REPLACE FUNCTION trg_prevent_hierarchy_cycle()
    RETURNS trigger AS $$
    DECLARE
        cycle_detected BOOLEAN := FALSE;
        max_depth_exceeded BOOLEAN := FALSE;
    BEGIN
        IF NEW.parent_issue_id IS NOT NULL THEN
            IF NEW.id IS NOT NULL AND NEW.parent_issue_id = NEW.id THEN
                RAISE EXCEPTION 'Issue % cannot be a parent of itself', NEW.id USING ERRCODE = 'check_violation';
            END IF;

            PERFORM pg_advisory_xact_lock(
                hashtext('hierarchy:' || NEW.tenant_id::text),
                hashtext(NEW.project_id::text)
            );

            WITH RECURSIVE ancestor_tree AS (
                SELECT id, parent_issue_id, 1 AS depth
                FROM issues
                WHERE id = NEW.parent_issue_id

                UNION ALL

                SELECT i.id, i.parent_issue_id, a.depth + 1
                FROM issues i
                INNER JOIN ancestor_tree a ON i.id = a.parent_issue_id
                WHERE a.depth <= 100
            )
            SELECT
                bool_or(id = NEW.id),
                bool_or(depth > 100)
            INTO cycle_detected, max_depth_exceeded
            FROM ancestor_tree;

            IF max_depth_exceeded THEN
                RAISE EXCEPTION 'Hierarchy depth exceeded 100 levels (possible corrupted cycle)' USING ERRCODE = 'check_violation';
            END IF;

            IF cycle_detected THEN
                RAISE EXCEPTION 'Hierarchy cycle detected: Issue % cannot be an ancestor of itself', NEW.id
                    USING ERRCODE = 'check_violation';
            END IF;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_issue_cycle_guard
    BEFORE INSERT OR UPDATE OF parent_issue_id ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_prevent_hierarchy_cycle();
    """)

    op.execute("""
    CREATE OR REPLACE FUNCTION trg_verify_tc_user()
    RETURNS trigger AS $$
    DECLARE
        u_tenant UUID;
        u_admin BOOLEAN;
    BEGIN
        SELECT tenant_id, is_platform_admin INTO u_tenant, u_admin FROM users WHERE id = NEW.created_by_user_id;
        IF u_admin = FALSE AND u_tenant != NEW.tenant_id THEN
            RAISE EXCEPTION 'Creator % does not belong to tenant %', NEW.created_by_user_id, NEW.tenant_id USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_tc_user_guard
    BEFORE INSERT OR UPDATE OF created_by_user_id, tenant_id ON test_cases
    FOR EACH ROW EXECUTE FUNCTION trg_verify_tc_user();

    CREATE OR REPLACE FUNCTION trg_prevent_test_suite_cycle()
    RETURNS trigger AS $$
    DECLARE
        cycle_detected BOOLEAN := FALSE;
        max_depth_exceeded BOOLEAN := FALSE;
    BEGIN
        IF NEW.parent_suite_id IS NOT NULL THEN
            PERFORM pg_advisory_xact_lock(
                hashtext('ts_hierarchy:' || NEW.tenant_id::text),
                hashtext(NEW.project_id::text)
            );

            WITH RECURSIVE ancestor_tree AS (
                SELECT id, parent_suite_id, 1 AS depth
                FROM test_suites
                WHERE id = NEW.parent_suite_id

                UNION ALL

                SELECT s.id, s.parent_suite_id, a.depth + 1
                FROM test_suites s
                INNER JOIN ancestor_tree a ON s.id = a.parent_suite_id
                WHERE a.depth <= 100
            )
            SELECT
                bool_or(id = NEW.id),
                bool_or(depth > 100)
            INTO cycle_detected, max_depth_exceeded
            FROM ancestor_tree;

            IF max_depth_exceeded THEN
                RAISE EXCEPTION 'Test suite hierarchy depth exceeded 100 levels' USING ERRCODE = 'check_violation';
            END IF;

            IF cycle_detected THEN
                RAISE EXCEPTION 'Hierarchy cycle detected: Test suite % cannot be an ancestor of itself', NEW.id
                    USING ERRCODE = 'check_violation';
            END IF;
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_ts_cycle_guard
    BEFORE INSERT OR UPDATE OF parent_suite_id ON test_suites
    FOR EACH ROW EXECUTE FUNCTION trg_prevent_test_suite_cycle();
    """)

    # =========================================================================
    # 9. Seed Baseline Global Data
    # =========================================================================
    # 9.1 Subscription Plans (5)
    op.execute("""
        INSERT INTO plans (name, code, description, price_per_employee, base_price_monthly, base_price_yearly, max_employees, max_admins, trial_days, display_order, is_popular, is_custom, is_active, modules)
        VALUES
        ('Free', 'free', 'Free starter plan for small teams', 0, 0, 0, 5, 1, 0, 1, false, false, true, '["people", "issues"]'::jsonb),
        ('Starter', 'starter', 'Great for growing agile teams', 50, 99, 999, 20, 2, 3, 2, true, false, true, '["people", "issues", "test_management"]'::jsonb),
        ('Business', 'business', 'Comprehensive suite for scaling organizations', 99, 999, 9999, 100, 3, 0, 3, false, false, true, '["people", "issues", "test_management", "time_tracking"]'::jsonb),
        ('Enterprise', 'enterprise', 'Full suite with custom SLAs and advanced security', 149, 4999, 49999, 1000, 10, 0, 4, false, true, true, '["people", "issues", "test_management", "time_tracking", "workflows"]'::jsonb),
        ('Growth', 'growth', 'Optimized for high velocity tech companies', 75, 299, 2999, 250, 5, 7, 5, false, false, true, '["people", "issues", "test_management"]'::jsonb);
    """)

    # 9.2 Project Master Data
    op.execute("""
        INSERT INTO project_methodologies (name, is_active) VALUES
        ('Agile (epics/sprints)', true),
        ('Waterfall (phases/milestones)', true);

        INSERT INTO project_statuses (name, is_active) VALUES
        ('Not started', true),
        ('In progress', true),
        ('On hold', true),
        ('Completed', true),
        ('Cancelled', true);

        INSERT INTO project_priorities (name, is_active) VALUES
        ('Low', true),
        ('Medium', true),
        ('High', true),
        ('Critical', true);

        INSERT INTO project_types (name, is_active) VALUES
        ('Internal', true),
        ('Client Project', true),
        ('Maintenance', true),
        ('R&D', true);
    """)

    # 9.3 Master Data Options (20 global rows)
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
    op.bulk_insert(mdo_table, [
        # ISSUE_TYPE (4)
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "TASK", "display_name": "Task", "color_hex": "#3B82F6", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "BUG", "display_name": "Bug", "color_hex": "#EF4444", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "STORY", "display_name": "User Story", "color_hex": "#10B981", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "ISSUE_TYPE", "code": "EPIC", "display_name": "Epic", "color_hex": "#8B5CF6", "sort_order": 40, "is_system": True, "is_active": True},
        # PRIORITY (4)
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "LOW", "display_name": "Low", "color_hex": "#10B981", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "MEDIUM", "display_name": "Medium", "color_hex": "#F59E0B", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "HIGH", "display_name": "High", "color_hex": "#EF4444", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "PRIORITY", "code": "CRITICAL", "display_name": "Critical", "color_hex": "#7F1D1D", "sort_order": 40, "is_system": True, "is_active": True},
        # SEVERITY (5)
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "LOW", "display_name": "Low", "color_hex": "#10B981", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "MEDIUM", "display_name": "Medium", "color_hex": "#F59E0B", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "HIGH", "display_name": "High", "color_hex": "#EF4444", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "CRITICAL", "display_name": "Critical", "color_hex": "#DC2626", "sort_order": 40, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "SEVERITY", "code": "BLOCKER", "display_name": "Blocker", "color_hex": "#7F1D1D", "sort_order": 50, "is_system": True, "is_active": True},
        # TEST_STATUS (5)
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "PASSED", "display_name": "Passed", "color_hex": "#10B981", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "FAILED", "display_name": "Failed", "color_hex": "#EF4444", "sort_order": 20, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "BLOCKED", "display_name": "Blocked", "color_hex": "#F59E0B", "sort_order": 30, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "SKIPPED", "display_name": "Skipped", "color_hex": "#6B7280", "sort_order": 40, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "TEST_STATUS", "code": "UNTESTED", "display_name": "Untested", "color_hex": "#9CA3AF", "sort_order": 50, "is_system": True, "is_active": True},
        # EXECUTION_TYPE (2)
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "EXECUTION_TYPE", "code": "MANUAL", "display_name": "Manual", "color_hex": "#3B82F6", "sort_order": 10, "is_system": True, "is_active": True},
        {"id": uuid.uuid4(), "tenant_id": None, "project_id": None, "category": "EXECUTION_TYPE", "code": "AUTOMATED", "display_name": "Automated", "color_hex": "#8B5CF6", "sort_order": 20, "is_system": True, "is_active": True},
    ])

    # 9.4 Default Global Workflows (4): ISSUE, BUG, TEST_CASE, TEST_RUN
    # Inserted with is_active=FALSE first, states/transitions inserted, then activated to satisfy trg_wf_activation_guard
    issue_wf_id = uuid.uuid4()
    todo_id, in_prog_id, review_id, done_id, closed_id = (uuid.uuid4() for _ in range(5))
    op.execute(f"""
        INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
        VALUES ('{issue_wf_id}', NULL, NULL, 'Standard Issue Workflow', 'ISSUE', 'Default system lifecycle for general issues and tasks', TRUE, FALSE);

        INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
        ('{todo_id}', '{issue_wf_id}', 'To Do', 'OPEN', '#6B7280', TRUE, FALSE, 1),
        ('{in_prog_id}', '{issue_wf_id}', 'In Progress', 'IN_PROGRESS', '#3B82F6', FALSE, FALSE, 2),
        ('{review_id}', '{issue_wf_id}', 'Under Review', 'UNDER_REVIEW', '#F59E0B', FALSE, FALSE, 3),
        ('{done_id}', '{issue_wf_id}', 'Completed', 'RESOLVED', '#10B981', FALSE, FALSE, 4),
        ('{closed_id}', '{issue_wf_id}', 'Closed', 'CLOSED', '#374151', FALSE, TRUE, 5);

        INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name) VALUES
        (gen_random_uuid(), '{issue_wf_id}', '{todo_id}', '{in_prog_id}', 'Start Progress'),
        (gen_random_uuid(), '{issue_wf_id}', '{in_prog_id}', '{review_id}', 'Submit for Review'),
        (gen_random_uuid(), '{issue_wf_id}', '{review_id}', '{done_id}', 'Complete Task'),
        (gen_random_uuid(), '{issue_wf_id}', '{review_id}', '{in_prog_id}', 'Request Changes'),
        (gen_random_uuid(), '{issue_wf_id}', '{done_id}', '{closed_id}', 'Close Issue'),
        (gen_random_uuid(), '{issue_wf_id}', '{closed_id}', '{todo_id}', 'Reopen Issue');

        UPDATE workflows SET is_active = TRUE WHERE id = '{issue_wf_id}';
    """)

    bug_wf_id = uuid.uuid4()
    b_new_id, b_triage_id, b_dev_id, b_qa_id, b_ver_id, b_closed_id = (uuid.uuid4() for _ in range(6))
    op.execute(f"""
        INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
        VALUES ('{bug_wf_id}', NULL, NULL, 'Standard Bug Workflow', 'BUG', 'Default system lifecycle for defect and bug tracking', TRUE, FALSE);

        INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
        ('{b_new_id}', '{bug_wf_id}', 'New', 'OPEN', '#EF4444', TRUE, FALSE, 1),
        ('{b_triage_id}', '{bug_wf_id}', 'Triaged', 'OPEN', '#F97316', FALSE, FALSE, 2),
        ('{b_dev_id}', '{bug_wf_id}', 'In Development', 'IN_PROGRESS', '#3B82F6', FALSE, FALSE, 3),
        ('{b_qa_id}', '{bug_wf_id}', 'Ready for QA', 'UNDER_REVIEW', '#8B5CF6', FALSE, FALSE, 4),
        ('{b_ver_id}', '{bug_wf_id}', 'Verified', 'RESOLVED', '#10B981', FALSE, FALSE, 5),
        ('{b_closed_id}', '{bug_wf_id}', 'Closed', 'CLOSED', '#374151', FALSE, TRUE, 6);

        INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name) VALUES
        (gen_random_uuid(), '{bug_wf_id}', '{b_new_id}', '{b_triage_id}', 'Triage Bug'),
        (gen_random_uuid(), '{bug_wf_id}', '{b_triage_id}', '{b_dev_id}', 'Start Fixing'),
        (gen_random_uuid(), '{bug_wf_id}', '{b_dev_id}', '{b_qa_id}', 'Submit to QA'),
        (gen_random_uuid(), '{bug_wf_id}', '{b_qa_id}', '{b_ver_id}', 'QA Verified'),
        (gen_random_uuid(), '{bug_wf_id}', '{b_qa_id}', '{b_dev_id}', 'QA Failed'),
        (gen_random_uuid(), '{bug_wf_id}', '{b_ver_id}', '{b_closed_id}', 'Close Bug'),
        (gen_random_uuid(), '{bug_wf_id}', '{b_closed_id}', '{b_triage_id}', 'Reopen Bug');

        UPDATE workflows SET is_active = TRUE WHERE id = '{bug_wf_id}';
    """)

    tc_wf_id = uuid.uuid4()
    s_draft, s_review, s_approved, s_deprecated = (uuid.uuid4() for _ in range(4))
    op.execute(f"""
        INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
        VALUES ('{tc_wf_id}', NULL, NULL, 'Standard Test Case Workflow', 'TEST_CASE', 'Default global workflow for test cases', TRUE, FALSE);

        INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
        ('{s_draft}', '{tc_wf_id}', 'Draft', 'OPEN', '#6B7280', TRUE, FALSE, 1),
        ('{s_review}', '{tc_wf_id}', 'In Review', 'UNDER_REVIEW', '#F59E0B', FALSE, FALSE, 2),
        ('{s_approved}', '{tc_wf_id}', 'Approved', 'RESOLVED', '#10B981', FALSE, FALSE, 3),
        ('{s_deprecated}', '{tc_wf_id}', 'Deprecated', 'CLOSED', '#EF4444', FALSE, TRUE, 4);

        INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name) VALUES
        (gen_random_uuid(), '{tc_wf_id}', '{s_draft}', '{s_review}', 'Submit for Review'),
        (gen_random_uuid(), '{tc_wf_id}', '{s_review}', '{s_approved}', 'Approve'),
        (gen_random_uuid(), '{tc_wf_id}', '{s_review}', '{s_draft}', 'Request Changes'),
        (gen_random_uuid(), '{tc_wf_id}', '{s_approved}', '{s_deprecated}', 'Deprecate'),
        (gen_random_uuid(), '{tc_wf_id}', '{s_deprecated}', '{s_draft}', 'Reactivate');

        UPDATE workflows SET is_active = TRUE WHERE id = '{tc_wf_id}';
    """)

    tr_wf_id = uuid.uuid4()
    tr_planned, tr_active, tr_paused, tr_completed, tr_aborted = (uuid.uuid4() for _ in range(5))
    op.execute(f"""
        INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
        VALUES ('{tr_wf_id}', NULL, NULL, 'Standard Test Run Workflow', 'TEST_RUN', 'Global default workflow for test runs: Planned -> In Progress -> Completed', TRUE, FALSE);

        INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
        ('{tr_planned}', '{tr_wf_id}', 'Planned', 'OPEN', '#6B7280', TRUE, FALSE, 1),
        ('{tr_active}', '{tr_wf_id}', 'In Progress', 'IN_PROGRESS', '#3B82F6', FALSE, FALSE, 2),
        ('{tr_paused}', '{tr_wf_id}', 'Paused', 'IN_PROGRESS', '#F59E0B', FALSE, FALSE, 3),
        ('{tr_completed}', '{tr_wf_id}', 'Completed', 'RESOLVED', '#10B981', FALSE, TRUE, 4),
        ('{tr_aborted}', '{tr_wf_id}', 'Aborted', 'CLOSED', '#EF4444', FALSE, TRUE, 5);

        INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name) VALUES
        (gen_random_uuid(), '{tr_wf_id}', '{tr_planned}', '{tr_active}', 'Start Run'),
        (gen_random_uuid(), '{tr_wf_id}', '{tr_active}', '{tr_paused}', 'Pause Run'),
        (gen_random_uuid(), '{tr_wf_id}', '{tr_paused}', '{tr_active}', 'Resume Run'),
        (gen_random_uuid(), '{tr_wf_id}', '{tr_active}', '{tr_completed}', 'Complete Run'),
        (gen_random_uuid(), '{tr_wf_id}', '{tr_paused}', '{tr_completed}', 'Complete Run'),
        (gen_random_uuid(), '{tr_wf_id}', '{tr_planned}', '{tr_aborted}', 'Abort Run'),
        (gen_random_uuid(), '{tr_wf_id}', '{tr_active}', '{tr_aborted}', 'Abort Run');

        UPDATE workflows SET is_active = TRUE WHERE id = '{tr_wf_id}';
    """)

    # 9.5 Global platform_admin role + default Super Admin user (parameterized for Argon2 '$' safety)
    from core.security import hash_password

    platform_role_id = uuid.uuid4()
    conn.execute(
        sa.text("""
            INSERT INTO roles (id, role_name, description, permissions, tenant_id, is_active, created_at, updated_at)
            VALUES (:id, :role_name, :description, CAST(:permissions AS jsonb), NULL, TRUE, now(), now())
        """),
        {
            "id": str(platform_role_id),
            "role_name": "platform_admin",
            "description": "Global platform administrator",
            "permissions": '{"manage_all": true}',
        },
    )

    conn.execute(
        sa.text("""
            INSERT INTO users (
                id, first_name, last_name, email, password_hash,
                tenant_id, role_id, is_active, is_platform_admin,
                is_email_verified, must_change_password, created_at, updated_at
            )
            VALUES (
                :id, :first_name, :last_name, :email, :password_hash,
                NULL, :role_id, TRUE, TRUE,
                TRUE, FALSE, now(), now()
            )
        """),
        {
            "id": str(uuid.uuid4()),
            "first_name": "Platform",
            "last_name": "Admin",
            "email": "admin@inaivia.com",
            "password_hash": hash_password("admin@123"),
            "role_id": str(platform_role_id),
        },
    )


def downgrade() -> None:
    # 1. Drop triggers
    op.execute("DROP TRIGGER IF EXISTS trg_nr_role_guard ON notification_rules;")
    op.execute("DROP TRIGGER IF EXISTS trg_ter_mdo_guard ON test_execution_results;")
    op.execute("DROP TRIGGER IF EXISTS trg_tr_wf_scope ON test_runs;")
    op.execute("DROP TRIGGER IF EXISTS trg_ts_cycle_guard ON test_suites;")
    op.execute("DROP TRIGGER IF EXISTS trg_tc_user_guard ON test_cases;")
    op.execute("DROP TRIGGER IF EXISTS trg_tc_mdo_guard ON test_cases;")
    op.execute("DROP TRIGGER IF EXISTS trg_tc_wf_scope ON test_cases;")
    op.execute("DROP TRIGGER IF EXISTS trg_issue_cycle_guard ON issues;")
    op.execute("DROP TRIGGER IF EXISTS trg_issues_user_guard ON issues;")
    op.execute("DROP TRIGGER IF EXISTS trg_issues_mdo_guard ON issues;")
    op.execute("DROP TRIGGER IF EXISTS trg_issues_wf_scope ON issues;")
    op.execute("DROP TRIGGER IF EXISTS trg_wf_state_initial_guard ON workflow_states;")
    op.execute("DROP TRIGGER IF EXISTS trg_wf_activation_guard ON workflows;")

    # 2. Drop PL/pgSQL guard functions
    op.execute("DROP FUNCTION IF EXISTS trg_prevent_test_suite_cycle();")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_tc_user();")
    op.execute("DROP FUNCTION IF EXISTS trg_prevent_hierarchy_cycle();")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_user_role_tenant();")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_master_data_scope();")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_workflow_scope();")
    op.execute("DROP FUNCTION IF EXISTS fn_wf_state_initial_guard();")
    op.execute("DROP FUNCTION IF EXISTS fn_wf_activation_guard();")

    # 3. Drop all 38 tables in reverse dependency order
    tables_reverse = [
        'audit_logs',
        'time_logs',
        'timesheets',
        'notification_rules',
        'attachments',
        'test_execution_results',
        'test_runs',
        'test_steps',
        'test_cases',
        'test_suites',
        'issue_teams',
        'issue_assignees',
        'issue_history',
        'issue_comments',
        'workflow_approvals',
        'issues',
        'approval_configs',
        'workflow_transitions',
        'workflow_states',
        'workflows',
        'field_definitions',
        'master_data_options',
        'project_teams',
        'team_members',
        'teams',
        'project_modules',
        'milestones',
        'sprints',
        'project_members',
        'projects',
        'project_priorities',
        'project_statuses',
        'project_methodologies',
        'project_types',
        'users',
        'roles',
        'tenants',
        'plans',
    ]
    for tbl in tables_reverse:
        op.execute(f"DROP TABLE IF EXISTS {tbl} CASCADE;")
