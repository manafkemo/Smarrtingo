import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { SmarttingoMascot } from './SmarttingoMascot';

interface NavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ theme, onToggleTheme }) => {
  return (
    <header className="header">
      <div className="container header-inner">
        <a href="#top" className="brand" aria-label="Smarttingo Home">
          <SmarttingoMascot size={42} fixed color="var(--accent)" />
          <span>Smarttingo</span>
        </a>

        <nav className="nav" aria-label="Primary">
          <a href="#execution">Workflow</a>
          <a href="#mcp">MCP Hub</a>
          <a href="#control">Triage</a>
          <a href="#compare">Compare</a>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="theme-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <a href="#mcp" className="btn-link header-connect-link" style={{ fontSize: 13.5 }}>
            Connect MCP
          </a>

          <a href="#download" className="btn-primary btn-sm">
            <span className="cta-desktop">Download Desktop</span>
            <span className="cta-mobile">Download</span>
          </a>
        </div>
      </div>
    </header>
  );
};
