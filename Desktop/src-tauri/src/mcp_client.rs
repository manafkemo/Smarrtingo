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

fn normalize_base(url: &str) -> String {
    url.trim().trim_end_matches('/').to_string()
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
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();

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
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Provision failed ({status}): {text}"));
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

pub async fn register_user(
    mcp: &mut McpConfigState,
    full_name: &str,
    email: &str,
    password: &str,
) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();
    let resp = client
        .post(format!("{base}/api/auth/register"))
        .json(&json!({
            "fullName": full_name,
            "email": email,
            "password": password,
            "deviceId": mcp.device_id,
        }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Register failed: {text}"));
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    apply_auth_dto(mcp, dto);
    Ok(())
}

pub async fn login_user(
    mcp: &mut McpConfigState,
    email: &str,
    password: &str,
) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();
    let resp = client
        .post(format!("{base}/api/auth/login"))
        .json(&json!({ "email": email, "password": password }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Login failed: {text}"));
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    apply_auth_dto(mcp, dto);
    Ok(())
}

pub async fn rotate_credentials(mcp: &mut McpConfigState) -> Result<(), String> {
    let token = mcp
        .token
        .clone()
        .ok_or_else(|| "Connect to MCP server first.".to_string())?;
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();
    let resp = client
        .post(format!("{base}/api/users/me/mcp/rotate"))
        .bearer_auth(token)
        .json(&json!({ "rotateSlug": true, "rotateToken": true }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Rotate failed: {text}"));
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    apply_auth_dto(mcp, dto);
    Ok(())
}

pub async fn exchange_better_auth(
    mcp: &mut McpConfigState,
    session_token: &str,
) -> Result<(), String> {
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();
    let resp = client
        .post(format!("{base}/api/auth/better-auth/exchange"))
        .json(&json!({
            "sessionToken": session_token.trim(),
            "deviceId": mcp.device_id,
        }))
        .send()
        .await
        .map_err(|e| format!("MCP server unreachable: {e}"))?;

    if !resp.status().is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("Better Auth exchange failed: {text}"));
    }

    let dto: AuthResponseDto = resp.json().await.map_err(|e| e.to_string())?;
    apply_auth_dto(mcp, dto);
    Ok(())
}

pub async fn delete_remote_account(mcp: &McpConfigState) -> Result<(), String> {
    let Some(token) = mcp.token.clone() else {
        return Ok(());
    };
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();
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
    let base = normalize_base(&state.mcp.base_url);
    let payload = SnapshotDto {
        tasks: state.tasks.clone(),
        task_categories: state.task_categories.clone(),
        habits: state.habits.clone(),
        habit_categories: state.habit_categories.clone(),
        habit_completions: state.habit_completions.clone(),
        updated_at: Utc::now().to_rfc3339(),
    };

    let client = reqwest::Client::new();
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
    let base = normalize_base(&mcp.base_url);
    let client = reqwest::Client::new();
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
    let base = normalize_base(&mcp.base_url);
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
