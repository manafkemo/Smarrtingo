from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from smarttingo_mcp.api import create_app
from smarttingo_mcp.config import Settings


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    db_file = tmp_path / "test_smarttingo.db"
    settings = Settings(
        db_path=str(db_file),
        host="127.0.0.1",
        port=8787,
        public_base_url="http://testserver",
        cors_origins=["*"],
        allowed_hosts=["testserver", "testserver:*", "127.0.0.1:*", "localhost:*"],
        stateless_http=False,
    )
    app = create_app(settings=settings)
    with TestClient(app) as tc:
        yield tc


def _mcp_headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    headers = {
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
    }
    if extra:
        headers.update(extra)
    return headers


def _parse_mcp_response(resp) -> dict[str, Any]:
    content_type = resp.headers.get("content-type", "")
    if "application/json" in content_type:
        return resp.json()
    # Streamable HTTP SSE format: lines with "data: {...}"
    for line in resp.text.splitlines():
        if line.startswith("data: "):
            return json.loads(line[6:])
    raise AssertionError(f"Unexpected MCP response ({content_type}): {resp.text}")


def _mcp_initialize(tc: TestClient, path: str, headers: dict[str, str] | None = None) -> str:
    resp = tc.post(
        path,
        headers=_mcp_headers(headers),
        json={
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-03-26",
                "capabilities": {},
                "clientInfo": {"name": "pytest-agent", "version": "1.0.0"},
            },
        },
    )
    assert resp.status_code == 200, resp.text
    session_id = resp.headers.get("mcp-session-id")
    assert session_id
    # Send initialized notification
    notif_headers = _mcp_headers(headers)
    notif_headers["mcp-session-id"] = session_id
    notif_resp = tc.post(
        path,
        headers=notif_headers,
        json={"jsonrpc": "2.0", "method": "notifications/initialized"},
    )
    assert notif_resp.status_code in (200, 202)
    return session_id


def _mcp_call(
    tc: TestClient,
    path: str,
    session_id: str,
    method: str,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    req_id: int = 2,
) -> dict[str, Any]:
    req_headers = _mcp_headers(headers)
    req_headers["mcp-session-id"] = session_id
    resp = tc.post(
        path,
        headers=req_headers,
        json={
            "jsonrpc": "2.0",
            "id": req_id,
            "method": method,
            "params": params or {},
        },
    )
    assert resp.status_code == 200, resp.text
    return _parse_mcp_response(resp)


def test_health_and_plugin_manifest(client: TestClient) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    manifest = client.get("/.well-known/smarttingo-mcp.json")
    assert manifest.status_code == 200
    data = manifest.json()
    assert data["protocol"] == "mcp"
    assert "create_task" in data["tools"]
    assert "smarttingo://tasks/today" in data["resources"]


def test_guest_upgrade_registration_and_rotation(client: TestClient) -> None:
    # 1. Guest provision creates unique MCP slug + token
    g_resp = client.post(
        "/api/users/guest",
        json={"deviceId": "dev-abc-123", "fullName": "Alex Guest"},
    )
    assert g_resp.status_code == 200
    g_data = g_resp.json()
    guest_id = g_data["user"]["id"]
    guest_slug = g_data["user"]["mcpSlug"]
    guest_token = g_data["mcp"]["token"]
    assert guest_slug.startswith("smt_u_")
    assert guest_token.startswith("smt_tok_")

        # 2. Registering with same deviceId + guestToken upgrades guest workspace seamlessly
    reg_resp = client.post(
        "/api/auth/register",
        json={
            "fullName": "Alex Rivera",
            "email": "alex@example.com",
            "password": "supersecret123",
            "deviceId": "dev-abc-123",
            "guestToken": guest_token,
        },
    )
    assert reg_resp.status_code == 201
    r_data = reg_resp.json()
    assert r_data["user"]["id"] == guest_id
    assert r_data["user"]["isGuest"] is False
    assert r_data["user"]["email"] == "alex@example.com"

    # Duplicate email returns 409
    dup_resp = client.post(
        "/api/auth/register",
        json={
            "fullName": "Other",
            "email": "alex@example.com",
            "password": "password123",
        },
    )
    assert dup_resp.status_code == 409

    # Login returns fresh token and same user ID
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "alex@example.com", "password": "supersecret123"},
    )
    assert login_resp.status_code == 200
    fresh_token = login_resp.json()["mcp"]["token"]

    # Rotate slug + token invalidates old slug
    rot_resp = client.post(
        "/api/users/me/mcp/rotate",
        headers={"Authorization": f"Bearer {fresh_token}"},
        json={"rotateSlug": True, "rotateToken": True},
    )
    assert rot_resp.status_code == 200
    new_slug = rot_resp.json()["user"]["mcpSlug"]
    assert new_slug != guest_slug

    old_mcp_resp = client.post(
        f"/u/{guest_slug}/mcp",
        headers=_mcp_headers(),
        json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
    )
    assert old_mcp_resp.status_code == 404


