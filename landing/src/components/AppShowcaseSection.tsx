import React, { useState } from 'react';
import { SHOWCASE_SCREENS } from '../data/landingData';

export const AppShowcaseSection: React.FC = () => {
  const [activeId, setActiveId] = useState<string>(SHOWCASE_SCREENS[0].id);
  const current = SHOWCASE_SCREENS.find((s) => s.id === activeId) ?? SHOWCASE_SCREENS[0];

  return (
    <section id="screens" className="showcase-section">
      <div className="container">
        <div className="showcase-header">
          <div>
            <h2>Inside the workspace.</h2>
            <p>{current.caption}</p>
          </div>

          <div className="tab-group" role="tablist" aria-label="Smarttingo application views">
            {SHOWCASE_SCREENS.map((screen) => (
              <button
                key={screen.id}
                type="button"
                role="tab"
                aria-selected={screen.id === current.id}
                onClick={() => setActiveId(screen.id)}
                className={`tab-btn ${screen.id === current.id ? 'active' : ''}`}
              >
                {screen.label}
              </button>
            ))}
          </div>
        </div>

        <div className="showcase-frame">
          <img src={current.src} alt={current.alt} className="showcase-img" />
        </div>
      </div>
    </section>
  );
};
