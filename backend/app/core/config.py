from pathlib import Path
from typing import Self

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
REPO_ROOT = BACKEND_DIR.parent

INSECURE_SECRET_KEYS = frozenset(
    {
        "change-me-in-production-use-a-long-random-secret",
        "replace-with-a-long-random-secret-key",
        "secret",
        "changeme",
    }
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    PROJECT_NAME: str = "Relay API"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"

    DATABASE_URL: str = "postgresql://relay:relay_dev_password@localhost:5432/relay"

    SECRET_KEY: str = "change-me-in-production-use-a-long-random-secret"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Uploaded files are kept here under random names. Mount a volume in production.
    UPLOAD_DIR: Path = BACKEND_DIR / "uploads"

    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    CORS_ALLOW_METHODS: list[str] = ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]
    CORS_ALLOW_HEADERS: list[str] = ["Authorization", "Content-Type", "X-Request-ID"]

    @model_validator(mode="after")
    def validate_production_secret(self) -> Self:
        env = self.ENVIRONMENT.strip().lower()
        if env not in {"development", "dev", "test", "testing", "local"}:
            if len(self.SECRET_KEY) < 32 or self.SECRET_KEY in INSECURE_SECRET_KEYS:
                raise ValueError(
                    "SECRET_KEY must be set to a strong random value (>= 32 chars) "
                    f"when ENVIRONMENT={self.ENVIRONMENT!r}"
                )
        return self

    @property
    def sqlalchemy_database_url(self) -> str:
        if self.DATABASE_URL.startswith("postgresql://"):
            return self.DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
        if self.DATABASE_URL.startswith("postgres://"):
            return self.DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
        return self.DATABASE_URL


settings = Settings()
