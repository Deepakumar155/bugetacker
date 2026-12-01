from pathlib import Path
from typing import Optional, List
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):

    MAIL_USERNAME: str
    MAIL_PASSWORD: str
    MAIL_FROM: str

    MAIL_PORT: int 
    MAIL_SERVER: str

    FRONTEND_URL: str

    DATABASE_URL: str

    PUBLIC_KEY: str
    PRIVATE_KEY: str
    REDIS_URL: str

    ALGORITHM: str = "RS256"

    ACCESS_TOKEN_EXPIRE_MINUTES: int = 4320  # 3 days (3 * 24 * 60 minutes)

    COOKIE_SECURE: bool = False

    # Rate Limiting
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_DEFAULT_REQUESTS: int = 100
    RATE_LIMIT_DEFAULT_WINDOW: int = 60
    RATE_LIMIT_AUTH_REQUESTS: int = 5
    RATE_LIMIT_AUTH_WINDOW: int = 60

    # Database Connection Pooling
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_TIMEOUT: int = 30
    DB_POOL_RECYCLE: int = 1800
    DB_POOL_PRE_PING: bool = True

    # Redis Connection Pooling
    REDIS_MAX_CONNECTIONS: int = 20
    REDIS_SOCKET_TIMEOUT: float = 5.0
    REDIS_SOCKET_CONNECT_TIMEOUT: float = 5.0

    # Object Storage (Local / S3 / MinIO)
    ATTACHMENT_STORAGE_BACKEND: str = "s3"  # "local" or "s3"
    LOCAL_UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    S3_ENDPOINT_URL: Optional[str] = None
    S3_REGION_NAME: str = "ap-south-1"
    S3_ACCESS_KEY_ID: Optional[str] = None
    S3_SECRET_ACCESS_KEY: Optional[str] = None
    S3_BUCKET_NAME: str = "inai-bug-tracer-attachments-2026-891105708428-ap-south-1-an"
    S3_PRESIGNED_EXPIRATION_SEC: int = 300
    MAX_ATTACHMENT_SIZE_BYTES: int = 26214400  # 25 MB max


    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
