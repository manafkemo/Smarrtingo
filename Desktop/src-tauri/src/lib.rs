pub mod ai;
pub mod analytics;
pub mod commands;
pub mod mcp_client;
pub mod models;
pub mod recurrence;
pub mod storage;

use tauri::Manager;

use crate::storage::AppStorage;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed resolving app data dir: {e}"))?;
            let state_file = app_data_dir.join("smarttingo_desktop_state.json");
            let storage = AppStorage::load_or_create(state_file)?;
            app.manage(storage);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_state,
            commands::get_productivity_analytics,
            commands::complete_onboarding,
            commands::toggle_theme,
            commands::set_mcp_banner_dismissed,
            commands::save_ai_settings,
            commands::update_user_profile,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::toggle_task_pin,
            commands::toggle_task_completion,
            commands::toggle_subtask_completion,
            commands::add_subtask,
            commands::create_task_category,
            commands::update_task_category,
            commands::delete_task_category,
            commands::create_habit,
            commands::update_habit,
            commands::delete_habit,
            commands::increment_habit_progress,
            commands::set_habit_completion_value,
            commands::record_focus_session,
            commands::get_calendar_day_occurrences,
            commands::ai_chat_assistant,
            commands::ai_emergency_action,
            commands::mcp_connect,
            commands::mcp_register,
            commands::mcp_login,
            commands::mcp_rotate,
            commands::mcp_exchange_better_auth,
            commands::mcp_logout,
            commands::mcp_delete_account,
            commands::mcp_sync_push,
            commands::mcp_sync_pull,
            commands::mcp_build_prompt,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Smarttingo Desktop");
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Datelike, Duration, Local, NaiveDate, Utc};
    use models::{Habit, HabitCompletion, McpConfigState, RepeatConfig, Task, TaskCategory};
    use tempfile::tempdir;

    #[test]
    fn test_storage_seeds_defaults_and_persists() {
        let dir = tempdir().expect("tempdir");
        let file = dir.path().join("state.json");
        {
            let storage = AppStorage::load_or_create(&file).expect("init storage");
            let mut guard = storage.state.lock().unwrap();
            assert_eq!(guard.task_categories.len(), 10);
            guard.dark_mode = true;
            storage.save_locked(&guard).expect("save");
        }
        let reloaded = AppStorage::load_or_create(&file).expect("reload");
        let guard = reloaded.state.lock().unwrap();
        assert!(guard.dark_mode);
        assert_eq!(guard.task_categories.len(), 10);
    }

    #[test]
    fn test_recurrence_daily_weekly_monthly() {
        let base_task = Task {
            id: "t1".into(),
            title: "Standup".into(),
            description: "".into(),
            priority: 2,
            category: TaskCategory::today_category(),
            is_completed: false,
            date: "2026-01-31T09:00:00Z".into(),
            created_at: Utc::now().to_rfc3339(),
            end_time: None,
            completed_at: None,
            media_paths: vec![],
            subtasks: vec![],
            repeat_config: Some(RepeatConfig {
                frequency: 2, // monthly -> Jan 31 -> Feb 28
                repeat_on: vec![],
                repeat_months: vec![],
                interval: 1,
                end_date: None,
                occurrences: Some(3),
            }),
            is_pinned: false,
        };
        let next = recurrence::get_next_occurrence(&base_task).expect("next occurrence");
        assert!(next.starts_with("2026-02-28"));

        let occ = recurrence::get_occurrences_on_day(
            &base_task,
            NaiveDate::from_ymd_opt(2026, 2, 28).unwrap(),
        );
        assert!(occ.is_some());
    }

    #[test]
    fn test_habit_streaks_and_analytics() {
        let today = Local::now().date_naive();
        let yesterday = today - Duration::days(1);
        let two_days_ago = today - Duration::days(2);

        let habit = Habit {
            id: "h1".into(),
            name: "Drink Water".into(),
            category: Some("Health".into()),
            daily_target: 2,
            frequency: 0,
            selected_days: vec![1, 2, 3, 4, 5, 6, 7],
            color_value: 0xFF0F5257,
            icon_code_point: 0xe5ca,
            created_at: Utc::now().to_rfc3339(),
        };

        let completions = vec![(two_days_ago, 2), (yesterday, 2), (today, 1)];
        let metrics = analytics::compute_habit_metrics(&habit, &completions, today);
        // Active streak from yesterday & two_days_ago is 2 even though today is 1/2
        assert_eq!(metrics.current_streak, 2);
        assert!(!metrics.completed_today);

        let completed_today = vec![(two_days_ago, 2), (yesterday, 2), (today, 2)];
        let metrics_done = analytics::compute_habit_metrics(&habit, &completed_today, today);
        assert_eq!(metrics_done.current_streak, 3);
        assert_eq!(metrics_done.best_streak, 3);
        assert!(metrics_done.completed_today);

        // Check weekly schedule day filtering
        let off_day = today.weekday().number_from_monday() as i32;
        let weekly = Habit {
            frequency: 1,
            selected_days: vec![if off_day == 1 { 2 } else { 1 }],
            ..habit
        };
        assert!(!analytics::is_habit_scheduled_on(&weekly, today));
    }

    #[test]
    fn test_build_agent_prompt_includes_endpoints_and_token_toggle() {
        let mcp = McpConfigState {
            base_url: "http://127.0.0.1:8787".into(),
            mcp_url: Some("http://127.0.0.1:8787/u/smt_u_test99/mcp".into()),
            bearer_mcp_url: Some("http://127.0.0.1:8787/mcp".into()),
            token: Some("smt_tok_secret_xyz".into()),
            ..Default::default()
        };

        let with_tok = mcp_client::build_agent_prompt(&mcp, "planner", true);
        assert!(with_tok.contains("smt_u_test99"));
        assert!(with_tok.contains("smt_tok_secret_xyz"));
        assert!(with_tok.contains("smarttingo://tasks/today"));

        let without_tok = mcp_client::build_agent_prompt(&mcp, "connect", false);
        assert!(!without_tok.contains("smt_tok_secret_xyz"));
        assert!(without_tok.contains("<INSERT_YOUR_BEARER_TOKEN>"));
    }

    #[test]
    fn test_compute_analytics_summary() {
        let today = Local::now().date_naive();
        let mut state = models::AppState::default();
        state.tasks.push(Task {
            id: "t1".into(),
            title: "High Task".into(),
            description: "".into(),
            priority: 3,
            category: TaskCategory::defaults()[1].clone(),
            is_completed: true,
            date: format!("{today}T10:00:00Z"),
            created_at: Utc::now().to_rfc3339(),
            end_time: None,
            completed_at: Some(Utc::now().to_rfc3339()),
            media_paths: vec![],
            subtasks: vec![],
            repeat_config: None,
            is_pinned: true,
        });
        state.habits.push(Habit {
            id: "h1".into(),
            name: "Read".into(),
            category: None,
            daily_target: 1,
            frequency: 0,
            selected_days: vec![1, 2, 3, 4, 5, 6, 7],
            color_value: 0xFF0F5257,
            icon_code_point: 0xe5ca,
            created_at: Utc::now().to_rfc3339(),
        });
        state.habit_completions.push(HabitCompletion {
            habit_id: "h1".into(),
            date: format!("{today}T00:00:00.000"),
            current_value: 1,
            status: 0,
        });

        let summary = analytics::compute_analytics(&state);
        assert_eq!(summary.total_tasks, 1);
        assert_eq!(summary.completed_tasks, 1);
        assert_eq!(summary.habits_completed_today, 1);
        assert_eq!(summary.current_task_streak, 1);
    }
}
