import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  Coffee,
  Edit3,
  Headphones,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { playAudioAsset, useSmarttingoApi } from '../platform';
import { AppState, Task } from '../types';

type NoisePreset = 'off' | 'white' | 'brown' | 'rain';

interface Props {
  tasks?: Task[];
  onStateChange: (next: AppState) => void;
}

const NOISE_OPTIONS: { id: NoisePreset; label: string; desc: string }[] = [
  { id: 'off', label: 'Sound Off', desc: 'Silent focus session' },
  { id: 'white', label: 'White Noise', desc: 'Crisp acoustic masking for deep work' },
  { id: 'brown', label: 'Brown Noise', desc: 'Warm low-frequency rumble for calm focus' },
  { id: 'rain', label: 'Soft Rain', desc: 'Gentle filtered rainfall ambience' },
];

export const TimerView: React.FC<Props> = ({ tasks = [], onStateChange }) => {
  const api = useSmarttingoApi();
  const [taskType, setTaskType] = useState('Focus Session');
  const [totalMinutes, setTotalMinutes] = useState(25);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isSetupMode, setIsSetupMode] = useState(true);
  const [isBreakMode, setIsBreakMode] = useState(false);

  const [isEditingSession, setIsEditingSession] = useState(false);
  const [sessionDraft, setSessionDraft] = useState('Focus Session');

  // Sound / White Noise studio state
  const [noisePreset, setNoisePreset] = useState<NoisePreset>('off');
  const [volume, setVolume] = useState(0.35);
  const [showSoundModal, setShowSoundModal] = useState(false);

  const [completionInfo, setCompletionInfo] = useState<{
    minutes: number;
    xp: number;
    label: string;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const isDraggingRef = useRef(false);
  const totalMinutesRef = useRef(totalMinutes);
  totalMinutesRef.current = totalMinutes;

  // Web Audio ambient noise nodes
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  const stopAmbientAudio = () => {
    try {
      sourceNodeRef.current?.stop();
    } catch {
      // Ignore already stopped source
    }
    sourceNodeRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      gainNodeRef.current = null;
    }
  };

  const startAmbientAudio = (preset: NoisePreset, vol: number) => {
    stopAmbientAudio();
    if (preset === 'off') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      if (preset === 'brown') {
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 3.2;
        }
      } else {
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * 0.65;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      if (preset === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.55;
      } else if (preset === 'white') {
        filter.type = 'lowpass';
        filter.frequency.value = 3200;
      } else {
        filter.type = 'lowpass';
        filter.frequency.value = 420;
      }

      const gain = ctx.createGain();
      gain.gain.value = Math.max(0.01, vol * 0.25);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
      sourceNodeRef.current = source;
    } catch {
      // Browser audio fallback if blocked
    }
  };

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(
        Math.max(0.01, volume * 0.25),
        audioCtxRef.current.currentTime,
        0.04,
      );
    }
  }, [volume]);

  useEffect(() => {
    return () => stopAmbientAudio();
  }, []);

  // Timer tick
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setIsRunning(false);
          setIsSetupMode(true);
          playAudioAsset('done');
          if (!isBreakMode) {
            void api.recordFocusSession(taskType, totalMinutes).then(onStateChange);
          }
          setCompletionInfo({
            minutes: totalMinutes,
            xp: isBreakMode ? 0 : totalMinutes * 10,
            label: taskType,
          });
          setIsBreakMode(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, taskType, totalMinutes, isBreakMode, onStateChange]);

  const applyMinutes = (mins: number) => {
    if (!isSetupMode) return;
    const clamped = Math.max(1, Math.min(60, Math.round(mins)));
    setTotalMinutes(clamped);
    setRemainingSeconds(clamped * 60);
  };

  /**
   * Maps pointer coordinates around the 60-minute rotary circle with Flutter-matched
   * wrap-around boundary protection:
   * - Sweeping clockwise past 59m into 12 o'clock locks cleanly at 60m (never wraps to 1m).
   * - Sweeping counter-clockwise past 2m into 12 o'clock locks cleanly at 1m (never wraps to 60m).
   */
  const handleDialPointer = (e: React.PointerEvent<SVGSVGElement>, isInitialClick = false) => {
    if (!isSetupMode || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;

    // 12 o'clock = 0, increases clockwise up to 2*PI
    let angle = Math.atan2(dy, dx) + Math.PI / 2;
    if (angle < 0) angle += 2 * Math.PI;

    let nextMins = Math.round((angle / (2 * Math.PI)) * 60);
    const prev = totalMinutesRef.current;

    if (isInitialClick) {
      if (nextMins === 0) {
        // Right at 12 o'clock: respect current side or default to 60 when near high end
        nextMins = prev >= 30 ? 60 : 1;
      }
      // Also guard accidental wrap when grabbing handle near 60m or 1m
      if (prev >= 55 && nextMins <= 4) nextMins = 60;
      else if (prev <= 4 && nextMins >= 56) nextMins = 1;
    } else {
      // Strict drag hysteresis around 12 o'clock boundary
      if (prev >= 50 && nextMins <= 15) {
        nextMins = 60;
      } else if (prev <= 10 && nextMins >= 45) {
        nextMins = 1;
      } else if (prev === 60 && nextMins < 30) {
        nextMins = 60;
      } else if (prev === 1 && nextMins > 30) {
        nextMins = 1;
      }
    }

    nextMins = Math.max(1, Math.min(60, nextMins));
    if (nextMins !== prev) {
      applyMinutes(nextMins);
    }
  };

  const handleResetOrStop = () => {
    setIsRunning(false);
    setIsSetupMode(true);
    setIsBreakMode(false);
    setRemainingSeconds(totalMinutes * 60);
  };

  const handleResetToDefault = () => {
    if (!isSetupMode) {
      handleResetOrStop();
      return;
    }
    setTotalMinutes(25);
    setRemainingSeconds(25 * 60);
  };

  const handlePrimaryPlayPause = () => {
    if (isSetupMode) {
      setRemainingSeconds(totalMinutes * 60);
      setIsSetupMode(false);
      setIsRunning(true);
    } else {
      setIsRunning((r) => !r);
    }
  };

  const handleSelectNoise = (preset: NoisePreset) => {
    setNoisePreset(preset);
    startAmbientAudio(preset, volume);
  };

  const displaySeconds = isSetupMode ? totalMinutes * 60 : remainingSeconds;
  const minsText = Math.floor(displaySeconds / 60);
  const secsText = String(displaySeconds % 60).padStart(2, '0');

  // Rotary SVG Geometry (Flutter PomodoroTimer: 320px dial, 46px thick ring, white shadow handle)
  const size = 320;
  const center = size / 2;
  const strokeWidth = 46;
  const radius = center - strokeWidth / 2; // 137
  const circumference = 2 * Math.PI * radius;
  const progressRatio = Math.max(0.001, Math.min(1, displaySeconds / (60 * 60)));
  const sweepAngle = 2 * Math.PI * progressRatio;
  const dashOffset = circumference * (1 - progressRatio);

  // White handle coordinates at end of arc (-PI/2 is 12 o'clock)
  const endAngle = -Math.PI / 2 + sweepAngle;
  const handleX = center + radius * Math.cos(endAngle);
  const handleY = center + radius * Math.sin(endAngle);

  const todayPendingTasks = tasks.filter((t) => !t.isCompleted).slice(0, 5);
  const activeNoiseLabel = NOISE_OPTIONS.find((n) => n.id === noisePreset)?.label ?? 'Sound Off';

  return (
    <div
      className="card container-inner"
      style={{
        position: 'relative',
        overflow: 'hidden',
        padding: '28px 24px 34px',
        minHeight: 620,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Signature Flutter TimerScreen Decorative Circles (all 4 corners) */}
      <div
        style={{
          position: 'absolute',
          top: 24,
          left: -52,
          width: 140,
          height: 140,
          borderRadius: '50%',
          background: 'rgba(200, 243, 240, 0.72)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 56,
          right: -34,
          width: 105,
          height: 105,
          borderRadius: '50%',
          background: 'rgba(200, 243, 240, 0.52)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -28,
          left: -64,
          width: 185,
          height: 185,
          borderRadius: '50%',
          background: 'rgba(200, 243, 240, 0.72)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -62,
          right: -62,
          width: 185,
          height: 185,
          borderRadius: '50%',
          background: '#0F5257',
          pointerEvents: 'none',
        }}
      />

      {/* Editable Focus Session Name Box (Matching Flutter + Clear Desktop UX) */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          marginBottom: 22,
          width: '100%',
          maxWidth: 420,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {isEditingSession ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setTaskType(sessionDraft.trim() || 'Focus Session');
              setIsEditingSession(false);
            }}
            style={{
              width: '100%',
              background: 'var(--surface)',
              border: '2px solid #0F5257',
              borderRadius: 18,
              padding: '10px 14px',
              boxShadow: 'var(--shadow-lg)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
              What are you focusing on?
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="Name your focus session..."
                value={sessionDraft}
                onChange={(e) => setSessionDraft(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <Check size={15} /> Save
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSessionDraft(taskType);
                  setIsEditingSession(false);
                }}
              >
                <X size={15} />
              </button>
            </div>
            {todayPendingTasks.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {todayPendingTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="chip"
                    style={{ fontSize: 11.5, padding: '4px 10px' }}
                    onClick={() => {
                      setTaskType(t.title);
                      setSessionDraft(t.title);
                      setIsEditingSession(false);
                    }}
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            )}
          </form>
        ) : (
          <div
            onClick={() => {
              setSessionDraft(taskType);
              setIsEditingSession(true);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                setSessionDraft(taskType);
                setIsEditingSession(true);
              }
            }}
            title="Click to name your focus session"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '11px 22px',
              borderRadius: 999,
              background: '#0F5257',
              color: '#ffffff',
              boxShadow: '0 6px 16px rgba(15, 82, 87, 0.22)',
              cursor: 'pointer',
              maxWidth: '100%',
            }}
          >
            <Edit3 size={16} />
            <span
              style={{
                fontSize: 15.5,
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {taskType}
            </span>
            <span
              style={{
                fontSize: 11,
                opacity: 0.78,
                paddingLeft: 6,
                borderLeft: '1px solid rgba(255,255,255,0.28)',
              }}
            >
              Rename
            </span>
          </div>
        )}
      </div>

      {/* Interactive 60-Min Rotary Dial with White Handle Knob */}
      <div style={{ position: 'relative', width: size, height: size, zIndex: 1 }}>
        <svg
          ref={svgRef}
          width={size}
          height={size}
          className="rotary-svg"
          style={{
            cursor: isSetupMode ? 'grab' : 'default',
            userSelect: 'none',
            touchAction: 'none',
          }}
          onPointerDown={(e) => {
            if (!isSetupMode) return;
            e.preventDefault();
            window.getSelection()?.removeAllRanges();
            isDraggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            handleDialPointer(e, true);
          }}
          onDragStart={(e) => e.preventDefault()}
          onPointerMove={(e) => {
            if (isDraggingRef.current) handleDialPointer(e, false);
          }}
          onPointerUp={() => {
            isDraggingRef.current = false;
          }}
          onPointerCancel={() => {
            isDraggingRef.current = false;
          }}
        >
          <defs>
            <filter id="knob-shadow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000000" floodOpacity="0.28" />
            </filter>
          </defs>

          {/* Minute tick marks subtly around outer track */}
          {Array.from({ length: 12 }, (_, idx) => {
            const a = (idx / 12) * 2 * Math.PI - Math.PI / 2;
            const r1 = center - strokeWidth - 6;
            const r2 = center - strokeWidth - 1;
            return (
              <line
                key={idx}
                x1={center + r1 * Math.cos(a)}
                y1={center + r1 * Math.sin(a)}
                x2={center + r2 * Math.cos(a)}
                y2={center + r2 * Math.sin(a)}
                stroke="rgba(15, 82, 87, 0.2)"
                strokeWidth={2}
                strokeLinecap="round"
              />
            );
          })}

          {/* Track Circle */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="rgba(200, 243, 240, 0.48)"
            strokeWidth={strokeWidth}
          />

          {/* Progress Arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#2D767B"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform={`rotate(-90 ${center} ${center})`}
          />

          {/* Draggable White Circle Handle at End of Arc (Flutter CustomPainter Handle) */}
          <circle
            cx={handleX}
            cy={handleY}
            r={strokeWidth * 0.36}
            fill="#FFFFFF"
            stroke={isSetupMode ? 'rgba(15, 82, 87, 0.16)' : 'none'}
            strokeWidth={2}
            filter="url(#knob-shadow)"
            style={{ cursor: isSetupMode ? 'grab' : 'default' }}
          />
          {isSetupMode && (
            <circle
              cx={handleX}
              cy={handleY}
              r={5}
              fill="#0F5257"
              style={{ pointerEvents: 'none' }}
            />
          )}
        </svg>

        {/* Center Countdown & Focus Label */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              fontSize: 54,
              fontWeight: 800,
              color: 'var(--text)',
              letterSpacing: -1.5,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1.05,
            }}
          >
            {minsText}:{secsText}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              marginTop: 8,
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--text-muted)',
              letterSpacing: 1.4,
            }}
          >
            <Bell size={14} />
            <span>{isBreakMode ? 'BREAK' : 'FOCUS'}</span>
          </div>
          {isSetupMode && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 10,
                pointerEvents: 'auto',
              }}
            >
              <button
                type="button"
                className="icon-btn"
                title="-1 minute"
                style={{
                  width: 28,
                  height: 28,
                  background: 'rgba(15, 82, 87, 0.08)',
                }}
                onClick={() => applyMinutes(totalMinutes - 1)}
              >
                <Minus size={14} />
              </button>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                1m–60m
              </span>
              <button
                type="button"
                className="icon-btn"
                title="+1 minute"
                style={{
                  width: 28,
                  height: 28,
                  background: 'rgba(15, 82, 87, 0.08)',
                }}
                onClick={() => applyMinutes(totalMinutes + 1)}
              >
                <Plus size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Flutter Hint Label */}
      <div
        style={{
          marginTop: 14,
          fontSize: 14.5,
          fontWeight: 500,
          color: 'var(--text-muted)',
          zIndex: 1,
        }}
      >
        {isSetupMode
          ? 'Drag The Handle to Adjust Time (1 min to 1 hour)'
          : isRunning
            ? `Focusing on "${taskType}"...`
            : 'Timer paused'}
      </div>

      {/* Quick Minute Chips */}
      {isSetupMode && (
        <div
          style={{
            display: 'flex',
            gap: 8,
            marginTop: 14,
            flexWrap: 'wrap',
            justifyContent: 'center',
            zIndex: 1,
          }}
        >
          {[1, 5, 15, 25, 45, 60].map((m) => (
            <button
              key={m}
              className={`chip ${totalMinutes === m ? 'selected' : ''}`}
              onClick={() => applyMinutes(m)}
            >
              {m === 60 ? '1h (60m)' : `${m}m`}
            </button>
          ))}
        </div>
      )}

      {/* Flutter 3-Button Deck: RESET/STOP — START/PAUSE — SOUND (White Noise) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 36,
          marginTop: 28,
          zIndex: 1,
        }}
      >
        {/* Left: STOP (when running/paused) or RESET (when setup) */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <button
            className="timer-circle-btn"
            onClick={isSetupMode ? handleResetToDefault : handleResetOrStop}
            title={isSetupMode ? 'Reset to 25:00' : 'Stop & reset timer'}
          >
            {isSetupMode ? <RotateCcw size={24} /> : <Square size={22} fill="currentColor" />}
          </button>
          <span
            style={{
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 0.8,
              color: 'var(--text-muted)',
            }}
          >
            {isSetupMode ? 'RESET' : 'STOP'}
          </span>
        </div>

        {/* Center: Big Primary Play / Pause / Resume FAB */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <button
            className="timer-main-fab"
            onClick={handlePrimaryPlayPause}
            title={
              isSetupMode
                ? 'Start focus timer'
                : isRunning
                  ? 'Pause timer'
                  : 'Resume timer'
            }
          >
            {isSetupMode ? (
              <Play size={34} fill="currentColor" style={{ marginLeft: 3 }} />
            ) : isRunning ? (
              <Pause size={34} fill="currentColor" />
            ) : (
              <Play size={34} fill="currentColor" style={{ marginLeft: 3 }} />
            )}
          </button>
          <span
            style={{
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 0.8,
              color: 'var(--primary)',
            }}
          >
            {isSetupMode ? 'START' : isRunning ? 'PAUSE' : 'RESUME'}
          </span>
        </div>

        {/* Right: SOUND / White Noise Music Button */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <button
            className={`timer-circle-btn ${noisePreset !== 'off' ? 'active' : ''}`}
            onClick={() => setShowSoundModal(true)}
            title="White noise & focus sounds"
          >
            {noisePreset !== 'off' ? <Music size={24} /> : <Volume2 size={24} />}
          </button>
          <span
            style={{
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 0.8,
              color: noisePreset !== 'off' ? 'var(--primary)' : 'var(--text-muted)',
            }}
          >
            {noisePreset === 'off' ? 'SOUND' : activeNoiseLabel.toUpperCase()}
          </span>
        </div>
      </div>

      {/* White Noise & Focus Music Modal */}
      {showSoundModal && (
        <div className="modal-backdrop" onClick={() => setShowSoundModal(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    background: 'rgba(15, 82, 87, 0.12)',
                    color: '#0F5257',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Headphones size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17 }}>Focus Sound & White Noise</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Built-in ambient synthesizer • Custom music packs coming soon
                  </div>
                </div>
              </div>
              <button className="icon-btn" onClick={() => setShowSoundModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              {NOISE_OPTIONS.map((opt) => {
                const selected = noisePreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectNoise(opt.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: 14,
                      border: selected
                        ? '1.5px solid #0F5257'
                        : '1px solid var(--border)',
                      background: selected
                        ? 'rgba(15, 82, 87, 0.08)'
                        : 'var(--surface-alt)',
                      color: 'var(--text-strong)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {opt.id === 'off' ? (
                        <VolumeX size={18} color="var(--text-muted)" />
                      ) : (
                        <Music size={18} color="#0F5257" />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{opt.label}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {opt.desc}
                        </div>
                      </div>
                    </div>
                    {selected && <Check size={17} color="#0F5257" />}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'var(--surface-alt)',
                border: '1px solid var(--border)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  fontWeight: 700,
                  marginBottom: 6,
                }}
              >
                <span>Volume</span>
                <span>{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#0F5257' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Flutter TimerCompletionScreen Celebration Modal */}
      {completionInfo && (
        <div
          className="modal-backdrop"
          onClick={() => setCompletionInfo(null)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 440, textAlign: 'center', padding: '34px 26px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                position: 'relative',
                width: 104,
                height: 104,
                margin: '0 auto 20px',
                borderRadius: '50%',
                background: '#FFFFFF',
                boxShadow: '0 0 28px rgba(200, 243, 240, 0.95)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Trophy size={52} color="#0F5257" />
              <div
                style={{
                  position: 'absolute',
                  bottom: 2,
                  right: 2,
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: '#0F5257',
                  border: '3px solid #ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                }}
              >
                <Check size={16} />
              </div>
            </div>

            <h2 style={{ margin: '0 0 8px', fontSize: 28, color: 'var(--primary)' }}>
              Great job!
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: 14.5, margin: '0 0 24px' }}>
              You completed <strong>{completionInfo.label}</strong>. Take a quick break to recharge.
            </p>

            {/* Pill Stats Card matching Flutter TimerCompletionScreen */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 22px',
                borderRadius: 999,
                border: '1.5px solid #C8F3F0',
                background: 'var(--surface)',
                marginBottom: 24,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: '#C8F3F0',
                    color: '#0F5257',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Award size={20} />
                </div>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 20, fontWeight: 800 }}>
                    {completionInfo.minutes}m
                  </div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#8DBFAF',
                      letterSpacing: 1.1,
                    }}
                  >
                    DEEP FOCUS
                  </div>
                </div>
              </div>

              <div style={{ width: 1, height: 36, background: '#C8F3F0' }} />

              <div style={{ textAlign: 'center', paddingRight: 8 }}>
                <div style={{ fontSize: 20, fontWeight: 800 }}>
                  +{completionInfo.xp}
                </div>
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: '#8DBFAF',
                    letterSpacing: 1.1,
                  }}
                >
                  XP EARNED
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              <button
                className="btn btn-primary"
                style={{ width: '100%', padding: '14px 20px', borderRadius: 999 }}
                onClick={() => {
                  setCompletionInfo(null);
                  setIsBreakMode(true);
                  setTotalMinutes(5);
                  setRemainingSeconds(5 * 60);
                  setIsSetupMode(false);
                  setIsRunning(true);
                }}
              >
                <Coffee size={17} /> Start 5m Break
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setCompletionInfo(null)}
              >
                Go back to timer →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
