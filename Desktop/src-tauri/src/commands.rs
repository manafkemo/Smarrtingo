use chrono::{Duration, Local, NaiveDate, Utc};
use serde::Deserialize;
use tauri::State;
use uuid::Uuid;

use crate::ai;
use crate::analytics;
use crate::mcp_client;
use crate::models::{
    AiAssistantResponse, AppState, CalendarOccurrence, EmergencyActionResult, FocusSession, Habit,
    HabitCategory, HabitCompletion, ProductivityAnalytics, RepeatConfig, SubTask, Task,
    TaskCategory,
};
use crate::recurrence::{get_next_occurrence, get_occurrences_on_day, parse_datetime_flexible};
use crate::storage::AppStorage;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub priority: i32,
    pub category_id: String,
    pub date: String,
    pub end_time: Option<String>,
    #[serde(default)]
    pub subtasks: Vec<String>,
    pub repeat_config: Option<RepeatConfig>,
    #[serde(default)]
    pub media_paths: Vec<String>,
    #[serde(default)]
    pub is_pinned: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateHabitInput {
    pub name: String,
    pub category: Option<String>,
    #[serde(default = "default_target")]
    pub daily_target: i32,
    #[serde(default)]
    pub frequency: i32,
    #[serde(default = "default_days")]
    pub selected_days: Vec<i32>,
    pub color_value: i64,
    pub icon_code_point: i64,
}

fn default_target() -> i32 {
    1
}

fn default_days() -> Vec<i32> {
    vec![1, 2, 3, 4, 5, 6, 7]
}

fn resolve_task_category(categories: &[TaskCategory], category_id: &str) -> TaskCategory {
    if category_id == "today" {
        return TaskCategory::today_category();
    }
    categories
        .iter()
        .find(|c| c.id == category_id)
        .cloned()
        .unwrap_or_else(TaskCategory::today_category)
}