def test_multi_tenant_mcp_isolation_and_tools(client: TestClient) -> None:
    # Provision User A and User B
    user_a = client.post(
        "/api/auth/register",
        json={"fullName": "Alice", "email": "alice@example.com", "password": "password123"},
    ).json()
    user_b = client.post(
        "/api/auth/register",
        json={"fullName": "Bob", "email": "bob@example.com", "password": "password123"},
    ).json()

    a_slug_path = f"/u/{user_a['user']['mcpSlug']}/mcp"
    b_token = user_b["mcp"]["token"]
    b_headers = {"Authorization": f"Bearer {b_token}"}

    # Unauthenticated /mcp must reject with 401
    unauth = client.post(
        "/mcp",
        headers=_mcp_headers(),
        json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
    )
    assert unauth.status_code == 401

    # Wrong Bearer token on User A's URL must reject with 401
    cross_auth = client.post(
        a_slug_path,
        headers=_mcp_headers(b_headers),
        json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
    )
    assert cross_auth.status_code == 401

    # Initialize MCP sessions for both Alice (via unique URL) and Bob (via Bearer /mcp)
    a_sess = _mcp_initialize(client, a_slug_path)
    b_sess = _mcp_initialize(client, "/mcp", headers=b_headers)

    # Alice lists tools
    tools_res = _mcp_call(client, a_slug_path, a_sess, "tools/list")
    tool_names = {t["name"] for t in tools_res["result"]["tools"]}
    assert {"create_task", "complete_task", "create_habit", "log_habit_progress", "get_productivity_summary"} <= tool_names

    # Alice creates a recurring task + subtasks + habit via MCP
    create_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {
            "name": "create_task",
            "arguments": {
                "title": "Alice Secret Roadmap",
                "priority": "high",
                "category_id": "work",
                "subtasks": ["Draft spec", "Review PR"],
                "repeat_frequency": "daily",
                "repeat_interval": 1,
            },
        },
        req_id=3,
    )
    created_task = json.loads(create_res["result"]["content"][0]["text"])
    task_id = created_task["id"]
    assert created_task["title"] == "Alice Secret Roadmap"
    assert len(created_task["subtasks"]) == 2

    # Alice completes the task -> generates next recurring task
    comp_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {"name": "complete_task", "arguments": {"task_id": task_id, "completed": True}},
        req_id=4,
    )
    comp_payload = json.loads(comp_res["result"]["content"][0]["text"])
    assert comp_payload["task"]["isCompleted"] is True
    assert comp_payload["nextRecurringTask"] is not None

    # Alice creates and logs a habit
    h_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {"name": "create_habit", "arguments": {"name": "Deep Work", "daily_target": 2}},
        req_id=5,
    )
    habit_id = json.loads(h_res["result"]["content"][0]["text"])["id"]

    prog_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {"name": "log_habit_progress", "arguments": {"habit_id": habit_id, "delta": 1}},
        req_id=6,
    )
    prog_payload = json.loads(prog_res["result"]["content"][0]["text"])
    assert prog_payload["currentValue"] == 1
    assert prog_payload["completed"] is False

    # Bob lists tasks via MCP -> MUST see 0 tasks (strict isolation!)
    b_tasks = _mcp_call(
        client,
        "/mcp",
        b_sess,
        "tools/call",
        {"name": "list_tasks", "arguments": {}},
        headers=b_headers,
        req_id=7,
    )
    b_tasks_payload = json.loads(b_tasks["result"]["content"][0]["text"])
    assert b_tasks_payload["count"] == 0

    # Bob tries to delete Alice's task -> MUST fail
    b_del = _mcp_call(
        client,
        "/mcp",
        b_sess,
        "tools/call",
        {"name": "delete_task", "arguments": {"task_id": task_id}},
        headers=b_headers,
        req_id=8,
    )
    assert b_del["result"]["isError"] is True

    # Alice reads MCP resource smarttingo://stats/productivity
    stats_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "resources/read",
        {"uri": "smarttingo://stats/productivity"},
        req_id=9,
    )
    stats = json.loads(stats_res["result"]["contents"][0]["text"])
    assert stats["totalTasks"] == 2
    assert stats["completedTasks"] == 1
    assert stats["totalHabits"] == 1


