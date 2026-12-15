from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _default_db_path() -> str:
    base_dir = Path(__file__).resolve().parents[2]
    return str(base_dir / "data" / "smarttingo.db")


@dataclass(frozen=True)
class Settings:
    db_path: str
    host: str
    port: int
    public_base_url: str
    cors_origins: list[str]
    allowed_hosts: list[str]
    stateless_http: bool = False
    auth_mode: str = "local"
    better_auth_url: str | None = None
    better_auth_audience: str | None = None
    better_auth_webhook_secret: str | None = None

    @classmethod
    def from_env(cls) -> Settings:
        host = os.getenv("SMARTTINGO_HOST", "127.0.0.1")
        port = int(os.getenv("SMARTTINGO_PORT", "8787"))
        public_base_url = os.getenv(
            "SMARTTINGO_PUBLIC_BASE_URL",
            f"http://{host}:{port}",
        ).rstrip("/")

        raw_cors = os.getenv("SMARTTINGO_CORS_ORIGINS", "*").strip()
        cors_origins = [item.strip() for item in raw_cors.split(",") if item.strip()] or ["*"]

        raw_hosts = os.getenv(
            "SMARTTINGO_ALLOWED_HOSTS",
            "127.0.0.1:*,localhost:*,[::1]:*",
        ).strip()
        allowed_hosts = [item.strip() for item in raw_hosts.split(",") if item.strip()]

        stateless_http = os.getenv("SMARTTINGO_STATELESS_HTTP", "false").lower() in {
            "1",
            "true",
            "yes",
        }

        better_auth_url = os.getenv("BETTER_AUTH_URL", "").strip().rstrip("/") or None
        auth_mode = os.getenv("SMARTTINGO_AUTH_MODE", "local").strip().lower()
        if auth_mode not in {"local", "better_auth"}:
            auth_mode = "local"

        return cls(
            db_path=os.getenv("SMARTTINGO_DB_PATH", _default_db_path()),
            host=host,
            port=port,
            public_base_url=public_base_url,
            cors_origins=cors_origins,
            allowed_hosts=allowed_hosts,
            stateless_http=stateless_http,
            auth_mode=auth_mode,
            better_auth_url=better_auth_url,
            better_auth_audience=os.getenv("BETTER_AUTH_AUDIENCE", "").strip() or None,
            better_auth_webhook_secret=os.getenv("SMARTTINGO_BETTER_AUTH_WEBHOOK_SECRET", "").strip()
            or None,
        )
