/**
 * InterviewOS Phase 2 - VoiceAnalysisOverlay Component
 *
 * Real-time voice metrics displayed as a compact HUD overlay
 * while the candidate is speaking during an interview session.
 *
 * Shows: confidence score, WPM, filler rate, energy level,
 *        live waveform bars, and coaching nudges.
 */

import { useEffect, useRef, useState } from 'react';
import { LiveVoiceMetrics, VoiceNudge } from '../../types/phase2';

interface VoiceAnalysisOverlayProps {
  metrics: LiveVoiceMetrics | null;
  isRecording: boolean;
  volume?: number;        // 0-100 from useVoiceRecorder hook
  compact?: boolean;
}

const PACE_COLORS = {
  slow: '#f59e0b',
  normal: '#10b981',
  fast: '#f97316',
};

const ENERGY_COLORS = {
  low: '#f59e0b',
  normal: '#6366f1',
  high: '#ec4899',
};

function LiveBar({ height, color }: { height: number; color: string }) {
  return (
    <div
      className="rounded-full transition-all"
      style={{
        width: 3,
        height: `${Math.max(4, height)}px`,
        background: color,
        transition: 'height 100ms ease',
      }}
    />
  );
}

function ConfidenceMeter({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const color = pct > 65 ? '#10b981' : pct > 40 ? '#f59e0b' : '#ef4444';
  return (
    <div className="text-center">
      <div className="text-2xl font-bold" style={{ fontFamily: 'var(--font-display)', color }}>
        {pct}
      </div>
      <div className="text-xs" style={{ color: '#475569' }}>confidence</div>
      <div className="mt-1.5 h-1 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  );
}

export default function VoiceAnalysisOverlay({
  metrics,
  isRecording,
  volume = 0,
  compact = false,
}: VoiceAnalysisOverlayProps) {
  const [nudgeQueue, setNudgeQueue] = useState<VoiceNudge[]>([]);
  const [activeNudge, setActiveNudge] = useState<VoiceNudge | null>(null);
  const [waveHeights, setWaveHeights] = useState<number[]>(Array(20).fill(4));
  const waveFrameRef = useRef<number>();

  // Update waveform from volume
  useEffect(() => {
    if (!isRecording) {
      setWaveHeights(Array(20).fill(4));
      return;
    }

    const animate = () => {
      setWaveHeights(prev => {
        const newHeights = [...prev.slice(1)];
        const noise = (Math.random() - 0.5) * 10;
        newHeights.push(Math.max(4, (volume / 100) * 36 + noise));
        return newHeights;
      });
      waveFrameRef.current = requestAnimationFrame(animate);
    };

    // Cap at 30fps for the waveform
    const interval = setInterval(() => {
      setWaveHeights(prev => {
        const newH = [...prev.slice(1)];
        const noise = (Math.random() - 0.5) * 8;
        newH.push(Math.max(4, (volume / 100) * 36 + noise));
        return newH;
      });
    }, 33);

    return () => clearInterval(interval);
  }, [isRecording, volume]);

  // Process incoming nudges
  useEffect(() => {
    if (!metrics?.nudges?.length) return;
    const newNudges = metrics.nudges.filter(n => n.message);
    if (newNudges.length > 0) {
      setNudgeQueue(prev => [...prev, ...newNudges].slice(-5));
    }
  }, [metrics]);

  // Show nudges sequentially
  useEffect(() => {
    if (nudgeQueue.length > 0 && !activeNudge) {
      const [next, ...rest] = nudgeQueue;
      setActiveNudge(next);
      setNudgeQueue(rest);
      const t = setTimeout(() => setActiveNudge(null), 5000);
      return () => clearTimeout(t);
    }
  }, [nudgeQueue, activeNudge]);

  const session = metrics?.session;
  const chunk = metrics?.chunk;

  const waveColor = !isRecording ? '#1e1e2e'
    : volume > 60 ? '#6366f1'
    : volume > 20 ? '#818cf8'
    : '#334155';

  if (compact) {
    // Minimal strip for use inside VoiceRecorder
    return (
      <div className="flex items-center gap-4 px-4 py-2 rounded-xl"
        style={{ background: '#0d0d14', border: '1px solid #1e1e2e' }}>
        {/* Waveform mini */}
        <div className="flex items-center gap-0.5 h-8">
          {waveHeights.slice(-10).map((h, i) => (
            <LiveBar key={i} height={h * 0.6} color={waveColor} />
          ))}
        </div>

        {session && (
          <>
            <div className="text-xs font-mono" style={{ color: '#64748b' }}>
              <span style={{ color: '#818cf8' }}>{Math.round(session.avg_confidence * 100)}</span>% conf
            </div>
            <div className="text-xs font-mono" style={{ color: '#64748b' }}>
              <span style={{ color: '#818cf8' }}>{session.session_wpm}</span> wpm
            </div>
            {session.session_filler_rate > 5 && (
              <div className="text-xs font-mono" style={{ color: '#f59e0b' }}>
                {session.session_filler_rate.toFixed(1)}% fillers
              </div>
            )}
          </>
        )}

        {activeNudge && (
          <div className="ml-auto text-xs px-2 py-1 rounded animate-fade-in"
            style={{ background: 'rgba(245,158,11,0.1)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.2)' }}>
            💬 {activeNudge.message}
          </div>
        )}
      </div>
    );
  }

  // Full panel
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: '#1e1e2e' }}>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full animate-pulse"
            style={{ background: isRecording ? '#ef4444' : '#475569' }} />
          <span className="text-sm font-semibold" style={{ fontFamily: 'var(--font-display)' }}>Voice Analysis</span>
        </div>
        {isRecording && (
          <span className="text-xs font-mono" style={{ color: '#ef4444' }}>● LIVE</span>
        )}
      </div>

      <div className="p-5 space-y-4">
        {/* Waveform */}
        <div className="flex items-center justify-center gap-0.5 h-12 px-2">
          {waveHeights.map((h, i) => (
            <LiveBar key={i} height={h} color={waveColor} />
          ))}
        </div>

        {/* Key metrics grid */}
        {session ? (
          <div className="grid grid-cols-3 gap-3 text-center">
            <ConfidenceMeter score={session.avg_confidence} />

            <div>
              <div className="text-2xl font-bold"
                style={{
                  fontFamily: 'var(--font-display)',
                  color: PACE_COLORS[chunk?.pace_category || 'normal'],
                }}>
                {session.session_wpm}
              </div>
              <div className="text-xs" style={{ color: '#475569' }}>wpm</div>
              <div className="text-xs mt-1" style={{ color: PACE_COLORS[chunk?.pace_category || 'normal'] }}>
                {chunk?.pace_category || '—'}
              </div>
            </div>

            <div>
              <div className="text-2xl font-bold"
                style={{
                  fontFamily: 'var(--font-display)',
                  color: session.session_filler_rate < 5 ? '#10b981'
                    : session.session_filler_rate < 10 ? '#f59e0b' : '#ef4444',
                }}>
                {session.session_filler_rate.toFixed(1)}%
              </div>
              <div className="text-xs" style={{ color: '#475569' }}>filler rate</div>
              <div className="text-xs mt-1" style={{ color: '#475569' }}>
                {session.total_fillers} words
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-4">
            <p className="text-sm" style={{ color: '#475569' }}>
              {isRecording ? 'Analyzing voice...' : 'Start recording to see metrics'}
            </p>
          </div>
        )}

        {/* Live transcript snippet */}
        {chunk?.transcript && (
          <div className="p-3 rounded-xl text-xs font-mono leading-relaxed"
            style={{ background: '#0d0d14', border: '1px solid #1e1e2e', color: '#94a3b8', maxHeight: 60, overflow: 'hidden' }}>
            <span style={{ color: '#475569' }}>live: </span>
            {chunk.transcript}
          </div>
        )}

        {/* Energy level */}
        {chunk && (
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: '#475569' }}>Energy:</span>
            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
              <div className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${(chunk.energy?.rms_energy || 0.5) * 100}%`,
                  background: ENERGY_COLORS[chunk.energy_level || 'normal'],
                }} />
            </div>
            <span className="text-xs font-mono" style={{ color: ENERGY_COLORS[chunk.energy_level || 'normal'] }}>
              {chunk.energy_level}
            </span>
          </div>
        )}

        {/* Nudge */}
        {activeNudge && (
          <div className="p-3 rounded-xl text-xs animate-fade-in flex items-start gap-2"
            style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', color: '#fbbf24' }}>
            <span>💬</span>
            <span>{activeNudge.message}</span>
          </div>
        )}

        {/* Session totals */}
        {session && session.duration_seconds > 0 && (
          <div className="flex justify-between text-xs pt-2 border-t" style={{ borderColor: '#1e1e2e' }}>
            <span style={{ color: '#475569' }}>
              {Math.round(session.duration_seconds)}s recorded
            </span>
            <span style={{ color: '#475569' }}>
              {session.total_words} words
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
