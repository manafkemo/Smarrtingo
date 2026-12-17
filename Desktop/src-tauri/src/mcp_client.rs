use std::time::Duration;

use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::{
    AppState, Habit, HabitCategory, HabitCompletion, McpConfigState, Task, TaskCategory,
};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProvisionUserDto {
    id: String,
    full_name: String,
    email: Option<String>,
    is_guest: bool,
    mcp_slug: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProvisionMcpDto {
    mcp_url: String,
    bearer_mcp_url: String,
    token_prefix: String,
    token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AuthResponseDto {
    user: ProvisionUserDto,
    mcp: ProvisionMcpDto,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AuthConfigDto {
    auth_mode: String,
    better_auth_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotDto {
    pub tasks: Vec<Task>,
    pub task_categories: Vec<TaskCategory>,
    pub habits: Vec<Habit>,
    pub habit_categories: Vec<HabitCategory>,
    pub habit_completions: Vec<HabitCompletion>,
    pub updated_at: String,
}

fn normalize_base(url: &str) -> Result<String, String> {
    let trimmed = url.trim().trim_end_matches('/').to_string();
    let lower = trimmed.to_ascii_lowercase();
    let is_https = lower.starts_with("https://");
    let is_local_http = lower.starts_with("http://127.0.0.1")
        || lower.starts_with("http://localhost")
        || lower.starts_with("http://[::1]");
    if !is_https && !is_local_http {
        return Err(
            "Remote MCP server URL must use https:// (http:// is allowed only for localhost/127.0.0.1)."
                .to_string(),
        );
    }
    Ok(trimmed)
}

fn build_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))
}

async fn extract_safe_error(resp: reqwest::Response, fallback: &str) -> String {
    let status = resp.status();
    if let Ok(val) = resp.json::<serde_json::Value>().await {
        if let Some(detail) = val.get("detail").and_then(|v| v.as_str()) {
            let trimmed = detail.trim();
            if !trimmed.is_empty() {
                return format!("{fallback} ({status}): {}", trimmed.chars().take(200).collect::<String>());
            }
        }
    }
    format!("{fallback} ({status})")
}

fn apply_auth_dto(mcp: &mut McpConfigState, dto: AuthResponseDto) {
    mcp.user_id = Some(dto.user.id);
    mcp.full_name = dto.user.full_name;
    mcp.email = dto.user.email;
    mcp.is_guest = dto.user.is_guest;
    mcp.mcp_slug = Some(dto.user.mcp_slug);
    mcp.mcp_url = Some(dto.mcp.mcp_url);
    mcp.bearer_mcp_url = Some(dto.mcp.bearer_mcp_url);
    mcp.token_prefix = Some(dto.mcp.token_prefix);
    if let Some(tok) = dto.mcp.token {
        if !tok.is_empty() {
            mcp.token = Some(tok);
        }
    }
    mcp.is_connected = mcp.token.is_some();
    mcp.last_error = None;
}

pub async fn connect_or_provision(mcp: &mut McpConfigState) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url)?;
    let client = build_http_client()?;

    if let Ok(cfg_resp) = client.get(format!("{base}/api/auth/config")).send().await {
        if cfg_resp.status().is_success() {
            if let Ok(cfg) = cfg_resp.json::<AuthConfigDto>().await {
                mcp.auth_mode = cfg.auth_mode;
                mcp.better_auth_url = cfg.better_auth_url;
            }
        }
    }

    if let Some(token) = mcp.token.clone().filter(|t| !t.is_empty()) {
        let resp = client
            .get(format!("{base}/api/users/me"))
            .bearer_auth(token)
            .send()
            .await
            .map_err(|e| format!("MCP server unreachable: {e}"))?;
        if resp.status().is_success() {
            let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
            apply_auth_dto(mcp, dto);
            return Ok(());
        }
    }

    let resp = client
        .post(format!("{base}/api/users/guest"))
        .json(&json!({
            "deviceId": mcp.device_id,
            "fullName": mcp.full_name,
        }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(extract_safe_error(resp, "Provision failed").await);
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    apply_auth_dto(mcp, dto);
    if mcp.token.is_none() {
        mcp.is_connected = false;
        mcp.last_error = Some(
            "Workspace already exists on server; sign in or reset device ID to obtain a fresh token."
                .into(),
        );
    }
    Ok(())
}

async fn resolve_better_auth_base(
    client: &reqwest::Client,
    mcp_base: &str,
    mcp: &mut McpConfigState,
) -> Result<String, String> {
    if let Ok(cfg_resp) = client.get(format!("{mcp_base}/api/auth/config")).send().await {
        if cfg_resp.status().is_success() {
            if let Ok(cfg) = cfg_resp.json::<AuthConfigDto>().await {
                mcp.auth_mode = cfg.auth_mode;
                if cfg.better_auth_url.is_some() {
                    mcp.better_auth_url = cfg.better_auth_url;
                }
            }
        }
    }
    let raw = mcp
        .better_auth_url
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(mcp.base_url.as_str());
    normalize_base(raw)
}

fn extract_ba_session_token(
    headers: &reqwest::header::HeaderMap,
    body: &serde_json::Value,
) -> Option<String> {
    if let Some(tok) = body.get("token").and_then(|v| v.as_str()) {
        if !tok.trim().is_empty() {
            return Some(tok.trim().to_string());
        }
    }
    if let Some(hdr) = headers.get("set-auth-token").and_then(|v| v.to_str().ok()) {
        if !hdr.trim().is_empty() {
            return Some(hdr.trim().to_string());
        }
    }
    None
}

async fn extract_ba_error(resp: reqwest::Response, fallback: &str) -> String {
    let status = resp.status();
    if let Ok(val) = resp.json::<serde_json::Value>().await {
        if let Some(msg) = val
            .get("message")
            .or_else(|| val.get("detail"))
            .and_then(|v| v.as_str())
        {
            let trimmed = msg.trim();
            if !trimmed.is_empty() {
                return format!("{fallback} ({status}): {trimmed}");
            }
        }
    }
    format!("{fallback} ({status})")
}

pub async fn register_user(
    mcp: &mut McpConfigState,
    full_name: &str,
    email: &str,
    password: &str,
) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url)?;
    let client = build_http_client()?;
    let ba_base = resolve_better_auth_base(&client, &base, mcp).await?;

    let resp = client
        .post(format!("{ba_base}/api/auth/sign-up/email"))
        .header("Origin", "http://tauri.localhost")
        .json(&json!({
            "name": full_name.trim(),
            "email": email.trim(),
            "password": password,
        }))
        .send()
        .await
        .map_err(|e| format!("Better Auth server unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(extract_ba_error(resp, "Better Auth Sign Up failed").await);
    }

    let headers = resp.headers().clone();
    let body: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let ba_token = extract_ba_session_token(&headers, &body)
        .ok_or_else(|| "Better Auth did not return a session token.".to_string())?;

    mcp.better_auth_session_token = Some(ba_token.clone());
    exchange_better_auth(mcp, &ba_token).await
}

