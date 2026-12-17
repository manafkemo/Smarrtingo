import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Network,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useSmarttingoApi } from '../platform';
import {
  AppState,
  EmergencyActionResult,
  ProductivityAnalytics,
} from '../types';
import { SmarttingoMascot } from './SmarttingoMascot';

/* ── Emergency Mode Modal (Unload -> Extreme Focus -> Complete) ───────────── */
export const EmergencyModal: React.FC<{
  state: AppState;
  onClose: () => void;
}> = ({ state, onClose }) => {
  const api = useSmarttingoApi();
  const [step, setStep] = useState<'input' | 'execution' | 'completed'>('input');
  const [stuckText, setStuckText] = useState('');
  const [loading, setLoading] = useState(false);
  const [action, setAction] = useState<EmergencyActionResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [ack, setAck] = useState('');

  useEffect(() => {
    if (step !== 'execution') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setStep('completed');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  const startCoach = async (customText?: string) => {
    setLoading(true);
    try {
      const res = await api.aiEmergencyAction(
        (customText ?? stuckText).trim() || null,
      );
      setAction(res);
      setSecondsLeft(res.minutes * 60);
      setAck('');
      setStep('execution');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'execution' && action) {
    const m = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
    const s = String(secondsLeft % 60).padStart(2, '0');
    return (
      <div className="emergency-execution">
        <div
          style={{
            fontSize: 13,
            letterSpacing: 2.5,
            fontWeight: 700,
            color: '#6b7280',
            marginBottom: 20,
          }}
        >
          DO THIS NOW
        </div>
        <div
          style={{
            maxWidth: 680,
            fontSize: 34,
            fontWeight: 700,
            lineHeight: 1.2,
            marginBottom: 42,
          }}
        >
          {action.action}
        </div>
        <div
          style={{
            fontFamily: 'monospace',
            fontSize: 64,
            fontWeight: 800,
            color: '#26A69A',
            marginBottom: 48,
          }}
        >
          {m}:{s}
        </div>
        <button
          onClick={() => {
            setAck('Good. You started.');
            setStep('completed');
          }}
          style={{
            padding: '16px 64px',
            borderRadius: 999,
            background: '#000',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.35)',
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: 2,
            cursor: 'pointer',
          }}
        >
          DONE
        </button>
      </div>
    );
  }

  if (step === 'completed') {
    return (
      <div className="modal-backdrop">
        <div
          className="modal-card"
          style={{ maxWidth: 420, textAlign: 'center', padding: 32 }}
        >
          <h2 style={{ marginTop: 0 }}>{ack || 'Session Complete'}</h2>
          {ack ? (
            <button className="btn btn-primary" onClick={onClose}>
              DONE
            </button>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              <button
                className="btn btn-primary"
                onClick={() => void startCoach(action?.action)}
              >
                CONTINUE
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setAck('Good. You started.')}
              >
                STOP
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const pendingTasks = [...state.tasks]
    .filter((t) => !t.isCompleted)
    .sort((a, b) => b.priority - a.priority || a.date.localeCompare(b.date))
    .slice(0, 5);
  const topPriorityTask = pendingTasks[0] ?? null;

  return (
    <div className="emergency-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 460, textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div style={{ margin: '0 auto 12px', display: 'flex', justifyContent: 'center' }}>
          <SmarttingoMascot size={78} color="var(--primary)" />
        </div>
        <h2 style={{ margin: '0 0 6px' }}>Overwhelmed? Unload Here.</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 0 }}>
          Write anything, or pick a stuck task. Get ONE immediate micro-action.
        </p>

        <textarea
          className="textarea"
          rows={3}
          placeholder="Just dump it all here..."
          value={stuckText}
          onChange={(e) => setStuckText(e.target.value)}
        />

        {pendingTasks.length > 0 && (
          <div style={{ marginTop: 12, textAlign: 'left' }}>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: 'var(--text-muted)',
                marginBottom: 6,
              }}
            >
              Or tap a pending task:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {pendingTasks.map((t) => (
                <button
                  key={t.id}
                  className="chip"
                  onClick={() => setStuckText(`I am stuck on: ${t.title}`)}
                >
                  {t.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 18, padding: 13 }}
          disabled={loading}
          onClick={() => void startCoach()}
        >
          <AlertTriangle size={16} />
          {loading ? 'Preparing Action...' : 'GIVE ME ONE ACTION'}
        </button>

        {topPriorityTask && (
          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', marginTop: 8, padding: 11 }}
            disabled={loading}
            onClick={() => void startCoach(topPriorityTask.title)}
          >
            DO THIS NOW: {topPriorityTask.title}
          </button>
        )}
      </div>
    </div>
  );
};

/* ── Insights Dashboard Modal ─────────────────────────────────────────────── */
export const DashboardModal: React.FC<{
  analytics: ProductivityAnalytics;
  onClose: () => void;
}> = ({ analytics, onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BarChart3 size={22} color="#0F5257" />
            <h2 style={{ margin: 0 }}>Productivity Insights</h2>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10,
            marginBottom: 18,
          }}
        >
          {[
            ['Total Tasks', analytics.totalTasks],
            ['Completed', analytics.completedTasks],
            ['Rate', `${analytics.completionPercentage.toFixed(1)}%`],
            ['Focus XP', `${analytics.totalFocusXp} XP`],
          ].map(([label, val]) => (
            <div key={String(label)} className="card" style={{ padding: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>{val}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {label}
              </div>
            </div>
          ))}
        </div>

        <div className="card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>
            Priority Completion Rates
          </div>
          {['High', 'Medium', 'Low', 'None'].map((p) => {
            const pct = analytics.completionRateByPriority[p] ?? 0;
            const overdue = analytics.overdueCountByPriority[p] ?? 0;
            return (
              <div key={p} style={{ marginBottom: 10 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12.5,
                    marginBottom: 4,
                  }}
                >
                  <span>{p}</span>
                  <span>
                    {pct.toFixed(0)}%
                    {overdue > 0 ? ` • ${overdue} Overdue` : ''}
                  </span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 6,
                    background: 'var(--surface-alt)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: 'var(--primary)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>
            Actionable Insights
          </div>
          {analytics.insights.map((ins, i) => (
            <div
              key={i}
              style={{
                fontSize: 13,
                padding: '6px 0',
                color: 'var(--text-strong)',
              }}
            >
              • {ins}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── MCP Connect & Agent Prompt Modal ─────────────────────────────────────── */
export const McpConnectModal: React.FC<{
  state: AppState;
  initialTab?: 'configure' | 'prompt';
  onStateChange: (next: AppState) => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}> = ({
  state,
  initialTab = 'configure',
  onStateChange,
  onShowToast,
  onClose,
}) => {
  const api = useSmarttingoApi();
  const [tab, setTab] = useState<'configure' | 'prompt'>(initialTab);
  const [client, setClient] = useState<'claude' | 'cursor' | 'antigravity' | 'http'>(
    'claude',
  );
  const [template, setTemplate] = useState<'connect' | 'planner' | 'breakdown'>(
    'connect',
  );
  const [includeToken, setIncludeToken] = useState(true);
  const [revealToken, setRevealToken] = useState(false);
  const [promptText, setPromptText] = useState('');

  useEffect(() => {
    void api.mcpBuildPrompt(template, includeToken).then(setPromptText);
  }, [template, includeToken, state.mcp]);

  const copyText = (label: string, text: string) => {
    void navigator.clipboard.writeText(text);
    onShowToast(`${label} copied to clipboard`);
  };

  const url =
    state.mcp.mcpUrl ?? `${state.mcp.baseUrl}/u/<your_mcp_slug>/mcp`;
  const bearerUrl = state.mcp.bearerMcpUrl ?? `${state.mcp.baseUrl}/mcp`;
  const tok =
    state.mcp.token ?? `${state.mcp.tokenPrefix ?? 'smt_tok_'}<your_token>`;

  const configJson =
    client === 'claude'
      ? JSON.stringify({ mcpServers: { smarttingo: { url } } }, null, 2)
      : client === 'cursor'
        ? JSON.stringify(
            {
              mcpServers: {
                smarttingo: {
                  url: bearerUrl,
                  headers: { Authorization: `Bearer ${tok}` },
                },
              },
            },
            null,
            2,
          )
        : JSON.stringify(
            {
              transport: 'streamable-http',
              url,
              bearerEndpoint: bearerUrl,
              headers: { Authorization: `Bearer ${tok}` },
            },
            null,
            2,
          );

  const steps: Record<typeof client, string[]> = {
    claude: [
      '1. Open Claude Desktop → Settings → Developer → Edit Config (claude_desktop_config.json).',
      '2. Paste the JSON below inside "mcpServers".',
      '3. Save and restart Claude Desktop — your Smarttingo tools appear immediately.',
    ],
    cursor: [
      '1. Open Cursor → Settings → Cursor Settings → MCP (or ~/.cursor/mcp.json).',
      '2. Add a new global MCP server and paste the JSON below.',
      '3. Refresh MCP servers until the indicator turns green.',
    ],
    antigravity: [
      '1. Open your agent MCP config (mcp_config.json / VS Code MCP settings).',
      '2. Select Streamable HTTP transport and paste the configuration JSON below.',
      '3. Reload MCP servers and ask the agent to list your tasks.',
    ],
    http: [
      '1. Point your AI bot (n8n, Zapier, LangChain, custom bot) to your Unique MCP URL.',
      '2. Or use the /mcp endpoint with the Authorization Bearer header.',
      '3. Or switch to the "Agent Prompt" tab to send setup instructions directly to an agent.',
    ],
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 660 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Network size={22} color="#0F5257" />
            <div>
              <h2 style={{ margin: 0, fontSize: 18 }}>
                Connect AI Agents (MCP)
              </h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {state.mcp.isConnected
                  ? 'Unique personal MCP endpoint is live & syncing'
                  : 'Connect to MCP server to provision your unique URL'}
              </div>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            className={`btn ${tab === 'configure' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('configure')}
          >
            <Settings size={15} /> Configure MCP (Steps)
          </button>
          <button
            className={`btn ${tab === 'prompt' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setTab('prompt')}
          >
            <Sparkles size={15} /> Copy Agent Prompt
          </button>
        </div>

        {tab === 'configure' ? (
          <div style={{ display: 'grid', gap: 14 }}>
            {!state.mcp.isConnected && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(245, 158, 11, 0.14)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 12.5,
                }}
              >
                <span>
                  {state.mcp.lastError ||
                    `Not connected yet (${state.mcp.baseUrl}).`}
                </span>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={async () => {
                    onStateChange(await api.mcpConnect());
                  }}
                >
                  Connect
                </button>
              </div>
            )}

            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                1. Choose your AI Agent or IDE
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(
                  [
                    ['claude', 'Claude Desktop'],
                    ['cursor', 'Cursor'],
                    ['antigravity', 'Antigravity / VS Code'],
                    ['http', 'Any HTTP Bot'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    className={`chip ${client === id ? 'selected' : ''}`}
                    onClick={() => setClient(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                2. Your Unique Personal MCP Credentials
              </div>
              <div className="mono-box" style={{ marginBottom: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>Unique MCP URL: {url}</span>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => copyText('Unique MCP URL', url)}
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>
              <div className="mono-box">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <span>
                    Bearer Token:{' '}
                    {revealToken
                      ? tok
                      : `${state.mcp.tokenPrefix ?? 'smt_tok_'}••••••••••••`}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => setRevealToken((r) => !r)}
                    >
                      {revealToken ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => copyText('Bearer Token', tok)}
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
                3. Follow Steps & Copy JSON
              </div>
              <div className="card" style={{ padding: 14 }}>
                {steps[client].map((s, idx) => (
                  <div
                    key={idx}
                    style={{ fontSize: 12.5, marginBottom: 4, lineHeight: 1.4 }}
                  >
                    {s}
                  </div>
                ))}
                <div className="mono-box" style={{ marginTop: 10 }}>
                  {configJson}
                </div>
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 10 }}
                  onClick={() => copyText('MCP Config JSON', configJson)}
                >
                  <Copy size={15} /> Copy Config JSON
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Send this prompt to ChatGPT, Claude, Antigravity, Cursor, or any
              AI agent so it connects directly to your Smarttingo MCP workspace.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(
                [
                  ['connect', 'Connect & Summarize'],
                  ['planner', 'Plan My Day'],
                  ['breakdown', 'Break Down a Goal'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  className={`chip ${template === id ? 'selected' : ''}`}
                  onClick={() => setTemplate(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={includeToken}
                onChange={(e) => setIncludeToken(e.target.checked)}
              />
              Include Bearer Token in Prompt
            </label>
            <div className="mono-box" style={{ maxHeight: 260, overflowY: 'auto' }}>
              {promptText}
            </div>
            <button
              className="btn btn-primary"
              style={{ width: '100%', padding: 13 }}
              onClick={() => copyText('Agent Prompt', promptText)}
            >
              <Copy size={16} /> Copy Prompt for Any Agent
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ── Profile, Better Auth Readiness & Settings Modal ──────────────────────── */
export const ProfileModal: React.FC<{
  state: AppState;
  onStateChange: (next: AppState) => void;
  onShowToast: (msg: string) => void;
  onOpenMcpModal: (tab: 'configure' | 'prompt') => void;
  onClose: () => void;
}> = ({ state, onStateChange, onShowToast, onOpenMcpModal, onClose }) => {
  const api = useSmarttingoApi();
  const [fullName, setFullName] = useState(state.mcp.fullName);
  const [email, setEmail] = useState(state.mcp.email ?? '');
  const [serverUrl, setServerUrl] = useState(state.mcp.baseUrl);
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');
  const [password, setPassword] = useState('');
  const [showSsoExchange, setShowSsoExchange] = useState(false);
  const [baToken, setBaToken] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 620 }}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <User size={22} color="#0F5257" />
            <h2 style={{ margin: 0 }}>Profile & Settings</h2>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Teal Header Card */}
        <div
          style={{
            padding: 18,
            borderRadius: 16,
            background: '#0F5257',
            color: '#fff',
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 19, fontWeight: 800 }}>
            Hello, {state.mcp.fullName}
          </div>
          <div style={{ fontSize: 13, opacity: 0.85, marginTop: 3 }}>
            {state.mcp.email ||
              (state.mcp.isGuest
                ? 'Guest Workspace • Unique MCP Ready'
                : 'Registered Account')}
          </div>
        </div>

        {/* AI Agent & MCP Connect Card */}
        <div
          className="card"
          style={{
            padding: 14,
            marginBottom: 16,
            background: 'var(--surface-alt)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <strong>AI Agent & MCP Connect</strong>
            <span style={{ fontSize: 12, fontWeight: 700 }}>
              {state.mcp.isConnected ? '● Connected' : '○ Offline'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <input
              className="input"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://127.0.0.1:8787"
            />
            <button
              className="btn btn-outline"
              onClick={async () => {
                onStateChange(await api.mcpConnect(serverUrl));
                onShowToast('MCP connection refreshed');
              }}
            >
              Connect
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => onOpenMcpModal('prompt')}
            >
              Setup Steps & Copy Prompt
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={async () => {
                onStateChange(await api.mcpSyncPull());
                onShowToast('Synced from MCP server');
              }}
            >
              <RefreshCw size={13} /> Sync Pull
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={async () => {
                onStateChange(await api.mcpSyncPush());
                onShowToast('Pushed to MCP server');
              }}
            >
              Sync Push
            </button>
            <button
              className="btn btn-danger btn-sm"
              onClick={async () => {
                onStateChange(await api.mcpRotate());
                onShowToast('Rotated MCP URL & Token');
              }}
            >
              Rotate Keys
            </button>
          </div>
        </div>

        {/* Unified Better Auth Account Section */}
        <div className="card" style={{ padding: 14, marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 10,
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            <strong>Account (Better Auth)</strong>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11.5,
                padding: '3px 9px',
                borderRadius: 999,
                background: 'rgba(15, 82, 87, 0.12)',
                color: 'var(--primary)',
                fontWeight: 700,
              }}
            >
              <ShieldCheck size={13} /> {state.mcp.betterAuthUrl || state.mcp.baseUrl || 'http://127.0.0.1:8787'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <button
              type="button"
              className={`chip ${authTab === 'signup' ? 'selected' : ''}`}
              onClick={() => {
                setAuthTab('signup');
                setAuthMsg(null);
              }}
            >
              Create Account
            </button>
            <button
              type="button"
              className={`chip ${authTab === 'login' ? 'selected' : ''}`}
              onClick={() => {
                setAuthTab('login');
                setAuthMsg(null);
              }}
            >
              Sign In
            </button>
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            {authTab === 'signup' && (
              <input
                className="input"
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            )}
            <input
              type="email"
              className="input"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              type="password"
              className="input"
              placeholder={
                authTab === 'signup'
                  ? 'Password (min 8 chars — migrates guest workspace)'
                  : 'Password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {authTab === 'signup' ? (
                <>
                  {state.mcp.isGuest && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={authLoading}
                      onClick={async () => {
                        try {
                          setAuthLoading(true);
                          setAuthMsg(null);
                          const next = await api.mcpRegister(
                            fullName,
                            email,
                            password,
                          );
                          onStateChange(next);
                          onShowToast('Better Auth account created & unique MCP synced!');
                        } catch (e) {
                          setAuthMsg(e instanceof Error ? e.message : String(e));
                        } finally {
                          setAuthLoading(false);
                        }
                      }}
                    >
                      {authLoading ? 'Creating Account...' : 'Sign Up with Better Auth'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={state.mcp.isGuest ? 'btn btn-outline' : 'btn btn-primary'}
                    onClick={async () => {
                      onStateChange(
                        await api.updateUserProfile(fullName, email || null),
                      );
                      onShowToast('Profile saved');
                    }}
                  >
                    Save Profile
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={authLoading}
                    onClick={async () => {
                      try {
                        setAuthLoading(true);
                        setAuthMsg(null);
                        const next = await api.mcpLogin(email, password);
                        onStateChange(next);
                        onShowToast('Signed in via Better Auth & workspace synced!');
                      } catch (e) {
                        setAuthMsg(e instanceof Error ? e.message : String(e));
                      } finally {
                        setAuthLoading(false);
                      }
                    }}
                  >
                    {authLoading ? 'Signing In...' : 'Sign In with Better Auth'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowSsoExchange((v) => !v)}
                  >
                    {showSsoExchange ? 'Hide Session Token' : 'Use SSO / Session Token'}
                  </button>
                </>
              )}
            </div>

            {authTab === 'login' && showSsoExchange && (
              <div
                style={{
                  marginTop: 6,
                  padding: 10,
                  borderRadius: 12,
                  background: 'var(--surface-alt)',
                  border: '1px solid var(--border)',
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Paste an existing Better Auth session token or JWT to link this device:
                </div>
                <input
                  className="input"
                  placeholder="Better Auth session token or JWT..."
                  value={baToken}
                  onChange={(e) => setBaToken(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={authLoading || !baToken.trim()}
                  onClick={async () => {
                    try {
                      setAuthLoading(true);
                      setAuthMsg(null);
                      const next = await api.mcpExchangeBetterAuth(baToken);
                      onStateChange(next);
                      onShowToast('Better Auth session verified & workspace synced!');
                    } catch (e) {
                      setAuthMsg(e instanceof Error ? e.message : String(e));
                    } finally {
                      setAuthLoading(false);
                    }
                  }}
                >
                  Exchange Session Token
                </button>
              </div>
            )}
          </div>
          {authMsg && (
            <div style={{ fontSize: 12, color: '#ef4444', marginTop: 8 }}>
              {authMsg}
            </div>
          )}
        </div>

        {/* App Settings & Account Actions */}
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>App Settings</div>
          <div style={{ display: 'grid', gap: 10 }}>
            <label
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: 'pointer',
              }}
            >
              <span>Dark Mode</span>
              <input
                type="checkbox"
                checked={state.darkMode}
                onChange={async (e) => {
                  onStateChange(await api.toggleTheme(e.target.checked));
                }}
              />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn btn-outline btn-sm"
                onClick={async () => {
                  onStateChange(await api.completeOnboarding(false));
                  onClose();
                }}
              >
                Replay Onboarding Tour
              </button>
              <button
                className="btn btn-outline btn-sm"
                onClick={async () => {
                  onStateChange(await api.mcpLogout());
                  onShowToast('Logged out to fresh guest workspace');
                }}
              >
                <LogOut size={13} /> Logout
              </button>
              <button
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  onStateChange(await api.mcpDeleteAccount());
                  onShowToast('Account & workspace data cleared');
                }}
              >
                <Trash2 size={13} /> Delete Account
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
