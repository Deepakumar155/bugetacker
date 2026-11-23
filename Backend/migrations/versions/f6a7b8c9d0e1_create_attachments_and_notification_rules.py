"""create attachments and notification_rules

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-11-21

Phase 7: Attachments & Notifications
- Drops legacy issue_attachments table
- Creates attachments (Table 10 of 16)
- Creates notification_rules (Table 16 of 16)
- Adds trg_nr_role_guard trigger on notification_rules
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

# revision identifiers
revision = 'f6a7b8c9d0e1'
down_revision = 'e5f6a7b8c9d0'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 0. Drop legacy issue_attachments table if it exists
    op.execute("DROP TABLE IF EXISTS issue_attachments CASCADE;")

    # ============================================================
    # 1. Create attachments (Table 10)
    # ============================================================
    op.create_table(
        'attachments',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('issue_id', UUID(as_uuid=True), nullable=True),
        sa.Column('test_execution_result_id', UUID(as_uuid=True), nullable=True),
        sa.Column('file_name', sa.String(255), nullable=False),
        sa.Column('file_size_bytes', sa.BigInteger, nullable=False),
        sa.Column('mime_type', sa.String(100), nullable=False),
        sa.Column('s3_bucket', sa.String(100), nullable=False),
        sa.Column('s3_key', sa.String(512), nullable=False, unique=True),
        sa.Column('sha256_hash', sa.String(64), nullable=False),
        sa.Column('uploaded_by_user_id', UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    # Constraints for attachments
    op.execute("""
        ALTER TABLE attachments
        ADD CONSTRAINT chk_att_exclusive_target
        CHECK (num_nonnulls(issue_id, test_execution_result_id) = 1);
    """)

    op.execute("""
        ALTER TABLE attachments
        ADD CONSTRAINT chk_att_size_range
        CHECK (file_size_bytes > 0 AND file_size_bytes <= 26214400);
    """)

    op.execute("""
        ALTER TABLE attachments
        ADD CONSTRAINT fk_att_issue
        FOREIGN KEY (issue_id, tenant_id)
        REFERENCES issues(id, tenant_id)
        ON DELETE CASCADE;
    """)

    op.execute("""
        ALTER TABLE attachments
        ADD CONSTRAINT fk_att_execution
        FOREIGN KEY (test_execution_result_id, tenant_id)
        REFERENCES test_execution_results(id, tenant_id)
        ON DELETE CASCADE;
    """)

    op.create_index('idx_att_target', 'attachments', ['tenant_id', 'issue_id', 'test_execution_result_id'])

    # ============================================================
    # 2. Create notification_rules (Table 16)
    # ============================================================
    op.create_table(
        'notification_rules',
        sa.Column('id', UUID(as_uuid=True), primary_key=True, server_default=sa.text('gen_random_uuid()')),
        sa.Column('tenant_id', UUID(as_uuid=True), sa.ForeignKey('tenants.id', ondelete='CASCADE'), nullable=False),
        sa.Column('project_id', UUID(as_uuid=True), nullable=True),
        sa.Column('event_type', sa.String(50), nullable=False),
        sa.Column('target_role_id', UUID(as_uuid=True), sa.ForeignKey('roles.id', ondelete='CASCADE'), nullable=True),
        sa.Column('target_channel', sa.String(20), nullable=False, server_default='EMAIL'),
        sa.Column('is_active', sa.Boolean, nullable=False, server_default='true'),
        sa.Column('template_config', JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('clock_timestamp()')),
    )

    op.execute("ALTER TABLE notification_rules ADD CONSTRAINT uq_nr_id_tenant UNIQUE (id, tenant_id);")
    op.execute("""
        ALTER TABLE notification_rules
        ADD CONSTRAINT uq_nr_dispatch
        UNIQUE NULLS NOT DISTINCT (tenant_id, project_id, event_type, target_role_id, target_channel);
    """)

    op.create_index('idx_nr_dispatch', 'notification_rules', ['tenant_id', 'event_type', 'is_active'])

    # ============================================================
    # 3. Update trg_verify_user_role_tenant function & trigger
    # ============================================================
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

        DROP TRIGGER IF EXISTS trg_nr_role_guard ON notification_rules;
        CREATE TRIGGER trg_nr_role_guard
        BEFORE INSERT OR UPDATE OF target_role_id, tenant_id ON notification_rules
        FOR EACH ROW EXECUTE FUNCTION trg_verify_user_role_tenant();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_nr_role_guard ON notification_rules;")
    op.drop_table('notification_rules')
    op.drop_table('attachments')
