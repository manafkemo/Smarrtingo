import React, { useState } from 'react';
import { Check, CheckCircle2, GripVertical, Network } from 'lucide-react';
import { playAudioAsset, useSmarttingoApi } from '../platform';
import { AppState, Task, argbToHex, localYmd } from '../types';
import { renderSmarttingoIcon } from '../utils/iconMap';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onSyncAfterChange: () => void;
  onOpenMcpPrompt: () => void;
}

type QuadrantKey = 'q1' | 'q2' | 'q3' | 'q4';

export const PriorityMatrixView: React.FC<Props> = ({
  state,
  onStateChange,
  onSyncAfterChange,
  onOpenMcpPrompt,
}) => {
  const api = useSmarttingoApi();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverQ, setDragOverQ] = useState<QuadrantKey | null>(null);

  const todayStr = localYmd(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = localYmd(tomorrowDate);

  const pending = state.tasks.filter((t) => !t.isCompleted);

  const q1DoFirst = pending.filter(
    (t) => t.priority === 3 || (t.priority === 2 && t.date.slice(0, 10) <= todayStr),
  );
  const q2Schedule = pending.filter(
    (t) => t.priority === 2 && t.date.slice(0, 10) > todayStr,
  );
  const q3Delegate = pending.filter(
    (t) => t.priority <= 1 && t.date.slice(0, 10) <= todayStr,
  );
  const q4Eliminate = pending.filter(
    (t) => t.priority <= 1 && t.date.slice(0, 10) > todayStr,
  );

  const toggleDone = async (task: Task) => {
    playAudioAsset('success');
    const next = await api.toggleTaskCompletion(task.id);
    onStateChange(next);
    onSyncAfterChange();
  };

  const moveToQuadrant = async (task: Task, target: QuadrantKey) => {
    const timePart = task.date.includes('T') ? task.date.slice(10) : 'T09:00:00';
    let nextPriority = task.priority;
    let nextDate = task.date;

    if (target === 'q1') {
      nextPriority = 3;
      if (task.date.slice(0, 10) > todayStr) {
        nextDate = `${todayStr}${timePart}`;
      }
    } else if (target === 'q2') {
      nextPriority = 2;
      if (task.date.slice(0, 10) <= todayStr) {
        nextDate = `${tomorrowStr}${timePart}`;
      }
    } else if (target === 'q3') {
      nextPriority = 1;
      if (task.date.slice(0, 10) > todayStr) {
        nextDate = `${todayStr}${timePart}`;
      }
    } else {
      nextPriority = 0;
      if (task.date.slice(0, 10) <= todayStr) {
        nextDate = `${tomorrowStr}${timePart}`;
      }
    }

    const next = await api.updateTask({ ...task, priority: nextPriority, date: nextDate });
    onStateChange(next);
    onSyncAfterChange();
  };

  const quadrants: Array<{
    key: QuadrantKey;
    short: string;
    title: string;
    subtitle: string;
    accent: string;
    tasks: Task[];
  }> = [
    {
      key: 'q1',
      short: 'Q1',
      title: 'Q1 Do First',
      subtitle: 'Urgent & high-impact today',
      accent: '#EF5350',
      tasks: q1DoFirst,
    },
    {
      key: 'q2',
      short: 'Q2',
      title: 'Q2 Schedule',
      subtitle: 'Important, upcoming focus',
      accent: '#FFA726',
      tasks: q2Schedule,
    },
    {
      key: 'q3',
      short: 'Q3',
      title: 'Q3 Delegate',
      subtitle: 'Quick wins / low urgency due now',
      accent: '#26A69A',
      tasks: q3Delegate,
    },
    {
      key: 'q4',
      short: 'Q4',
      title: 'Q4 Eliminate',
      subtitle: 'Low-priority backlog for later',
      accent: '#78909C',
      tasks: q4Eliminate,
    },
  ];

  const handleDropOn = async (target: QuadrantKey, droppedTaskId?: string) => {
    const id = droppedTaskId || draggingId;
    setDragOverQ(null);
    setDraggingId(null);
    if (!id) return;
    const task = pending.find((t) => t.id === id);
    if (task) {
      await moveToQuadrant(task, target);
    }
  };

  return (
    <div className="container-inner">
      <div
        className="card"
        style={{
          padding: 16,
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src="/assets/priority_matrix.png"
            alt="Priority Matrix"
            style={{ width: 52, height: 52, borderRadius: 14, objectFit: 'cover' }}
          />
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
              Eisenhower Priority Matrix
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              Drag tasks between quadrants or tap Q1–Q4 to reprioritize live with your MCP agent.
            </div>
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenMcpPrompt}>
          <Network size={15} /> Plan with Agent (MCP)
        </button>
      </div>

      <div className="matrix-grid">
        {quadrants.map((q) => {
          const isOver = dragOverQ === q.key;
          return (
            <div
              key={q.key}
              className="card"
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverQ(q.key);
              }}
              onDragLeave={() => setDragOverQ((cur) => (cur === q.key ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                const dtId = e.dataTransfer.getData('text/plain');
                void handleDropOn(q.key, dtId);
              }}
              style={{
                padding: 16,
                borderTop: `4px solid ${q.accent}`,
                minHeight: 220,
                minWidth: 0,
                overflow: 'hidden',
                outline: isOver ? `2px dashed ${q.accent}` : 'none',
                background: isOver ? `${q.accent}10` : undefined,
                transition: 'background 0.15s ease, outline-color 0.15s ease',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{q.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {q.subtitle}
                  </div>
                </div>
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: 999,
                    background: `${q.accent}20`,
                    color: q.accent,
                    fontWeight: 800,
                    fontSize: 12,
                  }}
                >
                  {q.tasks.length}
                </span>
              </div>

              {q.tasks.length === 0 ? (
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--text-muted)',
                    padding: '28px 0',
                    textAlign: 'center',
                  }}
                >
                  <CheckCircle2
                    size={20}
                    color={q.accent}
                    style={{ opacity: 0.45, marginBottom: 6 }}
                  />
                  <div>Drop task here or quadrant clear</div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
                  {q.tasks.map((task) => {
                    const catHex = argbToHex(task.category.colorValue);
                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(task.id);
                          e.dataTransfer.setData('text/plain', task.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverQ(null);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '10px 10px',
                          borderRadius: 12,
                          background: 'var(--surface-alt)',
                          border: '1px solid var(--border)',
                          cursor: 'grab',
                          opacity: draggingId === task.id ? 0.55 : 1,
                        }}
                      >
                        <GripVertical size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                        <button
                          type="button"
                          onClick={() => void toggleDone(task)}
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: `2px solid ${q.accent}`,
                            background: 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            color: q.accent,
                          }}
                          title="Mark Complete"
                        >
                          <Check size={12} style={{ opacity: 0.4 }} />
                        </button>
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
                            {task.title}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 4,
                              fontSize: 11,
                              color: 'var(--text-muted)',
                            }}
                          >
                            {renderSmarttingoIcon(
                              task.category.iconCodePoint,
                              task.category.id,
                              12,
                              catHex,
                            )}
                            <span>{task.category.name}</span>
                            <span>•</span>
                            <span>{task.date.slice(0, 10)}</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                          {(['q1', 'q2', 'q3', 'q4'] as const).map((targetKey, idx) => (
                            <button
                              key={targetKey}
                              type="button"
                              title={`Move to Q${idx + 1}`}
                              onClick={() => void moveToQuadrant(task, targetKey)}
                              style={{
                                padding: '3px 6px',
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                background:
                                  q.key === targetKey ? q.accent : 'var(--surface)',
                                color:
                                  q.key === targetKey ? '#ffffff' : 'var(--text-muted)',
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Q{idx + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
