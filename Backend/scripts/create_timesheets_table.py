import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from core.database import SessionLocal
from sqlalchemy import text

def setup_timesheets():
    db = SessionLocal()
    try:
        db.execute(text("""
        CREATE TABLE IF NOT EXISTS timesheets (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            period_start DATE NOT NULL,
            period_end DATE NOT NULL,
            total_hours NUMERIC(7, 2) NOT NULL DEFAULT 0.00,
            status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
            submitted_at TIMESTAMP WITH TIME ZONE NULL,
            approved_at TIMESTAMP WITH TIME ZONE NULL,
            approved_by_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
            approver_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
            approver_role_id UUID NULL REFERENCES roles(id) ON DELETE SET NULL,
            rejection_reason TEXT NULL,
            notes TEXT NULL,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT uq_timesheet_tenant_user_period UNIQUE (tenant_id, user_id, period_start, period_end),
            CONSTRAINT chk_timesheet_period CHECK (period_end >= period_start),
            CONSTRAINT chk_timesheet_hours CHECK (total_hours >= 0)
        );

        CREATE INDEX IF NOT EXISTS idx_timesheets_tenant_user ON timesheets(tenant_id, user_id);
        CREATE INDEX IF NOT EXISTS idx_timesheets_status ON timesheets(tenant_id, status);
        CREATE INDEX IF NOT EXISTS idx_timesheets_period ON timesheets(tenant_id, period_start, period_end);

        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns 
                WHERE table_name = 'time_logs' AND column_name = 'timesheet_id'
            ) THEN
                ALTER TABLE time_logs ADD COLUMN timesheet_id UUID NULL REFERENCES timesheets(id) ON DELETE SET NULL;
                CREATE INDEX idx_time_logs_timesheet ON time_logs(tenant_id, timesheet_id);
            END IF;
        END $$;
        """))
        db.commit()
        print("timesheets table created and time_logs.timesheet_id column added successfully.")
    except Exception as e:
        db.rollback()
        print(f"Error setting up timesheets: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    setup_timesheets()
