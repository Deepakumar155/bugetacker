"""create project module master data and tables

Revision ID: g7b8c9d0e1f2
Revises: f6a7b8c9d0e1
Create Date: 2026-11-22

Project Module Database Design:
- Master data tables: project_types, project_methodologies, project_statuses, project_priorities
- Update projects table with project_code, project_name, FKs to master data, dates, owner, budget, billing
- Update project_members table with project_role, assigned_date, is_active, created_at
- Create sprints, milestones, project_modules tables
- Add foreign keys from issues to sprints, milestones, and project_modules
- Seed global defaults for methodologies, statuses, priorities, types
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

# revision identifiers
revision = 'g7b8c9d0e1f2'
down_revision = 'f6a7b8c9d0e1'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. Master Data: project_types
    op.create_table(
        'project_types',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('is_active', sa.Boolean, nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 2. Master Data: project_methodologies
    op.create_table(
        'project_methodologies',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('is_active', sa.Boolean, nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 3. Master Data: project_statuses
    op.create_table(
        'project_statuses',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('is_active', sa.Boolean, nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 4. Master Data: project_priorities
    op.create_table(
        'project_priorities',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=True),
        sa.Column('name', sa.String(100), nullable=False),
        sa.Column('is_active', sa.Boolean, nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 5. Alter projects table to include all new required columns
    op.add_column('projects', sa.Column('project_code', sa.String(50), nullable=True))
    op.add_column('projects', sa.Column('project_name', sa.String(200), nullable=True))
    op.add_column('projects', sa.Column('project_type_id', UUID(as_uuid=True), sa.ForeignKey('project_types.id', ondelete='RESTRICT'), nullable=True))
    op.add_column('projects', sa.Column('methodology_id', UUID(as_uuid=True), sa.ForeignKey('project_methodologies.id', ondelete='RESTRICT'), nullable=True))
    op.add_column('projects', sa.Column('status_id', UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=True))
    op.add_column('projects', sa.Column('priority_id', UUID(as_uuid=True), sa.ForeignKey('project_priorities.id', ondelete='RESTRICT'), nullable=True))
    op.add_column('projects', sa.Column('project_owner_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True))
    op.add_column('projects', sa.Column('start_date', sa.Date, nullable=True))
    op.add_column('projects', sa.Column('end_date', sa.Date, nullable=True))
    op.add_column('projects', sa.Column('budget', sa.Numeric(15, 2), nullable=True))
    op.add_column('projects', sa.Column('billing_type', sa.String(50), nullable=True))
    op.add_column('projects', sa.Column('health_status', sa.String(50), nullable=True))

    # Backfill project_code and project_name from slug and name
    op.execute("UPDATE projects SET project_code = slug WHERE project_code IS NULL;")
    op.execute("UPDATE projects SET project_name = name WHERE project_name IS NULL;")
    op.execute("UPDATE projects SET project_owner_id = created_by WHERE project_owner_id IS NULL AND created_by IS NOT NULL;")

    # 6. Alter project_members table
    op.add_column('project_members', sa.Column('project_role', sa.String(100), nullable=True))
    op.add_column('project_members', sa.Column('assigned_date', sa.DateTime(timezone=True), nullable=True, server_default=sa.text('clock_timestamp()')))
    op.add_column('project_members', sa.Column('is_active', sa.Boolean, nullable=True, server_default=sa.text('true')))
    op.add_column('project_members', sa.Column('created_at', sa.DateTime(timezone=True), nullable=True, server_default=sa.text('clock_timestamp()')))

    # 7. Create sprints table
    op.create_table(
        'sprints',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('project_id', UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('sprint_name', sa.String(200), nullable=False),
        sa.Column('goal', sa.Text, nullable=True),
        sa.Column('start_date', sa.Date, nullable=False),
        sa.Column('end_date', sa.Date, nullable=False),
        sa.Column('status_id', UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 8. Create milestones table
    op.create_table(
        'milestones',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('project_id', UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('milestone_name', sa.String(200), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('planned_start_date', sa.Date, nullable=False),
        sa.Column('planned_end_date', sa.Date, nullable=False),
        sa.Column('actual_completion_date', sa.Date, nullable=True),
        sa.Column('status_id', UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 9. Create project_modules table
    op.create_table(
        'project_modules',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('project_id', UUID(as_uuid=True), sa.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False),
        sa.Column('module_code', sa.String(50), nullable=True),
        sa.Column('module_name', sa.String(200), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('status_id', UUID(as_uuid=True), sa.ForeignKey('project_statuses.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('module_lead_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('start_date', sa.Date, nullable=True),
        sa.Column('end_date', sa.Date, nullable=True),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # 10. Foreign keys on issues (connecting sprints, milestones, project_modules)
    op.create_foreign_key('fk_issues_sprint_id', 'issues', 'sprints', ['sprint_id'], ['id'], ondelete='SET NULL')
    op.create_foreign_key('fk_issues_milestone_id', 'issues', 'milestones', ['milestone_id'], ['id'], ondelete='SET NULL')
    op.create_foreign_key('fk_issues_project_module_id', 'issues', 'project_modules', ['project_module_id'], ['id'], ondelete='SET NULL')

    # 11. Seed default master data
    op.execute("""
        INSERT INTO project_methodologies (name, is_active) VALUES
        ('Agile (epics/sprints)', true),
        ('Waterfall (phases/milestones)', true);
    """)

    op.execute("""
        INSERT INTO project_statuses (name, is_active) VALUES
        ('Not started', true),
        ('In progress', true),
        ('On hold', true),
        ('Completed', true),
        ('Cancelled', true);
    """)

    op.execute("""
        INSERT INTO project_priorities (name, is_active) VALUES
        ('Low', true),
        ('Medium', true),
        ('High', true),
        ('Critical', true);
    """)

    op.execute("""
        INSERT INTO project_types (name, is_active) VALUES
        ('Internal', true),
        ('Client Project', true),
        ('Maintenance', true),
        ('R&D', true);
    """)


def downgrade() -> None:
    op.drop_constraint('fk_issues_project_module_id', 'issues', type_='foreignkey')
    op.drop_constraint('fk_issues_milestone_id', 'issues', type_='foreignkey')
    op.drop_constraint('fk_issues_sprint_id', 'issues', type_='foreignkey')

    op.drop_table('project_modules')
    op.drop_table('milestones')
    op.drop_table('sprints')

    op.drop_column('project_members', 'created_at')
    op.drop_column('project_members', 'is_active')
    op.drop_column('project_members', 'assigned_date')
    op.drop_column('project_members', 'project_role')

    op.drop_column('projects', 'health_status')
    op.drop_column('projects', 'billing_type')
    op.drop_column('projects', 'budget')
    op.drop_column('projects', 'end_date')
    op.drop_column('projects', 'start_date')
    op.drop_column('projects', 'project_owner_id')
    op.drop_column('projects', 'priority_id')
    op.drop_column('projects', 'status_id')
    op.drop_column('projects', 'methodology_id')
    op.drop_column('projects', 'project_type_id')
    op.drop_column('projects', 'project_name')
    op.drop_column('projects', 'project_code')

    op.drop_table('project_priorities')
    op.drop_table('project_statuses')
    op.drop_table('project_methodologies')
    op.drop_table('project_types')
