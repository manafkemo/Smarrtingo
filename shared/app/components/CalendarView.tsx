import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Repeat,
} from 'lucide-react';
import { useSmarttingoApi } from '../platform';
import {
  AppState,
  CalendarOccurrence,
  argbToHex,
  localYmd,
} from '../types';
import { getDayOccurrences } from '../utils/recurrence';

interface Props {
  state: AppState;
}

type CalendarMode = 'day' | 'week' | 'month';

export const CalendarView: React.FC<Props> = ({ state }) => {
  const api = useSmarttingoApi();
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [mode, setMode] = useState<CalendarMode>('day');
  const [occurrences, setOccurrences] = useState<CalendarOccurrence[]>([]);

  const selectedYmd = localYmd(selectedDate);
  const todayYmd = localYmd(new Date());

  useEffect(() => {
    void api.getCalendarDayOccurrences(selectedYmd).then(setOccurrences);
  }, [api, selectedYmd, state.tasks]);

  const stripDays = useMemo(() => {
    if (mode === 'week') {
      const wd = selectedDate.getDay() === 0 ? 7 : selectedDate.getDay(); // 1..7
      const mon = new Date(selectedDate);
      mon.setDate(selectedDate.getDate() - (wd - 1));
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(mon);
        d.setDate(mon.getDate() + i);
        return d;
      });
    }
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(selectedDate);
      d.setDate(selectedDate.getDate() - 3 + i);
      return d;
    });
  }, [selectedDate, mode]);

  const monthCells = useMemo(() => {
    const year = selectedDate.getFullYear();
    const month = selectedDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const firstWeekday = firstOfMonth.getDay() === 0 ? 7 : firstOfMonth.getDay(); // 1=Mon
    const startOffset = firstWeekday - 1;
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cellCount = Math.ceil((startOffset + totalDays) / 7) * 7;

    return Array.from({ length: cellCount }, (_, i) => {
      const d = new Date(year, month, 1 - startOffset + i);
      const ymd = localYmd(d);
      const items = getDayOccurrences(state.tasks, ymd);
      return {
        date: d,
        ymd,
        inMonth: d.getMonth() === month,
        items,
      };
    });
  }, [selectedDate, state.tasks]);

  const shiftNav = (direction: -1 | 1) => {
    const d = new Date(selectedDate);
    if (mode === 'month') {
      d.setMonth(d.getMonth() + direction);
    } else {
      d.setDate(d.getDate() + 7 * direction);
    }
    setSelectedDate(d);
  };

  const hours = Array.from({ length: 18 }, (_, i) => i + 6);
  const now = new Date();
  const nowHour = now.getHours();
  const nowMinute = now.getMinutes();
  const showRedLine =
    selectedYmd === todayYmd && nowHour >= 6 && nowHour <= 23;

  return (
    <div className="container-inner">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 999,
            padding: 3,
            gap: 2,
          }}
        >
          {(['day', 'week', 'month'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                background: mode === m ? 'var(--primary)' : 'transparent',
                color: mode === m ? '#ffffff' : 'var(--text-muted)',
              }}
            >
              {m === 'day' ? 'Timeline' : m === 'week' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 20,
            fontWeight: 800,
            color: 'var(--text)',
            cursor: 'pointer',
            position: 'relative',
          }}
        >
          <span>
            {selectedDate.toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </span>
          <ChevronDown size={20} />
          <input
            type="date"
            value={selectedYmd}
            onChange={(e) => {
              if (!e.target.value) return;
              const [y, m, d] = e.target.value.split('-').map(Number);
              setSelectedDate(new Date(y, m - 1, d));
            }}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0,
              cursor: 'pointer',
            }}
          />
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => shiftNav(-1)}
            title={mode === 'month' ? 'Previous month' : 'Previous week'}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setSelectedDate(new Date())}
          >
            Today
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => shiftNav(1)}
            title={mode === 'month' ? 'Next month' : 'Next week'}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Month View */}
      {mode === 'month' && (
        <div className="card" style={{ padding: 14 }}>
          <div className="calendar-month-weekdays">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((wd) => (
              <div key={wd} className="calendar-weekday-lbl">
                {wd}
              </div>
            ))}
          </div>
          <div className="calendar-month-grid">
            {monthCells.map((cell) => {
              const isSel = cell.ymd === selectedYmd;
              const isToday = cell.ymd === todayYmd;
              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.date);
                    setMode('day');
                  }}
                  className={`calendar-month-cell ${isSel ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                  style={{ opacity: cell.inMonth ? 1 : 0.45 }}
                >
                  <div className="calendar-cell-day">{cell.date.getDate()}</div>
                  <div className="calendar-cell-items">
                    {cell.items.slice(0, 3).map((occ) => (
                      <div
                        key={`${occ.task.id}_${occ.occurrenceDate}`}
                        className="calendar-cell-pill"
                        style={{
                          background: argbToHex(occ.task.category.colorValue),
                          opacity: occ.task.isCompleted ? 0.55 : 1,
                        }}
                      >
                        {occ.isProjectedRepeat && <Repeat size={9} />}
                        <span>{occ.task.title}</span>
                      </div>
                    ))}
                    {cell.items.length > 3 && (
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>
                        +{cell.items.length - 3} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Weekly 7-Column View */}
      {mode === 'week' && (
        <div className="calendar-week-grid">
          {stripDays.map((d) => {
            const ymd = localYmd(d);
            const isToday = ymd === todayYmd;
            const isSel = ymd === selectedYmd;
            const items = getDayOccurrences(state.tasks, ymd);
            return (
              <div
                key={ymd}
                className="card"
                style={{
                  padding: 12,
                  borderColor: isSel ? 'var(--primary)' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  minHeight: 260,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(d);
                    setMode('day');
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'var(--text-strong)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: isToday ? 'var(--primary)' : 'var(--text-muted)',
                    }}
                  >
                    {d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>
                    {d.getDate()} {isToday ? '• Today' : ''}
                  </div>
                </button>

                {items.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', paddingTop: 12 }}>
                    No tasks
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {items.map((occ) => (
                      <div
                        key={`${occ.task.id}_${occ.occurrenceDate}`}
                        onClick={() => {
                          setSelectedDate(d);
                          setMode('day');
                        }}
                        style={{
                          padding: '7px 9px',
                          borderRadius: 9,
                          background: argbToHex(occ.task.category.colorValue),
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          opacity: occ.task.isCompleted ? 0.55 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, opacity: 0.9 }}>
                          <span>{occ.occurrenceDate.slice(11, 16) || 'All day'}</span>
                          {occ.isProjectedRepeat && <Repeat size={11} />}
                        </div>
                        <div style={{ textDecoration: occ.task.isCompleted ? 'line-through' : 'none' }}>
                          {occ.task.title}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Day Timeline Mode */}
      {mode === 'day' && (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 8,
              marginBottom: 14,
              padding: '8px 4px',
            }}
          >
            {stripDays.map((d) => {
              const ymd = localYmd(d);
              const isSel = ymd === selectedYmd;
              const isToday = ymd === todayYmd;
              const hasTasks = getDayOccurrences(state.tasks, ymd).length > 0;
              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 4px',
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      letterSpacing: 0.4,
                      color: isSel ? 'var(--primary)' : 'var(--text-muted)',
                    }}
                  >
                    {d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}
                  </span>
                  <span
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 16,
                      fontWeight: 800,
                      background: isSel ? '#0F5257' : 'transparent',
                      color: isSel
                        ? '#ffffff'
                        : isToday
                          ? 'var(--primary)'
                          : 'var(--text-strong)',
                      boxShadow: isSel
                        ? '0 4px 12px rgba(15, 82, 87, 0.28)'
                        : 'none',
                      border:
                        !isSel && isToday
                          ? '1.5px solid rgba(15, 82, 87, 0.35)'
                          : 'none',
                    }}
                  >
                    {d.getDate()}
                  </span>
                  <span
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      background: hasTasks
                        ? isSel
                          ? '#0F5257'
                          : '#8DBFAF'
                        : 'transparent',
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div className="card" style={{ padding: '14px 18px', position: 'relative' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 13,
                fontWeight: 700,
                marginBottom: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>{selectedDate.toDateString()}</span>
              <span>
                {occurrences.length} {occurrences.length === 1 ? 'task' : 'tasks'} scheduled
              </span>
            </div>

            <div style={{ position: 'relative' }}>
              {hours.map((hr) => {
                const hrTasks = occurrences.filter((occ) => {
                  const parsed = new Date(occ.occurrenceDate);
                  return !Number.isNaN(parsed.getTime()) && parsed.getHours() === hr;
                });
                return (
                  <div
                    key={hr}
                    style={{
                      display: 'flex',
                      borderTop: '1px solid var(--border)',
                      minHeight: 56,
                      padding: '6px 0',
                      gap: 14,
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        width: 56,
                        fontSize: 12,
                        color: 'var(--text-muted)',
                        fontWeight: 600,
                        textAlign: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {String(hr).padStart(2, '0')}:00
                    </div>

                    <div
                      style={{
                        flex: 1,
                        display: 'grid',
                        gridTemplateColumns:
                          hrTasks.length > 1
                            ? `repeat(${Math.min(3, hrTasks.length)}, 1fr)`
                            : '1fr',
                        gap: 8,
                      }}
                    >
                      {hrTasks.map((occ) => {
                        const color = argbToHex(occ.task.category.colorValue);
                        const startDt = new Date(occ.occurrenceDate);
                        const timeRange = `${String(startDt.getHours()).padStart(2, '0')}:${String(startDt.getMinutes()).padStart(2, '0')}`;
                        return (
                          <div
                            key={`${occ.task.id}_${occ.occurrenceDate}`}
                            style={{
                              padding: '9px 13px',
                              borderRadius: 10,
                              background: color,
                              color: '#ffffff',
                              opacity: occ.task.isCompleted ? 0.55 : 1,
                              boxShadow: '0 3px 8px rgba(0,0,0,0.12)',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: 10.5,
                                fontWeight: 600,
                                opacity: 0.88,
                                marginBottom: 2,
                              }}
                            >
                              <span>
                                {timeRange} • {occ.task.category.name}
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                {occ.isProjectedRepeat && <Repeat size={12} />}
                                {occ.task.isCompleted && <CheckCircle2 size={13} />}
                              </div>
                            </div>
                            <div
                              style={{
                                fontWeight: 700,
                                fontSize: 13.5,
                                textDecoration: occ.task.isCompleted ? 'line-through' : 'none',
                              }}
                            >
                              {occ.task.title}
                            </div>
                            {occ.task.description && (
                              <div
                                style={{
                                  fontSize: 11,
                                  opacity: 0.85,
                                  marginTop: 2,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {occ.task.description}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {showRedLine && nowHour === hr && (
                      <div
                        style={{
                          position: 'absolute',
                          top: `${(nowMinute / 60) * 100}%`,
                          left: 0,
                          right: 0,
                          display: 'flex',
                          alignItems: 'center',
                          pointerEvents: 'none',
                          zIndex: 5,
                        }}
                      >
                        <span
                          style={{
                            background: '#EF4444',
                            color: '#ffffff',
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '2px 5px',
                            borderRadius: 4,
                            width: 48,
                            textAlign: 'center',
                          }}
                        >
                          {String(nowHour).padStart(2, '0')}:
                          {String(nowMinute).padStart(2, '0')}
                        </span>
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: '#EF4444',
                            marginLeft: 5,
                          }}
                        />
                        <div
                          style={{
                            flex: 1,
                            height: 1.5,
                            background: '#EF4444',
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
