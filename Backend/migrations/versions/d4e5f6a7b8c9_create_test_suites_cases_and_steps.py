"""create test_suites, test_cases, and test_steps tables

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-11-21 21:55:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, Sequence[str], None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 0. Clean up legacy tables that referenced old test schema
    op.execute("DROP TABLE IF EXISTS test_execution_issues CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_case_issues CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_executions CASCADE;")
    op.execute("DROP TABLE IF EXISTS suite_executions CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_steps CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_cases CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_suites CASCADE;")

    # 1. Create test_suites table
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
            name='fk_ts_parent'
        ),
        sa.CheckConstraint('parent_suite_id != id', name='chk_ts_parent_distinct'),
        sa.UniqueConstraint('tenant_id', 'project_id', 'parent_suite_id', 'name', name='uq_ts_sibling_name', postgresql_nulls_not_distinct=True),
    )
    op.create_index('idx_ts_hierarchy', 'test_suites', ['tenant_id', 'project_id', 'parent_suite_id'])

    # 2. Create test_cases table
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
            name='fk_tc_suite'
        ),
        sa.ForeignKeyConstraint(
            ['current_state_id', 'workflow_id'],
            ['workflow_states.id', 'workflow_states.workflow_id'],
            ondelete='RESTRICT',
            name='fk_tc_state_workflow'
        ),
        sa.UniqueConstraint('tenant_id', 'project_id', 'case_number', name='uq_tc_number'),
        sa.UniqueConstraint('tenant_id', 'case_key', name='uq_tc_key'),
    )
    op.create_index('idx_tc_suite', 'test_cases', ['tenant_id', 'test_suite_id', 'is_deleted'])
    op.execute("CREATE INDEX idx_tc_custom_fields ON test_cases USING GIN (custom_field_values);")

    # 3. Create test_steps table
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
            name='fk_tstep_case'
        ),
        sa.CheckConstraint('step_number > 0', name='chk_tstep_num_positive'),
        sa.UniqueConstraint('test_case_id', 'step_number', name='uq_tstep_order'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_tstep_id_tenant'),
    )

    # 4. Attach DB Triggers
    # 4.1 Workflow scope guard for test_cases
    op.execute("""
        CREATE TRIGGER trg_tc_wf_scope
        BEFORE INSERT OR UPDATE OF workflow_id, tenant_id, project_id ON test_cases
        FOR EACH ROW EXECUTE FUNCTION trg_verify_workflow_scope();
    """)

    # 4.2 Master data scope guard for test_cases
    op.execute("""
        CREATE TRIGGER trg_tc_mdo_guard
        BEFORE INSERT OR UPDATE OF priority_id, execution_type_id, tenant_id, project_id ON test_cases
        FOR EACH ROW EXECUTE FUNCTION trg_verify_master_data_scope();
    """)

    # 4.3 User tenant guard for test_cases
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
    """)

    # 4.4 Hierarchy cycle guard for test_suites
    op.execute("""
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

    # 5. Seed Global Default Test Case Workflow
    op.execute("""
        DO $$
        DECLARE
            wf_id UUID := gen_random_uuid();
            s_draft UUID := gen_random_uuid();
            s_review UUID := gen_random_uuid();
            s_approved UUID := gen_random_uuid();
            s_deprecated UUID := gen_random_uuid();
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM workflows WHERE tenant_id IS NULL AND entity_type = 'TEST_CASE') THEN
                INSERT INTO workflows (id, tenant_id, project_id, name, entity_type, description, is_default, is_active)
                VALUES (wf_id, NULL, NULL, 'Standard Test Case Workflow', 'TEST_CASE', 'Default global workflow for test cases', TRUE, FALSE);

                INSERT INTO workflow_states (id, workflow_id, name, state_category, color_hex, is_initial, is_terminal, sort_order) VALUES
                (s_draft, wf_id, 'Draft', 'OPEN', '#6B7280', TRUE, FALSE, 1),
                (s_review, wf_id, 'In Review', 'UNDER_REVIEW', '#F59E0B', FALSE, FALSE, 2),
                (s_approved, wf_id, 'Approved', 'RESOLVED', '#10B981', FALSE, FALSE, 3),
                (s_deprecated, wf_id, 'Deprecated', 'CLOSED', '#EF4444', FALSE, TRUE, 4);

                INSERT INTO workflow_transitions (id, workflow_id, from_state_id, to_state_id, name, allowed_roles, required_fields, requires_approval, approval_rules) VALUES
                (gen_random_uuid(), wf_id, s_draft, s_review, 'Submit for Review', '[]'::jsonb, '[]'::jsonb, FALSE, '{}'::jsonb),
                (gen_random_uuid(), wf_id, s_review, s_approved, 'Approve', '[]'::jsonb, '[]'::jsonb, FALSE, '{}'::jsonb),
                (gen_random_uuid(), wf_id, s_review, s_draft, 'Request Changes', '[]'::jsonb, '[]'::jsonb, FALSE, '{}'::jsonb),
                (gen_random_uuid(), wf_id, s_approved, s_deprecated, 'Deprecate', '[]'::jsonb, '[]'::jsonb, FALSE, '{}'::jsonb),
                (gen_random_uuid(), wf_id, s_deprecated, s_draft, 'Reactivate', '[]'::jsonb, '[]'::jsonb, FALSE, '{}'::jsonb);

                UPDATE workflows SET is_active = TRUE WHERE id = wf_id;
            END IF;
        END $$;
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_ts_cycle_guard ON test_suites;")
    op.execute("DROP FUNCTION IF EXISTS trg_prevent_test_suite_cycle();")
    op.execute("DROP TRIGGER IF EXISTS trg_tc_user_guard ON test_cases;")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_tc_user();")
    op.execute("DROP TRIGGER IF EXISTS trg_tc_mdo_guard ON test_cases;")
    op.execute("DROP TRIGGER IF EXISTS trg_tc_wf_scope ON test_cases;")
    op.execute("DROP TABLE IF EXISTS test_steps CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_cases CASCADE;")
    op.execute("DROP TABLE IF EXISTS test_suites CASCADE;")
