use chrono::{DateTime, Datelike, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};

use crate::models::{RepeatConfig, Task};

pub fn parse_datetime_flexible(raw: &str) -> Option<DateTime<Utc>> {
    let trimmed = raw.trim();
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.with_timezone(&Utc));
    }
    if let Ok(ndt) = NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%dT%H:%M:%S%.f") {
        return Some(Utc.from_utc_datetime(&ndt));
    }
    if let Ok(ndt) = NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%dT%H:%M:%S") {
        return Some(Utc.from_utc_datetime(&ndt));
    }
    if let Ok(d) = NaiveDate::parse_from_str(trimmed, "%Y-%m-%d") {
        return d.and_hms_opt(0, 0, 0).map(|ndt| Utc.from_utc_datetime(&ndt));
    }
    None
}

fn days_in_month(year: i32, month: u32) -> u32 {
    let (ny, nm) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    NaiveDate::from_ymd_opt(ny, nm, 1)
        .and_then(|d| d.pred_opt())
        .map(|d| d.day())
        .unwrap_or(28)
}

fn add_months(dt: DateTime<Utc>, months: i32) -> DateTime<Utc> {
    let total_months = (dt.year() * 12 + (dt.month() as i32 - 1)) + months;
    let year = total_months.div_euclid(12);
    let month = (total_months.rem_euclid(12) + 1) as u32;
    let max_day = days_in_month(year, month);
    let day = dt.day().min(max_day);
    NaiveDate::from_ymd_opt(year, month, day)
        .and_then(|d| d.and_time(dt.time()).into())
        .map(|ndt| Utc.from_utc_datetime(&ndt))
        .unwrap_or(dt)
}

fn next_weekly_date(current: DateTime<Utc>, config: &RepeatConfig) -> DateTime<Utc> {
    let mut sorted = config.repeat_on.clone();
    sorted.sort();
    sorted.dedup();
    if sorted.is_empty() {
        return current + Duration::days(7 * config.interval.max(1) as i64);
    }

    let current_wd = current.weekday().number_from_monday() as i32;
    for day in &sorted {
        if *day > current_wd {
            return current + Duration::days((*day - current_wd) as i64);
        }
    }

    let first_day = sorted[0];
    let days_to_next_week = (7 - current_wd) + first_day;
    let extra_weeks = 7 * (config.interval.max(1) - 1);
    current + Duration::days((days_to_next_week + extra_weeks) as i64)
}

pub fn calculate_next_from_config(
    current: DateTime<Utc>,
    config: &RepeatConfig,
) -> Option<DateTime<Utc>> {
    let interval = config.interval.max(1);
    let next_dt = match config.frequency {
        0 => current + Duration::days(interval as i64),
        1 => next_weekly_date(current, config),
        2 => add_months(current, interval),
        3 => {
            let target_year = current.year() + interval;
            let max_day = days_in_month(target_year, current.month());
            let day = current.day().min(max_day);
            NaiveDate::from_ymd_opt(target_year, current.month(), day)
                .map(|d| Utc.from_utc_datetime(&d.and_time(current.time())))
                .unwrap_or(current)
        }
        _ => return None,
    };

    if let Some(end_str) = &config.end_date {
        if let Some(end_dt) = parse_datetime_flexible(end_str) {
            if next_dt > end_dt {
                return None;
            }
        }
    }

    Some(next_dt)
}

pub fn get_next_occurrence(task: &Task) -> Option<String> {
    let cfg = task.repeat_config.as_ref()?;
    if let Some(occ) = cfg.occurrences {
        if occ <= 1 {
            return None;
        }
    }
    let current = parse_datetime_flexible(&task.date)?;
    calculate_next_from_config(current, cfg).map(|dt| dt.to_rfc3339())
}

pub fn get_occurrences_on_day(task: &Task, target_day: NaiveDate) -> Option<String> {
    let base_dt = parse_datetime_flexible(&task.date)?;
    if task.repeat_config.is_none() {
        return (base_dt.date_naive() == target_day).then(|| base_dt.to_rfc3339());
    }

    let cfg = task.repeat_config.as_ref()?;
    let mut cursor = Some(base_dt);
    let mut count = 0i32;

    while let Some(dt) = cursor {
        let d = dt.date_naive();
        if d == target_day {
            return Some(dt.to_rfc3339());
        }
        if d > target_day {
            break;
        }
        count += 1;
        if let Some(limit) = cfg.occurrences {
            if count >= limit {
                break;
            }
        }
        if count > 400 {
            break;
        }
        cursor = calculate_next_from_config(dt, cfg);
    }

    None
}
