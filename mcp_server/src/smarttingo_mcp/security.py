from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import threading
import time
import uuid
from collections import deque

_SLUG_IN_PATH_RE = re.compile(r"(/u/)([^/\s?\"']+)(/mcp)")
_TOKEN_SECRET_RE = re.compile(r"(smt_tok_)[A-Za-z0-9_\-]+")
_BEARER_HEADER_RE = re.compile(r"(?i)(Authorization:\s*Bearer\s+)[^\s\"']+")


def generate_user_id() -> str:
    return f"usr_{uuid.uuid4().hex}"


def generate_mcp_slug() -> str:
    """High-entropy per-user URL identifier for unique MCP endpoints."""
    return f"smt_u_{secrets.token_urlsafe(24)}"


def generate_mcp_token() -> str:
    """High-entropy Bearer token for MCP & Sync API authentication."""
    return f"smt_tok_{secrets.token_urlsafe(32)}"


def token_prefix(token: str) -> str:
    return f"{token[:14]}..." if len(token) > 14 else token


def hash_secret(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def constant_time_equals(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 200_000)
    return f"pbkdf2_sha256$200000${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iterations_str, salt_hex, digest_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iterations_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except (ValueError, TypeError):
        return False

    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(actual, expected)


def redact_sensitive_text(text: str) -> str:
    """Redact secret MCP capability slugs and Bearer tokens before logging."""
    redacted = _SLUG_IN_PATH_RE.sub(r"\1smt_u_<redacted>\3", text)
    redacted = _TOKEN_SECRET_RE.sub(r"\1<redacted>", redacted)
    redacted = _BEARER_HEADER_RE.sub(r"\1<redacted>", redacted)
    return redacted


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-key sliding-window rate limiter with bounded memory."""

    def __init__(self, max_buckets: int = 10_000) -> None:
        self._max_buckets = max_buckets
        self._buckets: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str, *, limit: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            if key not in self._buckets and len(self._buckets) >= self._max_buckets:
                # Evict stale buckets first to keep memory strictly bounded
                stale_keys = [
                    k for k, dq in self._buckets.items() if not dq or dq[-1] <= cutoff
                ]
                for k in stale_keys[: max(1, len(self._buckets) // 4)]:
                    del self._buckets[k]
                if len(self._buckets) >= self._max_buckets:
                    oldest_key = next(iter(self._buckets))
                    del self._buckets[oldest_key]

            dq = self._buckets.setdefault(key, deque())
            while dq and dq[0] <= cutoff:
                dq.popleft()

            if len(dq) >= limit:
                retry_after = max(1, int((dq[0] + window_seconds) - now) + 1)
                return False, retry_after

            dq.append(now)
            return True, 0
