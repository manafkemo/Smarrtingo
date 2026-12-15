import React from 'react';
import { Check, CheckCircle2, Network } from 'lucide-react';
import { api, playAudioAsset } from '../api';
import { AppState, Task, argbToHex, localYmd } from '../types';
import { renderSmarttingoIcon } from '../utils/iconMap';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onSyncAfterChange: () => void;
  onOpenMcpPrompt: () => void;
}

export const PriorityMatrixView: React.FC<Props> = ({
  state,
  onStateChange,
  onSyncAfterChange,
  onOpenMcpPrompt,
}) => {
  const todayStr = localYmd(new Date());
  const pending = state.tasks.filter((t) => !t.isCompleted);

  const q1DoFirst = pending.filter(
    (t) => t.priority === 3 || (t.priority === 2 && t.date.slice(0, 10) <= todayStr),
  );
  const q2Schedule = pending.filter(
    (t) => t.priority === 2 && t.date.slice(0, 10) > todayStr,
  );
  const q3QuickWins = pending.filter(
    (t) => t.priority <= 1 && t.date.slice(0, 10) <= todayStr,
  );
  const q4Backlog = pending.filter(
    (t) => t.priority <= 1 && t.date.slice(0, 10) > todayStr,
  );

  const toggleDone = async (task: Task) => {
    playAudioAsset('success');
    const next = await api.toggleTaskCompletion(task.id);
    onStateChange(next);
    onSyncAfterChange();
  };

  const setPriority = async (task: Task, priority: number) => {
    const next = await api.updateTask({ ...task, priority });
    onStateChange(next);
    onSyncAfterChange();
  };

  const quadrants = [
    {
      title: 'Do First (Urgent & High)',
      subtitle: 'High priority or due today',
      accent: '#EF5350',
      tasks: q1DoFirst,
    },
    {
      title: 'Schedule (Important)',
      subtitle: 'Medium priority, upcoming',
      accent: '#FFA726',
      tasks: q2Schedule,
    },
    {
      title: 'Quick Wins (Due Now)',
      subtitle: 'Low/normal priority due today',
      accent: '#26A69A',
      tasks: q3QuickWins,
    },
    {
      title: 'Backlog (Later)',
      subtitle: 'Low priority, future dates',
      accent: '#78909C',
      tasks: q4Backlog,
    },
  ];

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
              Priority Matrix
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              Eisenhower quadrants updated live — ask any external AI agent via MCP to organize or reprioritize.
            </div>
          </div>
        </div>
        <button className="btn btn-primary" onClick={onOpenMcpPrompt}>
          <Network size={15} /> Plan with Agent (MCP)
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
          gap: 14,
        }}
      >
        {quadrants.map((q) => (
          <div
            key={q.title}
            className="card"
            style={{
              padding: 16,
              borderTop: `4px solid ${q.accent}`,
              minHeight: 215,
              minWidth: 0,
              overflow: 'hidden',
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
                <div>Quadrant clear</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}>
                {q.tasks.map((task) => {
                  const catHex = argbToHex(task.category.colorValue);
                  return (
                    <div
                      key={task.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 12,
                        background: 'var(--surface-alt)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <button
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
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            marginTop: 2,
                          }}
                        >
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              color: catHex,
                              fontWeight: 600,
                            }}
                          >
                            {renderSmarttingoIcon(
                              task.category.iconCodePoint,
                              task.category.id,
                              12,
                              catHex,
                            )}
                            {task.category.name}
                          </span>
                          <span>• {task.date.slice(0, 10)}</span>
                        </div>
                      </div>
                      <select
                        className="select"
                        style={{ width: 92, padding: '5px 8px', fontSize: 11.5 }}
                        value={task.priority}
                        onChange={(e) =>
                          void setPriority(task, Number(e.target.value))
                        }
                      >
                        <option value={3}>High</option>
                        <option value={2}>Medium</option>
                        <option value={1}>Low</option>
                        <option value={0}>None</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
