import {
  AppState,
  Habit,
  HabitMetrics,
  ProductivityAnalytics,
  Task,
  localYmd,
} from '../types';
import { parseDateFlexible } from './recurrence';

function isoWeekday(d: Date): number {
  const day = d.getDay();
  return day === 0 ? 7 : day;
}

function addDays(d: Date, delta: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + delta);
  return next;
}

function dateOnly(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function isHabitScheduledOn(habit: Habit, d: Date): boolean {
  if (habit.frequency === 0 || !habit.selectedDays || habit.selectedDays.length === 0) {
    return true;
  }
  return habit.selectedDays.includes(isoWeekday(d));
}

export function isTaskOverdue(task: Task, todayYmd: string): boolean {
  if (task.isCompleted) return false;
  const parsed = parseDateFlexible(task.date);
  if (!parsed) return false;
  return localYmd(parsed) < todayYmd;
}

export function computeHabitMetrics(
  habit: Habit,
  completions: AppState['habitCompletions'],
  today: Date = new Date(),
): HabitMetrics {
  const byDate = new Map<string, number>();
  for (const c of completions) {
    if (c.habitId !== habit.id) continue;
    const key = c.date.slice(0, 10);
    byDate.set(key, c.currentValue);
  }

  const todayMid = dateOnly(today);
  const todayYmd = localYmd(todayMid);
  const target = Math.max(1, habit.dailyTarget || 1);
  const todayValue = byDate.get(todayYmd) ?? 0;
  const completedToday = todayValue >= target;
  const scheduledToday = isHabitScheduledOn(habit, todayMid);

  let cursor = completedToday ? todayMid : addDays(todayMid, -1);
  let currentStreak = 0;
  for (let i = 0; i < 3660; i++) {
    if (!isHabitScheduledOn(habit, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if ((byDate.get(localYmd(cursor)) ?? 0) >= target) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  const completedDates: string[] = [];
  for (const [k, v] of byDate.entries()) {
    if (v >= target) completedDates.push(k);
  }
  completedDates.sort();
  const completedSet = new Set(completedDates);
  const totalCompletedDays = completedDates.length;

  let bestStreak = 0;
  if (completedDates.length > 0) {
    const minD = parseDateFlexible(completedDates[0]) ?? todayMid;
    const maxD = parseDateFlexible(completedDates[completedDates.length - 1]) ?? todayMid;
    let scan = dateOnly(minD);
    const end = dateOnly(maxD);
    let run = 0;
    let guard = 0;
    while (scan.getTime() <= end.getTime() && guard < 4000) {
      guard += 1;
      if (!isHabitScheduledOn(habit, scan)) {
        scan = addDays(scan, 1);
        continue;
      }
      if (completedSet.has(localYmd(scan))) {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else {
        run = 0;
      }
      scan = addDays(scan, 1);
    }
  }

  // Monthly completion percentage (0..100) for current month through today
  let mCursor = new Date(todayMid.getFullYear(), todayMid.getMonth(), 1);
  let scheduledDays = 0;
  let completedInMonth = 0;
  while (mCursor.getTime() <= todayMid.getTime()) {
    if (isHabitScheduledOn(habit, mCursor)) {
      scheduledDays += 1;
      if (completedSet.has(localYmd(mCursor))) {
        completedInMonth += 1;
      }
    }
    mCursor = addDays(mCursor, 1);
  }

  const monthlyRate =
    scheduledDays > 0 ? Math.round((completedInMonth / scheduledDays) * 100) : 0;

  return {
    habitId: habit.id,
    todayValue,
    completedToday,
    scheduledToday,
    currentStreak,
    bestStreak,
    totalCompletedDays,
    monthlyRate,
  };
}

export function computeAnalytics(state: AppState): ProductivityAnalytics {
  const today = dateOnly(new Date());
  const todayYmd = localYmd(today);

  const totalTasks = state.tasks.length;
  const completedTasks = state.tasks.filter((t) => t.isCompleted).length;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = state.tasks.filter((t) => isTaskOverdue(t, todayYmd)).length;
  const completionPercentage =
    totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 1000) / 10;

  const priorityLabels: [number, string][] = [
    [3, 'High'],
    [2, 'Medium'],
    [1, 'Low'],
    [0, 'None'],
  ];

  const completionRateByPriority: Record<string, number> = {};
  const overdueCountByPriority: Record<string, number> = {};
  for (const [lvl, name] of priorityLabels) {
    const group = state.tasks.filter((t) => t.priority === lvl);
    const done = group.filter((t) => t.isCompleted).length;
    completionRateByPriority[name] =
      group.length === 0 ? 0 : Math.round((done / group.length) * 100);
    overdueCountByPriority[name] = group.filter((t) =>
      isTaskOverdue(t, todayYmd),
    ).length;
  }

  const completionRateByCategory: Record<string, number> = {};
  const catNames = new Set(state.tasks.map((t) => t.category.name));
  for (const name of catNames) {
    const group = state.tasks.filter((t) => t.category.name === name);
    const done = group.filter((t) => t.isCompleted).length;
    completionRateByCategory[name] =
      group.length === 0 ? 0 : Math.round((done / group.length) * 100);
  }

  const doneByDay = new Set<string>();
  for (const t of state.tasks) {
    if (t.isCompleted && t.completedAt) {
      doneByDay.add(t.completedAt.slice(0, 10));
    }
  }
  let taskCursor = doneByDay.has(todayYmd) ? today : addDays(today, -1);
  let currentTaskStreak = 0;
  for (let i = 0; i < 365; i++) {
    if (doneByDay.has(localYmd(taskCursor))) {
      currentTaskStreak += 1;
      taskCursor = addDays(taskCursor, -1);
    } else {
      break;
    }
  }

  const last7DaysCompleted: [string, number][] = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i);
    const ymd = localYmd(d);
    const cnt = state.tasks.filter(
      (t) => t.isCompleted && (t.completedAt?.slice(0, 10) ?? '') === ymd,
    ).length;
    last7DaysCompleted.push([ymd.slice(5), cnt]);
  }

  const habitMetrics: Record<string, HabitMetrics> = {};
  let habitsCompletedToday = 0;
  for (const h of state.habits) {
    const metrics = computeHabitMetrics(h, state.habitCompletions, today);
    if (metrics.completedToday) habitsCompletedToday += 1;
    habitMetrics[h.id] = metrics;
  }

  const insights: string[] = [];
  if (overdueTasks > 0) {
    insights.push(
      `You have ${overdueTasks} overdue task${overdueTasks === 1 ? '' : 's'} — try Emergency Mode or Do First to knock one out.`,
    );
  }
  if (currentTaskStreak > 0) {
    insights.push(
      `${currentTaskStreak}-day task completion streak active. Keep momentum going!`,
    );
  }
  if (state.habits.length > 0) {
    insights.push(
      `${habitsCompletedToday} of ${state.habits.length} habits completed today.`,
    );
  }
  if (state.focusSessions.length > 0) {
    const mins = state.focusSessions.reduce((a, b) => a + b.durationMinutes, 0);
    insights.push(
      `Completed ${state.focusSessions.length} Pomodoro focus session${state.focusSessions.length === 1 ? '' : 's'} (${mins}m total).`,
    );
  }
  if (insights.length === 0) {
    insights.push('Add your first task or spin the Pomodoro dial to unlock insights.');
  }

  return {
    totalTasks,
    completedTasks,
    pendingTasks,
    overdueTasks,
    completionPercentage,
    currentTaskStreak,
    completionRateByPriority,
    overdueCountByPriority,
    completionRateByCategory,
    last7DaysCompleted,
    insights,
    totalHabits: state.habits.length,
    habitsCompletedToday,
    totalFocusMinutes: state.focusSessions.reduce((a, b) => a + b.durationMinutes, 0),
    totalFocusSessions: state.focusSessions.length,
    totalFocusXp: state.focusSessions.reduce((a, b) => a + b.xpEarned, 0),
    habitMetrics,
  };
}
