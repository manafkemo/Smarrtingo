import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Network,
  Sparkles,
  Timer,
} from 'lucide-react';
import { SmarttingoMascot } from './SmarttingoMascot';

interface Props {
  onFinish: () => void;
}

interface OnboardingSlide {
  kicker: string;
  badge: string;
  title: string;
  body: string;
  highlights: [string, string];
  image: string;
  accent: string;
  icon: React.ReactNode;
}

const SLIDES: OnboardingSlide[] = [
  {
    kicker: '01 · OPEN AGENT BRIDGE',
    badge: 'Isolated MCP',
    title: 'Connect Claude, Cursor & Any AI Bot',
    body: 'Keep your tasks fast, private, and local-first on disk—while any external AI reads and schedules your day through your personal /u/{slug}/mcp endpoint.',
    highlights: ['Per-user /u/{slug}/mcp & Bearer token', '1-click config JSON + agent prompt builder'],
    image: '/assets/AI_break_down_ideas.png',
    accent: '#0F5257',
    icon: <Network size={14} />,
  },
  {
    kicker: '02 · TASKS & MATRIX',
    badge: 'Zero Friction',
    title: 'Capture Tasks & Master Priorities',
    body: 'Organize checklists with subtasks, attachments, custom repeat rules, and drag-and-drop Eisenhower quadrants across Q1 Do First through Q4 Eliminate.',
    highlights: ['Instant search, pin, & drag-to-reorder', 'Live 4-quadrant Eisenhower prioritization'],
    image: '/assets/to_do_list.png',
    accent: '#26A69A',
    icon: <CheckCircle2 size={14} />,
  },
  {
    kicker: '03 · TIME ARCHITECTURE',
    badge: 'Smart Schedule',
    title: 'Timeline, Weekly & Monthly Clarity',
    body: 'Switch seamlessly from an hourly timeline with a live time needle to full Weekly columns and Monthly grids that project repeating cadences ahead.',
    highlights: ['Timeline, Weekly & Monthly calendar views', 'Accurate recurring task projection engine'],
    image: '/assets/calender_view.png',
    accent: '#3B82F6',
    icon: <Calendar size={14} />,
  },
  {
    kicker: '04 · DAILY MOMENTUM',
    badge: 'Streak Engine',
    title: 'Build Unbreakable Daily Habits',
    body: 'Track multi-step daily targets or scheduled weekdays, protect streaks with Undo support, and inspect your consistency across 52-week heatmaps.',
    highlights: ['52-week yearly & monthly completion grids', 'Live streak tracking + instant Undo toast'],
    image: '/assets/habit_tracker.png',
    accent: '#10B981',
    icon: <Flame size={14} />,
  },
  {
    kicker: '05 · DEEP EXECUTION',
    badge: '60m Focus Dial',
    title: 'Spin Into Flow With the Rotary Dial',
    body: 'Drag the tactile 60-minute focus ring, layer crisp Web Audio white, brown, or rain ambience, and trigger DO THIS NOW emergency mode when stuck.',
    highlights: ['Clamped 1–60m dial + built-in focus audio', 'Full-screen DO THIS NOW emergency coach'],
    image: '/assets/pomodoro_timer.png',
    accent: '#F59E0B',
    icon: <Timer size={14} />,
  },
];

const AUTO_ADVANCE_MS = 5200;

