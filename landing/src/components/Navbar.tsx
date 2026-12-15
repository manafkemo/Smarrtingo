import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface NavbarProps {
  darkMode: boolean;
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ darkMode, onToggleTheme }) => {
  return (
    <header className="header">
      <div className="container header-inner">
        <a href="#top" className="brand">
          <img src="/assets/smarttingo-icon-medium.png" alt="Smarttingo" />
          <span>Smarttingo</span>
        </a>

        <div className="header-right">
          <nav className="header-nav" aria-label="Main navigation">
            <a href="#screens">Screens</a>
            <a href="#mcp">MCP</a>
            <a href="#download">Download</a>
          </nav>

          <button
            type="button"
            className="theme-btn"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            title={darkMode ? 'Light theme' : 'Dark theme'}
          >
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </div>
    </header>
  );
};
