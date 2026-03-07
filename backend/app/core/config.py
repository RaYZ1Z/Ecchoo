from functools import lru_cache
from typing import Any, List

from pydantic import AnyUrl, Field, PostgresDsn, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    project_name: str = "Echoo"
    api_v1_prefix: str = "/api"

    database_url: PostgresDsn = Field(..., alias="DATABASE_URL")
    redis_url: AnyUrl = Field(..., alias="REDIS_URL")

    jwt_secret_key: str = Field(..., alias="JWT_SECRET_KEY")
    jwt_refresh_secret_key: str = Field(..., alias="JWT_REFRESH_SECRET_KEY")
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_minutes: int = 60 * 24 * 7

    cors_origins: List[str] = Field(default_factory=lambda: ["http://localhost:5173"])

    message_max_length: int = 2000
    voice_message_max_length: int = 2_000_000  # ~1.5MB audio base64
    media_root: str = "media"
    avatar_upload_dir: str = "avatars"
    file_upload_dir: str = "files"
    file_max_size: int = 25 * 1024 * 1024  # 25 MB
    video_note_upload_dir: str = "video_notes"
    video_note_max_size: int = 16 * 1024 * 1024  # 16 MB
    video_note_max_duration_sec: int = 60

    redis_online_key: str = "echoo:online"
    redis_last_seen_key: str = "echoo:last_seen"
    redis_pubsub_channel: str = "echoo:events"

    stun_url: str = "stun:stun.l.google.com:19302"
    turn_url: str | None = None
    turn_username: str | None = None
    turn_credential: str | None = None

    # SMTP / email (e.g. Gmail app password)
    smtp_host: str = Field("smtp.gmail.com", alias="SMTP_HOST")
    smtp_port: int = Field(587, alias="SMTP_PORT")
    smtp_user: str | None = Field(None, alias="SMTP_USER")
    smtp_password: str | None = Field(None, alias="SMTP_PASSWORD")
    smtp_use_tls: bool = Field(True, alias="SMTP_USE_TLS")
    smtp_from: str | None = Field(None, alias="SMTP_FROM")

    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="allow"
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def assemble_cors_origins(cls, value: Any) -> List[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return value
        raise ValueError("CORS origins must be a list or a comma separated string")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