pub async fn login_user(
    mcp: &mut McpConfigState,
    email: &str,
    password: &str,
) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url)?;
    let client = build_http_client()?;
    let ba_base = resolve_better_auth_base(&client, &base, mcp).await?;

    let resp = client
        .post(format!("{ba_base}/api/auth/sign-in/email"))
        .header("Origin", "http://tauri.localhost")
        .json(&json!({
            "email": email.trim(),
            "password": password,
        }))
        .send()
        .await
        .map_err(|e| format!("Better Auth server unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(extract_ba_error(resp, "Better Auth Sign In failed").await);
    }

    let headers = resp.headers().clone();
    let body: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let ba_token = extract_ba_session_token(&headers, &body)
        .ok_or_else(|| "Better Auth did not return a session token.".to_string())?;

    mcp.better_auth_session_token = Some(ba_token.clone());
    exchange_better_auth(mcp, &ba_token).await
}

pub async fn logout_better_auth(mcp: &McpConfigState) -> Result<(), String> {
    let Some(ba_tok) = mcp.better_auth_session_token.as_deref() else {
        return Ok(());
    };
    let ba_raw = mcp
        .better_auth_url
        .as_deref()
        .unwrap_or(mcp.base_url.as_str());
    let ba_base = normalize_base(ba_raw)?;
    let client = build_http_client()?;
    let _ = client
        .post(format!("{ba_base}/api/auth/sign-out"))
        .header("Origin", "http://tauri.localhost")
        .bearer_auth(ba_tok)
        .json(&json!({}))
        .send()
        .await;
    Ok(())
}

