import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Play, RefreshCw } from 'lucide-react';
import Claude from '@thesvg/react/claude';
import Cursor from '@thesvg/react/cursor';
import Openai from '@thesvg/react/openai';
import VisualStudioCode from '@thesvg/react/visual-studio-code';
import GoogleAntigravity from '@thesvg/react/google-antigravity';
import N8n from '@thesvg/react/n8n';
import BetterAuth from '@thesvg/react/better-auth';
import Flutter from '@thesvg/react/flutter';
import { MCP_CLIENTS } from '../data/landingData';
import { SmarttingoMascot } from './SmarttingoMascot';

type ClientKey = keyof typeof MCP_CLIENTS;
const SLUGS = ['alex-9f3a1c', 'dev-ops-82b', 'solo-lab-41f', 'local-07e'];

const BrandIcons: Array<{
  name: string;
  tag: string;
  icon: React.ReactNode;
}> = [
  {
    name: 'Claude',
    tag: 'Anthropic MCP',
    icon: <Claude width={22} height={22} aria-hidden="true" />,
  },
  {
    name: 'Cursor',
    tag: 'IDE Agents',
    icon: (
      <Cursor
        variant="mono"
        width={22}
        height={22}
        style={{ color: 'var(--text-primary)' }}
        aria-hidden="true"
      />
    ),
  },
  {
    name: 'ChatGPT',
    tag: 'OpenAI Actions',
    icon: (
      <Openai
        width={22}
        height={22}
        style={{ color: '#10A37F' }}
        aria-hidden="true"
      />
    ),
  },
  {
    name: 'VS Code',
    tag: 'Copilot MCP',
    icon: <VisualStudioCode width={22} height={22} aria-hidden="true" />,
  },
  {
    name: 'Antigravity',
    tag: 'Workspace Bot',
    icon: <GoogleAntigravity width={22} height={22} aria-hidden="true" />,
  },
  {
    name: 'n8n & Bots',
    tag: 'Webhooks',
    icon: <N8n variant="color" width={26} height={11} aria-hidden="true" />,
  },
  {
    name: 'Better Auth',
    tag: 'User Isolation',
    icon: (
      <BetterAuth
        variant="mono"
        width={20}
        height={20}
        style={{ color: 'var(--text-primary)' }}
        aria-hidden="true"
      />
    ),
  },
  {
    name: 'Flutter',
    tag: 'Mobile Sync',
    icon: <Flutter width={22} height={22} aria-hidden="true" />,
  },
];

export const McpEcosystemSection: React.FC = () => {
  const [client, setClient] = useState<ClientKey>('claude');
  const [slugIdx, setSlugIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [simStep, setSimStep] = useState(0);

  const slug = SLUGS[slugIdx];
  const entry = MCP_CLIENTS[client];
  const code = entry.code.replace(/alex-9f3a1c/g, slug);
  const endpoint = `https://sync.smarttingo.app/u/${slug}/mcp`;

  const simPayloads = [
    `Claude: "Add Ship Windows .exe to Q1 today" -> created #t-882 offline`,
    `Cursor: "Check habit streaks & free 45m slot" -> 14d streak active`,
    `Bot: "Summarize due urgent work" -> 2 Q1 tasks streamed via /u/${slug}/mcp`,
  ];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section id="mcp" className="ecosystem-section">
      <div className="container">
        <div className="section-intro-center">
          <h2>
            Wire your AI stack <em className="serif-italic">in, and through,</em> Smarttingo
          </h2>
          <p>
            No $15/mo locked-in AI. Keep tasks on disk and connect Claude, Cursor, ChatGPT, or
            custom agents over one isolated endpoint.
          </p>
        </div>

        {/* Refined 3-Node Architecture Flow */}
        <div className="mcp-pipeline-bar" aria-label="Smarttingo MCP architecture">
          <div className="pipe-node">
            <span className="pipe-kicker">1 · LOCAL DISK</span>
            <strong>Rust + Flutter JSON</strong>
          </div>
          <span className="pipe-arrow-badge" aria-hidden="true">
            <ArrowRight size={15} />
          </span>
          <div className="pipe-node pipe-center">
            <span className="pipe-kicker">2 · ISOLATED ENDPOINT</span>
            <strong className="mono">/u/{slug}/mcp</strong>
          </div>
          <span className="pipe-arrow-badge" aria-hidden="true">
            <ArrowRight size={15} />
          </span>
          <div className="pipe-node">
            <span className="pipe-kicker">3 · EXTERNAL AGENTS</span>
            <strong>16 Tools · 6 Resources</strong>
          </div>
        </div>

        {/* Todoist 2-Panel Bento Grid */}
        <div className="ecosystem-grid">
          <div className="eco-panel warm-sand">
            <div>
              <h3>Bring the AI tools you already trust</h3>
              <p className="eco-sub">
                Real MCP support for desktop IDEs, chat clients, Better Auth accounts, and background
                bots.
              </p>
            </div>

            <div className="client-logo-grid">
              {BrandIcons.map((item) => (
                <div key={item.name} className="client-logo-tile">
                  <div className="client-icon-wrap">{item.icon}</div>
                  <div>
                    <div className="client-name">{item.name}</div>
                    <div className="client-tag">{item.tag}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="eco-mascot-note">
              <SmarttingoMascot size={36} fixed color="var(--accent)" />
              <span>...and any future HTTP/SSE AI bot via your personal MCP URL.</span>
            </div>
          </div>

          <div className="eco-panel soft-mint">
            <div>
              <h3>Configure or test live in 10 seconds</h3>
              <p className="eco-sub">
                Copy ready-made JSON config or test an example MCP agent call right here.
              </p>
            </div>

            <div className="mcp-sim-box">
              <div className="mcp-sim-bar">
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-strong)' }}>
                  Live Simulation
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setSimStep((s) => (s + 1) % simPayloads.length)}
                >
                  <Play size={12} />
                  <span>Send Prompt -&gt; Create Task</span>
                </button>
              </div>
              <div className="mcp-sim-output mono">{simPayloads[simStep]}</div>
            </div>

            <div className="mcp-config-drawer">
              <div className="endpoint-bar">
                <span className="mono endpoint-url" title={endpoint}>
                  {endpoint}
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setSlugIdx((i) => (i + 1) % SLUGS.length)}
                >
                  <RefreshCw size={12} />
                  <span>Rotate</span>
                </button>
              </div>

              <div className="code-tabs">
                <div className="tab-group" role="tablist" aria-label="MCP Client Configs">
                  {(Object.keys(MCP_CLIENTS) as ClientKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={client === key}
                      onClick={() => setClient(key)}
                      className={`tab-btn ${client === key ? 'active' : ''}`}
                    >
                      {MCP_CLIENTS[key].label}
                    </button>
                  ))}
                </div>

                <button type="button" className="btn-ghost" onClick={() => void handleCopy()}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <pre className="code-pre">{code}</pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
