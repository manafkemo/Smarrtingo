import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, X } from 'lucide-react';
import { AppShowcaseSection } from './components/AppShowcaseSection';
import { HeroInteractive } from './components/HeroInteractive';
import { McpEcosystemSection } from './components/McpEcosystemSection';
import { Navbar } from './components/Navbar';
import { COMPARE_ROWS, DOWNLOAD_TARGETS } from './data/landingData';

interface DownloadTarget {
  id: string;
  name: string;
  detail: string;
  command: string;
}

export const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(false);
  const [selectedDownload, setSelectedDownload] = useState<DownloadTarget | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    if (!selectedDownload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedDownload(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDownload]);

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1600);
    } catch {
      setCopiedCmd(false);
    }
  };

  return (
    <div>
      <Navbar darkMode={darkMode} onToggleTheme={() => setDarkMode((d) => !d)} />

      <main>
        <HeroInteractive onDownloadClick={() => setSelectedDownload(DOWNLOAD_TARGETS[0])} />

        <AppShowcaseSection />

        <McpEcosystemSection />

        <section id="download" className="downloads-section">
          <div className="container">
            <div className="compare-block">
              <div className="downloads-header">
                <div>
                  <h2>Compared with existing planners.</h2>
                  <p>Evidence-backed differences against TickTick, Todoist, and Things 3.</p>
                </div>
              </div>

              <div className="compare-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th>Capability</th>
                      <th className="compare-you">Smarttingo</th>
                      <th>TickTick</th>
                      <th>Todoist</th>
                      <th>Things 3</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARE_ROWS.map((row) => (
                      <tr key={row.capability}>
                        <td>{row.capability}</td>
                        <td className="compare-you">{row.smarttingo}</td>
                        <td>{row.ticktick}</td>
                        <td>{row.todoist}</td>
                        <td>{row.things3}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="downloads-header" style={{ marginTop: 96 }}>
              <div>
                <h2>Download Smarttingo.</h2>
                <p>Runs locally on desktop and mobile. Connect your MCP server anytime.</p>
              </div>
              <a href="#mcp" className="mono" style={{ fontSize: 13 }}>
                /u/&#123;slug&#125;/mcp setup
              </a>
            </div>

            <div className="download-list">
              {DOWNLOAD_TARGETS.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  className="download-row"
                  onClick={() => {
                    setCopiedCmd(false);
                    setSelectedDownload(target);
                  }}
                >
                  <div>
                    <div className="download-name">{target.name}</div>
                    <div className="download-meta">{target.detail}</div>
                  </div>
                  <ArrowUpRight size={17} color="var(--text-muted)" />
                </button>
              ))}
            </div>

            <footer className="footer">
              <span>Smarttingo — Local Rust tasks &amp; isolated MCP.</span>
              <div className="footer-links">
                <a href="#top">Top</a>
                <a href="#screens">Screens</a>
                <a href="#mcp">MCP</a>
                <a href="#download">Download</a>
              </div>
            </footer>
          </div>
        </section>
      </main>

      {selectedDownload && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedDownload(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="download-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
              }}
            >
              <h3 id="download-title" style={{ fontSize: 17 }}>
                Smarttingo for {selectedDownload.name}
              </h3>
              <button
                type="button"
                className="theme-btn"
                onClick={() => setSelectedDownload(null)}
                aria-label="Close dialog"
              >
                <X size={15} />
              </button>
            </div>

            <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-muted)' }}>
              {selectedDownload.detail}
            </p>

            <div className="code-card">
              <div className="code-tabs">
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Terminal
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void handleCopyCommand(selectedDownload.command)}
                >
                  {copiedCmd ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="code-pre">{selectedDownload.command}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
