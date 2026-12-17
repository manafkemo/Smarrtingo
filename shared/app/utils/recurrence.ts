import { CalendarOccurrence, RepeatConfig, Task, localYmd } from '../types';

export function parseDateFlexible(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const ymdOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdOnly) {
    const [, y, m, d] = ymdOnly;
    return new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0, 0);
  }

  const localIso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (localIso) {
    const [, y, m, d, hh, mm, ss] = localIso;
    return new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss ?? '0'),
      0,
    );
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isoWeekday(d: Date): number {
  const day = d.getDay();
  return day === 0 ? 7 : day; // 1=Mon..7=Sun
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function addMonthsPreserveTime(base: Date, monthsToAdd: number): Date {
  const totalMonths = base.getFullYear() * 12 + base.getMonth() + monthsToAdd;
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12;
  const maxDay = daysInMonth(year, month);
  const day = Math.min(base.getDate(), maxDay);
  return new Date(
    year,
    month,
    day,
    base.getHours(),
    base.getMinutes(),
    base.getSeconds(),
    0,
  );
}

function nextWeeklyDate(current: Date, cfg: RepeatConfig): Date {
  const interval = Math.max(1, cfg.interval || 1);
  const sorted = Array.from(new Set(cfg.repeatOn ?? [])).sort((a, b) => a - b);
  if (sorted.length === 0) {
    const next = new Date(current);
    next.setDate(next.getDate() + 7 * interval);
    return next;
  }

  const curWd = isoWeekday(current);
  for (const day of sorted) {
    if (day > curWd) {
      const next = new Date(current);
      next.setDate(next.getDate() + (day - curWd));
      return next;
    }
  }

  const firstDay = sorted[0];
  const daysToNextWeek = 7 - curWd + firstDay;
  const extraWeeks = 7 * (interval - 1);
  const next = new Date(current);
  next.setDate(next.getDate() + daysToNextWeek + extraWeeks);
  return next;
}

export function calculateNextFromConfig(current: Date, cfg: RepeatConfig): Date | null {
  const interval = Math.max(1, cfg.interval || 1);
  let nextDt: Date;

  switch (cfg.frequency) {
    case 0: {
      nextDt = new Date(current);
      nextDt.setDate(nextDt.getDate() + interval);
      break;
    }
    case 1:
      nextDt = nextWeeklyDate(current, cfg);
      break;
    case 2:
      nextDt = addMonthsPreserveTime(current, interval);
      break;
    case 3: {
      const targetYear = current.getFullYear() + interval;
      const maxDay = daysInMonth(targetYear, current.getMonth());
      const day = Math.min(current.getDate(), maxDay);
      nextDt = new Date(
        targetYear,
        current.getMonth(),
        day,
        current.getHours(),
        current.getMinutes(),
        current.getSeconds(),
        0,
      );
      break;
    }
    default:
      return null;
  }

  if (cfg.endDate) {
    const endDt = parseDateFlexible(cfg.endDate);
    if (endDt && nextDt.getTime() > endDt.getTime()) {
      return null;
    }
  }

  return nextDt;
}

function formatLocalIsoDateTime(d: Date): string {
  const ymd = localYmd(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${ymd}T${hh}:${mm}:${ss}`;
}

export function getNextOccurrence(task: Task): string | null {
  if (!task.repeatConfig) return null;
  if (task.repeatConfig.occurrences != null && task.repeatConfig.occurrences <= 1) {
    return null;
  }
  const current = parseDateFlexible(task.date);
  if (!current) return null;
  const next = calculateNextFromConfig(current, task.repeatConfig);
  return next ? formatLocalIsoDateTime(next) : null;
}

export function getTaskOccurrenceOnDay(
  task: Task,
  targetYmd: string,
): CalendarOccurrence | null {
  const baseDt = parseDateFlexible(task.date);
  if (!baseDt) return null;
  const baseYmd = localYmd(baseDt);

  if (!task.repeatConfig) {
    if (baseYmd === targetYmd) {
      return { task, occurrenceDate: task.date, isProjectedRepeat: false };
    }
    return null;
  }

  const cfg = task.repeatConfig;
  let cursor: Date | null = baseDt;
  let count = 0;
  const maxIterations = 400;

  while (cursor && count < maxIterations) {
    const cursorYmd = localYmd(cursor);
    if (cursorYmd === targetYmd) {
      return {
        task,
        occurrenceDate: formatLocalIsoDateTime(cursor),
        isProjectedRepeat: count > 0,
      };
    }
    if (cursorYmd > targetYmd) {
      return null;
    }
    count += 1;
    if (cfg.occurrences != null && count >= cfg.occurrences) {
      return null;
    }
    cursor = calculateNextFromConfig(cursor, cfg);
  }

  return null;
}

export function getDayOccurrences(tasks: Task[], targetYmd: string): CalendarOccurrence[] {
  const out: CalendarOccurrence[] = [];
  for (const task of tasks) {
    const match = getTaskOccurrenceOnDay(task, targetYmd);
    if (match) out.push(match);
  }
  return out;
}