def test_rest_sync_snapshot_roundtrip(client: TestClient) -> None:
    user = client.post(
        "/api/users/guest",
        json={"deviceId": "flutter-web-1", "fullName": "Flutter User"},
    ).json()
    token = user["mcp"]["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Pull initial snapshot (has 10 default task categories)
    snap = client.get("/api/sync/snapshot", headers=headers).json()
    assert len(snap["taskCategories"]) == 10

    # Push a task from Flutter and verify AI agent sees it over MCP
    snap["tasks"].append(
        {
            "id": "t_sync_1",
            "title": "Synced from Flutter",
            "description": "Created in app",
            "priority": 2,
            "category": snap["taskCategories"][0],
            "isCompleted": False,
            "date": "2026-12-12T09:00:00Z",
            "createdAt": "2026-12-11T21:00:00Z",
            "mediaPaths": [],
            "subtasks": [],
            "isPinned": True,
        }
    )
    put_resp = client.put("/api/sync/snapshot", headers=headers, json=snap)
    assert put_resp.status_code == 200
    assert len(put_resp.json()["tasks"]) == 1

    mcp_path = f"/u/{user['user']['mcpSlug']}/mcp"
    sess = _mcp_initialize(client, mcp_path)
    res = _mcp_call(
        client,
        mcp_path,
        sess,
        "tools/call",
        {"name": "list_tasks", "arguments": {"pinned_only": True}},
    )
    payload = json.loads(res["result"]["content"][0]["text"])
    assert payload["count"] == 1
    assert payload["tasks"][0]["title"] == "Synced from Flutter"


def test_cross_tenant_idor_all_tools_resources_and_rest(client: TestClient) -> None:
    user_a = client.post(
        "/api/auth/register",
        json={"fullName": "Alice", "email": "alice.idor@example.com", "password": "password123"},
    ).json()
    user_b = client.post(
        "/api/auth/register",
        json={"fullName": "Bob", "email": "bob.idor@example.com", "password": "password123"},
    ).json()

    a_slug_path = f"/u/{user_a['user']['mcpSlug']}/mcp"
    b_headers = {"Authorization": f"Bearer {user_b['mcp']['token']}"}

    a_sess = _mcp_initialize(client, a_slug_path)
    b_sess = _mcp_initialize(client, "/mcp", headers=b_headers)

    # Alice creates category, task with subtask, and habit
    cat_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {"name": "create_category", "arguments": {"name": "AliceSecretCat", "color_hex": "#0F5257"}},
    )
    a_cat_id = json.loads(cat_res["result"]["content"][0]["text"])["id"]

    t_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {
            "name": "create_task",
            "arguments": {
                "title": "Alice Confidential Tax File",
                "category_id": a_cat_id,
                "subtasks": ["Encrypt PDF"],
            },
        },
    )
    a_task = json.loads(t_res["result"]["content"][0]["text"])
    a_task_id = a_task["id"]
    a_sub_id = a_task["subtasks"][0]["id"]

    h_res = _mcp_call(
        client,
        a_slug_path,
        a_sess,
        "tools/call",
        {"name": "create_habit", "arguments": {"name": "Alice Private Journal"}},
    )
    a_habit_id = json.loads(h_res["result"]["content"][0]["text"])["id"]

    # Bob tries every cross-tenant MCP tool targeting Alice's IDs -> MUST fail
    for tool_name, args in [
        ("get_task", {"task_id": a_task_id}),
        ("update_task", {"task_id": a_task_id, "title": "Hacked"}),
        ("complete_task", {"task_id": a_task_id, "completed": True}),
        ("add_subtask", {"task_id": a_task_id, "title": "Injected"}),
        ("toggle_subtask", {"task_id": a_task_id, "subtask_id": a_sub_id}),
        ("delete_task", {"task_id": a_task_id}),
        ("log_habit_progress", {"habit_id": a_habit_id, "delta": 1}),
        ("delete_habit", {"habit_id": a_habit_id}),
    ]:
        res = _mcp_call(
            client,
            "/mcp",
            b_sess,
            "tools/call",
            {"name": tool_name, "arguments": args},
            headers=b_headers,
        )
        assert res["result"]["isError"] is True, f"{tool_name} allowed cross-tenant access!"

    # Bob's read tools & all 6 MCP resources must contain zero Alice records
    b_cats = json.loads(
        _mcp_call(client, "/mcp", b_sess, "tools/call", {"name": "list_categories", "arguments": {}}, headers=b_headers)[
            "result"
        ]["content"][0]["text"]
    )
    assert all(c["id"] != a_cat_id for c in b_cats["categories"])

    b_habits = json.loads(
        _mcp_call(client, "/mcp", b_sess, "tools/call", {"name": "list_habits", "arguments": {}}, headers=b_headers)[
            "result"
        ]["content"][0]["text"]
    )
    assert b_habits["count"] == 0

    b_unblock = json.loads(
        _mcp_call(
            client,
            "/mcp",
            b_sess,
            "tools/call",
            {"name": "get_emergency_unblock_context", "arguments": {"task_id": a_task_id}},
            headers=b_headers,
        )["result"]["content"][0]["text"]
    )
    assert b_unblock["selectedTask"] is None
    assert b_unblock["topPendingAndOverdueTasks"] == []

    for uri in (
        "smarttingo://me",
        "smarttingo://tasks",
        "smarttingo://tasks/today",
        "smarttingo://categories",
        "smarttingo://habits",
        "smarttingo://stats/productivity",
    ):
        r = _mcp_call(client, "/mcp", b_sess, "resources/read", {"uri": uri}, headers=b_headers)
        txt = r["result"]["contents"][0]["text"]
        assert "Alice Confidential Tax File" not in txt
        assert "Alice Private Journal" not in txt
        assert "AliceSecretCat" not in txt

    # REST IDOR checks on Alice's task & habit + snapshot
    assert client.post(f"/api/tasks/{a_task_id}/complete", headers=b_headers).status_code == 404
    assert client.delete(f"/api/tasks/{a_task_id}", headers=b_headers).json()["deleted"] is False
    assert client.delete(f"/api/habits/{a_habit_id}", headers=b_headers).json()["deleted"] is False
    assert client.get("/api/sync/snapshot", headers=b_headers).json()["tasks"] == []