#[tauri::command]
pub fn get_app_state(storage: State<'_, AppStorage>) -> Result<AppState, String> {
    let guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn get_productivity_analytics(
    storage: State<'_, AppStorage>,
) -> Result<ProductivityAnalytics, String> {
    let guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    Ok(analytics::compute_analytics(&guard))
}

#[tauri::command]
pub fn complete_onboarding(
    storage: State<'_, AppStorage>,
    completed: bool,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.onboarding_completed = completed;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn toggle_theme(storage: State<'_, AppStorage>, dark_mode: bool) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.dark_mode = dark_mode;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn set_mcp_banner_dismissed(
    storage: State<'_, AppStorage>,
    dismissed: bool,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.mcp.banner_dismissed = dismissed;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn save_ai_settings(
    storage: State<'_, AppStorage>,
    gemini_api_key: String,
    deepseek_api_key: String,
    preferred_provider: String,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.ai.gemini_api_key = gemini_api_key.trim().to_string();
    guard.ai.deepseek_api_key = deepseek_api_key.trim().to_string();
    guard.ai.preferred_provider = preferred_provider;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn update_user_profile(
    storage: State<'_, AppStorage>,
    full_name: String,
    email: Option<String>,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    if !full_name.trim().is_empty() {
        guard.mcp.full_name = full_name.trim().to_string();
    }
    guard.mcp.email = email.map(|e| e.trim().to_string()).filter(|e| !e.is_empty());
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn create_task(
    storage: State<'_, AppStorage>,
    input: CreateTaskInput,
) -> Result<AppState, String> {
    if input.title.trim().is_empty() {
        return Err("Task title cannot be empty.".into());
    }
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let category = resolve_task_category(&guard.task_categories, &input.category_id);
    let now = Utc::now().to_rfc3339();
    let subtasks = input
        .subtasks
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(|title| SubTask {
            id: format!("sub_{}", Uuid::new_v4()),
            title,
            is_completed: false,
        })
        .collect();

    let task = Task {
        id: format!("tsk_{}", Uuid::new_v4()),
        title: input.title.trim().to_string(),
        description: input.description,
        priority: input.priority.clamp(0, 3),
        category,
        is_completed: false,
        date: input.date,
        created_at: now,
        end_time: input.end_time,
        completed_at: None,
        media_paths: input.media_paths,
        subtasks,
        repeat_config: input.repeat_config,
        is_pinned: input.is_pinned,
    };
    guard.tasks.push(task);
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn update_task(storage: State<'_, AppStorage>, task: Task) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let Some(existing) = guard.tasks.iter_mut().find(|t| t.id == task.id) else {
        return Err("Task not found.".into());
    };
    *existing = task;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn delete_task(storage: State<'_, AppStorage>, task_id: String) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.tasks.retain(|t| t.id != task_id);
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn toggle_task_pin(storage: State<'_, AppStorage>, task_id: String) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    if let Some(task) = guard.tasks.iter_mut().find(|t| t.id == task_id) {
        task.is_pinned = !task.is_pinned;
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn toggle_task_completion(
    storage: State<'_, AppStorage>,
    task_id: String,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let Some(idx) = guard.tasks.iter().position(|t| t.id == task_id) else {
        return Err("Task not found.".into());
    };

    let task = guard.tasks[idx].clone();
    let now_completed = !task.is_completed;
    let now_iso = Utc::now().to_rfc3339();

    let mut next_repeat_task: Option<Task> = None;
    let mut updated_repeat = task.repeat_config.clone();

    if now_completed && task.repeat_config.is_some() {
        if let Some(next_date_iso) = get_next_occurrence(&task) {
            let new_end_time = match (&task.end_time, parse_datetime_flexible(&task.date), parse_datetime_flexible(&next_date_iso)) {
                (Some(end_str), Some(orig_dt), Some(next_dt)) => {
                    parse_datetime_flexible(end_str).map(|end_dt| {
                        let span = end_dt - orig_dt;
                        (next_dt + span).to_rfc3339()
                    })
                }
                _ => None,
            };

            let mut next_cfg = task.repeat_config.clone();
            if let Some(ref mut cfg) = next_cfg {
                if let Some(occ) = cfg.occurrences {
                    cfg.occurrences = Some(occ - 1);
                }
            }

            next_repeat_task = Some(Task {
                id: format!("{}_repeat", Uuid::new_v4()),
                title: task.title.clone(),
                description: task.description.clone(),
                priority: task.priority,
                category: task.category.clone(),
                is_completed: false,
                date: next_date_iso,
                created_at: now_iso.clone(),
                end_time: new_end_time,
                completed_at: None,
                media_paths: task.media_paths.clone(),
                subtasks: task
                    .subtasks
                    .iter()
                    .map(|s| SubTask {
                        id: s.id.clone(),
                        title: s.title.clone(),
                        is_completed: false,
                    })
                    .collect(),
                repeat_config: next_cfg,
                is_pinned: task.is_pinned,
            });
            updated_repeat = None;
        }
    }

    guard.tasks[idx].is_completed = now_completed;
    guard.tasks[idx].completed_at = if now_completed { Some(now_iso) } else { None };
    guard.tasks[idx].repeat_config = updated_repeat;

    if let Some(next_task) = next_repeat_task {
        guard.tasks.push(next_task);
    }

    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn toggle_subtask_completion(
    storage: State<'_, AppStorage>,
    task_id: String,
    subtask_id: String,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    if let Some(task) = guard.tasks.iter_mut().find(|t| t.id == task_id) {
        if let Some(sub) = task.subtasks.iter_mut().find(|s| s.id == subtask_id) {
            sub.is_completed = !sub.is_completed;
        }
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn add_subtask(
    storage: State<'_, AppStorage>,
    task_id: String,
    title: String,
) -> Result<AppState, String> {
    if title.trim().is_empty() {
        return Err("Subtask title cannot be empty.".into());
    }
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    if let Some(task) = guard.tasks.iter_mut().find(|t| t.id == task_id) {
        task.subtasks.push(SubTask {
            id: format!("sub_{}", Uuid::new_v4()),
            title: title.trim().to_string(),
            is_completed: false,
        });
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn create_task_category(
    storage: State<'_, AppStorage>,
    name: String,
    color_value: i64,
    icon_code_point: i64,
) -> Result<AppState, String> {
    if name.trim().is_empty() {
        return Err("Category name cannot be empty.".into());
    }
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.task_categories.push(TaskCategory {
        id: format!("cat_{}", Uuid::new_v4()),
        name: name.trim().to_string(),
        icon_code_point,
        icon_font_family: Some("MaterialIcons".into()),
        icon_font_package: None,
        color_value,
    });
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn update_task_category(
    storage: State<'_, AppStorage>,
    category: TaskCategory,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    if let Some(existing) = guard
        .task_categories
        .iter_mut()
        .find(|c| c.id == category.id)
    {
        *existing = category.clone();
    }
    for task in &mut guard.tasks {
        if task.category.id == category.id {
            task.category = category.clone();
        }
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn delete_task_category(
    storage: State<'_, AppStorage>,
    category_id: String,
) -> Result<AppState, String> {
    let default_ids: Vec<String> = TaskCategory::defaults()
        .into_iter()
        .map(|c| c.id)
        .collect();
    if default_ids.contains(&category_id) {
        return Err("Default categories cannot be deleted.".into());
    }
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.task_categories.retain(|c| c.id != category_id);
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn create_habit(
    storage: State<'_, AppStorage>,
    input: CreateHabitInput,
) -> Result<AppState, String> {
    if input.name.trim().is_empty() {
        return Err("Habit name cannot be empty.".into());
    }
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;

    let category = input
        .category
        .map(|c| c.trim().to_string())
        .filter(|c| !c.is_empty());

    if let Some(cat_name) = &category {
        let exists = guard
            .habit_categories
            .iter()
            .any(|c| c.name.eq_ignore_ascii_case(cat_name));
        if !exists {
            guard.habit_categories.push(HabitCategory {
                id: format!("hcat_{}", Uuid::new_v4()),
                name: cat_name.clone(),
                icon_code_point: input.icon_code_point,
            });
        }
    }

    guard.habits.push(Habit {
        id: Uuid::new_v4().to_string(),
        name: input.name.trim().to_string(),
        category,
        daily_target: input.daily_target.clamp(1, 10),
        frequency: input.frequency.clamp(0, 1),
        selected_days: if input.selected_days.is_empty() {
            vec![1, 2, 3, 4, 5, 6, 7]
        } else {
            input.selected_days
        },
        color_value: input.color_value,
        icon_code_point: input.icon_code_point,
        created_at: Utc::now().to_rfc3339(),
    });
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn update_habit(storage: State<'_, AppStorage>, habit: Habit) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    if let Some(existing) = guard.habits.iter_mut().find(|h| h.id == habit.id) {
        *existing = habit;
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn delete_habit(storage: State<'_, AppStorage>, habit_id: String) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.habits.retain(|h| h.id != habit_id);
    guard.habit_completions.retain(|c| c.habit_id != habit_id);
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

fn today_midnight_iso() -> String {
    let today = Local::now().date_naive();
    format!("{today}T00:00:00.000")
}

#[tauri::command]
pub fn increment_habit_progress(
    storage: State<'_, AppStorage>,
    habit_id: String,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let Some(habit) = guard.habits.iter().find(|h| h.id == habit_id).cloned() else {
        return Err("Habit not found.".into());
    };

    let today = Local::now().date_naive();
    let today_iso = today_midnight_iso();
    let idx = guard.habit_completions.iter().position(|c| {
        c.habit_id == habit_id && analytics::habit_date_key(&c.date) == Some(today)
    });

    if let Some(i) = idx {
        let cur = guard.habit_completions[i].current_value;
        if cur < habit.daily_target.max(1) {
            guard.habit_completions[i].current_value = cur + 1;
        } else {
            guard.habit_completions.remove(i);
        }
    } else {
        guard.habit_completions.push(HabitCompletion {
            habit_id,
            date: today_iso,
            current_value: 1,
            status: 0,
        });
    }

    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn set_habit_completion_value(
    storage: State<'_, AppStorage>,
    habit_id: String,
    value: i32,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let Some(habit) = guard.habits.iter().find(|h| h.id == habit_id).cloned() else {
        return Err("Habit not found.".into());
    };
    let clamped = value.clamp(0, habit.daily_target.max(1));
    let today = Local::now().date_naive();
    let idx = guard.habit_completions.iter().position(|c| {
        c.habit_id == habit_id && analytics::habit_date_key(&c.date) == Some(today)
    });

    if clamped == 0 {
        if let Some(i) = idx {
            guard.habit_completions.remove(i);
        }
    } else if let Some(i) = idx {
        guard.habit_completions[i].current_value = clamped;
    } else {
        guard.habit_completions.push(HabitCompletion {
            habit_id,
            date: today_midnight_iso(),
            current_value: clamped,
            status: 0,
        });
    }

    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn record_focus_session(
    storage: State<'_, AppStorage>,
    task_type: String,
    duration_minutes: i32,
) -> Result<AppState, String> {
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let mins = duration_minutes.max(1);
    guard.focus_sessions.push(FocusSession {
        id: format!("foc_{}", Uuid::new_v4()),
        task_type,
        duration_minutes: mins,
        xp_earned: mins * 10,
        completed_at: Utc::now().to_rfc3339(),
    });
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn get_calendar_day_occurrences(
    storage: State<'_, AppStorage>,
    date_ymd: String,
) -> Result<Vec<CalendarOccurrence>, String> {
    let target_day = NaiveDate::parse_from_str(&date_ymd, "%Y-%m-%d")
        .map_err(|_| "Invalid YYYY-MM-DD date.".to_string())?;
    let guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;

    let mut out = Vec::new();
    for task in &guard.tasks {
        if let Some(occ_iso) = get_occurrences_on_day(task, target_day) {
            let base_day = parse_datetime_flexible(&task.date).map(|dt| dt.date_naive());
            let is_projected = base_day != Some(target_day);
            out.push(CalendarOccurrence {
                task: task.clone(),
                occurrence_date: occ_iso,
                is_projected_repeat: is_projected,
            });
        }
    }
    Ok(out)
}

#[tauri::command]
pub async fn ai_chat_assistant(
    storage: State<'_, AppStorage>,
    prompt: String,
) -> Result<AiAssistantResponse, String> {
    let (ai_cfg, summary) = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        let summary = guard
            .tasks
            .iter()
            .filter(|t| !t.is_completed)
            .take(12)
            .map(|t| format!("- {} (priority {})", t.title, t.priority))
            .collect::<Vec<_>>()
            .join("\n");
        (guard.ai.clone(), summary)
    };
    Ok(ai::run_ai_assistant(&prompt, &summary, &ai_cfg).await)
}

#[tauri::command]
pub async fn ai_emergency_action(
    storage: State<'_, AppStorage>,
    stuck_on: Option<String>,
) -> Result<EmergencyActionResult, String> {
    let (ai_cfg, titles) = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        let titles = guard
            .tasks
            .iter()
            .filter(|t| !t.is_completed)
            .take(10)
            .map(|t| t.title.clone())
            .collect::<Vec<_>>();
        (guard.ai.clone(), titles)
    };
    Ok(ai::run_emergency_coach(stuck_on.as_deref(), &titles, &ai_cfg).await)
}

#[tauri::command]
pub async fn mcp_connect(
    storage: State<'_, AppStorage>,
    server_url: Option<String>,
) -> Result<AppState, String> {
    let mut mcp_cfg = {
        let mut guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        if let Some(url) = server_url {
            let trimmed = url.trim().trim_end_matches('/').to_string();
            if !trimmed.is_empty() {
                guard.mcp.base_url = trimmed;
            }
        }
        guard.mcp.clone()
    };

    let res = mcp_client::connect_or_provision(&mut mcp_cfg).await;
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.mcp = mcp_cfg;
    if let Err(err) = res {
        guard.mcp.is_connected = false;
        guard.mcp.last_error = Some(err);
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_register(
    storage: State<'_, AppStorage>,
    full_name: String,
    email: String,
    password: String,
) -> Result<AppState, String> {
    let mut mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };

    mcp_client::register_user(&mut mcp_cfg, &full_name, &email, &password).await?;

    let snapshot_state = {
        let mut guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp = mcp_cfg;
        storage.save_locked(&guard)?;
        guard.clone()
    };
    let _ = mcp_client::push_snapshot(&snapshot_state).await;
    Ok(snapshot_state)
}

#[tauri::command]
pub async fn mcp_login(
    storage: State<'_, AppStorage>,
    email: String,
    password: String,
) -> Result<AppState, String> {
    let mut mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };

    mcp_client::login_user(&mut mcp_cfg, &email, &password).await?;
    let snapshot = mcp_client::pull_snapshot(&mcp_cfg).await.ok();

    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.mcp = mcp_cfg;
    if let Some(snap) = snapshot {
        guard.tasks = snap.tasks;
        if !snap.task_categories.is_empty() {
            guard.task_categories = snap.task_categories;
        }
        guard.habits = snap.habits;
        guard.habit_categories = snap.habit_categories;
        guard.habit_completions = snap.habit_completions;
        guard.mcp.last_sync_at = Some(Utc::now().to_rfc3339());
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_rotate(storage: State<'_, AppStorage>) -> Result<AppState, String> {
    let mut mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };

    mcp_client::rotate_credentials(&mut mcp_cfg).await?;

    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.mcp = mcp_cfg;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_exchange_better_auth(
    storage: State<'_, AppStorage>,
    session_token: String,
) -> Result<AppState, String> {
    let mut mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };

    mcp_client::exchange_better_auth(&mut mcp_cfg, &session_token).await?;
    let snapshot = mcp_client::pull_snapshot(&mcp_cfg).await.ok();

    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.mcp = mcp_cfg;
    if let Some(snap) = snapshot {
        if !snap.tasks.is_empty() || !snap.habits.is_empty() {
            guard.tasks = snap.tasks;
            if !snap.task_categories.is_empty() {
                guard.task_categories = snap.task_categories;
            }
            guard.habits = snap.habits;
            guard.habit_categories = snap.habit_categories;
            guard.habit_completions = snap.habit_completions;
        }
    }
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_logout(storage: State<'_, AppStorage>) -> Result<AppState, String> {
    let mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };
    let _ = mcp_client::logout_better_auth(&mcp_cfg).await;

    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let base_url = guard.mcp.base_url.clone();
    let better_auth_url = guard.mcp.better_auth_url.clone();
    let banner_dismissed = guard.mcp.banner_dismissed;
    guard.mcp = crate::models::McpConfigState {
        base_url,
        better_auth_url,
        banner_dismissed,
        ..Default::default()
    };
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_delete_account(storage: State<'_, AppStorage>) -> Result<AppState, String> {
    let mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };
    let _ = mcp_client::delete_remote_account(&mcp_cfg).await;

    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    let base_url = guard.mcp.base_url.clone();
    let dark_mode = guard.dark_mode;
    *guard = AppState {
        dark_mode,
        onboarding_completed: true,
        mcp: crate::models::McpConfigState {
            base_url,
            ..Default::default()
        },
        ..Default::default()
    };
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_sync_push(storage: State<'_, AppStorage>) -> Result<AppState, String> {
    let snapshot_state = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.clone()
    };

    let synced_at = mcp_client::push_snapshot(&snapshot_state).await?;
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.mcp.last_sync_at = Some(synced_at);
    guard.mcp.last_error = None;
    guard.mcp.is_connected = true;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub async fn mcp_sync_pull(storage: State<'_, AppStorage>) -> Result<AppState, String> {
    let mcp_cfg = {
        let guard = storage
            .state
            .lock()
            .map_err(|_| "State lock poisoned".to_string())?;
        guard.mcp.clone()
    };

    let snap = mcp_client::pull_snapshot(&mcp_cfg).await?;
    let mut guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    guard.tasks = snap.tasks;
    if !snap.task_categories.is_empty() {
        guard.task_categories = snap.task_categories;
    }
    guard.habits = snap.habits;
    guard.habit_categories = snap.habit_categories;
    guard.habit_completions = snap.habit_completions;
    guard.mcp.last_sync_at = Some(Utc::now().to_rfc3339());
    guard.mcp.last_error = None;
    guard.mcp.is_connected = true;
    storage.save_locked(&guard)?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn mcp_build_prompt(
    storage: State<'_, AppStorage>,
    template: String,
    include_token: bool,
) -> Result<String, String> {
    let guard = storage
        .state
        .lock()
        .map_err(|_| "State lock poisoned".to_string())?;
    Ok(mcp_client::build_agent_prompt(
        &guard.mcp,
        &template,
        include_token,
    ))
}

#[allow(dead_code)]
fn _unused_duration_keep(_: Duration) {}
