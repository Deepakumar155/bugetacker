import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from core.database import SessionLocal
from sqlalchemy import text

def setup_plans():
    db = SessionLocal()
    try:
        db.execute(text("""
        CREATE TABLE IF NOT EXISTS plans (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR(100) NOT NULL,
            code VARCHAR(50) UNIQUE NOT NULL,
            description VARCHAR(500),
            price_per_employee NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
            base_price_monthly NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
            base_price_yearly NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
            max_employees INTEGER NOT NULL DEFAULT 10,
            max_admins INTEGER NOT NULL DEFAULT 1,
            trial_days INTEGER NOT NULL DEFAULT 0,
            display_order INTEGER NOT NULL DEFAULT 1,
            is_popular BOOLEAN NOT NULL DEFAULT FALSE,
            is_custom BOOLEAN NOT NULL DEFAULT FALSE,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            modules JSONB NOT NULL DEFAULT '[]'::jsonb,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
        );
        """))
        db.commit()

        # Seed default plans if table is empty
        count = db.execute(text("SELECT count(*) FROM plans")).scalar()
        if count == 0:
            db.execute(text("""
            INSERT INTO plans (name, code, description, price_per_employee, base_price_monthly, base_price_yearly, max_employees, max_admins, trial_days, display_order, is_popular, is_custom, is_active, modules)
            VALUES
            ('Free', 'free', 'Free starter plan for small teams', 0, 0, 0, 5, 1, 0, 1, false, false, true, '["people", "issues"]'::jsonb),
            ('Starter', 'starter', 'Great for growing agile teams', 50, 99, 999, 20, 2, 3, 2, true, false, true, '["people", "issues", "test_management"]'::jsonb),
            ('Business', 'business', 'Comprehensive suite for scaling organizations', 99, 999, 9999, 100, 3, 0, 3, false, false, true, '["people", "issues", "test_management", "time_tracking"]'::jsonb),
            ('Enterprise', 'enterprise', 'Full suite with custom SLAs and advanced security', 149, 4999, 49999, 1000, 10, 0, 4, false, true, true, '["people", "issues", "test_management", "time_tracking", "workflows"]'::jsonb),
            ('Growth', 'growth', 'Optimized for high velocity tech companies', 75, 299, 2999, 250, 5, 7, 5, false, false, true, '["people", "issues", "test_management"]'::jsonb);
            """))
            db.commit()
            print("Plans table created and 5 seed plans inserted.")
        else:
            print(f"Plans table already has {count} plans.")

        # Update existing demo tenant to use Enterprise plan if plan_id is null
        enterprise_id = db.execute(text("SELECT id FROM plans WHERE code = 'enterprise'")).scalar()
        if enterprise_id:
            db.execute(text("UPDATE tenants SET plan_id = :pid WHERE plan_id IS NULL"), {"pid": enterprise_id})
            db.commit()
            print("Updated tenants without plan to Enterprise plan.")

    except Exception as e:
        db.rollback()
        print(f"Error setting up plans: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    setup_plans()
