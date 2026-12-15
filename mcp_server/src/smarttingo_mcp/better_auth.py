from __future__ import annotations

import hashlib
import hmac
from dataclasses import dataclass
from typing import Any

import httpx
import jwt
from jwt import PyJWKClient


@dataclass(frozen=True)
class BetterAuthIdentity:
    user_id: str
    email: str | None
    full_name: str


class BetterAuthBridge:
    """Verifies Better Auth JWTs, session tokens, and webhook signatures."""

    def __init__(
        self,
        *,
        better_auth_url: str | None,
        audience: str | None = None,
        webhook_secret: str | None = None,
        http_transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = better_auth_url.rstrip("/") if better_auth_url else None
        self.audience = audience
        self.webhook_secret = webhook_secret
        self._http_transport = http_transport
        self._jwks_client: PyJWKClient | None = (
            PyJWKClient(f"{self.base_url}/api/auth/jwks") if self.base_url else None
        )

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str | None) -> bool:
        if not self.webhook_secret:
            return False
        if not signature_header:
            return False
        supplied = signature_header.strip()
        if supplied.startswith("sha256="):
            supplied = supplied[7:]
        expected = hmac.new(
            self.webhook_secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(supplied.lower(), expected.lower())

    async def verify_session_or_jwt(self, token_or_cookie: str) -> BetterAuthIdentity | None:
        """Verify a Better Auth JWT (JWKS) or opaque session token via `/api/auth/get-session`."""
        if not self.base_url or not token_or_cookie.strip():
            return None

        cleaned = token_or_cookie.strip()
        if cleaned.lower().startswith("bearer "):
            cleaned = cleaned[7:].strip()

        # 1. Try JWT verification if the token looks like a 3-part JWS
        if cleaned.count(".") == 2 and self._jwks_client is not None:
            try:
                signing_key = self._jwks_client.get_signing_key_from_jwt(cleaned)
                decode_kwargs: dict[str, Any] = {
                    "algorithms": ["EdDSA", "RS256", "ES256"],
                }
                if self.audience:
                    decode_kwargs["audience"] = self.audience
                else:
                    decode_kwargs["options"] = {"verify_aud": False}
                claims = jwt.decode(cleaned, signing_key.key, **decode_kwargs)
                sub = claims.get("sub") or claims.get("id")
                if sub:
                    return BetterAuthIdentity(
                        user_id=str(sub),
                        email=claims.get("email"),
                        full_name=str(claims.get("name") or claims.get("email") or "Smarttingo User"),
                    )
            except Exception:
                pass

        # 2. Fall back to Better Auth session introspection
        headers = {
            "Authorization": f"Bearer {cleaned}",
            "Cookie": f"better-auth.session_token={cleaned}",
        }
        async with httpx.AsyncClient(
            transport=self._http_transport,
            timeout=6.0,
        ) as client:
            resp = await client.get(f"{self.base_url}/api/auth/get-session", headers=headers)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if not isinstance(data, dict):
                return None
            user = data.get("user")
            if not isinstance(user, dict) or not user.get("id"):
                return None
            return BetterAuthIdentity(
                user_id=str(user["id"]),
                email=user.get("email"),
                full_name=str(user.get("name") or user.get("email") or "Smarttingo User"),
            )
