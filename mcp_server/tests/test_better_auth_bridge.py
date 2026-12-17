from __future__ import annotations

import hashlib
import hmac
import json
import time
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

        # Alice signs in with Better Auth -> inherits her guest MCP slug & task when proving guestToken!
        ex_alice = tc.post(
            "/api/auth/better-auth/exchange",
            json={
                "sessionToken": "ba_sess_alice",
                "deviceId": "dev-ba-upgrade",
                "guestToken": guest_token,
            },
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

        # Missing timestamp rejected
        bad_ts = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={"Content-Type": "application/json", "X-Smarttingo-Signature": "sha256=deadbeef"},
        )
        assert bad_ts.status_code == 401

        ts = str(int(time.time()))
        signed_bytes = f"{ts}.".encode("utf-8") + payload
        sig = hmac.new(b"test_wh_secret_123", signed_bytes, hashlib.sha256).hexdigest()

        # Invalid signature rejected
        bad = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={
                "Content-Type": "application/json",
                "X-Smarttingo-Timestamp": ts,
                "X-Smarttingo-Signature": "sha256=deadbeef",
            },
        )
        assert bad.status_code == 401

        ok = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={
                "Content-Type": "application/json",
                "X-Smarttingo-Timestamp": ts,
                "X-Smarttingo-Signature": f"sha256={sig}",
            },
        )
        assert ok.status_code == 200
        body = ok.json()
        assert body["ok"] is True
        assert body["userId"] == "ba_webhook_user_1"
        assert "/u/smt_u_" in body["mcpUrl"]

        # Exact replay of the same signed webhook MUST be rejected with 401
        replay = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={
                "Content-Type": "application/json",
                "X-Smarttingo-Timestamp": ts,
                "X-Smarttingo-Signature": f"sha256={sig}",
            },
        )
        assert replay.status_code == 401

        # Stale timestamp outside replay window (>300s) MUST be rejected
        stale_ts = str(int(time.time()) - 600)
        stale_sig = hmac.new(
            b"test_wh_secret_123", f"{stale_ts}.".encode("utf-8") + payload, hashlib.sha256
        ).hexdigest()
        stale = tc.post(
            "/api/webhooks/better-auth",
            content=payload,
            headers={
                "Content-Type": "application/json",
                "X-Smarttingo-Timestamp": stale_ts,
                "X-Smarttingo-Signature": f"sha256={stale_sig}",
            },
        )
        assert stale.status_code == 401


def test_multi_device_better_auth_shared_workspace_and_legacy_disabled(tmp_path: Path) -> None:
    with _build_client(tmp_path) as tc:
        # Legacy local endpoints must be disabled in unified Better Auth mode
        assert (
            tc.post(
                "/api/auth/register",
                json={"fullName": "A", "email": "a@example.com", "password": "password123"},
            ).status_code
            == 410
        )
        assert (
            tc.post(
                "/api/auth/login",
                json={"email": "a@example.com", "password": "password123"},
            ).status_code
            == 410
        )

        # Device 1 (Web) signs up & exchanges Better Auth session
        web_auth = tc.post(
            "/api/auth/better-auth/exchange",
            json={"sessionToken": "ba_sess_alice", "deviceId": "web_dev_1"},
        ).json()
        web_tok = web_auth["mcp"]["token"]

        # Web adds a task to synced snapshot
        snap = tc.get("/api/sync/snapshot", headers={"Authorization": f"Bearer {web_tok}"}).json()
        snap["tasks"].append(
            {
                "id": "t_web_to_desktop",
                "title": "Created on Web for Desktop",
                "description": "",
                "priority": 3,
                "category": snap["taskCategories"][0],
                "isCompleted": False,
                "date": "2026-12-17T10:00:00Z",
                "createdAt": "2026-12-17T10:00:00Z",
                "mediaPaths": [],
                "subtasks": [],
                "isPinned": True,
            }
        )
        assert (
            tc.put(
                "/api/sync/snapshot",
                headers={"Authorization": f"Bearer {web_tok}"},
                json=snap,
            ).status_code
            == 200
        )

        # Device 2 (Desktop) signs in with same Better Auth account
        desktop_auth = tc.post(
            "/api/auth/better-auth/exchange",
            json={"sessionToken": "ba_sess_alice", "deviceId": "desktop_dev_2"},
        ).json()
        desktop_tok = desktop_auth["mcp"]["token"]

        assert desktop_auth["user"]["id"] == web_auth["user"]["id"]
        assert desktop_auth["user"]["mcpSlug"] == web_auth["user"]["mcpSlug"]

        # Desktop loads exact same synced task list
        desk_snap = tc.get(
            "/api/sync/snapshot", headers={"Authorization": f"Bearer {desktop_tok}"}
        ).json()
        assert any(t["title"] == "Created on Web for Desktop" for t in desk_snap["tasks"])

        # Web token MUST STILL work concurrently while Desktop is signed in
        assert (
            tc.get("/api/sync/snapshot", headers={"Authorization": f"Bearer {web_tok}"}).status_code
            == 200
        )

        # Rotating credentials invalidates ALL previous device tokens
        rot = tc.post(
            "/api/users/me/mcp/rotate",
            headers={"Authorization": f"Bearer {desktop_tok}"},
            json={"rotateSlug": True, "rotateToken": True},
        )
        assert rot.status_code == 200
        assert (
            tc.get("/api/sync/snapshot", headers={"Authorization": f"Bearer {web_tok}"}).status_code
            == 401
        )
        assert (
            tc.get("/api/sync/snapshot", headers={"Authorization": f"Bearer {desktop_tok}"}).status_code
            == 401
        )
