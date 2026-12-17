use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TaskCategory {
    pub id: String,
    pub name: String,
    pub icon_code_point: i64,
    pub icon_font_family: Option<String>,
    pub icon_font_package: Option<String>,
    pub color_value: i64,
}

impl TaskCategory {
    pub fn defaults() -> Vec<Self> {
        vec![
            Self {
                id: "personal".into(),
                name: "Personal".into(),
                icon_code_point: 0xe491,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFF5C6BC0,
            },
            Self {
                id: "work".into(),
                name: "Work".into(),
                icon_code_point: 0xe6f4,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFFEF5350,
            },
            Self {
                id: "shopping".into(),
                name: "Shopping".into(),
                icon_code_point: 0xe59c,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFFAB47BC,
            },
            Self {
                id: "finance".into(),
                name: "Finance".into(),
                icon_code_point: 0xe227,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFF43A047,
            },
            Self {
                id: "family".into(),
                name: "Family".into(),
                icon_code_point: 0xf068,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFFEC407A,
            },
            Self {
                id: "education".into(),
                name: "Education".into(),
                icon_code_point: 0xe559,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFFFFA726,
            },
            Self {
                id: "goals".into(),
                name: "Goals".into(),
                icon_code_point: 0xe293,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFF0F5257,
            },
            Self {
                id: "projects".into(),
                name: "Projects".into(),
                icon_code_point: 0xe0b0,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFF78909C,
            },
            Self {
                id: "health".into(),
                name: "Health".into(),
                icon_code_point: 0xe25b,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFF26A69A,
            },
            Self {
                id: "hobbies".into(),
                name: "Hobbies & Fun".into(),
                icon_code_point: 0xe62a,
                icon_font_family: Some("MaterialIcons".into()),
                icon_font_package: None,
                color_value: 0xFF8D6E63,
            },
        ]
    }

