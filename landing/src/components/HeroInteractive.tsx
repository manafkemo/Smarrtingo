import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { HERO_COPY, INITIAL_REMINDERS, ReminderTask } from '../data/landingData';

interface HeroInteractiveProps {
  onDownloadClick: () => void;
}

export const HeroInteractive: React.FC<HeroInteractiveProps> = ({ onDownloadClick }) => {
  const [tasks, setTasks] = useState<ReminderTask[]>(INITIAL_REMINDERS);
  const [draft, setDraft] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;

    const id = `r_${Date.now()}`;
    const pendingTask: ReminderTask = {
      id,
      title,
      due: 'Today',
      completed: false,
      mcpNote: 'Syncing with /u/alex-9f3a1c/mcp...',
    };

    setTasks((prev) => [pendingTask, ...prev]);
    setDraft('');

    window.setTimeout(() => {
      setTasks((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                mcpNote: `Claude → add_subtask() structured steps from "${title.slice(0, 26)}"`,
              }
            : item,
        ),
      );
    }, 380);
  };

  const handleToggle = (id: string) => {
    setTasks((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const completed = !item.completed;
        return {
          ...item,
          completed,
          due: completed ? 'Done' : 'Today',
          mcpNote: completed
            ? 'Cursor → complete_task(completed=true)'
            : 'Cursor → complete_task(completed=false)',
        };
      }),
    );
  };

  return (
    <section id="top" className="hero-section">
      <div className="container">
        <div className="hero-header">
          <h1 className="hero-title">{HERO_COPY.headline}</h1>
          <p className="hero-subtitle">{HERO_COPY.subheadline}</p>
          <button type="button" className="btn-primary" onClick={onDownloadClick}>
            {HERO_COPY.ctaLabel}
          </button>
        </div>

        <div className="reminders-card" aria-label="Interactive Reminders and MCP Preview">
          <div className="reminders-bar">
            <span className="reminders-bar-title">Today</span>
            <span className="mono reminders-bar-slug">/u/alex-9f3a1c/mcp</span>
          </div>

          <form onSubmit={handleAdd} className="reminders-form">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="New reminder... (Claude responds via MCP)"
              aria-label="New reminder"
              className="reminders-input"
            />
            <button type="submit" className="btn-ghost">
              <Plus size={14} />
              <span>Add</span>
            </button>
          </form>

          <div className="reminders-list">
            {tasks.map((task) => (
              <div key={task.id} className="reminders-row">
                <button
                  type="button"
                  onClick={() => handleToggle(task.id)}
                  className={`reminders-check ${task.completed ? 'checked' : ''}`}
                  aria-label={`Toggle ${task.title}`}
                >
                  {task.completed && <Check size={11} strokeWidth={2.8} />}
                </button>

                <div className="reminders-body">
                  <div className="reminders-top">
                    <span className={`reminders-title ${task.completed ? 'completed' : ''}`}>
                      {task.title}
                    </span>
                    <span className="reminders-meta">{task.due}</span>
                  </div>

                  {task.mcpNote && (
                    <div className="reminders-agent-reply">
                      <span className="mono reminders-agent-tag">MCP</span>
                      <span className="mono">{task.mcpNote}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
