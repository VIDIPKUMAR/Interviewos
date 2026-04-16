/**
 * InterviewOS — AutoSaveIndicator
 *
 * Small status pill that appears in the interview header to show
 * the current auto-save state: idle, saving, saved, or error.
 * Transitions smoothly between states.
 */

import { SaveStatus } from '../../hooks/useAutoSave';

interface Props {
  status: SaveStatus;
  lastSaved?: Date | null;
}

export default function AutoSaveIndicator({ status, lastSaved }: Props) {
  const config = {
    idle: {
      dot: '#334155',
      text: lastSaved
        ? `Saved ${formatTime(lastSaved)}`
        : 'Auto-save on',
      textColor: '#475569',
      pulse: false,
    },
    saving: {
      dot: '#6366f1',
      text: 'Saving…',
      textColor: '#818cf8',
      pulse: true,
    },
    saved: {
      dot: '#10b981',
      text: 'Saved ✓',
      textColor: '#10b981',
      pulse: false,
    },
    error: {
      dot: '#ef4444',
      text: 'Save failed',
      textColor: '#f87171',
      pulse: false,
    },
  };

  const c = config[status];

  return (
    <div
      className="flex items-center gap-1.5 text-xs transition-all"
      style={{ fontFamily: 'var(--font-mono)', color: c.textColor }}
    >
      <div
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{
          background: c.dot,
          animation: c.pulse ? 'pulse 1s ease-in-out infinite' : 'none',
        }}
      />
      <span>{c.text}</span>
    </div>
  );
}

function formatTime(d: Date): string {
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 5) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}
