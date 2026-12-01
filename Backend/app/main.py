import asyncio
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from api.v1.router import api_router
from core.config import settings
from core.database import engine, SessionLocal, get_db_pool_status
from core.redis import redis_client, redis_pool, get_redis_pool_status
from middleware import AuditContextMiddleware, RateLimitMiddleware
from scripts.seed_baseline_data import safe_seed_all_baseline_data

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Warm up and verify connection pools
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        from models.audit_log import AuditLog
        from models.report import GeneratedReport, ReportConfig
        ReportConfig.__table__.create(bind=engine, checkfirst=True)
        GeneratedReport.__table__.create(bind=engine, checkfirst=True)
        AuditLog.__table__.create(bind=engine, checkfirst=True)
        with engine.begin() as ddl_conn:
            for stmt in (
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS scope VARCHAR(20) NOT NULL DEFAULT 'tenant'",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor_type VARCHAR(30) NOT NULL DEFAULT 'tenant_user'",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS category VARCHAR(50) NOT NULL DEFAULT 'general'",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS severity VARCHAR(20) NOT NULL DEFAULT 'info'",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'success'",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS entity_type VARCHAR(60)",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS entity_id VARCHAR(100)",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS entity_name VARCHAR(255)",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS summary TEXT",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS old_values JSONB",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS new_values JSONB",
                "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS request_id VARCHAR(64)",
                "ALTER TABLE audit_logs ALTER COLUMN method DROP NOT NULL",
                "ALTER TABLE audit_logs ALTER COLUMN endpoint DROP NOT NULL",
                "CREATE INDEX IF NOT EXISTS ix_audit_logs_tenant_created ON audit_logs (tenant_id, created_at)",
                "CREATE INDEX IF NOT EXISTS ix_audit_logs_scope_created ON audit_logs (scope, created_at)",
                "CREATE INDEX IF NOT EXISTS ix_audit_logs_entity ON audit_logs (entity_type, entity_id)",
                "CREATE INDEX IF NOT EXISTS ix_audit_logs_category ON audit_logs (category)",
                "CREATE INDEX IF NOT EXISTS ix_audit_logs_severity ON audit_logs (severity)",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_expires_at TIMESTAMPTZ",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_notes VARCHAR(500)",
                "CREATE INDEX IF NOT EXISTS ix_users_demo_expires ON users (is_demo, demo_expires_at)",
                "ALTER TABLE workflow_states ADD COLUMN IF NOT EXISTS rules JSONB NOT NULL DEFAULT '{}'::jsonb",
            ):
                ddl_conn.execute(text(stmt))
        logger.info("Database connection pool initialized and verified.")
    except Exception as exc:
        logger.error("Database connection pool verification failed: %s", exc)

    db = SessionLocal()
    try:
        safe_seed_all_baseline_data(db)
    finally:
        db.close()

    try:
        redis_client.ping()
        logger.info("Redis connection pool initialized and verified.")
    except Exception as exc:
        logger.error("Redis connection pool verification failed: %s", exc)

    async def _sla_escalation_loop():
        from models.tenant import Tenant
        from services.report_service import ReportService
        from services.sla_service import SlaService

        while True:
            await asyncio.sleep(300)
            loop_db = SessionLocal()
            try:
                tenants = loop_db.query(Tenant).filter(Tenant.is_active.is_(True)).all()
                for t in tenants:
                    try:
                        SlaService.check_and_escalate_breached_bugs(loop_db, t.id)
                    except Exception:
                        logger.exception("SLA escalation check failed for tenant %s", t.id)
                    try:
                        ReportService.run_due_scheduled_reports(loop_db, t.id)
                    except Exception:
                        logger.exception("Scheduled report run failed for tenant %s", t.id)
            except Exception:
                logger.exception("SLA escalation background loop error")
            finally:
                loop_db.close()

    sla_task = asyncio.create_task(_sla_escalation_loop())

    yield

    sla_task.cancel()
    try:
        await sla_task
    except asyncio.CancelledError:
        pass

    # Shutdown: Graceful disposal of all pooled connections
    logger.info("Disposing connection pools...")
    engine.dispose()
    redis_pool.disconnect()
    logger.info("Connection pools closed successfully.")


app = FastAPI(
    title="Bug Tracker API",
    version="1.0.0",
    lifespan=lifespan
)

allowed_origins = list({
    settings.FRONTEND_URL,
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://192.168.50.199",
})

app.add_middleware(AuditContextMiddleware)
app.add_middleware(RateLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(
    api_router,
    prefix="/api/v1"
)


@app.get("/")
def root():

    return {
        "message": "Bug Tracker API is running"
    }


@app.get("/health")
def health_check():
    db_status = "healthy"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_status = "unhealthy"

    redis_status = "healthy"
    try:
        redis_client.ping()
    except Exception:
        redis_status = "unhealthy"

    is_overall_healthy = db_status == "healthy" and redis_status == "healthy"

    return {
        "status": "healthy" if is_overall_healthy else "degraded",
        "database": {
            "status": db_status,
            "pool": get_db_pool_status()
        },
        "redis": {
            "status": redis_status,
            "pool": get_redis_pool_status()
        }
    }
