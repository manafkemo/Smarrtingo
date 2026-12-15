# Smarttingo Multi-Tenant MCP Server

A production-structured **Model Context Protocol (MCP)** server and REST Sync backend for **Smarttingo**, built with Python `mcp` (`MCPServer`), FastAPI, and SQLite (with a repository abstraction ready for Supabase/PostgreSQL).

## Key Capabilities

1. **Works With Any AI Agent**:
   - **Streamable HTTP** (`/mcp` with Bearer token, AND unique per-user URL `/u/{mcpSlug}/mcp` for bots/clients without custom header support).
   - **stdio transport** (`smarttingo-mcp stdio --token <token>`) for local desktop plugins.
   - **AI Plugin Discovery Manifest** at `GET /.well-known/smarttingo-mcp.json` and `GET /api/plugin/manifest`.

2. **Per-User Unique MCP Isolation (Multi-Tenant)**:
   - Every user (guest or registered) automatically receives:
     - A unique high-entropy MCP endpoint URL: `/u/smt_u_.../mcp`
     - A unique secret Bearer token: `smt_tok_...` (stored SHA-256 hashed in SQLite)
   - Every MCP tool, resource, prompt, and sync endpoint is strictly isolated by `user_id`.
   - Users can rotate their `mcpSlug` and/or `mcpToken` at any time via `POST /api/users/me/mcp/rotate`.

3. **Sign-Up Ready**:
   - `POST /api/users/guest` provisions a device workspace immediately.
   - `POST /api/auth/register` upgrades an existing guest workspace (matching `deviceId`) or creates a brand-new user with unique MCP credentials.
   - `POST /api/auth/login` authenticates and refreshes credentials.

4. **MCP Tools, Resources & Prompts**:
   - **Tools**: `list_tasks`, `get_task`, `create_task`, `update_task`, `complete_task` (with recurring task scheduling), `add_subtask`, `toggle_subtask`, `delete_task`, `list_categories`, `create_category`, `list_habits`, `create_habit`, `log_habit_progress`, `delete_habit`, `get_productivity_summary`, `get_emergency_unblock_context`.
   - **Resources**: `smarttingo://me`, `smarttingo://tasks`, `smarttingo://tasks/today`, `smarttingo://categories`, `smarttingo://habits`, `smarttingo://stats/productivity`.
   - **Prompts**: `plan_my_day`, `break_down_goal`, `emergency_unblock`.

## Running Locally

```bash
cd mcp_server
uv sync
uv run smarttingo-mcp serve
# Server listens on http://127.0.0.1:8787
```

For local stdio agents:

```bash
uv run smarttingo-mcp stdio --token smt_tok_...
```

## Running Tests

```bash
cd mcp_server
uv run pytest -v
```

## Swapping SQLite for Supabase / PostgreSQL Later

Implement `SmarttingoRepository` in `src/smarttingo_mcp/repository/base.py` using Postgres/Supabase and pass it into `create_app(repo=...)` in `api.py`.
