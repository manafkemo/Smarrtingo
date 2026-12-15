import React from 'react';
import { CheckCircle2, ClipboardList, Image as ImageIcon, Link2, X } from 'lucide-react';
import { Task, priorityMeta } from '../types';

interface Props {
  task: Task;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

export const ShareTaskModal: React.FC<Props> = ({
  task,
  onShowToast,
  onClose,
}) => {
  const doneSubs = task.subtasks.filter((s) => s.isCompleted).length;
  const progress =
    task.subtasks.length === 0
      ? task.isCompleted
        ? 1
        : 0
      : doneSubs / task.subtasks.length;
  const pct = Math.round(progress * 100);
  const pInfo = priorityMeta(task.priority);

  const buildSummary = () => {
    let text = `📋 Goal: ${task.title}\n`;
    if (task.description.trim()) text += `${task.description.trim()}\n`;
    text += `Progress: ${pct}%\n`;
    if (task.subtasks.length > 0) {
      text += '\nSteps:\n';
      for (const s of task.subtasks) {
        text += `${s.isCompleted ? '✅' : '⬜'} ${s.title}\n`;
      }
    }
    text += '\nShared via Smarttingo';
    return text;
  };

  const handleCopyText = () => {
    void navigator.clipboard.writeText(buildSummary());
    onShowToast('Task checklist summary copied');
  };

  const handleCopyLink = () => {
    void navigator.clipboard.writeText(`https://smarttingo.app/task/${task.id}`);
    onShowToast('Task share link copied');
  };

  const handleExportPng = () => {
    const canvas = document.createElement('canvas');
    const width = 800;
    const extraHeight = task.subtasks.slice(0, 6).length * 42;
    const height = 430 + extraHeight;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#d7e5e5';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, width - 24, height - 24);

    // Header
    ctx.fillStyle = '#0F5257';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Smarttingo', 48, 68);
    ctx.fillStyle = '#6b8b8e';
    ctx.font = '600 16px sans-serif';
    ctx.fillText('Goal Achievement Card', 48, 94);

    // Progress Ring
    const cx = width - 90;
    const cy = 72;
    const r = 34;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#E0F2F1';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.strokeStyle = '#0F5257';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.fillStyle = '#0F5257';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${pct}%`, cx, cy + 6);
    ctx.textAlign = 'left';

    // Title & Meta
    ctx.fillStyle = '#0F5257';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(task.title.slice(0, 38), 48, 168);

    ctx.fillStyle = '#527375';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(
      `${task.category.name}  •  Priority: ${pInfo.label}${task.isCompleted ? '  •  COMPLETED' : ''}`,
      48,
      208,
    );

    if (task.description) {
      ctx.fillStyle = '#476567';
      ctx.font = '18px sans-serif';
      ctx.fillText(task.description.slice(0, 72), 48, 250);
    }

    let y = 305;
    for (const sub of task.subtasks.slice(0, 6)) {
      ctx.fillStyle = sub.isCompleted ? '#8B9E9E' : '#0F5257';
      ctx.font = '600 18px sans-serif';
      ctx.fillText(`${sub.isCompleted ? '☑' : '☐'}  ${sub.title.slice(0, 56)}`, 52, y);
      y += 40;
    }

    ctx.fillStyle = '#8B9E9E';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(
      `Due: ${task.date.slice(0, 10)}   •   Attachments: ${task.mediaPaths.length}`,
      48,
      height - 42,
    );

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `smarttingo_${task.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.png`;
    a.click();
    onShowToast('Downloaded branded Smarttingo goal PNG');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: 0, color: 'var(--primary)' }}>Share Task</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Live Branded Preview Card */}
        <div
          style={{
            padding: 20,
            borderRadius: 20,
            background: '#ffffff',
            color: '#0F5257',
            border: '1px solid #d7e5e5',
            marginBottom: 16,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src="/assets/smarttingo-logo.png"
                alt="Smarttingo"
                style={{ width: 36, height: 36, borderRadius: 8 }}
              />
              <div>
                <div style={{ fontWeight: 900, fontSize: 16 }}>Smarttingo</div>
                <div style={{ fontSize: 11, opacity: 0.7 }}>
                  Goal Achievement
                </div>
              </div>
            </div>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                border: '4px solid #0F5257',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              {pct}%
            </div>
          </div>

          <div
            style={{
              fontSize: 21,
              fontWeight: 900,
              textDecoration: task.isCompleted ? 'line-through' : 'none',
              marginBottom: 8,
            }}
          >
            {task.title}
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: 999,
                background: '#F1F8E9',
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {task.category.name}
            </span>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: 999,
                background: `${pInfo.color}20`,
                color: pInfo.color,
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              {pInfo.label}
            </span>
            {task.isCompleted && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: '#E8F5E9',
                  color: '#2E7D32',
                  fontSize: 11,
                  fontWeight: 800,
                }}
              >
                <CheckCircle2 size={12} /> COMPLETED
              </span>
            )}
          </div>

          {task.description && (
            <div style={{ fontSize: 13.5, opacity: 0.8, marginBottom: 12 }}>
              {task.description}
            </div>
          )}

          {task.subtasks.length > 0 && (
            <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
              {task.subtasks.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: '#F5F9F9',
                    fontSize: 12.5,
                    fontWeight: 600,
                    textDecoration: s.isCompleted ? 'line-through' : 'none',
                  }}
                >
                  {s.isCompleted ? '✅' : '⬜'} {s.title}
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              borderTop: '1px solid #E0F2F1',
              paddingTop: 10,
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11.5,
              color: '#8B9E9E',
              fontWeight: 700,
            }}
          >
            <span>Due {task.date.slice(0, 10)}</span>
            {task.mediaPaths.length > 0 && (
              <span>{task.mediaPaths.length} attachments</span>
            )}
          </div>
        </div>

        {/* Share Options */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          <button className="btn btn-outline" onClick={handleCopyText}>
            <ClipboardList size={15} /> As Text
          </button>
          <button className="btn btn-primary" onClick={handleExportPng}>
            <ImageIcon size={15} /> Save PNG
          </button>
          <button className="btn btn-outline" onClick={handleCopyLink}>
            <Link2 size={15} /> Copy Link
          </button>
        </div>
      </div>
    </div>
  );
};
