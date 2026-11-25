from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from api.v1.router import api_router
from core.config import settings
from core.database import engine, SessionLocal, get_db_pool_status
from core.redis import redis_client, redis_pool, get_redis_pool_status
from middleware import RateLimitMiddleware
from scripts.seed_baseline_data import safe_seed_all_baseline_data

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Warm up and verify connection pools
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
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

    yield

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
