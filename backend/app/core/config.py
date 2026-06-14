from __future__ import annotations

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_TITLE: str = "Airline Ticket System API"
    APP_VERSION: str = "1.0.0"
    SECRET_KEY: str = "change-me-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    DEV_AUTH_DEBUG_TOKENS: bool = True
    SQL_ECHO: bool = False
    FRONTEND_URLS: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://localhost:3000,"
        "http://127.0.0.1:3000,"
        "http://localhost:5174,"
        "http://127.0.0.1:5174"
    )

    DB_HOST: str = "localhost"
    DB_PORT: int = 5433
    DB_NAME: str = "airline_db"
    DB_USER: str = "postgres"
    DB_PASSWORD: str = Field(default="Na29021030", repr=False)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        return [item.strip() for item in self.FRONTEND_URLS.split(",") if item.strip()]


settings = Settings()
