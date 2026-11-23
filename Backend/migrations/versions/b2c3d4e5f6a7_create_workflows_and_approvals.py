"""create workflows workflow_states workflow_transitions and workflow_approvals tables

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-11-21 21:00:00.000000

"""
from typing import Sequence, Union
import uuid
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, Sequence[str], None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 0. Clean up legacy empty tables and constraints
    op.execute("ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_status_id_fkey;")
    op.execute("ALTER TABLE test_cases DROP CONSTRAINT IF EXISTS test_cases_status_id_fkey;")
    op.execute("DROP TABLE IF EXISTS workflow_approvals CASCADE;")
    op.execute("DROP TABLE IF EXISTS workflow_transitions CASCADE;")
    op.execute("DROP TABLE IF EXISTS workflow_states CASCADE;")
    op.execute("DROP TABLE IF EXISTS workflows CASCADE;")

    # 1. Create workflows table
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

    # 2. Create workflow_states table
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

    # 3. Create workflow_transitions table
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

    # 4. Create workflow_approvals table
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
        sa.CheckConstraint('num_nonnulls(issue_id, test_run_id) = 1', name='chk_wa_exclusive_target'),
        sa.CheckConstraint('num_nonnulls(approver_role_id, approver_user_id) = 1', name='chk_wa_approver_target'),
        sa.CheckConstraint('approver_user_id IS NULL OR approver_user_id != submitter_id', name='chk_wa_no_self_approval'),
        sa.CheckConstraint("approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'SUPERSEDED')", name='chk_wa_status_domain'),
        sa.CheckConstraint(
            """
            (approval_status IN ('APPROVED', 'REJECTED') AND decided_by_user_id IS NOT NULL AND decision_at IS NOT NULL) OR
            (approval_status IN ('PENDING', 'CANCELLED', 'SUPERSEDED') AND decided_by_user_id IS NULL AND decision_at IS NULL)
            """,
            name='chk_wa_decision_audit'
        ),
    )
    op.execute(
        "ALTER TABLE workflow_approvals ADD CONSTRAINT uq_wa_batch_step_assignment UNIQUE NULLS NOT DISTINCT (approval_batch_id, step_order, approver_role_id, approver_user_id);"
    )
    op.create_index('idx_wa_batch_lookup', 'workflow_approvals', ['tenant_id', 'approval_batch_id', 'step_order', 'approval_status'])
    op.create_index('idx_wa_entity_lookup', 'workflow_approvals', ['tenant_id', 'issue_id', 'test_run_id', 'approval_status'])

    # 5. Create Activation Guard Triggers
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

    DROP TRIGGER IF EXISTS trg_wf_activation_guard ON workflows;
    CREATE TRIGGER trg_wf_activation_guard
    BEFORE UPDATE OF is_active ON workflows
    FOR EACH ROW EXECUTE FUNCTION fn_wf_activation_guard();
    """)

    op.execute("""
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

    DROP TRIGGER IF EXISTS trg_wf_state_initial_guard ON workflow_states;
    CREATE TRIGGER trg_wf_state_initial_guard
    AFTER INSERT OR UPDATE OR DELETE ON workflow_states
    FOR EACH ROW EXECUTE FUNCTION fn_wf_state_initial_guard();
    """)

    # 6. Seed Baseline Global Workflows for ISSUE and BUG
    # Standard Issue Workflow
    issue_wf_id = uuid.uuid4()
    todo_id = uuid.uuid4()
    in_prog_id = uuid.uuid4()
    review_id = uuid.uuid4()
    done_id = uuid.uuid4()
    closed_id = uuid.uuid4()

    op.execute(f"""
    INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
    VALUES ('{issue_wf_id}', NULL, NULL, 'Standard Issue Workflow', 'ISSUE', 'Default system lifecycle for general issues and tasks', TRUE, FALSE);
    """)

    op.execute(f"""
    INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
    ('{todo_id}', '{issue_wf_id}', 'To Do', 'OPEN', '#6B7280', TRUE, FALSE, 1),
    ('{in_prog_id}', '{issue_wf_id}', 'In Progress', 'IN_PROGRESS', '#3B82F6', FALSE, FALSE, 2),
    ('{review_id}', '{issue_wf_id}', 'Under Review', 'UNDER_REVIEW', '#F59E0B', FALSE, FALSE, 3),
    ('{done_id}', '{issue_wf_id}', 'Completed', 'RESOLVED', '#10B981', FALSE, FALSE, 4),
    ('{closed_id}', '{issue_wf_id}', 'Closed', 'CLOSED', '#374151', FALSE, TRUE, 5);
    """)

    op.execute(f"""
    INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name) VALUES
    ('{uuid.uuid4()}', '{issue_wf_id}', '{todo_id}', '{in_prog_id}', 'Start Progress'),
    ('{uuid.uuid4()}', '{issue_wf_id}', '{in_prog_id}', '{review_id}', 'Submit for Review'),
    ('{uuid.uuid4()}', '{issue_wf_id}', '{review_id}', '{done_id}', 'Complete Task'),
    ('{uuid.uuid4()}', '{issue_wf_id}', '{review_id}', '{in_prog_id}', 'Request Changes'),
    ('{uuid.uuid4()}', '{issue_wf_id}', '{done_id}', '{closed_id}', 'Close Issue'),
    ('{uuid.uuid4()}', '{issue_wf_id}', '{closed_id}', '{todo_id}', 'Reopen Issue');
    """)

    # Activate Standard Issue Workflow
    op.execute(f"UPDATE workflows SET is_active = TRUE WHERE id = '{issue_wf_id}';")

    # Standard Bug Workflow
    bug_wf_id = uuid.uuid4()
    b_new_id = uuid.uuid4()
    b_triage_id = uuid.uuid4()
    b_dev_id = uuid.uuid4()
    b_qa_id = uuid.uuid4()
    b_ver_id = uuid.uuid4()
    b_closed_id = uuid.uuid4()

    op.execute(f"""
    INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
    VALUES ('{bug_wf_id}', NULL, NULL, 'Standard Bug Workflow', 'BUG', 'Default system lifecycle for defect and bug tracking', TRUE, FALSE);
    """)

    op.execute(f"""
    INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
    ('{b_new_id}', '{bug_wf_id}', 'New', 'OPEN', '#EF4444', TRUE, FALSE, 1),
    ('{b_triage_id}', '{bug_wf_id}', 'Triaged', 'OPEN', '#F97316', FALSE, FALSE, 2),
    ('{b_dev_id}', '{bug_wf_id}', 'In Development', 'IN_PROGRESS', '#3B82F6', FALSE, FALSE, 3),
    ('{b_qa_id}', '{bug_wf_id}', 'Ready for QA', 'UNDER_REVIEW', '#8B5CF6', FALSE, FALSE, 4),
    ('{b_ver_id}', '{bug_wf_id}', 'Verified', 'RESOLVED', '#10B981', FALSE, FALSE, 5),
    ('{b_closed_id}', '{bug_wf_id}', 'Closed', 'CLOSED', '#374151', FALSE, TRUE, 6);
    """)

    op.execute(f"""
    INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name) VALUES
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_new_id}', '{b_triage_id}', 'Triage Bug'),
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_triage_id}', '{b_dev_id}', 'Start Fixing'),
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_dev_id}', '{b_qa_id}', 'Submit to QA'),
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_qa_id}', '{b_ver_id}', 'QA Verified'),
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_qa_id}', '{b_dev_id}', 'QA Failed'),
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_ver_id}', '{b_closed_id}', 'Close Bug'),
    ('{uuid.uuid4()}', '{bug_wf_id}', '{b_closed_id}', '{b_triage_id}', 'Reopen Bug');
    """)

    # Activate Standard Bug Workflow
    op.execute(f"UPDATE workflows SET is_active = TRUE WHERE id = '{bug_wf_id}';")


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_wf_state_initial_guard ON workflow_states;")
    op.execute("DROP FUNCTION IF EXISTS fn_wf_state_initial_guard();")
    op.execute("DROP TRIGGER IF EXISTS trg_wf_activation_guard ON workflows;")
    op.execute("DROP FUNCTION IF EXISTS fn_wf_activation_guard();")

    op.drop_table('workflow_approvals')
    op.drop_table('workflow_transitions')
    op.drop_table('workflow_states')
    op.drop_table('workflows')
