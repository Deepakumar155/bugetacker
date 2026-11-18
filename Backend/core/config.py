# from pydantic_settings import BaseSettings, SettingsConfigDict


# class Settings(BaseSettings):

#     DATABASE_URL: str

#     PUBLIC_KEY: str
#     PRIVATE_KEY: str

#     ALGORITHM: str = "RS256"

#     ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

#     COOKIE_SECURE: bool = False

#     model_config = SettingsConfigDict(
#         env_file=".env",
#         env_file_encoding="utf-8",
#         extra="ignore"
#     )


# settings = Settings()


from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL
from pydantic import field_validator

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):

    POSTGRES_DB: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    POSTGRES_PORT: int = 5432

    PUBLIC_KEY: str
    PRIVATE_KEY: str

    ALGORITHM: str = "RS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    COOKIE_SECURE: bool = False

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    @field_validator("PRIVATE_KEY", "PUBLIC_KEY", mode="before")
    @classmethod
    def format_pem_keys(cls, value: str) -> str:
        return value.replace("\\n", "\n")

    @property
    def DATABASE_URL(self):
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.POSTGRES_USER,
            password=self.POSTGRES_PASSWORD,
            host="localhost",
            port=self.POSTGRES_PORT,
            database=self.POSTGRES_DB,
        )


settings = Settings()
