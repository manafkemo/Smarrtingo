use chrono::{Datelike, Duration, Local, NaiveDate};
use std::collections::{HashMap, HashSet};

use crate::models::{AppState, Habit, HabitMetrics, ProductivityAnalytics, Task};
use crate::recurrence::parse_datetime_flexible;

fn day_of_week_num(d: NaiveDate) -> i32 {
    d.weekday().number_from_monday() as i32
}

pub fn is_habit_scheduled_on(habit: &Habit, d: NaiveDate) -> bool {
    if habit.frequency == 0 || habit.selected_days.is_empty() {
        return true;
    }
    habit.selected_days.contains(&day_of_week_num(d))
}

pub fn habit_date_key(raw: &str) -> Option<NaiveDate> {
    parse_datetime_flexible(raw).map(|dt| dt.date_naive())
}

pub fn is_task_overdue(task: &Task, today: NaiveDate) -> bool {
    if task.is_completed {
        return false;
    }
    if let Some(due) = parse_datetime_flexible(&task.date) {
        due.date_naive() < today
    } else {
        false
    }
}

pub fn compute_habit_metrics(
    habit: &Habit,
    completions: &[(NaiveDate, i32)],
    today: NaiveDate,
) -> HabitMetrics {
    let mut by_date: HashMap<NaiveDate, i32> = HashMap::new();
    for (d, val) in completions {
        by_date.insert(*d, *val);
    }

    let today_value = *by_date.get(&today).unwrap_or(&0);
    let target = habit.daily_target.max(1);
    let completed_today = today_value >= target;
    let scheduled_today = is_habit_scheduled_on(habit, today);

    // Current streak (start from yesterday if not completed today yet)
    let mut cursor = if completed_today {
        today
    } else {
        today - Duration::days(1)
    };
    let mut current_streak = 0;
    for _ in 0..3660 {
        if !is_habit_scheduled_on(habit, cursor) {
            cursor -= Duration::days(1);
            continue;
        }
        if *by_date.get(&cursor).unwrap_or(&0) >= target {
            current_streak += 1;
            cursor -= Duration::days(1);
        } else {
            break;
        }
    }

    // Best streak & total completed days
    let completed_dates: Vec<NaiveDate> = by_date
        .iter()
        .filter(|(_, v)| **v >= target)
        .map(|(d, _)| *d)
        .collect();
    let total_completed_days = completed_dates.len() as i32;
    let completed_set: HashSet<NaiveDate> = completed_dates.iter().copied().collect();

    let mut best_streak = 0;
    if let (Some(&min_d), Some(&max_d)) = (completed_dates.iter().min(), completed_dates.iter().max())
    {
        let mut scan = min_d;
        let mut run = 0;
        while scan <= max_d {
            if !is_habit_scheduled_on(habit, scan) {
                scan += Duration::days(1);
                continue;
            }
            if completed_set.contains(&scan) {
                run += 1;
                if run > best_streak {
                    best_streak = run;
                }
            } else {
                run = 0;
            }
            scan += Duration::days(1);
        }
    }

    // Monthly rate for current month up to today
    let month_start = NaiveDate::from_ymd_opt(today.year(), today.month(), 1).unwrap_or(today);
    let mut m_cursor = month_start;
    let mut scheduled_days = 0;
    let mut completed_in_month = 0;
    while m_cursor <= today {
        if is_habit_scheduled_on(habit, m_cursor) {
            scheduled_days += 1;
            if completed_set.contains(&m_cursor) {
                completed_in_month += 1;
            }
        }
        m_cursor += Duration::days(1);
    }
    let monthly_rate = if scheduled_days > 0 {
        completed_in_month as f64 / scheduled_days as f64
    } else {
        0.0
    };

    HabitMetrics {
        habit_id: habit.id.clone(),
        today_value,
        completed_today,
        scheduled_today,
        current_streak,
        best_streak,
        total_completed_days,
        monthly_rate,
    }
}

