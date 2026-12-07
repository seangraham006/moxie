import os
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


# Local runs read .env.<MOXIE_ENV> from the repo root (or backend/): .env.staging by default, so
# local work never touches production by accident; MOXIE_ENV=prod reads .env.prod. Deployed
# copies (Vercel, GitHub Actions) get real environment variables, which always win, and have
# no such files.
MOXIE_ENV = os.environ.get("MOXIE_ENV", "staging")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(f"../.env.{MOXIE_ENV}", f".env.{MOXIE_ENV}"), extra="ignore"
    )

    database_url: str
    jwt_secret: str = Field(min_length=32)
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    cors_origins: list[str] = ["http://localhost:8081", "http://localhost:19006"]
    # OAuth client IDs whose Google ID tokens are accepted (JSON list). Empty disables Google sign-in.
    # Client IDs are public; this is Moxie's Google "Web application" client, also used by Android.
    google_client_ids: list[str] = ["384549552006-3lasaecih7madmlq2k0irf4h0uqq49u7.apps.googleusercontent.com"]

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
