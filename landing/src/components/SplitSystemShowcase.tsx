import React, { useState } from 'react';
import { CalloutTab } from '../data/landingData';

interface SplitSystemShowcaseProps {
  id: string;
  headingLead: string;
  headingAccent: string;
  tabs: CalloutTab[];
  reversed?: boolean;
  frameTone?: 'warm' | 'mint';
}

const renderZoomedWidget = (tabId: string) => {
  if (tabId === 'tasks') {
    return (
      <div className="zoom-ui-card">
        <div className="zoom-ui-head">
          <span>Today’s Focus</span>
          <span className="mono" style={{ color: '#E11D48', fontSize: 11.5, fontWeight: 700 }}>
            Rust JSON
          </span>
        </div>
        <div className="zoom-task-row">
          <span className="zoom-check checked" />
          <div>
            <strong>Publish Windows .exe via Tauri v2</strong>
            <small>Work · 2/2 subtasks · PNG card ready</small>
          </div>
        </div>
        <div className="zoom-task-row">
          <span className="zoom-check" />
          <div>
            <strong>Weekly deep-work cadence</strong>
            <small>Goals · Repeats Mon/Wed/Fri · High</small>
          </div>
        </div>
      </div>
    );
  }
  if (tabId === 'dial') {
    return (
      <div className="zoom-ui-card zoom-dial-card">
        <div className="zoom-dial-ring">
          <span className="mono" style={{ fontSize: 28, fontWeight: 800, color: '#0F5257' }}>
            45:00
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#D97706' }}>+450 FOCUS XP</span>
        </div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 10 }}>
          <span className="zoom-chip">White Noise On</span>
          <span className="zoom-chip active">Deep Work</span>
        </div>
      </div>
    );
  }
  if (tabId === 'habits') {
    return (
      <div className="zoom-ui-card">
        <div className="zoom-ui-head">
          <span>52-Week Streak Grid</span>
          <span className="mono" style={{ color: '#059669', fontSize: 11.5, fontWeight: 700 }}>
            14 DAYS
          </span>
        </div>
        <div className="zoom-heatmap">
          {[1, 2, 3, 2, 3, 3, 1, 2, 3, 3, 0, 2, 3, 3, 2, 3, 3, 2, 1, 3, 3].map((lvl, i) => (
            <span key={i} className={`hm-cell hm-${lvl}`} />
          ))}
        </div>
        <small style={{ color: 'var(--text-muted)', display: 'block', marginTop: 8 }}>
          Consistency score: 88% across Focus &amp; Health
        </small>
      </div>
    );
  }
  if (tabId === 'matrix') {
    return (
      <div className="zoom-ui-card">
        <div className="zoom-ui-head">
          <span>Eisenhower Quadrants</span>
          <span className="mono" style={{ color: '#4F46E5', fontSize: 11.5, fontWeight: 700 }}>
            TRIAGE
          </span>
        </div>
        <div className="zoom-quad-grid">
          <div style={{ borderColor: '#E11D48' }}>
            <strong style={{ color: '#E11D48' }}>Q1 Do First</strong>
            <span>Ship Tauri build</span>
          </div>
          <div style={{ borderColor: '#D97706' }}>
            <strong style={{ color: '#D97706' }}>Q2 Schedule</strong>
            <span>Review 52w goals</span>
          </div>
          <div style={{ borderColor: '#0F5257' }}>
            <strong style={{ color: '#0F5257' }}>Q3 Quick Wins</strong>
            <span>Rotate MCP key</span>
          </div>
          <div style={{ borderColor: '#64748B' }}>
            <strong style={{ color: '#64748B' }}>Q4 Backlog</strong>
            <span>Archive notes</span>
          </div>
        </div>
      </div>
    );
  }
  if (tabId === 'calendar') {
    return (
      <div className="zoom-ui-card">
        <div className="zoom-ui-head">
          <span>Token Parity · Dark &amp; Light</span>
          <span className="mono" style={{ color: '#0F5257', fontSize: 11.5, fontWeight: 700 }}>
            SYNCED
          </span>
        </div>
        <img
          src="/assets/app/desktop-tasks-dark.png"
          alt="Smarttingo OLED Dark Mode preview"
          style={{ width: '100%', borderRadius: 10, display: 'block', border: '1px solid var(--border)' }}
        />
      </div>
    );
  }
  return (
    <div className="zoom-ui-card">
      <div className="zoom-ui-head">
        <span>MCP Tool Invocation</span>
        <span className="mono" style={{ color: '#0D9488', fontSize: 11.5, fontWeight: 700 }}>
          16 TOOLS
        </span>
      </div>
      <div className="zoom-code-snippet mono">
        {`POST /u/alex-9f3a1c/mcp\n-> create_task("Review PR #42")\n<- 200 OK (local Rust store)`}
      </div>
    </div>
  );
};

export const SplitSystemShowcase: React.FC<SplitSystemShowcaseProps> = ({
  id,
  headingLead,
  headingAccent,
  tabs,
  reversed = false,
  frameTone = 'warm',
}) => {
  const [activeId, setActiveId] = useState<string>(tabs[0].id);
  const current = tabs.find((t) => t.id === activeId) ?? tabs[0];

  return (
    <section id={id} className="split-section">
      <div className="container">
        <div className={`split-grid ${reversed ? 'reversed' : ''}`}>
          <div className="split-controls">
            <h2 className="split-heading">
              {headingLead} <em className="serif-italic">{headingAccent}</em>
            </h2>

            <div className="split-tabs" role="radiogroup" aria-label={headingLead}>
              {tabs.map((tab) => {
                const isSelected = tab.id === current.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setActiveId(tab.id)}
                    className={`split-tab ${isSelected ? 'active' : ''}`}
                    style={isSelected ? { borderLeft: `4px solid ${tab.accent}` } : undefined}
                  >
                    <div className="split-tab-title">
                      <span className="split-tab-kicker" style={{ color: tab.accent }}>
                        {tab.label}
                      </span>
                      <span>{tab.title}</span>
                    </div>
                    <p className="split-tab-body">{tab.body}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="split-preview">
            <div className={`todoist-callout-stage ${frameTone}`}>
              <div className="callout-art-badge">
                <img src={current.illustration} alt={current.title} />
              </div>
              {renderZoomedWidget(current.id)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
