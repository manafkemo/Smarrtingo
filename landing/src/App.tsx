import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw } from 'lucide-react';
import Android from '@thesvg/react/android';
import AppStore from '@thesvg/react/app-store';
import Apple from '@thesvg/react/apple';
import Linux from '@thesvg/react/linux';
import Windows11 from '@thesvg/react/windows11';
import { Navbar } from './components/Navbar';
import { HeroInteractive } from './components/HeroInteractive';
import { SplitSystemShowcase } from './components/SplitSystemShowcase';
import { McpEcosystemSection } from './components/McpEcosystemSection';
import { SmarttingoMascot } from './components/SmarttingoMascot';
import {
  ARCHITECTURE_BADGES,
  COMPARE_ROWS,
  DOWNLOAD_TARGETS,
  ILLUSTRATED_PILLARS,
  SPLIT_CONTROL_TABS,
  SPLIT_WORKFLOW_TABS,
} from './data/landingData';

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [selectedPlatformId, setSelectedPlatformId] = useState<string>(DOWNLOAD_TARGETS[0].id);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const selectedDownload =
    DOWNLOAD_TARGETS.find((d) => d.id === selectedPlatformId) ?? DOWNLOAD_TARGETS[0];

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1600);
    } catch {
      setCopiedCmd(false);
    }
  };

  const platformIcon = (id: string) => {
    if (id === 'windows') return <Windows11 width={16} height={16} aria-hidden="true" />;
    if (id === 'mac') return <Apple variant="mono" width={16} height={16} aria-hidden="true" />;
    if (id === 'linux') return <Linux width={16} height={18} aria-hidden="true" />;
    if (id === 'iphone') {
      return <AppStore width={16} height={16} style={{ borderRadius: 4 }} aria-hidden="true" />;
    }
    return <Android width={18} height={16} aria-hidden="true" />;
  };

  return (
    <div>
      <Navbar
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      />

      <main>
        <HeroInteractive />

        {/* Architectural Credibility Bar (Clean Factual Equivalent of Todoist Laurel Bar) */}
        <section className="laurel-strip" aria-label="Core architecture guarantees">
          <div className="container">
            <div className="laurel-grid">
              {ARCHITECTURE_BADGES.map((badge) => (
                <div key={badge.title} className="laurel-item">
                  <strong>{badge.title}</strong>
                  <span>{badge.sub}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Todoist Signature Narrative Pivot + Landscape Illustration Horizon */}
        <section className="horizon-pivot">
          <div className="container">
            <div className="horizon-copy">
              <h2>
                You don’t need to rent another <em className="serif-italic">$15/mo</em> cloud trap
              </h2>
              <p>
                Keep tasks on your own hardware in Rust and Flutter — while external AI agents talk
                to them whenever you invite them.
              </p>
            </div>
          </div>

          <div className="horizon-art-wrap">
            <div className="horizon-characters">
              <img src="/assets/to_do_list.png" alt="Smarttingo task checklist character" className="horizon-char-img" />
              <div className="horizon-mascot-medallion">
                <SmarttingoMascot size={62} color="var(--accent)" />
              </div>
              <img src="/assets/pomodoro_timer.png" alt="Smarttingo deep focus hourglass character" className="horizon-char-img" />
            </div>
            <svg viewBox="0 0 1440 96" className="horizon-wave" preserveAspectRatio="none" aria-hidden="true">
              <path
                d="M0,48 C280,88 520,10 820,46 C1080,78 1280,26 1440,52 L1440,96 L0,96 Z"
                fill="var(--bg-warm)"
              />
            </svg>
          </div>

          <div className="horizon-foot-band">
            <div className="container">
              <p className="horizon-kicker">Someone has to hold your focus — make it your own disk.</p>
            </div>
          </div>
        </section>

        {/* Todoist Split Section #1: Zoomed Retina Callout Widgets + Illustrations */}
        <SplitSystemShowcase
          id="execution"
          headingLead="One calm system for tasks, habits, and"
          headingAccent="deep focus"
          tabs={SPLIT_WORKFLOW_TABS}
          frameTone="warm"
        />

        {/* Upgrade #5 + Todoist Ecosystem Bento: Wire your AI stack in, and through, Smarttingo */}
        <McpEcosystemSection />

        {/* Todoist Split Section #2 (Zig-Zag Reversed) */}
        <SplitSystemShowcase
          id="control"
          headingLead="From noisy backlogs to clear priorities"
          headingAccent="across devices"
          tabs={SPLIT_CONTROL_TABS}
          reversed
          frameTone="mint"
        />

        {/* Upgrade #4: Laptop (Tauri) + Smartphone (Flutter) Device Pair Section */}
        <section className="devices-section">
          <div className="container">
            <div className="section-intro-center" style={{ marginBottom: 42 }}>
              <h2>
                Built for desktop speed. <em className="serif-italic">Paired for mobile calm.</em>
              </h2>
              <p>
                Native Rust + Tauri v2 on Windows, macOS, and Linux paired automatically every 15
                seconds with Flutter on Android, iOS, and Web.
              </p>
            </div>

            <div className="device-pair-stage">
              <div className="device-card laptop-card">
                <div className="device-label-row">
                  <span className="mono">DESKTOP · RUST + TAURI v2</span>
                  <span>Windows · macOS · Linux</span>
                </div>
                <div className="laptop-bezel">
                  <div className="laptop-chrome">
                    <span className="chrome-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="chrome-title mono">Smarttingo · Local Rust Store</span>
                  </div>
                  <img
                    src="/assets/app/desktop-tasks.png"
                    alt="Smarttingo Desktop Tauri application"
                  />
                </div>
              </div>

              <div className="sync-beam-wrap" aria-hidden="true">
                <span className="sync-beam-line" />
                <div className="sync-beam-pill">
                  <RefreshCw size={14} />
                  <span className="mono">15s Local Sync</span>
                </div>
                <span className="sync-beam-line" />
              </div>

              <div className="device-card phone-card">
                <div className="device-label-row">
                  <span className="mono">MOBILE · FLUTTER</span>
                  <span>iOS · Android · Web</span>
                </div>
                <div className="phone-bezel">
                  <div className="phone-island" aria-hidden="true" />
                  <div className="phone-screen">
                    <img
                      src="/assets/app/mobile-tasks.png"
                      alt="Smarttingo Mobile Flutter synced tasks view"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Upgrade #2: Custom Character Illustrations Gallery */}
        <section className="illustrations-section">
          <div className="container">
            <div className="section-intro-center" style={{ marginBottom: 36 }}>
              <h2>Every mode you need, crafted together</h2>
              <p>Zero paid feature gates — tasks, matrix, habits, timer, and calendar ship built-in.</p>
            </div>

            <div className="illustrations-grid">
              {ILLUSTRATED_PILLARS.map((item) => (
                <div key={item.title} className="illo-card" style={{ background: item.tone }}>
                  <img src={item.image} alt={item.title} />
                  <h4>{item.title}</h4>
                  <p>{item.caption}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Honest Capability Comparison Table */}
        <section id="compare" className="compare-section">
          <div className="container">
            <div className="section-intro-center" style={{ marginBottom: 32 }}>
              <h2>How Smarttingo compares</h2>
              <p>Owned locally with native Rust + Flutter and isolated per-user MCP included.</p>
            </div>

            <div className="compare-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th className="col-smart">Smarttingo</th>
                    <th>Todoist</th>
                    <th>TickTick</th>
                    <th>Things 3</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map((row) => (
                    <tr key={row.capability}>
                      <td style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{row.capability}</td>
                      <td className="col-smart">{row.smarttingo}</td>
                      <td>{row.todoist}</td>
                      <td>{row.ticktick}</td>
                      <td>{row.things3}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Todoist-Inspired Warm Closing Conversion Section + Structured Multi-Column Footer */}
        <section id="download" className="closing-section">
          <div className="container">
            <div className="closing-hero-center">
              <img
                src="/assets/to_do_list.png"
                alt="Smarttingo checklist mascot"
                className="closing-top-illo"
              />
              <h2>
                Choose your device and{' '}
                <em className="serif-italic">install Smarttingo</em>
              </h2>
              <p>
                Pick Windows, Mac, Linux, iPhone, or Android below — install locally in seconds
                with automatic cross-device sync.
              </p>
            </div>

            <div className="closing-selector-card">
              <div className="os-tab-grid" role="tablist" aria-label="Target platforms">
                {DOWNLOAD_TARGETS.map((target) => {
                  const active = target.id === selectedDownload.id;
                  return (
                    <button
                      key={target.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedPlatformId(target.id);
                        setCopiedCmd(false);
                      }}
                      className={`os-pill-btn ${active ? 'active' : ''}`}
                    >
                      {platformIcon(target.id)}
                      <span>{target.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="closing-cmd-row">
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-strong)' }}>
                    {selectedDownload.packageLabel}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {selectedDownload.detail}
                  </div>
                  <code className="mono closing-cmd-code">{selectedDownload.command}</code>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a
                    href={selectedDownload.installUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary"
                  >
                    <Download size={15} />
                    <span>Install for {selectedDownload.name}</span>
                  </a>
                  <button
                    type="button"
                    className="os-pill-btn"
                    onClick={() => void handleCopyCommand(selectedDownload.command)}
                  >
                    {copiedCmd ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedCmd ? 'Copied!' : 'Copy Command'}</span>
                  </button>
                </div>
              </div>
            </div>

            <footer className="multi-footer">
              <div className="footer-brand-col">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <SmarttingoMascot size={36} fixed color="var(--accent)" />
                  <strong style={{ fontSize: 18, color: 'var(--text-strong)' }}>Smarttingo</strong>
                </div>
                <p>
                  Local-first tasks, habits, Eisenhower matrix, and rotary Pomodoro timer — built for
                  makers who want every external AI agent without subscription bloat.
                </p>
              </div>

              <div className="footer-col">
                <h5>Product</h5>
                <a href="#top">Interactive Playground</a>
                <a href="#execution">Workflow &amp; Dial</a>
                <a href="#control">Priority Matrix</a>
                <a href="#compare">Compare Apps</a>
              </div>

              <div className="footer-col">
                <h5>Developers &amp; MCP</h5>
                <a href="#mcp">MCP Hub</a>
                <a href="#mcp">Claude Desktop JSON</a>
                <a href="#mcp">Cursor / IDE Setup</a>
                <a href="#mcp">Agent Prompt Template</a>
              </div>

              <div className="footer-col">
                <h5>Platforms</h5>
                <a href="#download">Windows</a>
                <a href="#download">Mac</a>
                <a href="#download">Linux</a>
                <a href="#download">iPhone &amp; Android</a>
              </div>
            </footer>

            <div className="footer-bottom">
              <span>© {new Date().getFullYear()} Smarttingo.</span>
              <span>Built By Manaf Kemo</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default App;
