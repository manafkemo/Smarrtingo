import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CalendarDays,
  Check,
  Edit2,
  Flame,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useSmarttingoApi } from '../platform';
import {
  AppState,
  HABIT_PALETTE_COLORS,
  Habit,
  HabitMetrics,
  ProductivityAnalytics,
  argbToHex,
  localYmd,
} from '../types';
import { HABIT_ICON_OPTIONS, renderSmarttingoIcon } from '../utils/iconMap';

interface Props {
  state: AppState;
  analytics: ProductivityAnalytics | null;
  onStateChange: (next: AppState) => void;
  onSyncAfterChange: () => void;
  onShowToast: (msg: string, undo?: () => void) => void;
}

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const HabitsView: React.FC<Props> = ({
  state,
  analytics,
  onStateChange,
  onSyncAfterChange,
  onShowToast,
}) => {
  const api = useSmarttingoApi();
  const [isGridView, setIsGridView] = useState(true);
  const [todayOnly, setTodayOnly] = useState(false);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [showAddHabit, setShowAddHabit] = useState(false);
  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);
  const [detailYearly, setDetailYearly] = useState(false);
  const [inspectedDayMsg, setInspectedDayMsg] = useState<string | null>(null);
  const [openMenuHabitId, setOpenMenuHabitId] = useState<string | null>(null);

  // Add/Edit Habit State
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [dailyTarget, setDailyTarget] = useState(1);
  const [frequency, setFrequency] = useState(0); // 0=daily, 1=weekly
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [colorValue, setColorValue] = useState(HABIT_PALETTE_COLORS[0]);
  const [iconCodePoint, setIconCodePoint] = useState(0xe86c);

  const completionByHabitDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of state.habitCompletions) {
      map.set(`${c.habitId}_${c.date.slice(0, 10)}`, c.currentValue);
    }
    return map;
  }, [state.habitCompletions]);

  const getMetric = (habit: Habit): HabitMetrics => {
    return (
      analytics?.habitMetrics[habit.id] ?? {
        habitId: habit.id,
        todayValue: completionByHabitDay.get(`${habit.id}_${localYmd(new Date())}`) ?? 0,
        completedToday: false,
        scheduledToday: true,
        currentStreak: 0,
        bestStreak: 0,
        totalCompletedDays: 0,
        monthlyRate: 0,
      }
    );
  };

  const summaryPool = useMemo(() => {
    const scheduled = state.habits.filter((h) => getMetric(h).scheduledToday);
    return scheduled.length > 0 ? scheduled : state.habits;
  }, [state.habits, analytics]);

  const doneTodayCount = useMemo(
    () => summaryPool.filter((h) => getMetric(h).completedToday).length,
    [summaryPool, analytics],
  );

  const filteredHabits = useMemo(() => {
    return state.habits.filter((h) => {
      if (todayOnly && !getMetric(h).scheduledToday) return false;
      if (selectedCat && h.category !== selectedCat) return false;
      return true;
    });
  }, [state.habits, todayOnly, selectedCat, analytics]);

  const activeCategories = useMemo(() => {
    const set = new Set<string>();
    for (const h of state.habits) {
      if (h.category && h.category.trim()) set.add(h.category.trim());
    }
    return Array.from(set);
  }, [state.habits]);

  const handleActionTap = async (e: React.MouseEvent, habit: Habit) => {
    e.stopPropagation();
    const prevVal =
      completionByHabitDay.get(`${habit.id}_${localYmd(new Date())}`) ?? 0;
    const next = await api.incrementHabitProgress(habit.id);
    onStateChange(next);
    onSyncAfterChange();

    const nextVal = prevVal >= habit.dailyTarget ? 0 : prevVal + 1;
    const label =
      prevVal >= habit.dailyTarget
        ? `Reset today's progress for "${habit.name}"`
        : nextVal >= habit.dailyTarget
          ? `Completed "${habit.name}" today!`
          : `Logged ${nextVal}/${habit.dailyTarget} for "${habit.name}"`;

    onShowToast(label, () => {
      void api.setHabitCompletionValue(habit.id, prevVal).then((restored) => {
        onStateChange(restored);
        onSyncAfterChange();
      });
    });
  };

  const openCreateModal = (habitToEdit?: Habit) => {
    if (habitToEdit) {
      setEditingHabit(habitToEdit);
      setName(habitToEdit.name);
      setCategory(habitToEdit.category ?? '');
      setDailyTarget(habitToEdit.dailyTarget);
      setFrequency(habitToEdit.frequency);
      setSelectedDays(habitToEdit.selectedDays);
      setColorValue(habitToEdit.colorValue);
      setIconCodePoint(habitToEdit.iconCodePoint || 0xe86c);
    } else {
      setEditingHabit(null);
      setName('');
      setCategory('');
      setDailyTarget(1);
      setFrequency(0);
      setSelectedDays([1, 2, 3, 4, 5, 6, 7]);
      setColorValue(HABIT_PALETTE_COLORS[0]);
      setIconCodePoint(0xe86c);
    }
    setOpenMenuHabitId(null);
    setShowAddHabit(true);
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingHabit) {
      const next = await api.updateHabit({
        ...editingHabit,
        name: name.trim(),
        category: category.trim() || null,
        dailyTarget,
        frequency,
        selectedDays,
        colorValue,
        iconCodePoint,
      });
      onStateChange(next);
    } else {
      const next = await api.createHabit({
        name: name.trim(),
        category: category.trim() || null,
        dailyTarget,
        frequency,
        selectedDays,
        colorValue,
        iconCodePoint,
      });
      onStateChange(next);
    }
    onSyncAfterChange();
    setShowAddHabit(false);
  };

  /**
   * Flutter HabitActionButton:
   * - Completed -> solid circle in habit color + white Check icon
   * - Multi-step partial -> circular SVG progress ring + "5/8" counter
   * - Pending -> bordered/tinted circle showing the Habit's actual Icon!
   */
  const renderActionRing = (habit: Habit, size = 34) => {
    const val =
      completionByHabitDay.get(`${habit.id}_${localYmd(new Date())}`) ?? 0;
    const target = Math.max(1, habit.dailyTarget);
    const completed = val >= target;
    const hex = argbToHex(habit.colorValue);
    const pct = Math.min(1, val / target);
    const ringR = size / 2 - 2;
    const circ = 2 * Math.PI * ringR;

    return (
      <button
        type="button"
        onClick={(e) => handleActionTap(e, habit)}
        title={
          completed
            ? 'Completed today (click to reset)'
            : target > 1
              ? `Log progress (${val}/${target})`
              : 'Mark complete for today'
        }
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          border:
            completed || target > 1
              ? 'none'
              : `1.8px solid ${hex}88`,
          background: completed ? hex : 'var(--surface)',
          color: completed ? '#ffffff' : hex,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: size * 0.27,
          fontWeight: 800,
          cursor: 'pointer',
          flexShrink: 0,
          position: 'relative',
          padding: 0,
        }}
      >
        {!completed && target > 1 && (
          <svg
            width={size}
            height={size}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={ringR}
              fill="none"
              stroke={`${hex}30`}
              strokeWidth={2.5}
            />
            {pct > 0 && (
              <circle
                cx={size / 2}
                cy={size / 2}
                r={ringR}
                fill="none"
                stroke={hex}
                strokeWidth={2.5}
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - pct)}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            )}
          </svg>
        )}

        {completed ? (
          <Check size={Math.round(size * 0.52)} />
        ) : target > 1 && val > 0 ? (
          <span>
            {val}/{target}
          </span>
        ) : (
          renderSmarttingoIcon(habit.iconCodePoint, habit.name, Math.round(size * 0.5), hex)
        )}
      </button>
    );
  };

  const renderMonthlyHeatmap = (habit: Habit, clickablePast = false) => {
    const now = new Date();
    const todayStr = localYmd(now);
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstJsDay = new Date(year, month, 1).getDay();
    const offset = firstJsDay === 0 ? 6 : firstJsDay - 1;
    const hex = argbToHex(habit.colorValue);

    const cells: React.ReactNode[] = [];
    for (let i = 0; i < offset; i++) {
      cells.push(<div key={`empty_${i}`} />);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const ymd = localYmd(d);
      const isToday = ymd === todayStr;
      const isFuture = ymd > todayStr;
      const val = completionByHabitDay.get(`${habit.id}_${ymd}`) ?? 0;
      const opacity =
        val <= 0
          ? 0.09
          : val >= habit.dailyTarget
            ? 1.0
            : 0.3 + 0.7 * (val / habit.dailyTarget);

      cells.push(
        <div
          key={ymd}
          className={`habit-cell ${isToday ? 'today' : ''}`}
          title={`${ymd}: ${val}/${habit.dailyTarget}`}
          onClick={(e) => {
            if (!isFuture && clickablePast) {
              e.stopPropagation();
              setInspectedDayMsg(
                val >= habit.dailyTarget
                  ? `${ymd} — Completed (${val}/${habit.dailyTarget})`
                  : val > 0
                    ? `${ymd} — Partial (${val}/${habit.dailyTarget})`
                    : `${ymd} — No completion logged`,
              );
            }
          }}
          style={{
            background: isFuture ? 'rgba(128,128,128,0.08)' : hex,
            opacity: isFuture ? 1 : opacity,
            cursor: !isFuture && clickablePast ? 'pointer' : 'default',
          }}
        />,
      );
    }

    return (
      <div>
        <div className="habit-grid-7" style={{ marginBottom: 4 }}>
          {WEEKDAY_LETTERS.map((l, idx) => (
            <div
              key={idx}
              style={{
                textAlign: 'center',
                fontSize: 9.5,
                fontWeight: 700,
                color: 'var(--text-muted)',
              }}
            >
              {l}
            </div>
          ))}
        </div>
        <div className="habit-grid-7">{cells}</div>
      </div>
    );
  };

  const renderYearlyHeatmap = (habit: Habit) => {
    const today = new Date();
    const todayStr = localYmd(today);
    const jsDay = today.getDay();
    const mondayOffset = jsDay === 0 ? 6 : jsDay - 1;
    const currentMonday = new Date(today);
    currentMonday.setDate(today.getDate() - mondayOffset);
    const startMonday = new Date(currentMonday);
    startMonday.setDate(currentMonday.getDate() - 51 * 7);
    const hex = argbToHex(habit.colorValue);

    const cols = Array.from({ length: 52 }, (_, colIdx) => {
      const weekStart = new Date(startMonday);
      weekStart.setDate(startMonday.getDate() + colIdx * 7);
      const monthLabel =
        weekStart.getDate() <= 7
          ? weekStart.toLocaleDateString('en-US', { month: 'short' })
          : '';
      const cells = Array.from({ length: 7 }, (_, rowIdx) => {
        const d = new Date(weekStart);
        d.setDate(weekStart.getDate() + rowIdx);
        const ymd = localYmd(d);
        const isFuture = ymd > todayStr;
        const isToday = ymd === todayStr;
        const val = completionByHabitDay.get(`${habit.id}_${ymd}`) ?? 0;
        const opacity =
          val <= 0
            ? 0.1
            : val >= habit.dailyTarget
              ? 1
              : 0.3 + 0.7 * (val / habit.dailyTarget);
        return { ymd, isFuture, isToday, val, opacity };
      });
      return { monthLabel, cells };
    });

    return (
      <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
        <div style={{ minWidth: 740 }}>
          {/* Month headers matching Flutter habit_grid.dart */}
          <div style={{ display: 'flex', gap: 3, marginLeft: 32, marginBottom: 4 }}>
            {cols.map((w, idx) => (
              <div
                key={idx}
                style={{
                  width: 11.5,
                  fontSize: 9,
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'visible',
                }}
              >
                {w.monthLabel}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
            {/* Weekday labels Tue/Thu/Sat */}
            <div
              style={{
                width: 28,
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                fontSize: 9,
                fontWeight: 600,
                color: 'var(--text-muted)',
              }}
            >
              {['', 'Tue', '', 'Thu', '', 'Sat', ''].map((lbl, idx) => (
                <div
                  key={idx}
                  style={{ height: 11.5, display: 'flex', alignItems: 'center' }}
                >
                  {lbl}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 3 }}>
              {cols.map((week, wIdx) => (
                <div
                  key={wIdx}
                  style={{ display: 'flex', flexDirection: 'column', gap: 3 }}
                >
                  {week.cells.map((cell) => (
                    <div
                      key={cell.ymd}
                      title={`${cell.ymd}: ${cell.val}/${habit.dailyTarget}`}
                      style={{
                        width: 11.5,
                        height: 11.5,
                        borderRadius: 2.5,
                        background: cell.isFuture ? 'rgba(128,128,128,0.1)' : hex,
                        opacity: cell.isFuture ? 1 : cell.opacity,
                        outline: cell.isToday ? '1.5px solid var(--text-strong)' : 'none',
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const ratio = summaryPool.length === 0 ? 0 : doneTodayCount / summaryPool.length;
  const pct = Math.round(ratio * 100);
  const allDone = summaryPool.length > 0 && doneTodayCount === summaryPool.length;

  const activeDetailHabit = useMemo(() => {
    if (!detailHabit) return null;
    return state.habits.find((h) => h.id === detailHabit.id) ?? null;
  }, [detailHabit, state.habits]);

  return (
    <div className="container-inner" onClick={() => setOpenMenuHabitId(null)}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          marginBottom: 14,
          gap: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Habit Tracker</h2>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              padding: 4,
              borderRadius: 999,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              gap: 4,
              boxShadow: 'var(--shadow)',
            }}
          >
            <button
              className={`btn btn-sm ${isGridView ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 999 }}
              onClick={() => setIsGridView(true)}
            >
              <LayoutGrid size={14} /> Month
            </button>
            <button
              className={`btn btn-sm ${!isGridView ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: 999 }}
              onClick={() => setIsGridView(false)}
            >
              <CalendarDays size={14} /> Year
            </button>
          </div>
          <button className="btn btn-primary" onClick={() => openCreateModal()}>
            <Plus size={16} /> Add Habit
          </button>
        </div>
      </div>

      {state.habits.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center' }}>
          <div
            style={{
              width: 72,
              height: 72,
              margin: '0 auto 16px',
              borderRadius: '50%',
              background: 'rgba(15, 82, 87, 0.1)',
              color: '#0F5257',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <LayoutGrid size={34} />
          </div>
          <div style={{ fontSize: 19, fontWeight: 800, marginBottom: 6 }}>
            Build lasting habits
          </div>
          <div
            style={{
              fontSize: 13.5,
              color: 'var(--text-muted)',
              maxWidth: 420,
              margin: '0 auto 18px',
            }}
          >
            Track daily routines with monthly calendars, 52-week heatmaps, and
            automatic streak tracking.
          </div>
          <button className="btn btn-primary" onClick={() => openCreateModal()}>
            <Plus size={16} /> Add Your First Habit
          </button>
        </div>
      ) : (
        <>
          {/* Today's Focus Banner */}
          <div
            className="card"
            style={{
              padding: 16,
              marginBottom: 14,
              borderColor: allDone ? 'var(--primary)' : 'var(--border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {allDone ? (
                    <>
                      <span>All habits done today!</span>
                      <Award size={16} color="#0F5257" />
                    </>
                  ) : (
                    "Today's Habits"
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {doneTodayCount} of {summaryPool.length} completed • Tap circle icon to log, card for streaks & history
                </div>
              </div>
              <span
                style={{
                  padding: '4px 11px',
                  borderRadius: 999,
                  background: 'rgba(15, 82, 87, 0.12)',
                  color: 'var(--primary)',
                  fontWeight: 800,
                  fontSize: 12.5,
                }}
              >
                {pct}%
              </span>
            </div>
            <div
              style={{
                height: 7,
                borderRadius: 6,
                background: 'rgba(15, 82, 87, 0.12)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: 'var(--primary)',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
          </div>

          {/* Filter Bar */}
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <button
              className={`chip ${!todayOnly && !selectedCat ? 'selected' : ''}`}
              onClick={() => {
                setTodayOnly(false);
                setSelectedCat(null);
              }}
            >
              All
            </button>
            <button
              className={`chip ${todayOnly ? 'selected' : ''}`}
              onClick={() => setTodayOnly((v) => !v)}
            >
              <Calendar size={13} /> Today
            </button>
            {activeCategories.map((cat) => (
              <button
                key={cat}
                className={`chip ${selectedCat === cat ? 'selected' : ''}`}
                onClick={() => setSelectedCat(selectedCat === cat ? null : cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Grid (Monthly) or List (Yearly) */}
          {isGridView ? (
            <div className="habits-grid">
              {filteredHabits.map((habit) => {
                const m = getMetric(habit);
                const hex = argbToHex(habit.colorValue);
                const menuOpen = openMenuHabitId === habit.id;
                return (
                  <div
                    key={habit.id}
                    className="habit-month-card"
                    style={{
                      borderColor: m.completedToday ? `${hex}88` : undefined,
                      position: 'relative',
                    }}
                    onClick={() => {
                      setDetailHabit(habit);
                      setDetailYearly(false);
                      setInspectedDayMsg(null);
                    }}
                  >
                    <div
                      className="habit-month-header"
                      style={{ background: `${hex}18` }}
                    >
                      {renderActionRing(habit, 34)}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 13.5,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {habit.name}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            flexWrap: 'wrap',
                          }}
                        >
                          {m.currentStreak > 0 && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: '#ea580c', fontWeight: 700 }}>
                              <Flame size={11} /> {m.currentStreak}d
                            </span>
                          )}
                          <span>
                            {!m.scheduledToday && m.todayValue === 0
                              ? 'Rest day'
                              : habit.dailyTarget > 1
                                ? `${m.todayValue}/${habit.dailyTarget} today`
                                : m.completedToday
                                  ? 'Done today'
                                  : habit.frequency === 0
                                    ? 'Daily'
                                    : 'Scheduled'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28 }}
                        title="Habit options"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuHabitId(menuOpen ? null : habit.id);
                        }}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                    </div>

                    {menuOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 42,
                          right: 10,
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: 12,
                          boxShadow: 'var(--shadow-lg)',
                          padding: 6,
                          zIndex: 20,
                          minWidth: 130,
                          display: 'grid',
                          gap: 2,
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ justifyContent: 'flex-start' }}
                          onClick={() => openCreateModal(habit)}
                        >
                          <Edit2 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ justifyContent: 'flex-start', color: '#ef4444' }}
                          onClick={async () => {
                            setOpenMenuHabitId(null);
                            const next = await api.deleteHabit(habit.id);
                            onStateChange(next);
                            onSyncAfterChange();
                          }}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    )}

                    <div style={{ padding: 12 }}>
                      {renderMonthlyHeatmap(habit, false)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              {filteredHabits.map((habit) => {
                const m = getMetric(habit);
                const hex = argbToHex(habit.colorValue);
                return (
                  <div
                    key={habit.id}
                    className="card"
                    style={{
                      padding: 16,
                      cursor: 'pointer',
                      borderColor: m.completedToday ? `${hex}88` : undefined,
                    }}
                    onClick={() => {
                      setDetailHabit(habit);
                      setDetailYearly(true);
                      setInspectedDayMsg(null);
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        marginBottom: 14,
                      }}
                    >
                      {renderActionRing(habit, 36)}
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 15.5 }}>
                          {habit.name}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          {m.currentStreak > 0 && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#ea580c', fontWeight: 700 }}>
                              <Flame size={12} /> {m.currentStreak}d streak
                            </span>
                          )}
                          <span>
                            {[
                              `${m.totalCompletedDays} total days`,
                              habit.category,
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Edit Habit"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCreateModal(habit);
                        }}
                      >
                        <Edit2 size={15} />
                      </button>
                    </div>
                    {renderYearlyHeatmap(habit)}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Habit Detail Modal */}
      {activeDetailHabit && (
        <div className="modal-backdrop" onClick={() => setDetailHabit(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            {(() => {
              const m = getMetric(activeDetailHabit);
              const hex = argbToHex(activeDetailHabit.colorValue);
              return (
                <>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      marginBottom: 16,
                    }}
                  >
                    {renderActionRing(activeDetailHabit, 44)}
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: 0 }}>{activeDetailHabit.name}</h3>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {activeDetailHabit.category || 'General'} • Target:{' '}
                        {activeDetailHabit.dailyTarget}/day
                      </div>
                    </div>
                    <button
                      className="btn btn-sm btn-outline"
                      onClick={() => {
                        setDetailHabit(null);
                        openCreateModal(activeDetailHabit);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="icon-btn"
                      onClick={async () => {
                        const next = await api.deleteHabit(activeDetailHabit.id);
                        onStateChange(next);
                        onSyncAfterChange();
                        setDetailHabit(null);
                      }}
                    >
                      <Trash2 size={17} color="#ef4444" />
                    </button>
                    <button
                      className="icon-btn"
                      onClick={() => setDetailHabit(null)}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 10,
                      marginBottom: 16,
                    }}
                  >
                    <div className="card" style={{ padding: 12, textAlign: 'center' }}>
                      <Flame size={18} color="#ea580c" />
                      <div style={{ fontSize: 18, fontWeight: 800 }}>
                        {m.currentStreak}d
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Streak
                      </div>
                    </div>
                    <div className="card" style={{ padding: 12, textAlign: 'center' }}>
                      <Award size={18} color="#d97706" />
                      <div style={{ fontSize: 18, fontWeight: 800 }}>
                        {m.bestStreak}d
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Best
                      </div>
                    </div>
                    <div className="card" style={{ padding: 12, textAlign: 'center' }}>
                      <TrendingUp size={18} color={hex} />
                      <div style={{ fontSize: 18, fontWeight: 800 }}>
                        {Math.round(
                          m.monthlyRate > 0 && m.monthlyRate <= 1
                            ? m.monthlyRate * 100
                            : m.monthlyRate,
                        )}
                        %
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        This Month ({m.totalCompletedDays} total)
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 14,
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {activeDetailHabit.frequency === 0
                        ? 'Daily Schedule'
                        : 'Weekly Schedule'}
                    </span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {WEEKDAY_LETTERS.map((l, idx) => {
                        const active =
                          activeDetailHabit.frequency === 0 ||
                          activeDetailHabit.selectedDays.includes(idx + 1);
                        return (
                          <span
                            key={idx}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 10.5,
                              fontWeight: 700,
                              background: active
                                ? `${hex}28`
                                : 'var(--surface-alt)',
                              color: active ? hex : 'var(--text-muted)',
                            }}
                          >
                            {l}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: 14 }}>
                      {detailYearly ? '52-Week Consistency' : 'This Month'}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className={`chip ${!detailYearly ? 'selected' : ''}`}
                        onClick={() => setDetailYearly(false)}
                      >
                        Month
                      </button>
                      <button
                        className={`chip ${detailYearly ? 'selected' : ''}`}
                        onClick={() => setDetailYearly(true)}
                      >
                        Year
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: 'var(--surface-alt)',
                    }}
                  >
                    {detailYearly ? (
                      renderYearlyHeatmap(activeDetailHabit)
                    ) : (
                      <>
                        {renderMonthlyHeatmap(activeDetailHabit, true)}
                        <div
                          style={{
                            marginTop: 10,
                            textAlign: 'center',
                            fontSize: 12,
                            color: 'var(--text-muted)',
                          }}
                        >
                          {inspectedDayMsg ??
                            'Click any past day to inspect completion'}
                        </div>
                      </>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Add / Edit Habit Modal (Flutter AddHabitDialog with Color Swatches & Icon Picker) */}
      {showAddHabit && (
        <div className="modal-backdrop" onClick={() => setShowAddHabit(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 490 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 21 }}>
                {editingHabit ? 'Edit Habit' : 'New Habit'}
              </h3>
              <button className="icon-btn" onClick={() => setShowAddHabit(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveHabit} style={{ display: 'grid', gap: 14 }}>
              <input
                className="input"
                placeholder="Habit name (e.g., Read 20 pages)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
                <input
                  className="input"
                  placeholder="Category (optional)"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  className="input"
                  value={dailyTarget}
                  onChange={(e) =>
                    setDailyTarget(Math.max(1, Math.min(12, Number(e.target.value))))
                  }
                  title="Daily target"
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Frequency</label>
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <button
                    type="button"
                    className={`chip ${frequency === 0 ? 'selected' : ''}`}
                    onClick={() => setFrequency(0)}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    className={`chip ${frequency === 1 ? 'selected' : ''}`}
                    onClick={() => setFrequency(1)}
                  >
                    Weekly Days
                  </button>
                </div>
                {frequency === 1 && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    {WEEKDAY_LETTERS.map((l, idx) => {
                      const wd = idx + 1;
                      const active = selectedDays.includes(wd);
                      return (
                        <button
                          key={wd}
                          type="button"
                          className={`chip ${active ? 'selected' : ''}`}
                          onClick={() => {
                            setSelectedDays((prev) =>
                              prev.includes(wd)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== wd)
                                  : prev
                                : [...prev, wd].sort(),
                            );
                          }}
                        >
                          {l}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Color</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                  {HABIT_PALETTE_COLORS.map((c) => {
                    const hex = argbToHex(c);
                    const active = colorValue === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColorValue(c)}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: '50%',
                          background: hex,
                          border: active ? '2px solid #ffffff' : 'none',
                          boxShadow: active ? `0 0 0 2.5px ${hex}` : 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#fff',
                          cursor: 'pointer',
                        }}
                      >
                        {active && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>Icon</label>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: 8,
                    marginTop: 6,
                    padding: 10,
                    borderRadius: 14,
                    background: 'var(--surface-alt)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {HABIT_ICON_OPTIONS.map((opt) => {
                    const active = iconCodePoint === opt.codePoint;
                    const activeHex = argbToHex(colorValue);
                    return (
                      <button
                        key={opt.codePoint}
                        type="button"
                        title={opt.label}
                        onClick={() => setIconCodePoint(opt.codePoint)}
                        style={{
                          height: 38,
                          borderRadius: 10,
                          border: active ? `2px solid ${activeHex}` : '1px solid transparent',
                          background: active ? `${activeHex}20` : 'var(--surface)',
                          color: active ? activeHex : 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        {opt.render(18, active ? activeHex : 'currentColor')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowAddHabit(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingHabit ? 'Update Habit' : 'Create Habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
