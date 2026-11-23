"""create test_runs and test_execution_results

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-11-21

Phase 6: Test Execution & Run Management
- Creates test_runs (table 14 of 16)
- Creates test_execution_results (table 15 of 16)
- Seeds global 'Standard Test Run Workflow' (TEST_RUN entity_type)
- Adds trg_tr_wf_scope and trg_ter_mdo_guard triggers
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
import uuid as uuid_mod

# revision identifiers
revision = 'e5f6a7b8c9d0'
down_revision = 'd4e5f6a7b8c9'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ============================================================
    # 1. Create test_runs
    # ============================================================
    op.create_table(
        'test_runs',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', UUID(as_uuid=True), nullable=False),
        sa.Column('sprint_id', UUID(as_uuid=True), nullable=True),
        sa.Column('milestone_id', UUID(as_uuid=True), nullable=True),
        sa.Column('run_key', sa.String(30), nullable=False),
        sa.Column('run_number', sa.Integer, nullable=False),
        sa.Column('name', sa.String(150), nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('environment', sa.String(50), nullable=False, server_default='Staging'),
        sa.Column('workflow_id', UUID(as_uuid=True), sa.ForeignKey('workflows.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('current_state_id', UUID(as_uuid=True), nullable=False),
        sa.Column('assigned_to_user_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('planned_start_date', sa.Date, nullable=True),
        sa.Column('planned_end_date', sa.Date, nullable=True),
        sa.Column('actual_start_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('actual_end_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('is_deleted', sa.Boolean, nullable=False, server_default='false'),
        sa.Column('created_by_user_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # Composite FK: (current_state_id, workflow_id) -> workflow_states(id, workflow_id)
    op.execute("""
        ALTER TABLE test_runs
        ADD CONSTRAINT fk_tr_state_workflow
        FOREIGN KEY (current_state_id, workflow_id)
        REFERENCES workflow_states(id, workflow_id)
        ON DELETE RESTRICT;
    """)

    # Composite unique constraints for FK referencing from other tables
    op.execute("ALTER TABLE test_runs ADD CONSTRAINT uq_tr_id_project_tenant UNIQUE (id, project_id, tenant_id);")
    op.execute("ALTER TABLE test_runs ADD CONSTRAINT uq_tr_id_tenant UNIQUE (id, tenant_id);")
    op.execute("ALTER TABLE test_runs ADD CONSTRAINT uq_tr_number UNIQUE (tenant_id, project_id, run_number);")
    op.execute("ALTER TABLE test_runs ADD CONSTRAINT uq_tr_key UNIQUE (tenant_id, run_key);")

    op.create_index('idx_tr_status', 'test_runs', ['tenant_id', 'project_id', 'current_state_id'])
    op.create_index('idx_tr_project', 'test_runs', ['tenant_id', 'project_id', 'is_deleted'])

    # ============================================================
    # 2. Create test_execution_results
    # ============================================================
    op.create_table(
        'test_execution_results',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', UUID(as_uuid=True), nullable=False),
        sa.Column('test_run_id', UUID(as_uuid=True), nullable=False),
        sa.Column('test_case_id', UUID(as_uuid=True), nullable=False),
        sa.Column('attempt_number', sa.Integer, nullable=False, server_default='1'),
        sa.Column('execution_status_id', UUID(as_uuid=True), sa.ForeignKey('master_data_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('executed_by_user_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('executed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('actual_duration_sec', sa.Integer, nullable=True),
        sa.Column('notes', sa.Text, nullable=True),
        sa.Column('defect_issue_id', UUID(as_uuid=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # Composite FK: (test_run_id, project_id, tenant_id) -> test_runs(id, project_id, tenant_id)
    op.execute("""
        ALTER TABLE test_execution_results
        ADD CONSTRAINT fk_ter_run
        FOREIGN KEY (test_run_id, project_id, tenant_id)
        REFERENCES test_runs(id, project_id, tenant_id)
        ON DELETE RESTRICT;
    """)

    # Composite FK: (test_case_id, project_id, tenant_id) -> test_cases(id, project_id, tenant_id)
    op.execute("""
        ALTER TABLE test_execution_results
        ADD CONSTRAINT fk_ter_case
        FOREIGN KEY (test_case_id, project_id, tenant_id)
        REFERENCES test_cases(id, project_id, tenant_id)
        ON DELETE RESTRICT;
    """)

    # Column-list SET NULL: only nulls defect_issue_id when issue is deleted (PostgreSQL 15+)
    op.execute("""
        ALTER TABLE test_execution_results
        ADD CONSTRAINT fk_ter_defect_issue
        FOREIGN KEY (defect_issue_id, project_id, tenant_id)
        REFERENCES issues(id, project_id, tenant_id)
        ON DELETE SET NULL (defect_issue_id);
    """)

    op.execute("ALTER TABLE test_execution_results ADD CONSTRAINT uq_ter_id_tenant UNIQUE (id, tenant_id);")
    op.execute("ALTER TABLE test_execution_results ADD CONSTRAINT chk_ter_attempt_positive CHECK (attempt_number > 0);")
    op.execute("ALTER TABLE test_execution_results ADD CONSTRAINT uq_ter_attempt UNIQUE (test_run_id, test_case_id, attempt_number);")

    op.create_index('idx_ter_lookup', 'test_execution_results', ['tenant_id', 'test_run_id', 'execution_status_id'])
    op.create_index('idx_ter_defect', 'test_execution_results', ['defect_issue_id', 'project_id', 'tenant_id'])
    op.create_index('idx_ter_case', 'test_execution_results', ['tenant_id', 'test_case_id'])

    # ============================================================
    # 3. Add trg_tr_wf_scope trigger for test_runs
    # ============================================================
    op.execute("""
        DROP TRIGGER IF EXISTS trg_tr_wf_scope ON test_runs;
        CREATE TRIGGER trg_tr_wf_scope
        BEFORE INSERT OR UPDATE OF workflow_id, tenant_id, project_id ON test_runs
        FOR EACH ROW EXECUTE FUNCTION trg_verify_workflow_scope();
    """)

    # ============================================================
    # 4. Add trg_ter_mdo_guard trigger for test_execution_results
    # ============================================================
    op.execute("""
        DROP TRIGGER IF EXISTS trg_ter_mdo_guard ON test_execution_results;
        CREATE TRIGGER trg_ter_mdo_guard
        BEFORE INSERT OR UPDATE OF execution_status_id, tenant_id, project_id ON test_execution_results
        FOR EACH ROW EXECUTE FUNCTION trg_verify_master_data_scope();
    """)

    # ============================================================
    # 5. Seed global Standard Test Run Workflow
    # ============================================================
    workflow_id = str(uuid_mod.uuid4())
    state_planned_id = str(uuid_mod.uuid4())
    state_active_id = str(uuid_mod.uuid4())
    state_paused_id = str(uuid_mod.uuid4())
    state_completed_id = str(uuid_mod.uuid4())
    state_aborted_id = str(uuid_mod.uuid4())

    op.execute(f"""
        INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_active, is_default)
        VALUES (
            '{workflow_id}', NULL, NULL,
            'Standard Test Run Workflow', 'TEST_RUN',
            'Global default workflow for test runs: Planned -> In Progress -> Completed',
            TRUE, TRUE
        );
    """)

    op.execute(f"""
        INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order)
        VALUES
            ('{state_planned_id}',   '{workflow_id}', 'Planned',    'OPEN',       '#6B7280', TRUE,  FALSE, 1),
            ('{state_active_id}',    '{workflow_id}', 'In Progress','IN_PROGRESS','#3B82F6', FALSE, FALSE, 2),
            ('{state_paused_id}',    '{workflow_id}', 'Paused',     'IN_PROGRESS','#F59E0B', FALSE, FALSE, 3),
            ('{state_completed_id}', '{workflow_id}', 'Completed',  'RESOLVED',   '#10B981', FALSE, TRUE,  4),
            ('{state_aborted_id}',   '{workflow_id}', 'Aborted',    'CLOSED',     '#EF4444', FALSE, TRUE,  5);
    """)

    op.execute(f"""
        INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name, allowed_roles, required_fields, requires_approval, approval_rules)
        VALUES
            (gen_random_uuid(), '{workflow_id}', '{state_planned_id}',   '{state_active_id}',    'Start Run',     '[]', '[]', FALSE, '{{}}'),
            (gen_random_uuid(), '{workflow_id}', '{state_active_id}',    '{state_paused_id}',    'Pause Run',     '[]', '[]', FALSE, '{{}}'),
            (gen_random_uuid(), '{workflow_id}', '{state_paused_id}',    '{state_active_id}',    'Resume Run',    '[]', '[]', FALSE, '{{}}'),
            (gen_random_uuid(), '{workflow_id}', '{state_active_id}',    '{state_completed_id}', 'Complete Run',  '[]', '[]', FALSE, '{{}}'),
            (gen_random_uuid(), '{workflow_id}', '{state_paused_id}',    '{state_completed_id}', 'Complete Run',  '[]', '[]', FALSE, '{{}}'),
            (gen_random_uuid(), '{workflow_id}', '{state_planned_id}',   '{state_aborted_id}',   'Abort Run',     '[]', '[]', FALSE, '{{}}'),
            (gen_random_uuid(), '{workflow_id}', '{state_active_id}',    '{state_aborted_id}',   'Abort Run',     '[]', '[]', FALSE, '{{}}');
    """)


def downgrade() -> None:
    # Remove triggers
    op.execute("DROP TRIGGER IF EXISTS trg_ter_mdo_guard ON test_execution_results;")
    op.execute("DROP TRIGGER IF EXISTS trg_tr_wf_scope ON test_runs;")

    # Remove seeded workflow (cascade removes states + transitions)
    op.execute("""
        DELETE FROM workflows
        WHERE name = 'Standard Test Run Workflow'
          AND entity_type = 'TEST_RUN'
          AND tenant_id IS NULL;
    """)

    # Drop tables (order matters: children first)
    op.drop_table('test_execution_results')
    op.drop_table('test_runs')
