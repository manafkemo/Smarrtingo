from __future__ import annotations

import calendar
from datetime import datetime, timedelta

from .models import RepeatConfigModel, TaskModel


def parse_iso_datetime(value: str) -> datetime:
    cleaned = value.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    return datetime.fromisoformat(cleaned)


def _add_months(dt: datetime, months: int) -> datetime:
    month_zero = (dt.month - 1) + months
    year = dt.year + (month_zero // 12)
    month = (month_zero % 12) + 1
    max_day = calendar.monthrange(year, month)[1]
    day = min(dt.day, max_day)
    return dt.replace(year=year, month=month, day=day)


def _next_weekly_date(current: datetime, config: RepeatConfigModel) -> datetime:
    sorted_days = sorted(config.repeatOn)
    current_day = current.isoweekday()  # 1 (Mon) - 7 (Sun)
    for day in sorted_days:
        if day > current_day:
            return current + timedelta(days=day - current_day)

    first_day = sorted_days[0]
    days_to_next_week = (7 - current_day) + first_day
    return current + timedelta(days=days_to_next_week + (7 * max(0, config.interval - 1)))


def get_next_occurrence(task: TaskModel) -> str | None:
    if task.repeatConfig is None:
        return None

    config = task.repeatConfig
    current_date = parse_iso_datetime(task.date)
    interval = max(1, config.interval)

    if config.frequency == 0:  # daily
        next_date = current_date + timedelta(days=interval)
    elif config.frequency == 1:  # weekly
        if not config.repeatOn:
            next_date = current_date + timedelta(days=7 * interval)
        else:
            next_date = _next_weekly_date(current_date, config)
    elif config.frequency == 2:  # monthly
        next_date = _add_months(current_date, interval)
    elif config.frequency == 3:  # yearly
        try:
            next_date = current_date.replace(year=current_date.year + interval)
        except ValueError:
            next_date = current_date.replace(year=current_date.year + interval, day=28)
    else:
        return None

    if config.endDate:
        end_dt = parse_iso_datetime(config.endDate)
        if next_date > end_dt:
            return None

    if config.occurrences is not None and config.occurrences <= 1:
        return None

    return next_date.isoformat()