def test_guest_hijack_prevented_and_token_rotation_revokes(client: TestClient) -> None:
    victim = client.post(
        "/api/users/guest",
        json={"deviceId": "victim-dev-99", "fullName": "Victim Guest"},
    ).json()
    victim_token = victim["mcp"]["token"]
    victim_slug = victim["user"]["mcpSlug"]
    v_hdrs = {"Authorization": f"Bearer {victim_token}"}

    # Victim saves a secret task
    snap = client.get("/api/sync/snapshot", headers=v_hdrs).json()
    snap["tasks"].append(
        {
            "id": "v_task_1",
            "title": "Victim Private Note",
            "description": "",
            "priority": 1,
            "category": snap["taskCategories"][0],
            "isCompleted": False,
            "date": "2026-12-12T09:00:00Z",
            "createdAt": "2026-12-11T21:00:00Z",
            "mediaPaths": [],
            "subtasks": [],
            "isPinned": False,
        }
    )
    client.put("/api/sync/snapshot", headers=v_hdrs, json=snap)

    # Attacker tries to claim victim's deviceId without victim's guestToken
    attacker = client.post(
        "/api/auth/register",
        json={
            "fullName": "Attacker",
            "email": "attacker@example.com",
            "password": "password123",
            "deviceId": "victim-dev-99",
            "guestToken": "smt_tok_wrongtoken",
        },
    )
    assert attacker.status_code == 201
    att_data = attacker.json()
    assert att_data["user"]["id"] != victim["user"]["id"]
    assert att_data["user"]["mcpSlug"] != victim_slug
    assert client.get("/api/tasks", headers={"Authorization": f"Bearer {att_data['mcp']['token']}"}).json() == []

    # Victim still owns their original guest workspace & token
    v_tasks = client.get("/api/tasks", headers=v_hdrs)
    assert v_tasks.status_code == 200
    assert v_tasks.json()[0]["title"] == "Victim Private Note"

    # Victim rotates token -> old token immediately fails across REST & /mcp
    rot = client.post(
        "/api/users/me/mcp/rotate",
        headers=v_hdrs,
        json={"rotateSlug": True, "rotateToken": True},
    )
    assert rot.status_code == 200
    assert client.get("/api/users/me", headers=v_hdrs).status_code == 401
    assert client.get("/api/sync/snapshot", headers=v_hdrs).status_code == 401
    assert (
        client.post(
            "/mcp",
            headers=_mcp_headers(v_hdrs),
            json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
        ).status_code
        == 401
    )


