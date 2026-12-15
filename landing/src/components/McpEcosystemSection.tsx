import React, { useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { MCP_CLIENTS } from '../data/landingData';

type ClientKey = keyof typeof MCP_CLIENTS;

const SLUGS = ['alex-9f3a1c', 'dev-ops-82b', 'solo-lab-41f', 'local-07e'];

export const McpEcosystemSection: React.FC = () => {
  const [client, setClient] = useState<ClientKey>('claude');
  const [slugIdx, setSlugIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const slug = SLUGS[slugIdx];
  const entry = MCP_CLIENTS[client];
  const code = entry.code.replace(/alex-9f3a1c/g, slug);
  const endpoint = `https://sync.smarttingo.app/u/${slug}/mcp`;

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
    <section id="mcp" className="mcp-section">
      <div className="container">
        <div className="mcp-grid">
          <div>
            <h2 className="mcp-heading">How MCP connects.</h2>
            <p className="mcp-copy">
              Each workspace generates an isolated endpoint and Bearer token. Claude Desktop or
              Cursor reads your local tasks directly without an in-app AI subscription.
            </p>

            <div className="mcp-visual-frame">
              <img
                src="/assets/generated/smarttingo-mcp-bridge.jpg"
                alt="Isometric hardware diagram showing Smarttingo local storage connected via MCP to external AI agents"
              />
            </div>

            <ul className="mcp-facts">
              <li>
                <span>Desktop Engine</span>
                <span className="mono">Tauri v2 + Rust</span>
              </li>
              <li>
                <span>Mobile &amp; Web</span>
                <span className="mono">Flutter + 15s sync</span>
              </li>
              <li>
                <span>MCP Surface</span>
                <span className="mono">16 tools, 6 resources</span>
              </li>
              <li>
                <span>Account Auth</span>
                <span className="mono">Guest or Better Auth</span>
              </li>
            </ul>
          </div>

          <div>
            <div className="endpoint-box">
              <span className="mono endpoint-url" title={endpoint}>
                {endpoint}
              </span>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setSlugIdx((i) => (i + 1) % SLUGS.length)}
              >
                <RefreshCw size={13} />
                <span>Rotate</span>
              </button>
            </div>

            <div className="code-card">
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

                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void handleCopy()}
                >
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
