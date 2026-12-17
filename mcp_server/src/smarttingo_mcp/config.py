from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse


def _default_db_path() -> str:
    base_dir = Path(__file__).resolve().parents[2]
    return str(base_dir / "data" / "smarttingo.db")


DEFAULT_LOCAL_CORS_ORIGINS = [
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:5174",
    "http://localhost:5174",
    "http://127.0.0.1:1420",
    "http://localhost:1420",
    "tauri://localhost",
    "http://tauri.localhost",
    "http://127.0.0.1:8080",
    "http://localhost:8080",
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:8787",
    "http://localhost:8787",
]


def is_loopback_host(hostname: str | None) -> bool:
    if not hostname:
        return False
    host = hostname.strip().lower().strip("[]")
    return host in {"127.0.0.1", "localhost", "::1", "testserver"}


def is_loopback_url(url: str | None) -> bool:
    if not url:
        return False
    parsed = urlparse(url)
    return is_loopback_host(parsed.hostname)


def is_https_or_loopback(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme.lower() == "https":
        return True
    if parsed.scheme.lower() == "http" and is_loopback_host(parsed.hostname):
        return True
    return False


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
    max_request_bytes: int = 2_000_000
    auth_rate_limit: int = 30
    mcp_rate_limit: int = 180
    rate_limit_window_seconds: int = 60
    enforce_https_remote: bool = False

    @classmethod
    def from_env(cls) -> Settings:
        host = os.getenv("SMARTTINGO_HOST", "127.0.0.1").strip() or "127.0.0.1"
        port = int(os.getenv("SMARTTINGO_PORT", "8787"))
        public_base_url = os.getenv(
            "SMARTTINGO_PUBLIC_BASE_URL",
            f"http://{host}:{port}",
        ).strip().rstrip("/")

        raw_cors = os.getenv("SMARTTINGO_CORS_ORIGINS", "").strip()
        if raw_cors:
            cors_origins = [
                item.strip()
                for item in raw_cors.split(",")
                if item.strip() and item.strip() != "*"
            ] or list(DEFAULT_LOCAL_CORS_ORIGINS)
        else:
            cors_origins = list(DEFAULT_LOCAL_CORS_ORIGINS)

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
        raw_auth_mode = os.getenv("SMARTTINGO_AUTH_MODE", "").strip().lower()
        if raw_auth_mode in {"local", "better_auth"}:
            auth_mode = raw_auth_mode
        else:
            auth_mode = "better_auth" if better_auth_url else "local"

        enforce_https = os.getenv("SMARTTINGO_REQUIRE_HTTPS", "false").lower() in {
            "1",
            "true",
            "yes",
        }
        if enforce_https and not is_https_or_loopback(public_base_url):
            raise ValueError(
                "SMARTTINGO_PUBLIC_BASE_URL must use https:// for non-loopback hosts when SMARTTINGO_REQUIRE_HTTPS=true."
            )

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
            max_request_bytes=max(16_384, int(os.getenv("SMARTTINGO_MAX_REQUEST_BYTES", "2000000"))),
            auth_rate_limit=max(1, int(os.getenv("SMARTTINGO_AUTH_RATE_LIMIT", "30"))),
            mcp_rate_limit=max(1, int(os.getenv("SMARTTINGO_MCP_RATE_LIMIT", "180"))),
            rate_limit_window_seconds=max(
                1, int(os.getenv("SMARTTINGO_RATE_LIMIT_WINDOW", "60"))
            ),
            enforce_https_remote=enforce_https,
        )