def test_security_guards_headers_redaction_and_rate_limits(tmp_path: Path) -> None:
    from smarttingo_mcp.security import redact_sensitive_text

    # Redaction strips capability slugs and bearer tokens
    sample_log = 'POST /u/smt_u_AbCdEf12345/mcp Authorization: Bearer smt_tok_xyzSecret123'
    redacted = redact_sensitive_text(sample_log)
    assert "smt_u_AbCdEf12345" not in redacted
    assert "smt_tok_xyzSecret123" not in redacted

    settings = Settings(
        db_path=str(tmp_path / "sec_test.db"),
        host="127.0.0.1",
        port=8787,
        public_base_url="https://sync.smarttingo.test",
        cors_origins=["https://app.smarttingo.test"],
        allowed_hosts=["testserver", "testserver:*", "sync.smarttingo.test"],
        auth_rate_limit=4,
        mcp_rate_limit=20,
        rate_limit_window_seconds=60,
        max_request_bytes=4096,
    )
    with TestClient(create_app(settings=settings)) as tc:
        # Spoofed X-Forwarded-Host must NOT poison generated URLs
        man = tc.get(
            "/.well-known/smarttingo-mcp.json",
            headers={"X-Forwarded-Host": "evil.attacker.com", "X-Forwarded-Proto": "http"},
        )
        assert man.status_code == 200
        assert man.headers.get("x-content-type-options") == "nosniff"
        assert "evil.attacker.com" not in json.dumps(man.json())
        assert man.json()["endpoints"]["bearerMcp"] == "https://sync.smarttingo.test/mcp"

        # Oversized body triggers 413 Payload Too Large
        big_resp = tc.post(
            "/api/users/guest",
            content=b"{" + b" " * 5000 + b"}",
            headers={"Content-Type": "application/json"},
        )
        assert big_resp.status_code == 413

        # Auth rate limit kicks in cleanly after budget exhausted (4 total -> 5th returns 429)
        for _ in range(3):
            tc.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrongpassword"})
        limited = tc.post(
            "/api/auth/login", json={"email": "nobody@example.com", "password": "wrongpassword"}
        )
        assert limited.status_code == 429
        assert "retry-after" in {k.lower(): v for k, v in limited.headers.items()}
