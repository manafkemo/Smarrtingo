from __future__ import annotations

import hashlib
import hmac
import secrets
import uuid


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