pub async fn rotate_credentials(mcp: &mut McpConfigState) -> Result<(), String> {
    let token = mcp
        .token
        .clone()
        .ok_or_else(|| "Connect to MCP server first.".to_string())?;
    let base = normalize_base(&mcp.base_url)?;
    let client = build_http_client()?;
    let resp = client
        .post(format!("{base}/api/users/me/mcp/rotate"))
        .bearer_auth(token)
        .json(&json!({ "rotateSlug": true, "rotateToken": true }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(extract_safe_error(resp, "Rotate failed").await);
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    apply_auth_dto(mcp, dto);
    Ok(())
}

pub async fn exchange_better_auth(
    mcp: &mut McpConfigState,
    session_token: &str,
) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url)?;
    let client = build_http_client()?;
    let cleaned = session_token.trim();
    let guest_token = if mcp.is_guest { mcp.token.clone() } else { None };
    let resp = client
        .post(format!("{base}/api/auth/better-auth/exchange"))
        .json(&json!({
            "sessionToken": cleaned,
            "deviceId": mcp.device_id,
            "guestToken": guest_token,
        }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(extract_safe_error(resp, "Better Auth exchange failed").await);
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    mcp.better_auth_session_token = Some(cleaned.to_string());
    apply_auth_dto(mcp, dto);
    Ok(())
}

pub async fn delete_remote_account(mcp: &McpConfigState) -> Result<(), String> {
    let client = build_http_client()?;
    let mut deleted_via_ba = false;
    if let Some(ba_tok) = mcp.better_auth_session_token.as_deref() {
        let ba_raw = mcp
            .better_auth_url
            .as_deref()
            .unwrap_or(mcp.base_url.as_str());
        if let Ok(ba_base) = normalize_base(ba_raw) {
            if let Ok(resp) = client
                .post(format!("{ba_base}/api/auth/delete-user"))
                .header("Origin", "http://tauri.localhost")
                .bearer_auth(ba_tok)
                .json(&json!({}))
                .send()
                .await
            {
                deleted_via_ba = resp.status().is_success();
            }
        }
    }
    if deleted_via_ba {
        return Ok(());
    }
    let Some(token) = mcp.token.clone() else {
        return Ok(());
    };
    let base = normalize_base(&mcp.base_url)?;
    let resp = client
        .delete(format!("{base}/api/users/me"))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() && resp.status().as_u16() != 401 {
        return Err(format!("Delete account failed ({})", resp.status()));
    }
    Ok(())
}

pub async fn push_snapshot(state: &AppState) -> Result<String, String> {
    let token = state
        .mcp
        .token
        .clone()
        .ok_or_else(|| "MCP token not configured.".to_string())?;
    let base = normalize_base(&state.mcp.base_url)?;
    let payload = SnapshotDto {
        tasks: state.tasks.clone(),
        task_categories: state.task_categories.clone(),
        habits: state.habits.clone(),
        habit_categories: state.habit_categories.clone(),
        habit_completions: state.habit_completions.clone(),
        updated_at: Utc::now().to_rfc3339(),
    };

    let client = build_http_client()?;
    let resp = client
        .put(format!("{base}/api/sync/snapshot"))
        .bearer_auth(token)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Sync push failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Sync push failed ({})", resp.status()));
    }
    Ok(Utc::now().to_rfc3339())
}

pub async fn pull_snapshot(mcp: &McpConfigState) -> Result<SnapshotDto, String> {
    let token = mcp
        .token
        .clone()
        .ok_or_else(|| "MCP token not configured.".to_string())?;
    let base = normalize_base(&mcp.base_url)?;
    let client = build_http_client()?;
    let resp = client
        .get(format!("{base}/api/sync/snapshot"))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Sync pull failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Sync pull failed ({})", resp.status()));
    }
    resp.json::<SnapshotDto>().await.map_err(|e| e.to_string())
}

pub fn build_agent_prompt(
    mcp: &McpConfigState,
    template: &str,
    include_token: bool,
) -> String {
    let base = normalize_base(&mcp.base_url).unwrap_or_else(|_| mcp.base_url.trim().to_string());
    let url = mcp
        .mcp_url
        .clone()
        .unwrap_or_else(|| format!("{base}/u/<your_mcp_slug>/mcp"));
    let bearer_url = mcp
        .bearer_mcp_url
        .clone()
        .unwrap_or_else(|| format!("{base}/mcp"));
    let token_str = if include_token {
        mcp.token.clone().unwrap_or_else(|| {
            format!(
                "{}<your_token>",
                mcp.token_prefix.as_deref().unwrap_or("smt_tok_")
            )
        })
    } else {
        "<INSERT_YOUR_BEARER_TOKEN>".to_string()
    };

    let goal_block = match template {
        "planner" => "Once connected, read `smarttingo://tasks/today`, `smarttingo://habits`, and `smarttingo://stats/productivity`, then create a prioritized plan for my day.",
        "breakdown" => "Once connected, call `list_categories`, ask me for a goal I want to accomplish, and break it into actionable tasks with subtasks using `create_task`.",
        _ => "Once connected, confirm the connection by calling `list_tasks` and `list_habits`, and give me a quick summary of my workspace.",
    };

    format!(
        "Connect to my personal Smarttingo productivity workspace using Model Context Protocol (MCP) over Streamable HTTP.\n\n\
Connection Options (use whichever your client supports):\n\
1) Per-User Unique MCP URL (no auth header needed):\n   URL: {url}\n   Transport: streamable-http\n\n\
2) Standard Bearer Auth Endpoint:\n   URL: {bearer_url}\n   Header: Authorization: Bearer {token_str}\n   Transport: streamable-http\n\n\
Available Capabilities:\n\
- Tasks: list_tasks, get_task, create_task, update_task, complete_task, add_subtask, toggle_subtask, delete_task\n\
- Categories: list_categories, create_category\n\
- Habits: list_habits, create_habit, log_habit_progress, delete_habit\n\
- Analytics & Coaching: get_productivity_summary, get_emergency_unblock_context\n\
- Resources: smarttingo://me, smarttingo://tasks, smarttingo://tasks/today, smarttingo://categories, smarttingo://habits, smarttingo://stats/productivity\n\n\
Task:\n{goal_block}"
    )
}
