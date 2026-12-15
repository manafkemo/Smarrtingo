from __future__ import annotations

import hashlib
import hmac
import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from smarttingo_mcp.api import create_app
from smarttingo_mcp.better_auth import BetterAuthBridge
from smarttingo_mcp.config import Settings


def _build_client(tmp_path: Path) -> TestClient:
    def _mock_ba_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/auth/get-session":
            auth_header = request.headers.get("authorization", "")
            if auth_header == "Bearer ba_sess_alice":
                return httpx.Response(
                    200,
                    json={
                        "user": {
                            "id": "ba_usr_alice",
                            "email": "alice.ba@example.com",
                            "name": "Alice BetterAuth",
                        }
                    },
                )
            if auth_header == "Bearer ba_sess_bob":
                return httpx.Response(
                    200,
                    json={
                        "user": {
                            "id": "ba_usr_bob",
                            "email": "bob.ba@example.com",
                            "name": "Bob BetterAuth",
                        }
                    },
                )
            return httpx.Response(401, json={"error": "invalid session"})
        return httpx.Response(404)

    bridge = BetterAuthBridge(
        better_auth_url="https://auth.smarttingo.test",
        webhook_secret="test_wh_secret_123",
        http_transport=httpx.MockTransport(_mock_ba_handler),
    )
    settings = Settings(
        db_path=str(tmp_path / "ba_test.db"),
        host="127.0.0.1",
        port=8787,
        public_base_url="http://testserver",
        cors_origins=["*"],
        allowed_hosts=["testserver", "testserver:*"],
        stateless_http=False,
        auth_mode="better_auth",
        better_auth_url="https://auth.smarttingo.test",
        better_auth_audience=None,
        better_auth_webhook_secret="test_wh_secret_123",
    )
    app = create_app(settings=settings, better_auth_bridge=bridge)
    return TestClient(app)


def test_better_auth_config_and_session_exchange_with_guest_migration(tmp_path: Path) -> None:
    with _build_client(tmp_path) as tc:
        cfg = tc.get("/api/auth/config")
        assert cfg.status_code == 200
        assert cfg.json()["authMode"] == "better_auth"
        assert cfg.json()["betterAuthUrl"] == "https://auth.smarttingo.test"

        # Guest creates a task locally before signing up with Better Auth
        guest = tc.post(
            "/api/users/guest",
            json={"deviceId": "dev-ba-upgrade", "fullName": "Guest"},
        ).json()
        guest_token = guest["mcp"]["token"]
        snap = tc.get(
            "/api/sync/snapshot",
            headers={"Authorization": f"Bearer {guest_token}"},
        ).json()
        snap["tasks"].append(
            {
                "id": "t_pre_ba",
                "title": "Keep across Better Auth signup",
                "description": "",
                "priority": 2,
                "category": snap["taskCategories"][0],
                "isCompleted": False,
                "date": "2026-12-15T10:00:00Z",
                "createdAt": "2026-12-15T10:00:00Z",
                "mediaPaths": [],
                "subtasks": [],
                "isPinned": False,
            }
        )
        tc.put(
            "/api/sync/snapshot",
            headers={"Authorization": f"Bearer {guest_token}"},
            json=snap,
        )

        # Bad Better Auth session rejected
        bad = tc.post(
            "/api/auth/better-auth/exchange",
            json={"sessionToken": "invalid_tok"},
        )
        assert bad.status_code == 401

        # Alice signs in with Better Auth -> inherits her guest MCP slug & task!
        ex_alice = tc.post(
            "/api/auth/better-auth/exchange",
            json={"sessionToken": "ba_sess_alice", "deviceId": "dev-ba-upgrade"},
        )
        assert ex_alice.status_code == 200
        alice_data = ex_alice.json()
        assert alice_data["user"]["id"] == "ba_usr_alice"
        assert alice_data["user"]["mcpSlug"] == guest["user"]["mcpSlug"]
        assert alice_data["mcp"]["token"].startswith("smt_tok_")

        alice_tasks = tc.get(
            "/api/tasks",
            headers={"Authorization": f"Bearer {alice_data['mcp']['token']}"},
        ).json()
        assert len(alice_tasks) == 1
        assert alice_tasks[0]["title"] == "Keep across Better Auth signup"

        # Bob signs in -> gets his own unique MCP slug & empty isolated workspace
        ex_bob = tc.post(
            "/api/auth/better-auth/exchange",
            json={"sessionToken": "ba_sess_bob"},
        ).json()
        assert ex_bob["user"]["id"] == "ba_usr_bob"
        assert ex_bob["user"]["mcpSlug"] != alice_data["user"]["mcpSlug"]
        bob_tasks = tc.get(
            "/api/tasks",
            headers={"Authorization": f"Bearer {ex_bob['mcp']['token']}"},
        ).json()
        assert bob_tasks == []


def test_better_auth_webhook_provisioning_and_signature(tmp_path: Path) -> None:
    with _build_client(tmp_path) as tc:
        payload = json.dumps(
            {
                "event": "user.created",
                "user": {
                    "id": "ba_webhook_user_1",
                    "name": "Webhook User",
                    "email": "hook@example.com",
                },
            }
        ).encode("utf-8")

        # Invalid signature rejected
        bad = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={"Content-Type": "application/json", "X-Smarttingo-Signature": "sha256=deadbeef"},
        )
        assert bad.status_code == 401

        sig = hmac.new(b"test_wh_secret_123", payload, hashlib.sha256).hexdigest()
        ok = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={"Content-Type": "application/json", "X-Smarttingo-Signature": f"sha256={sig}"},
        )
        assert ok.status_code == 200
        body = ok.json()
        assert body["ok"] is True
        assert body["userId"] == "ba_webhook_user_1"
        assert "/u/smt_u_" in body["mcpUrl"]
