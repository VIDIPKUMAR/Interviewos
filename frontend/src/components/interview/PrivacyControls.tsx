/**
 * InterviewOS — PrivacyControls
 *
 * Camera / microphone privacy panel for the interview page.
 * Shows three modes: ON | OFF | Privacy Mode
 * Clearly states what data is and isn't collected.
 *
 * Props:
 *   cameraMode:    'on' | 'off' | 'privacy'
 *   onChange:      called when the user switches mode
 *   collapsed:     whether to show just an icon pill or the full panel
 */

import { useState } from 'react';
import { Camera, CameraOff, Shield, ChevronDown, ChevronUp, Info } from 'lucide-react';

export type CameraMode = 'on' | 'off' | 'privacy';

interface Props {
  cameraMode: CameraMode;
  onChange: (mode: CameraMode) => void;
}

const MODE_CONFIG: Record<CameraMode, {
  icon: React.ElementType;
  label: string;
  color: string;
  bg: string;
  border: string;
  description: string;
}> = {
  on: {
    icon: Camera,
    label: 'Camera On',
    color: '#10b981',
    bg: 'rgba(16,185,129,0.1)',
    border: 'rgba(16,185,129,0.3)',
    description: 'Eye contact, posture, and stress indicators tracked in real time.',
  },
  privacy: {
    icon: Shield,
    label: 'Privacy Mode',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.1)',
    border: 'rgba(245,158,11,0.3)',
    description: 'Analysis runs locally. No video data leaves your device.',
  },
  off: {
    icon: CameraOff,
    label: 'Camera Off',
    color: '#64748b',
    bg: 'rgba(100,116,139,0.1)',
    border: 'rgba(100,116,139,0.3)',
    description: 'Stress monitoring disabled. Voice and whiteboard analysis still active.',
  },
};

export default function PrivacyControls({ cameraMode, onChange }: Props) {
  const [expanded, setExpanded] = useState(false);
  const current = MODE_CONFIG[cameraMode];
  const Icon = current.icon;

  return (
    <div
      className="rounded-xl overflow-hidden transition-all"
      style={{ border: `1px solid ${current.border}`, background: current.bg }}
    >
      {/* Collapsed toggle row */}
      <button
        onClick={() => setExpanded(p => !p)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
      >
        <Icon size={13} style={{ color: current.color, flexShrink: 0 }} />
        <span className="text-xs font-medium flex-1" style={{ color: current.color, fontFamily: 'var(--font-body)' }}>
          {current.label}
        </span>
        {expanded
          ? <ChevronUp size={12} style={{ color: current.color }} />
          : <ChevronDown size={12} style={{ color: current.color }} />
        }
      </button>

      {/* Expanded panel */}
      {expanded && (
        <div
          className="px-3 pb-3 space-y-3"
          style={{ borderTop: `1px solid ${current.border}` }}
        >
          {/* Mode selector */}
          <div className="flex gap-1.5 pt-3">
            {(Object.entries(MODE_CONFIG) as [CameraMode, typeof MODE_CONFIG[CameraMode]][]).map(([key, cfg]) => {
              const ModeIcon = cfg.icon;
              const active = cameraMode === key;
              return (
                <button
                  key={key}
                  onClick={() => onChange(key)}
                  className="flex-1 flex flex-col items-center gap-1 py-2 px-1 rounded-lg text-center transition-all"
                  style={{
                    background: active ? cfg.bg : 'transparent',
                    border: `1px solid ${active ? cfg.border : 'rgba(255,255,255,0.05)'}`,
                    color: active ? cfg.color : '#475569',
                  }}
                >
                  <ModeIcon size={13} />
                  <span className="text-[10px] font-medium leading-tight" style={{ fontFamily: 'var(--font-body)' }}>
                    {cfg.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Description */}
          <p className="text-[11px] leading-relaxed" style={{ color: '#64748b' }}>
            {current.description}
          </p>

          {/* Data disclosure */}
          <div
            className="rounded-lg p-2.5 space-y-1.5"
            style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.04)' }}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-mono" style={{ color: '#475569' }}>
              <Info size={10} />
              <span className="uppercase tracking-widest">Your data</span>
            </div>
            {[
              { text: 'Eye contact & posture — for real-time coaching', ok: cameraMode === 'on' || cameraMode === 'privacy' },
              { text: 'Video stored permanently', ok: false },
              { text: 'Video shared with third parties', ok: false },
              { text: 'Facial data used for ID', ok: false },
            ].map(({ text, ok }) => (
              <div key={text} className="flex items-start gap-1.5 text-[11px]">
                <span className="flex-shrink-0 mt-px" style={{ color: ok ? '#10b981' : '#ef4444' }}>
                  {ok ? '✓' : '✗'}
                </span>
                <span style={{ color: ok ? '#64748b' : '#475569' }}>{text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
