# Smarttingo Multi-Platform Sync Architecture

All interactive UI screens and domain models for **Tauri Desktop (`Desktop/`)** and **Web App (`webapp/`)** live in **`shared/app/`** (`@smarttingo/app`).

## Where Changes Go

- **All Platforms (Desktop + Web UI, tasks, matrix, calendar, habits, timer, onboarding, MCP sheet, share modal, styles):**
  - Edit **`shared/app/`** -> immediately updates both `Desktop/` and `webapp/`.
  - Keep **Flutter (`lib/`)** and **Backend (`mcp_server/`)** in sync whenever task/habit models, recurrence rules, or MCP endpoints change.
- **Web-Only Changes (when explicitly scoped to Web):**
  - Edit **`webapp/src/`** (e.g., `webapp/src/platform/webStorage.ts`, `webapp/src/platform/webAdapter.ts`, `webapp/index.html`, web-specific overrides).
- **Desktop-Only Changes (when explicitly scoped to Tauri/Rust):**
  - Edit **`Desktop/src/`** or **`Desktop/src-tauri/`** (`Desktop/src/api.ts`, Rust IPC commands, Tauri config).
- **Mobile/Flutter-Only Changes:**
  - Edit **`lib/`**.

## Platform Adapters

| Platform | Entry Point | Storage Engine | MCP & Better Auth |
| :--- | :--- | :--- | :--- |
| **Web App** (`webapp/`) | `webapp/src/main.tsx` | IndexedDB (`smarttingo_web_db`) + `localStorage` fallback | Direct HTTP `fetch` -> `mcp_server/` |
| **Desktop** (`Desktop/`) | `Desktop/src/App.tsx` | Rust Tauri local JSON store (`Desktop/src-tauri/`) | Rust `reqwest` (`mcp_client.rs`) -> `mcp_server/` |
| **Flutter** (`lib/`) | `lib/main.dart` | SharedPreferences + local providers | `lib/services/mcp_sync_service.dart` -> `mcp_server/` |