export const OnboardingView: React.FC<Props> = ({ onFinish }) => {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Preload all 5 slide illustrations immediately so transitions never blink or wait on network
  useEffect(() => {
    for (const s of SLIDES) {
      const img = new window.Image();
      img.src = s.image;
    }
  }, []);

  const goTo = useCallback(
    (targetIdx: number) => {
      const normalized = (targetIdx + SLIDES.length) % SLIDES.length;
      if (normalized === index) return;
      const forwardDist = (normalized - index + SLIDES.length) % SLIDES.length;
      const backwardDist = (index - normalized + SLIDES.length) % SLIDES.length;
      setDirection(forwardDist <= backwardDist ? 1 : -1);
      setIndex(normalized);
    },
    [index],
  );

  const goNext = useCallback(() => {
    setDirection(1);
    setIndex((i) => (i + 1) % SLIDES.length);
  }, []);

  const goPrev = useCallback(() => {
    setDirection(-1);
    setIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(goNext, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [paused, index, goNext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'Escape') onFinish();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, onFinish]);

  const activeSlide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  return (
    <div
      className="onboarding-shell"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const endX = e.changedTouches[0]?.clientX;
        if (touchStartX.current !== null && typeof endX === 'number') {
          const delta = endX - touchStartX.current;
          if (delta <= -45) goNext();
          else if (delta >= 45) goPrev();
        }
        touchStartX.current = null;
        setPaused(false);
      }}
    >
      {/* Signature Smarttingo Ambient Backdrop Orbs */}
      <div className="onboarding-orb onboarding-orb-tl-dark" />
      <div className="onboarding-orb onboarding-orb-tl-mint" />
      <div className="onboarding-orb onboarding-orb-bl-mint" />
      <div className="onboarding-orb onboarding-orb-br-dark" />
      <div className="onboarding-orb onboarding-orb-tr-mint" />

      {/* Top Navigation Row */}
      <header className="onboarding-topbar">
        <div className="onboarding-brand">
          <SmarttingoMascot size={34} color="#0F5257" celebrateKey={index + 1} />
          <span className="brand-title">Smarttingo</span>
        </div>

        <div className="onboarding-step-chip mono">
          Step {index + 1} of {SLIDES.length}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onFinish}
        >
          Skip tour
        </button>
      </header>

      {/* Main Split Editorial Showcase Stage */}
      <main className="onboarding-stage-wrap">
        <div className="onboarding-card">
          {/* Left: Smooth Multi-Layer Image Viewport (zero hard-snap) */}
          <div className="onboarding-visual-pane">
            <div className="onboarding-stage-glow" />
            <div className="onboarding-pill-tag mono">
              {activeSlide.icon}
              <span>{activeSlide.badge}</span>
            </div>

            <div className="onboarding-image-viewport">
              {SLIDES.map((s, i) => {
                const isActive = i === index;
                const rel = (i - index + SLIDES.length) % SLIDES.length;
                const isBefore = rel > SLIDES.length / 2;
                const offsetX = isActive
                  ? '0%'
                  : isBefore
                    ? direction > 0
                      ? '-16%'
                      : '16%'
                    : direction > 0
                      ? '16%'
                      : '-16%';

                return (
                  <div
                    key={s.image}
                    className={`onboarding-slide-layer ${isActive ? 'active' : ''}`}
                    style={{
                      transform: `translate3d(${offsetX}, ${isActive ? '0px' : '10px'}, 0) scale(${isActive ? 1 : 0.94})`,
                      opacity: isActive ? 1 : 0,
                      zIndex: isActive ? 3 : 1,
                      pointerEvents: isActive ? 'auto' : 'none',
                    }}
                  >
                    <img
                      src={s.image}
                      alt={s.title}
                      draggable={false}
                      className="onboarding-hero-img"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Animated Typography & Feature Highlights */}
          <div className="onboarding-copy-pane">
            <div
              key={index}
              className={`onboarding-copy-anim ${direction >= 0 ? 'dir-next' : 'dir-prev'}`}
            >
              <div className="onboarding-kicker mono">{activeSlide.kicker}</div>
              <h1 className="onboarding-heading">{activeSlide.title}</h1>
              <p className="onboarding-body">{activeSlide.body}</p>

              <div className="onboarding-highlights">
                {activeSlide.highlights.map((item) => (
                  <div key={item} className="onboarding-highlight-item">
                    <Sparkles size={14} color="#0F5257" style={{ flexShrink: 0 }} />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Controls inside Editorial Card */}
            <div className="onboarding-controls">
              <div className="onboarding-dots-row">
                <button
                  type="button"
                  className="onboarding-arrow-btn"
                  onClick={goPrev}
                  aria-label="Previous slide"
                >
                  <ChevronLeft size={18} />
                </button>

                <div className="onboarding-dots" role="tablist" aria-label="Onboarding slides">
                  {SLIDES.map((s, i) => {
                    const active = i === index;
                    return (
                      <button
                        key={s.kicker}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`Slide ${i + 1}: ${s.title}`}
                        onClick={() => goTo(i)}
                        className={`onboarding-dot-pill ${active ? 'active' : ''}`}
                      >
                        {active && (
                          <span
                            key={`${index}-${paused ? 'paused' : 'play'}`}
                            className={`onboarding-dot-fill ${paused ? 'paused' : ''}`}
                            style={{ animationDuration: `${AUTO_ADVANCE_MS}ms` }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="onboarding-arrow-btn"
                  onClick={goNext}
                  aria-label="Next slide"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div className="onboarding-cta-row">
                {!isLast ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary onboarding-primary-btn"
                      onClick={goNext}
                    >
                      Next Feature <ArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={onFinish}
                    >
                      Open App
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary onboarding-primary-btn"
                    onClick={onFinish}
                  >
                    Launch Smarttingo <ArrowRight size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="onboarding-footer-hint">
        Local-first in IndexedDB · Private /u/{'{slug}'}/mcp endpoint · Use arrow keys or swipe to browse
      </footer>
    </div>
  );
};
