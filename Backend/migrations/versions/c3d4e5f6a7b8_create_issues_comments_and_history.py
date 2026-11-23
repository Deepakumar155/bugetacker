"""create issues issue_comments and issue_history tables

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-11-21 21:15:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'c3d4e5f6a7b8'
down_revision: Union[str, Sequence[str], None] = 'b2c3d4e5f6a7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 0. Clean up legacy constraints and empty tables
    op.execute("ALTER TABLE issue_attachments DROP CONSTRAINT IF EXISTS issue_attachments_issue_id_fkey;")
    op.execute("ALTER TABLE test_case_issues DROP CONSTRAINT IF EXISTS test_case_issues_issue_id_fkey;")
    op.execute("ALTER TABLE test_execution_issues DROP CONSTRAINT IF EXISTS test_execution_issues_issue_id_fkey;")
    op.execute("DROP TABLE IF EXISTS issue_comments CASCADE;")
    op.execute("DROP TABLE IF EXISTS issue_history CASCADE;")
    op.execute("DROP TABLE IF EXISTS issues CASCADE;")

    # 1. Create issues table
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
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.CheckConstraint("issue_category IN ('ISSUE', 'BUG')", name='chk_issues_category'),
        sa.CheckConstraint(
            """
            (issue_category = 'BUG' AND severity_id IS NOT NULL AND steps_to_reproduce IS NOT NULL) OR
            (issue_category = 'ISSUE')
            """,
            name='chk_issues_bug_fields'
        ),
        sa.UniqueConstraint('id', 'project_id', 'tenant_id', name='uq_issues_id_project_tenant'),
        sa.UniqueConstraint('id', 'tenant_id', name='uq_issues_id_tenant'),
        sa.ForeignKeyConstraint(
            ['parent_issue_id', 'project_id', 'tenant_id'],
            ['issues.id', 'issues.project_id', 'issues.tenant_id'],
            ondelete='NO ACTION',
            name='fk_issues_parent'
        ),
        sa.CheckConstraint('parent_issue_id != id', name='chk_issues_parent_distinct'),
        sa.ForeignKeyConstraint(
            ['current_state_id', 'workflow_id'],
            ['workflow_states.id', 'workflow_states.workflow_id'],
            ondelete='RESTRICT',
            name='fk_issues_state_workflow'
        ),
        sa.UniqueConstraint('tenant_id', 'project_id', 'issue_number', name='uq_issues_number'),
        sa.UniqueConstraint('tenant_id', 'issue_key', name='uq_issues_key'),
    )
    op.create_index('idx_issues_proj_state', 'issues', ['tenant_id', 'project_id', 'current_state_id', 'is_deleted'])
    op.create_index('idx_issues_parent', 'issues', ['tenant_id', 'project_id', 'parent_issue_id'])
    op.execute("CREATE INDEX idx_issues_custom_fields ON issues USING GIN (custom_field_values);")

    # 2. Create issue_comments table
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

    # 3. Create issue_history table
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

    # 4. Link workflow_approvals to issues
    op.execute(
        "ALTER TABLE workflow_approvals ADD CONSTRAINT fk_wa_issue FOREIGN KEY (issue_id, tenant_id) REFERENCES issues(id, tenant_id) ON DELETE RESTRICT;"
    )

    # 5. Database Triggers
    # 5.1 Workflow Scope Guard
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

    DROP TRIGGER IF EXISTS trg_issues_wf_scope ON issues;
    CREATE TRIGGER trg_issues_wf_scope
    BEFORE INSERT OR UPDATE OF workflow_id, tenant_id, project_id, issue_category ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_verify_workflow_scope();
    """)

    # 5.2 Master Data Scope Guard
    op.execute("""
    CREATE OR REPLACE FUNCTION trg_verify_master_data_scope()
    RETURNS trigger AS $$
    DECLARE
        mdo RECORD;
        v_opt_id UUID;
        v_expected_cat VARCHAR(50);
    BEGIN
        FOR i IN 1..3 LOOP
            IF i = 1 THEN
                IF TG_TABLE_NAME = 'issues' THEN v_opt_id := NEW.issue_type_id; v_expected_cat := 'ISSUE_TYPE'; END IF;
            ELSIF i = 2 THEN
                IF TG_TABLE_NAME = 'issues' THEN v_opt_id := NEW.priority_id; v_expected_cat := 'PRIORITY'; END IF;
            ELSIF i = 3 THEN
                IF TG_TABLE_NAME = 'issues' THEN v_opt_id := NEW.severity_id; v_expected_cat := 'SEVERITY'; END IF;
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

    DROP TRIGGER IF EXISTS trg_issues_mdo_guard ON issues;
    CREATE TRIGGER trg_issues_mdo_guard
    BEFORE INSERT OR UPDATE OF issue_type_id, priority_id, severity_id, tenant_id, project_id ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_verify_master_data_scope();
    """)

    # 5.3 User and Role Isolation Guard
    op.execute("""
    CREATE OR REPLACE FUNCTION trg_verify_user_role_tenant()
    RETURNS trigger AS $$
    DECLARE
        u_tenant UUID;
        u_admin BOOLEAN;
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
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS trg_issues_user_guard ON issues;
    CREATE TRIGGER trg_issues_user_guard
    BEFORE INSERT OR UPDATE OF reporter_id, assignee_id, tenant_id ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_verify_user_role_tenant();
    """)

    # 5.4 Hierarchy Cycle Guard (Advisory lock + Depth Guard)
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

    DROP TRIGGER IF EXISTS trg_issue_cycle_guard ON issues;
    CREATE TRIGGER trg_issue_cycle_guard
    BEFORE INSERT OR UPDATE OF parent_issue_id ON issues
    FOR EACH ROW EXECUTE FUNCTION trg_prevent_hierarchy_cycle();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_issue_cycle_guard ON issues;")
    op.execute("DROP FUNCTION IF EXISTS trg_prevent_hierarchy_cycle();")
    op.execute("DROP TRIGGER IF EXISTS trg_issues_user_guard ON issues;")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_user_role_tenant();")
    op.execute("DROP TRIGGER IF EXISTS trg_issues_mdo_guard ON issues;")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_master_data_scope();")
    op.execute("DROP TRIGGER IF EXISTS trg_issues_wf_scope ON issues;")
    op.execute("DROP FUNCTION IF EXISTS trg_verify_workflow_scope();")

    op.execute("ALTER TABLE workflow_approvals DROP CONSTRAINT IF EXISTS fk_wa_issue;")
    op.drop_table('issue_history')
    op.drop_table('issue_comments')
    op.drop_table('issues')