    pub fn today_category() -> Self {
        Self {
            id: "today".into(),
            name: "Today".into(),
            icon_code_point: 0xe123,
            icon_font_family: Some("MaterialIcons".into()),
            icon_font_package: None,
            color_value: 0xFF0F5257,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SubTask {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub is_completed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RepeatConfig {
    #[serde(default)]
    pub frequency: i32, // 0=daily, 1=weekly, 2=monthly, 3=yearly
    #[serde(default)]
    pub repeat_on: Vec<i32>, // 1=Mon..7=Sun
    #[serde(default)]
    pub repeat_months: Vec<i32>,
    #[serde(default = "default_interval")]
    pub interval: i32,
    pub end_date: Option<String>,
    pub occurrences: Option<i32>,
}

fn default_interval() -> i32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub priority: i32, // 0=none, 1=low, 2=medium, 3=high
    pub category: TaskCategory,
    #[serde(default)]
    pub is_completed: bool,
    pub date: String,
    pub created_at: String,
    pub end_time: Option<String>,
    pub completed_at: Option<String>,
    #[serde(default)]
    pub media_paths: Vec<String>,
    #[serde(default)]
    pub media_keys: Vec<String>,
    #[serde(default)]
    pub subtasks: Vec<SubTask>,
    pub repeat_config: Option<RepeatConfig>,
    #[serde(default)]
    pub is_pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Habit {
    pub id: String,
    pub name: String,
    pub category: Option<String>,
    #[serde(default = "default_interval")]
    pub daily_target: i32,
    #[serde(default)]
    pub frequency: i32, // 0=daily, 1=weekly
    #[serde(default = "default_days")]
    pub selected_days: Vec<i32>,
    pub color_value: i64,
    pub icon_code_point: i64,
    pub created_at: String,
}

fn default_days() -> Vec<i32> {
    vec![1, 2, 3, 4, 5, 6, 7]
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HabitCompletion {
    pub habit_id: String,
    pub date: String,
    #[serde(default = "default_interval")]
    pub current_value: i32,
    #[serde(default)]
    pub status: i32, // 0=completed, 1=skipped
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HabitCategory {
    pub id: String,
    pub name: String,
    pub icon_code_point: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FocusSession {
    pub id: String,
    pub task_type: String,
    pub duration_minutes: i32,
    pub xp_earned: i32,
    pub completed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpConfigState {
    pub base_url: String,
    pub device_id: String,
    pub user_id: Option<String>,
    pub full_name: String,
    pub email: Option<String>,
    pub is_guest: bool,
    pub mcp_slug: Option<String>,
    pub mcp_url: Option<String>,
    pub bearer_mcp_url: Option<String>,
    pub token: Option<String>,
    pub token_prefix: Option<String>,
    pub is_connected: bool,
    pub banner_dismissed: bool,
    #[serde(default = "default_auth_mode")]
    pub auth_mode: String,
    pub better_auth_url: Option<String>,
    #[serde(default)]
    pub better_auth_session_token: Option<String>,
    pub last_sync_at: Option<String>,
    pub last_error: Option<String>,
}

fn default_auth_mode() -> String {
    "better_auth".into()
}

impl Default for McpConfigState {
    fn default() -> Self {
        Self {
            base_url: "http://127.0.0.1:8787".into(),
            device_id: format!("desktop_{}", uuid::Uuid::new_v4()),
            user_id: None,
            full_name: "Smarttingo User".into(),
            email: None,
            is_guest: true,
            mcp_slug: None,
            mcp_url: None,
            bearer_mcp_url: Some("http://127.0.0.1:8787/mcp".into()),
            token: None,
            token_prefix: None,
            is_connected: false,
            banner_dismissed: false,
            auth_mode: "better_auth".into(),
            better_auth_url: Some("http://127.0.0.1:8787".into()),
            better_auth_session_token: None,
            last_sync_at: None,
            last_error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AiSettings {
    #[serde(default)]
    pub gemini_api_key: String,
    #[serde(default)]
    pub deepseek_api_key: String,
    #[serde(default = "default_ai_provider")]
    pub preferred_provider: String, // "gemini" | "deepseek"
}

fn default_ai_provider() -> String {
    "gemini".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    pub tasks: Vec<Task>,
    pub task_categories: Vec<TaskCategory>,
    pub habits: Vec<Habit>,
    pub habit_categories: Vec<HabitCategory>,
    pub habit_completions: Vec<HabitCompletion>,
    #[serde(default)]
    pub focus_sessions: Vec<FocusSession>,
    #[serde(default)]
    pub dark_mode: bool,
    #[serde(default)]
    pub onboarding_completed: bool,
    #[serde(default)]
    pub mcp: McpConfigState,
    #[serde(default)]
    pub ai: AiSettings,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            tasks: Vec::new(),
            task_categories: TaskCategory::defaults(),
            habits: Vec::new(),
            habit_categories: Vec::new(),
            habit_completions: Vec::new(),
            focus_sessions: Vec::new(),
            dark_mode: false,
            onboarding_completed: false,
            mcp: McpConfigState::default(),
            ai: AiSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HabitMetrics {
    pub habit_id: String,
    pub today_value: i32,
    pub completed_today: bool,
    pub scheduled_today: bool,
    pub current_streak: i32,
    pub best_streak: i32,
    pub total_completed_days: i32,
    pub monthly_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductivityAnalytics {
    pub total_tasks: usize,
    pub completed_tasks: usize,
    pub pending_tasks: usize,
    pub overdue_tasks: usize,
    pub completion_percentage: f64,
    pub current_task_streak: i32,
    pub completion_rate_by_priority: HashMap<String, f64>,
    pub overdue_count_by_priority: HashMap<String, usize>,
    pub completion_rate_by_category: HashMap<String, f64>,
    pub last_7_days_completed: Vec<(String, usize)>,
    pub insights: Vec<String>,
    pub total_habits: usize,
    pub habits_completed_today: usize,
    pub total_focus_minutes: i32,
    pub total_focus_sessions: usize,
    pub total_focus_xp: i32,
    pub habit_metrics: HashMap<String, HabitMetrics>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarOccurrence {
    pub task: Task,
    pub occurrence_date: String,
    pub is_projected_repeat: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmergencyActionResult {
    pub action: String,
    pub duration: String,
    pub minutes: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSuggestedTask {
    pub title: String,
    pub description: String,
    pub priority: i32,
    pub subtasks: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiAssistantResponse {
    pub reply: String,
    pub suggested_tasks: Vec<AiSuggestedTask>,
}
