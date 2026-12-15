import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  onFinish: () => void;
}

const SLIDES = [
  {
    title: 'Connect Any AI via MCP',
    body: 'Keep your app fast and private. Connect Claude, Cursor, ChatGPT, or any AI bot directly through your personal Smarttingo MCP endpoint.',
    image: '/assets/AI_break_down_ideas.png',
  },
  {
    title: 'To-Do List & Priority Matrix',
    body: 'Conquer your to-do list, organize priorities with zero friction, and track recurring schedules automatically.',
    image: '/assets/to_do_list.png',
  },
  {
    title: 'Calendar View',
    body: 'Map out your success. Visualize your day and upcoming projected repeating tasks on an hourly timeline.',
    image: '/assets/calender_view.png',
  },
  {
    title: 'Habit Tracker',
    body: 'Forge unbreakable habits and visualize your momentum with monthly grids and 52-week heatmaps.',
    image: '/assets/habit_tracker.png',
  },
  {
    title: 'Pomodoro Timer',
    body: 'Master your focus with the interactive rotary Pomodoro dial and earn Focus XP for every session.',
    image: '/assets/pomodoro_timer.png',
  },
];

export const OnboardingView: React.FC<Props> = ({ onFinish }) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % SLIDES.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [paused]);

  const slide = SLIDES[index];

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#ffffff',
        color: '#0F5257',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '32px 24px',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Decorative Smarttingo circles */}
      <div
        style={{
          position: 'absolute',
          top: -60,
          left: -60,
          width: 220,
          height: 220,
          borderRadius: '50%',
          background: 'rgba(200, 243, 240, 0.5)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -80,
          right: -60,
          width: 260,
          height: 260,
          borderRadius: '50%',
          background: 'rgba(200, 243, 240, 0.45)',
          pointerEvents: 'none',
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'flex-end', zIndex: 1 }}>
        <button className="btn btn-ghost" onClick={onFinish}>
          Skip
        </button>
      </div>

      <div
        style={{
          maxWidth: 560,
          margin: '0 auto',
          textAlign: 'center',
          zIndex: 1,
        }}
      >
        <img
          src={slide.image}
          alt={slide.title}
          style={{
            height: 270,
            maxWidth: '100%',
            objectFit: 'contain',
            marginBottom: 26,
          }}
        />
        <h1 style={{ fontSize: 30, fontWeight: 800, margin: '0 0 12px' }}>
          {slide.title}
        </h1>
        <p style={{ fontSize: 15.5, color: '#4f6d70', lineHeight: 1.55, margin: 0 }}>
          {slide.body}
        </p>
      </div>

      <div
        style={{
          maxWidth: 520,
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          alignItems: 'center',
          zIndex: 1,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            className="icon-btn"
            onClick={() =>
              setIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length)
            }
          >
            <ChevronLeft size={18} />
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {SLIDES.map((_, i) => (
              <button
                key={i}
                onClick={() => setIndex(i)}
                style={{
                  width: i === index ? 22 : 8,
                  height: 8,
                  borderRadius: 999,
                  border: 'none',
                  background: i === index ? '#0F5257' : '#C8F3F0',
                  cursor: 'pointer',
                  transition: 'width 0.2s ease',
                }}
              />
            ))}
          </div>
          <button
            className="icon-btn"
            onClick={() => setIndex((i) => (i + 1) % SLIDES.length)}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', padding: '14px 24px', fontSize: 15 }}
          onClick={onFinish}
        >
          Get Started
        </button>
      </div>
    </div>
  );
};
