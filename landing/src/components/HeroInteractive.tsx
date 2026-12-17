import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  LayoutGrid,
  Pause,
  Play,
  Plus,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  HERO_COPY,
  HeroTask,
  INITIAL_HABITS,
  INITIAL_HERO_TASKS,
} from '../data/landingData';

type HeroView = 'tasks' | 'dial' | 'matrix' | 'habits';

interface HeroInteractiveProps {
  onCelebrate?: () => void;
}

export const HeroInteractive: React.FC<HeroInteractiveProps> = ({ onCelebrate }) => {
  const [view, setView] = useState<HeroView>('tasks');
  const [tasks, setTasks] = useState<HeroTask[]>(INITIAL_HERO_TASKS);
  const [draft, setDraft] = useState('');
  const [habits, setHabits] = useState(INITIAL_HABITS);

  // Interactive 60m Rotary Dial state
  const [minutes, setMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [dialRunning, setDialRunning] = useState(false);
  const [whiteNoise, setWhiteNoise] = useState(false);
  const [sessionName, setSessionName] = useState('Ship Smarttingo v2');
  const dialRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const lastMinsRef = useRef(25);

  useEffect(() => {
    if (!dialRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [dialRunning]);

  const setDialMinutes = (m: number) => {
    const clamped = Math.max(1, Math.min(60, m));
    lastMinsRef.current = clamped;
    setMinutes(clamped);
    setSecondsLeft(clamped * 60);
    setDialRunning(false);
  };

  const handleDialPointer = (clientX: number, clientY: number, isDrag: boolean) => {
    const svg = dialRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let angle = Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI) + 90;
    if (angle < 0) angle += 360;
    const rawMins = Math.round((angle / 360) * 60);
    const prev = lastMinsRef.current;
    let next = rawMins === 0 ? (prev >= 30 ? 60 : 1) : rawMins;

    if (isDrag) {
      if (prev >= 45 && next <= 15) {
        next = 60;
      } else if (prev <= 15 && next >= 45) {
        next = 1;
      }
    } else if (prev === 60 && next <= 3) {
      next = 60;
    }

    setDialMinutes(Math.max(1, Math.min(60, next)));
  };

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    const next: HeroTask = {
      id: `t-${Date.now()}`,
      title,
      category: 'Work',
      catColor: '#E11D48',
      due: 'Today · Local',
      quadrant: 'Q1',
      completed: false,
      mcpNote: `MCP create_task("${title}") -> Rust JSON`,
    };
    setTasks((prev) => [next, ...prev]);
    setDraft('');
    onCelebrate?.();
  };

  const toggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              completed: !item.completed,
              mcpNote: !item.completed
                ? `MCP complete_task("${item.id}") synced (+10 XP)`
                : 'Reopened in Smarttingo Desktop',
            }
          : item
      )
    );
    onCelebrate?.();
  };

  const toggleHabit = (id: string) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === id
          ? {
              ...h,
              doneToday: !h.doneToday,
              streak: !h.doneToday ? h.streak + 1 : Math.max(0, h.streak - 1),
            }
          : h
      )
    );
    onCelebrate?.();
  };

  const activeMcpLog =
    tasks.find((t) => !t.completed)?.mcpNote ??
    tasks[0]?.mcpNote ??
    'Claude -> reading smarttingo://tasks/today';

  const ratio = minutes / 60;
  const r = 82;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - ratio);
  const knobAngle = (ratio * 360 - 90) * (Math.PI / 180);
  const knobX = 110 + r * Math.cos(knobAngle);
  const knobY = 110 + r * Math.sin(knobAngle);
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section id="top" className="hero">
      <div className="container">
        <div className="hero-header">
          <h1 className="hero-title">
            {HERO_COPY.headlineLead}{' '}
            <em className="serif-italic">{HERO_COPY.headlineAccent}</em>
          </h1>
          <p className="hero-sub">{HERO_COPY.subheadline}</p>

          <div className="hero-actions">
            <a href="#download" className="btn-primary">
              {HERO_COPY.ctaPrimary}
            </a>
            <a href="#mcp" className="btn-link">
              {HERO_COPY.ctaSecondary} -&gt;
            </a>
          </div>

          <p className="hero-platform-note">{HERO_COPY.platformNote}</p>
        </div>

        <div className="hero-stage-wrap">
          <div className="hero-aura-stage">
            {/* Todoist-style Action Pills right above Hero Product Window */}
            <div className="stage-pills-bar" role="tablist" aria-label="Interactive Smarttingo views">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'tasks'}
                onClick={() => setView('tasks')}
                className={`stage-pill-btn ${view === 'tasks' ? 'active' : ''}`}
              >
                <CheckCircle2 size={15} />
                <span>Tasks &amp; MCP</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'dial'}
                onClick={() => setView('dial')}
                className={`stage-pill-btn ${view === 'dial' ? 'active' : ''}`}
              >
                <Clock size={15} />
                <span>60m Rotary Dial</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'matrix'}
                onClick={() => setView('matrix')}
                className={`stage-pill-btn ${view === 'matrix' ? 'active' : ''}`}
              >
                <LayoutGrid size={15} />
                <span>Priority Matrix</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'habits'}
                onClick={() => setView('habits')}
                className={`stage-pill-btn ${view === 'habits' ? 'active' : ''}`}
              >
                <Flame size={15} />
                <span>52w Habits</span>
              </button>
            </div>

            {/* Crisp Retina Interactive App Card */}
            <div className="hero-app-card">
              <aside className="hero-app-sidebar">
                <div className="sidebar-label">Workspace</div>
                <button
                  type="button"
                  onClick={() => setView('tasks')}
                  className={`sidebar-nav-btn ${view === 'tasks' ? 'active' : ''}`}
                >
                  <span>Today’s Focus</span>
                  <span className="sidebar-count">{tasks.filter((t) => !t.completed).length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView('matrix')}
                  className={`sidebar-nav-btn ${view === 'matrix' ? 'active' : ''}`}
                >
                  <span>Eisenhower Matrix</span>
                  <span className="sidebar-count">4Q</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView('habits')}
                  className={`sidebar-nav-btn ${view === 'habits' ? 'active' : ''}`}
                >
                  <span>Habit Streaks</span>
                  <span className="sidebar-count">{habits.filter((h) => h.doneToday).length}/3</span>
                </button>
                <button
                  type="button"
                  onClick={() => setView('dial')}
                  className={`sidebar-nav-btn ${view === 'dial' ? 'active' : ''}`}
                >
                  <span>Focus Timer</span>
                  <span className="sidebar-count">{minutes}m</span>
                </button>

                <div className="sidebar-mcp-chip">
                  <div className="mono" style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)' }}>
                    /u/alex-9f3a1c/mcp
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                    15s Rust JSON &lt;-&gt; Flutter
                  </div>
                </div>
              </aside>

              <div className="hero-app-main">
                {view === 'tasks' && (
                  <>
                    <div className="app-pane-head">
                      <div>
                        <h3>Active Tasks</h3>
                        <span>Try adding a task or checking one off</span>
                      </div>
                      <span className="live-mcp-badge mono">{activeMcpLog}</span>
                    </div>

                    <form className="app-quick-form" onSubmit={addTask}>
                      <Plus size={16} color="var(--accent)" />
                      <input
                        type="text"
                        placeholder="Add a local task — syncs immediately to Claude or Cursor..."
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        aria-label="New task title"
                      />
                      <button type="submit" className="app-add-btn">
                        Add
                      </button>
                    </form>

                    <div className="app-task-list">
                      {tasks.map((task) => (
                        <div key={task.id} className="app-task-item">
                          <button
                            type="button"
                            onClick={() => toggleTask(task.id)}
                            aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                            className={`check-circle ${task.completed ? 'checked' : ''}`}
                          >
                            {task.completed && <Check size={12} strokeWidth={3} />}
                          </button>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              className="app-task-title"
                              style={{
                                textDecoration: task.completed ? 'line-through' : 'none',
                                color: task.completed ? 'var(--text-muted)' : 'var(--text-strong)',
                              }}
                            >
                              {task.title}
                            </div>
                            <div className="app-task-meta">
                              <span
                                className="cat-tag"
                                style={{
                                  color: task.catColor,
                                  background: `${task.catColor}14`,
                                }}
                              >
                                {task.category}
                              </span>
                              <span>
                                <Calendar size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                                {task.due}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {view === 'dial' && (
                  <div className="hero-dial-pane">
                    <div className="app-pane-head" style={{ width: '100%' }}>
                      <div>
                        <h3>60-Minute Rotary Dial</h3>
                        <span>Drag around the ring or pick a duration (+10 XP/min)</span>
                      </div>
                      <button
                        type="button"
                        className={`btn-ghost ${whiteNoise ? 'noise-on' : ''}`}
                        onClick={() => setWhiteNoise((n) => !n)}
                      >
                        {whiteNoise ? <Volume2 size={14} /> : <VolumeX size={14} />}
                        <span>{whiteNoise ? 'White Noise On' : 'White Noise'}</span>
                      </button>
                    </div>

                    <div className="dial-interactive-row">
                      <svg
                        ref={dialRef}
                        viewBox="0 0 220 220"
                        width={205}
                        height={205}
                        className="rotary-svg"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          window.getSelection()?.removeAllRanges();
                          draggingRef.current = true;
                          (e.currentTarget as Element).setPointerCapture(e.pointerId);
                          handleDialPointer(e.clientX, e.clientY, false);
                        }}
                        onDragStart={(e) => e.preventDefault()}
                        onPointerMove={(e) => {
                          if (draggingRef.current) handleDialPointer(e.clientX, e.clientY, true);
                        }}
                        onPointerUp={() => {
                          draggingRef.current = false;
                        }}
                        onPointerCancel={() => {
                          draggingRef.current = false;
                        }}
                        role="slider"
                        aria-label="Focus duration dial in minutes"
                        aria-valuemin={1}
                        aria-valuemax={60}
                        aria-valuenow={minutes}
                      >
                        <circle
                          cx="110"
                          cy="110"
                          r={r}
                          fill="none"
                          stroke="var(--border)"
                          strokeWidth="16"
                        />
                        <circle
                          cx="110"
                          cy="110"
                          r={r}
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth="16"
                          strokeLinecap="round"
                          strokeDasharray={circ}
                          strokeDashoffset={dashOffset}
                          transform="rotate(-90 110 110)"
                        />
                        <circle
                          cx={knobX}
                          cy={knobY}
                          r="12"
                          fill="#ffffff"
                          stroke="var(--accent)"
                          strokeWidth="4"
                        />
                        <text
                          x="110"
                          y="108"
                          textAnchor="middle"
                          fontSize="30"
                          fontWeight="700"
                          fill="var(--text-strong)"
                          className="mono"
                        >
                          {mm}:{ss}
                        </text>
                        <text
                          x="110"
                          y="132"
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="var(--text-muted)"
                        >
                          DRAG 1m–60m
                        </text>
                      </svg>

                      <div className="dial-controls-col">
                        <input
                          type="text"
                          value={sessionName}
                          onChange={(e) => setSessionName(e.target.value)}
                          className="dial-session-input"
                          aria-label="Focus session name"
                        />
                        <div className="dial-presets">
                          {[5, 15, 25, 45, 60].map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setDialMinutes(m)}
                              className={`preset-chip ${minutes === m ? 'active' : ''}`}
                            >
                              {m}m
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => setDialRunning((r) => !r)}
                          style={{ width: 'fit-content' }}
                        >
                          {dialRunning ? <Pause size={14} /> : <Play size={14} />}
                          <span>{dialRunning ? 'Pause Focus' : 'Start Focus Session'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {view === 'matrix' && (
                  <div>
                    <div className="app-pane-head">
                      <div>
                        <h3>Eisenhower Priority Matrix</h3>
                        <span>Deterministic 4-quadrant triage synced over MCP</span>
                      </div>
                      <span className="live-mcp-badge mono">Agent: prioritize_matrix()</span>
                    </div>

                    <div className="hero-matrix-grid">
                      {[
                        { q: 'Q1', label: 'Do First (Urgent)', tone: '#E11D48' },
                        { q: 'Q2', label: 'Schedule (Important)', tone: '#D97706' },
                        { q: 'Q3', label: 'Quick Wins', tone: '#0F5257' },
                        { q: 'Q4', label: 'Backlog', tone: '#64748B' },
                      ].map((quad) => {
                        const qTasks = tasks.filter((t) => t.quadrant === quad.q);
                        return (
                          <div
                            key={quad.q}
                            className="matrix-quad-card"
                            style={{ borderTop: `3px solid ${quad.tone}` }}
                          >
                            <div className="matrix-quad-title" style={{ color: quad.tone }}>
                              {quad.label}
                            </div>
                            {qTasks.length === 0 ? (
                              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                                Quadrant clear
                              </div>
                            ) : (
                              qTasks.map((qt) => (
                                <button
                                  key={qt.id}
                                  type="button"
                                  className="matrix-mini-task"
                                  onClick={() => toggleTask(qt.id)}
                                >
                                  <span
                                    style={{
                                      textDecoration: qt.completed ? 'line-through' : 'none',
                                    }}
                                  >
                                    {qt.title}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {view === 'habits' && (
                  <div>
                    <div className="app-pane-head">
                      <div>
                        <h3>Daily Habits &amp; Streak Grid</h3>
                        <span>Click any habit circle to increment today’s streak</span>
                      </div>
                      <span className="live-mcp-badge mono">
                        <Sparkles size={11} style={{ marginRight: 4 }} />
                        52-Week Grid
                      </span>
                    </div>

                    <div className="hero-habits-list">
                      {habits.map((h) => (
                        <div key={h.id} className="hero-habit-row">
                          <button
                            type="button"
                            onClick={() => toggleHabit(h.id)}
                            aria-label={`Toggle ${h.name}`}
                            className={`check-circle ${h.doneToday ? 'checked' : ''}`}
                          >
                            {h.doneToday && <Check size={12} strokeWidth={3} />}
                          </button>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-strong)' }}>
                              {h.name}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {h.streak}-day streak · Target {h.target}
                            </div>
                          </div>
                          <div className="mini-heatmap-dots" aria-hidden="true">
                            {[1, 1, 0, 1, 1, h.doneToday ? 1 : 0].map((filled, idx) => (
                              <span
                                key={idx}
                                style={{
                                  background: filled ? h.color : 'var(--border)',
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
