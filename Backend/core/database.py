
from collections.abc import Generator
from typing import Dict, Any

from sqlalchemy import create_engine
from sqlalchemy.orm import (
    Session,
    sessionmaker,
    DeclarativeBase
)
from sqlalchemy.pool import QueuePool

from core.config import settings


DATABASE_URL = settings.DATABASE_URL


if not DATABASE_URL:
    raise ValueError(
        "Missing DATABASE_URL in environment configuration"
    )


class Base(DeclarativeBase):
    pass


# Production-grade QueuePool connection pooling
engine = create_engine(
    DATABASE_URL,
    poolclass=QueuePool,
    pool_size=settings.DB_POOL_SIZE,
    max_overflow=settings.DB_MAX_OVERFLOW,
    pool_timeout=settings.DB_POOL_TIMEOUT,
    pool_recycle=settings.DB_POOL_RECYCLE,
    pool_pre_ping=settings.DB_POOL_PRE_PING,
    echo=False
)


SessionLocal = sessionmaker(
    bind=engine,
    class_=Session,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False
)


def get_db() -> Generator[Session, None, None]:

    db = SessionLocal()

    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_db_pool_status() -> Dict[str, Any]:
    """Retrieve runtime database connection pool metrics."""
    pool = engine.pool
    return {
        "pool_type": pool.__class__.__name__,
        "pool_size": pool.size(),
        "checked_in_connections": pool.checkedin(),
        "checked_out_connections": pool.checkedout(),
        "overflow_connections": pool.overflow(),
        "total_active_connections": pool.checkedin() + pool.checkedout(),
    }
