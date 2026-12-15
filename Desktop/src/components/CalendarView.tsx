import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Repeat,
} from 'lucide-react';
import { api } from '../api';
import {
  AppState,
  CalendarOccurrence,
  argbToHex,
  localYmd,
} from '../types';

interface Props {
  state: AppState;
}

export const CalendarView: React.FC<Props> = ({ state }) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [occurrences, setOccurrences] = useState<CalendarOccurrence[]>([]);

  const selectedYmd = localYmd(selectedDate);
  const todayYmd = localYmd(new Date());

  useEffect(() => {
    void api.getCalendarDayOccurrences(selectedYmd).then(setOccurrences);
  }, [selectedYmd, state.tasks]);

  const stripDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(selectedDate);
    d.setDate(selectedDate.getDate() - 3 + i);
    return d;
  });

  const shiftDays = (delta: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + delta);
    setSelectedDate(d);
  };

  const hours = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 to 23:00
  const now = new Date();
  const nowHour = now.getHours();
  const nowMinute = now.getMinutes();
  const showRedLine =
    selectedYmd === todayYmd && nowHour >= 6 && nowHour <= 23;

  return (
    <div className="container-inner">
      {/* Flutter CalendarScreen Header: Centered Month Dropdown + Date Nav */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
          gap: 12,
        }}
      >
        <div style={{ width: 96 }} />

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
            className="icon-btn"
            onClick={() => shiftDays(-7)}
            title="Previous week"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="btn btn-sm btn-outline"
            onClick={() => setSelectedDate(new Date())}
          >
            Today
          </button>
          <button
            className="icon-btn"
            onClick={() => shiftDays(7)}
            title="Next week"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Horizontal Day Strip (Flutter Circular Dark-Teal Selected Badge) */}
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
          const hasTasks = state.tasks.some((t) => t.date.slice(0, 10) === ymd);
          return (
            <button
              key={ymd}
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
                  color: isSel ? '#0F5257' : 'var(--text-muted)',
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
                      ? '#0F5257'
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

      {/* Single-Day Timeline with Red Current Time Indicator */}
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

                {/* Flutter Red Current Time Line inside matching hour slot */}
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
    </div>
  );
};
