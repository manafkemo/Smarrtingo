import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  LayoutGrid,
  ListTodo,
  Moon,
  Network,
  Sun,
  Target,
  Timer,
  User,
  X,
} from 'lucide-react';
import { api } from './api';
import { CalendarView } from './components/CalendarView';
import { HabitsView } from './components/HabitsView';
import { OnboardingView } from './components/OnboardingView';
import {
  DashboardModal,
  EmergencyModal,
  McpConnectModal,
  ProfileModal,
} from './components/Overlays';
import { PriorityMatrixView } from './components/PriorityMatrixView';
import { TasksView } from './components/TasksView';
import { TimerView } from './components/TimerView';
import { AppState, ProductivityAnalytics, localYmd } from './types';

type TabId = 'tasks' | 'calendar' | 'matrix' | 'habits' | 'timer';

export const App: React.FC = () => {
  const [state, setState] = useState<AppState | null>(null);
  const [analytics, setAnalytics] = useState<ProductivityAnalytics | null>(null);
  const [tab, setTab] = useState<TabId>('tasks');

  const [showEmergency, setShowEmergency] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [mcpModalTab, setMcpModalTab] = useState<'configure' | 'prompt' | null>(
    null,
  );

  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(
    null,
  );
  const syncTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    window.setTimeout(() => {
      setToast((cur) => (cur?.msg === msg ? null : cur));
    }, 3500);
  }, []);

  const refreshAnalytics = useCallback(async () => {
    const a = await api.getAnalytics();
    setAnalytics(a);
  }, []);

  const updateState = useCallback(
    (next: AppState) => {
      setState(next);
      void refreshAnalytics();
    },
    [refreshAnalytics],
  );

  const scheduleSyncPush = useCallback(() => {
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      void api.mcpSyncPush().then(setState).catch(() => {});
    }, 500);
  }, []);

  useEffect(() => {
    void (async () => {
      const initial = await api.getAppState();
      setState(initial);
      void refreshAnalytics();
      try {
        const connected = await api.mcpConnect();
        setState(connected);
      } catch {
        // Offline mode continues cleanly
      }
    })();
  }, [refreshAnalytics]);

  // 15-second background auto-pull so changes from external AI agents appear live
  useEffect(() => {
    if (!state?.mcp.isConnected) return;
    const id = window.setInterval(() => {
      if (syncTimerRef.current) return;
      void api
        .mcpSyncPull()
        .then((next) => {
          setState(next);
          void refreshAnalytics();
        })
        .catch(() => {});
    }, 15000);
    return () => window.clearInterval(id);
  }, [state?.mcp.isConnected, refreshAnalytics]);

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-theme',
      state?.darkMode ? 'dark' : 'light',
    );
  }, [state?.darkMode]);

  const notificationsList = useMemo(() => {
    if (!state) return [];
    const today = localYmd(new Date());
    const dueOrOverdue = state.tasks
      .filter((t) => !t.isCompleted && t.date.slice(0, 10) <= today)
      .slice(0, 6);
    return dueOrOverdue;
  }, [state]);

  if (!state) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <img
          src="/assets/smarttingo-logo.png"
          alt="Smarttingo"
          style={{ width: 64, height: 64 }}
        />
        <div style={{ fontWeight: 700, color: '#0F5257' }}>
          Loading Smarttingo Desktop...
        </div>
      </div>
    );
  }

  if (!state.onboardingCompleted) {
    return (
      <OnboardingView
        onFinish={async () => {
          updateState(await api.completeOnboarding(true));
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {/* Top App Bar (matching Flutter CustomAppBar) */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-row">
            <img src="/assets/smarttingo-logo.png" alt="Smarttingo" />
            <span className="brand-title">Smarttingo</span>
          </div>

          <div className="topbar-actions">
            {/* Always-visible Sticky MCP Pill */}
            <button
              className="mcp-pill-btn"
              onClick={() => setMcpModalTab('configure')}
              title="Connect AI Agents (MCP)"
            >
              <span className={`status-dot ${state.mcp.isConnected ? 'live' : ''}`} />
              <Network size={15} />
              <span>MCP</span>
            </button>

            <button
              className="icon-btn"
              title="Emergency Execution Mode"
              onClick={() => setShowEmergency(true)}
            >
              <AlertTriangle size={20} color="#FF7043" />
            </button>

            <button
              className="icon-btn"
              title="Productivity Insights"
              onClick={async () => {
                await refreshAnalytics();
                setShowDashboard(true);
              }}
            >
              <BarChart3 size={20} />
            </button>

            <div style={{ position: 'relative' }}>
              <button
                className="icon-btn"
                title="Notifications & Due Today"
                onClick={() => setShowNotifications((s) => !s)}
              >
                <Bell size={20} />
                {notificationsList.length > 0 && <span className="badge-dot" />}
              </button>

              {showNotifications && (
                <div
                  className="card"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 46,
                    width: 310,
                    padding: 14,
                    zIndex: 500,
                    boxShadow: 'var(--shadow-lg)',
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
                    <strong style={{ fontSize: 13.5 }}>Reminders & Due Today</strong>
                    <button
                      className="icon-btn"
                      style={{ width: 26, height: 26 }}
                      onClick={() => setShowNotifications(false)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                  {notificationsList.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '8px 0' }}>
                      All caught up for today!
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 6 }}>
                      {notificationsList.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => {
                            setTab('tasks');
                            setShowNotifications(false);
                          }}
                          style={{
                            textAlign: 'left',
                            padding: '8px 10px',
                            borderRadius: 10,
                            border: '1px solid var(--border)',
                            background: 'var(--surface-alt)',
                            cursor: 'pointer',
                            color: 'var(--text-strong)',
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: 12.5 }}>{t.title}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {t.category.name} • {t.date.slice(0, 10)}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              className="icon-btn"
              title={state.darkMode ? 'Light Mode' : 'Dark Mode'}
              onClick={async () => {
                updateState(await api.toggleTheme(!state.darkMode));
              }}
            >
              {state.darkMode ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <button
              className="avatar-btn"
              title="Profile & Settings"
              onClick={() => setShowProfile(true)}
            >
              <User size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* Sticky MCP Ask Banner */}
      {!state.mcp.bannerDismissed && (
        <div className="sticky-mcp-wrap">
          <div className="sticky-mcp-banner">
            <div className="sticky-mcp-icon">
              <Network size={18} />
            </div>
            <div className="sticky-mcp-copy">
              <div className="sticky-mcp-title">
                Use Smarttingo with any AI Agent?
              </div>
              <div className="sticky-mcp-sub">
                {state.mcp.isConnected
                  ? 'Your unique per-user MCP endpoint is live — configure or copy an agent prompt'
                  : 'View step-by-step MCP configuration or copy a ready-to-send prompt for any AI agent'}
              </div>
            </div>
            <button
              className="btn btn-sm btn-outline"
              onClick={() => setMcpModalTab('prompt')}
            >
              Prompt
            </button>
            <button
              className="btn btn-sm btn-primary"
              onClick={() => setMcpModalTab('configure')}
            >
              Setup MCP
            </button>
            <button
              className="icon-btn"
              title="Dismiss"
              onClick={async () => {
                updateState(await api.setMcpBannerDismissed(true));
                showToast('Reopen MCP setup anytime from the top MCP button');
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="main-content">
        {tab === 'tasks' && (
          <TasksView
            state={state}
            onStateChange={updateState}
            onSyncAfterChange={scheduleSyncPush}
            onShowToast={(m) => showToast(m)}
          />
        )}
        {tab === 'calendar' && <CalendarView state={state} />}
        {tab === 'matrix' && (
          <PriorityMatrixView
            state={state}
            onStateChange={updateState}
            onSyncAfterChange={scheduleSyncPush}
            onOpenMcpPrompt={() => setMcpModalTab('prompt')}
          />
        )}
        {tab === 'habits' && (
          <HabitsView
            state={state}
            analytics={analytics}
            onStateChange={updateState}
            onSyncAfterChange={scheduleSyncPush}
            onShowToast={showToast}
          />
        )}
        {tab === 'timer' && (
          <TimerView tasks={state.tasks} onStateChange={updateState} />
        )}
      </main>

      {/* Bottom Navigation matching Flutter Smarttingo */}
      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {(
            [
              ['tasks', 'Tasks', ListTodo],
              ['calendar', 'Calendar', Calendar],
              ['matrix', 'Matrix', Target],
              ['habits', 'Habits', LayoutGrid],
              ['timer', 'Timer', Timer],
            ] as const
          ).map(([id, label, IconComp]) => (
            <button
              key={id}
              className={`nav-item ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              <IconComp size={20} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Overlays */}
      {showEmergency && (
        <EmergencyModal state={state} onClose={() => setShowEmergency(false)} />
      )}
      {showDashboard && analytics && (
        <DashboardModal
          analytics={analytics}
          onClose={() => setShowDashboard(false)}
        />
      )}
      {mcpModalTab && (
        <McpConnectModal
          state={state}
          initialTab={mcpModalTab}
          onStateChange={updateState}
          onShowToast={(m) => showToast(m)}
          onClose={() => setMcpModalTab(null)}
        />
      )}
      {showProfile && (
        <ProfileModal
          state={state}
          onStateChange={updateState}
          onShowToast={(m) => showToast(m)}
          onOpenMcpModal={(t) => {
            setShowProfile(false);
            setMcpModalTab(t);
          }}
          onClose={() => setShowProfile(false)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="toast">
          <span>{toast.msg}</span>
          {toast.undo && (
            <button
              className="btn btn-sm btn-primary"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
};