pub fn compute_analytics(state: &AppState) -> ProductivityAnalytics {
    let today = Local::now().date_naive();
    let total_tasks = state.tasks.len();
    let completed_tasks = state.tasks.iter().filter(|t| t.is_completed).count();
    let pending_tasks = total_tasks - completed_tasks;
    let overdue_tasks = state
        .tasks
        .iter()
        .filter(|t| is_task_overdue(t, today))
        .count();

    let completion_percentage = if total_tasks > 0 {
        (completed_tasks as f64 / total_tasks as f64) * 100.0
    } else {
        0.0
    };

    // Task completion streak
    let completed_days: HashSet<NaiveDate> = state
        .tasks
        .iter()
        .filter(|t| t.is_completed)
        .filter_map(|t| t.completed_at.as_deref().and_then(parse_datetime_flexible))
        .map(|dt| dt.date_naive())
        .collect();

    let mut current_task_streak = 0;
    if completed_days.contains(&today) || completed_days.contains(&(today - Duration::days(1))) {
        let mut check = if completed_days.contains(&today) {
            today
        } else {
            today - Duration::days(1)
        };
        while completed_days.contains(&check) {
            current_task_streak += 1;
            check -= Duration::days(1);
        }
    }

    let priority_names = [(0, "None"), (1, "Low"), (2, "Medium"), (3, "High")];
    let mut completion_rate_by_priority = HashMap::new();
    let mut overdue_count_by_priority = HashMap::new();

    for (idx, name) in priority_names {
        let group: Vec<&Task> = state.tasks.iter().filter(|t| t.priority == idx).collect();
        let rate = if group.is_empty() {
            0.0
        } else {
            (group.iter().filter(|t| t.is_completed).count() as f64 / group.len() as f64) * 100.0
        };
        let overdue_cnt = group.iter().filter(|t| is_task_overdue(t, today)).count();
        completion_rate_by_priority.insert(name.to_string(), rate);
        overdue_count_by_priority.insert(name.to_string(), overdue_cnt);
    }

    let mut by_cat_groups: HashMap<String, Vec<&Task>> = HashMap::new();
    for task in &state.tasks {
        by_cat_groups
            .entry(task.category.name.clone())
            .or_default()
            .push(task);
    }
    let mut completion_rate_by_category = HashMap::new();
    for (cat_name, group) in &by_cat_groups {
        let rate =
            (group.iter().filter(|t| t.is_completed).count() as f64 / group.len() as f64) * 100.0;
        completion_rate_by_category.insert(cat_name.clone(), rate);
    }

    let mut last_7_days_completed = Vec::with_capacity(7);
    for i in (0..7).rev() {
        let d = today - Duration::days(i);
        let count = state
            .tasks
            .iter()
            .filter(|t| {
                t.is_completed
                    && t.completed_at
                        .as_deref()
                        .and_then(parse_datetime_flexible)
                        .map(|dt| dt.date_naive() == d)
                        .unwrap_or(false)
            })
            .count();
        last_7_days_completed.push((d.format("%a").to_string(), count));
    }

    let mut insights = Vec::new();
    if completion_rate_by_priority.get("High").copied().unwrap_or(0.0)
        < completion_rate_by_priority.get("Low").copied().unwrap_or(0.0)
    {
        insights.push("High-priority tasks are completed less often than low-priority ones.".into());
    }
    if let Some((lowest_cat, _)) = completion_rate_by_category
        .iter()
        .min_by(|a, b| a.1.partial_cmp(b.1).unwrap_or(std::cmp::Ordering::Equal))
    {
        insights.push(format!("{lowest_cat} has the lowest completion rate."));
    }
    let high_overdue = overdue_count_by_priority.get("High").copied().unwrap_or(0);
    if high_overdue > 0 {
        insights.push(format!("You have {high_overdue} high-priority tasks overdue."));
    }
    if insights.is_empty() {
        insights.push("You're doing great! Keep it up.".into());
    }
    insights.truncate(3);

    // Habit metrics
    let mut completions_by_habit: HashMap<String, Vec<(NaiveDate, i32)>> = HashMap::new();
    for comp in &state.habit_completions {
        if let Some(d) = habit_date_key(&comp.date) {
            completions_by_habit
                .entry(comp.habit_id.clone())
                .or_default()
                .push((d, comp.current_value));
        }
    }

    let mut habit_metrics = HashMap::new();
    let mut habits_completed_today = 0;
    for habit in &state.habits {
        let entries = completions_by_habit
            .get(&habit.id)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        let metrics = compute_habit_metrics(habit, entries, today);
        if metrics.completed_today {
            habits_completed_today += 1;
        }
        habit_metrics.insert(habit.id.clone(), metrics);
    }

    let total_focus_minutes = state.focus_sessions.iter().map(|s| s.duration_minutes).sum();
    let total_focus_xp = state.focus_sessions.iter().map(|s| s.xp_earned).sum();

    ProductivityAnalytics {
        total_tasks,
        completed_tasks,
        pending_tasks,
        overdue_tasks,
        completion_percentage,
        current_task_streak,
        completion_rate_by_priority,
        overdue_count_by_priority,
        completion_rate_by_category,
        last_7_days_completed,
        insights,
        total_habits: state.habits.len(),
        habits_completed_today,
        total_focus_minutes,
        total_focus_sessions: state.focus_sessions.len(),
        total_focus_xp,
        habit_metrics,
    }
}
