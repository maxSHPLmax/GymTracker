"""Settings from environment variables. Data and secrets live outside the repository."""
import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Config:
    db_path: str
    host: str
    port: int
    cors_origin: str  # "" = no CORS header; "*" or an origin for the web version
    token_days: int

    @staticmethod
    def from_env() -> "Config":
        return Config(
            db_path=os.environ.get("GYM_DB_PATH", "/var/lib/gymtracker/gymtracker.db"),
            host=os.environ.get("GYM_HOST", "127.0.0.1"),
            port=int(os.environ.get("GYM_PORT", "8765")),
            cors_origin=os.environ.get("GYM_CORS_ORIGIN", ""),
            token_days=int(os.environ.get("GYM_TOKEN_DAYS", "30")),
        )
