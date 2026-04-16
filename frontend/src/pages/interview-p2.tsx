/**
 * InterviewOS Phase 2 - Enhanced Interview Page
 *
 * Extends Phase 1's /app flow with Phase 2 features:
 *   - Whiteboard panel for system design / algorithm questions
 *   - Real-time stress monitor overlay
 *   - Voice analysis HUD
 *   - Live AI hints during whiteboard sessions
 *   - Integrated post-session Phase 2 scorecard
 */

import { useState, useCallback, useRef } from 'react';
import Whiteboard from '../components/whiteboard/Whiteboard';
import StressMonitor from '../components/stress/StressMonitor';
import VoiceAnalysisOverlay from '../components/voice/VoiceAnalysisOverlay';
import { usePhase2Socket } from '../hooks/usePhase2Socket';
import {
  WhiteboardHint, StressIndicators, StressFrame,
  LiveVoiceMetrics, WhiteboardStats, StressLevel
} from '../types/phase2';

// Phase 1 imports (assumed available from Phase 1 build)
// import { interviewApi, evaluationApi } from '../lib/api';

type Panel = 'whiteboard' | 'voice' | 'split';

const PANEL_LABELS: Record<Panel, string> = {
  whiteboard: '◫ Whiteboard',
  voice: '🎤 Voice',
  split: '⊞ Split',
};

interface Phase2InterviewPageProps {
  sessionId?: string;
  questionText?: string;
  questionType?: string;
}

export default function Phase2InterviewPage({
  sessionId = `demo_${Date.now()}`,
  questionText = 'Design a URL shortener that handles 100M requests/day.',
  questionType = 'system_design',
}: Phase2InterviewPageProps) {

  const [activePanel, setActivePanel] = useState<Panel>('whiteboard');
  const [hints, setHints] = useState<WhiteboardHint[]>([]);
  const [latestStressFrame, setLatestStressFrame] = useState<StressFrame | null>(null);
  const [liveVoiceMetrics, setLiveVoiceMetrics] = useState<LiveVoiceMetrics | null>(null);
  const [stressMonitorActive, setStressMonitorActive] = useState(false);
  const [wbStats, setWbStats] = useState<WhiteboardStats>({
    stroke_count: 0, erase_count: 0, pause_count: 0, total_pause_seconds: 0, hint_count: 0
  });
  const [nudgeHistory, setNudgeHistory] = useState<string[]>([]);
  const [currentStressLevel, setCurrentStressLevel] = useState<StressLevel>('unknown');
  const [isRecording, setIsRecording] = useState(false);

  // WebSocket for all Phase 2 real-time events
  const {
    connected,
    emitStroke,
    emitErase,
    emitPause,
    emitClear,
    emitVoiceChunk,
    emitStressFrame,
  } = usePhase2Socket({
    sessionId,
    serverUrl: process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'http://localhost:5000',
    onHint: useCallback((hint: WhiteboardHint) => {
      setHints(prev => [...prev, hint]);
      setWbStats(prev => ({ ...prev, hint_count: prev.hint_count + 1 }));
    }, []),
    onStressNudge: useCallback((nudge) => {
      setNudgeHistory(prev => [nudge.message, ...prev].slice(0, 10));
    }, []),
    onVoiceMetrics: useCallback((m: LiveVoiceMetrics) => {
      setLiveVoiceMetrics(m);
    }, []),
  });

  // Whiteboard event handlers
  const handleStroke = useCallback((stroke: any) => {
    emitStroke(stroke);
    setWbStats(prev => ({ ...prev, stroke_count: prev.stroke_count + 1 }));
  }, [emitStroke]);

  const handleErase = useCallback((region: any) => {
    emitErase(region);
    setWbStats(prev => ({ ...prev, erase_count: prev.erase_count + 1 }));
  }, [emitErase]);

  const handlePause = useCallback((duration: number, context: any) => {
    emitPause(duration, context);
    setWbStats(prev => ({
      ...prev,
      pause_count: prev.pause_count + 1,
      total_pause_seconds: prev.total_pause_seconds + duration,
    }));
  }, [emitPause]);

  // Stress frame handler
  const handleStressFrame = useCallback((indicators: StressIndicators) => {
    emitStressFrame(indicators);
  }, [emitStressFrame]);

  const handleStressResult = useCallback((frame: StressFrame) => {
    setLatestStressFrame(frame);
    setCurrentStressLevel(frame.stress_level);
  }, []);

  const STRESS_LEVEL_COLORS: Record<StressLevel, string> = {
    low: '#10b981', medium: '#f59e0b', high: '#ef4444', unknown: '#64748b',
  };

  return (
    <div className="flex flex-col overflow-hidden" style={{ height: 'calc(100vh - 52px)', background: '#0a0a0f', fontFamily: 'var(--font-body)' }}>

      {/* ── Whiteboard sub-bar (question context + panel controls) ────────── */}
      <div className="flex items-center gap-3 px-4 py-2 flex-shrink-0"
        style={{ background: '#111118', borderBottom: '1px solid #1e1e2e' }}>

        {/* Question context */}
        <div className="flex-1 px-3 py-1.5 rounded-lg text-xs truncate"
          style={{ background: '#0d0d14', border: '1px solid #1e1e2e', color: '#94a3b8' }}>
          <span className="font-mono mr-2" style={{ color: '#6366f1' }}>{questionType}:</span>
          {questionText}
        </div>

        {/* Panel toggle */}
        <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: '#1e1e2e' }}>
          {(Object.entries(PANEL_LABELS) as [Panel, string][]).map(([panel, label]) => (
            <button key={panel} onClick={() => setActivePanel(panel)}
              className="px-3 py-1.5 text-xs transition-all"
              style={{
                background: activePanel === panel ? 'rgba(99,102,241,0.2)' : 'transparent',
                color: activePanel === panel ? '#818cf8' : '#475569',
                borderRight: panel !== 'split' ? '1px solid #1e1e2e' : undefined,
              }}>
              {label}
            </button>
          ))}
        </div>

        {/* Stress pill */}
        <button
          onClick={() => setStressMonitorActive(p => !p)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all"
          style={{
            background: stressMonitorActive ? `${STRESS_LEVEL_COLORS[currentStressLevel]}15` : 'transparent',
            border: `1px solid ${stressMonitorActive ? STRESS_LEVEL_COLORS[currentStressLevel] : '#1e1e2e'}40`,
            color: stressMonitorActive ? STRESS_LEVEL_COLORS[currentStressLevel] : '#475569',
          }}>
          <div className="w-1.5 h-1.5 rounded-full" style={{
            background: stressMonitorActive ? STRESS_LEVEL_COLORS[currentStressLevel] : '#475569',
            animation: stressMonitorActive ? 'pulse 2s infinite' : undefined,
          }} />
          {stressMonitorActive ? currentStressLevel : 'Stress Monitor'}
        </button>

        {/* WS indicator */}
        <div className="flex items-center gap-1 text-xs" style={{ color: '#475569' }}>
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: connected ? '#10b981' : '#f87171' }} />
          <span className="font-mono">{connected ? 'live' : 'offline'}</span>
        </div>
      </div>

      {/* ── Main area ────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── Whiteboard panel ───────────────────────────────────────────────── */}
        {(activePanel === 'whiteboard' || activePanel === 'split') && (
          <div className={`flex flex-col overflow-hidden ${activePanel === 'split' ? 'flex-1' : 'w-full'}`}
            style={{ borderRight: activePanel === 'split' ? '1px solid #1e1e2e' : undefined }}>
            <Whiteboard
              sessionId={sessionId}
              questionText={questionText}
              onStroke={handleStroke}
              onErase={handleErase}
              onPause={handlePause}
              onClear={emitClear}
              hints={hints}
              stats={wbStats}
            />
          </div>
        )}

        {/* ── Voice / Analysis panel ──────────────────────────────────────────── */}
        {(activePanel === 'voice' || activePanel === 'split') && (
          <div className={`flex flex-col overflow-hidden ${activePanel === 'split' ? 'w-80' : 'w-full'} p-4 gap-4 overflow-y-auto`}
            style={{ background: '#0d0d14' }}>

            {/* Voice Analysis */}
            <VoiceAnalysisOverlay
              metrics={liveVoiceMetrics}
              isRecording={isRecording}
              volume={0}
            />

            {/* Stress Monitor */}
            {stressMonitorActive && (
              <StressMonitor
                active={stressMonitorActive}
                onFrame={handleStressFrame}
                latestFrame={latestStressFrame}
              />
            )}

            {/* Hint history */}
            {hints.length > 0 && (
              <div className="rounded-2xl overflow-hidden"
                style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
                <div className="px-4 py-3 border-b" style={{ borderColor: '#1e1e2e' }}>
                  <span className="text-sm font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
                    AI Hints ({hints.length})
                  </span>
                </div>
                <div className="p-3 space-y-2 max-h-60 overflow-y-auto">
                  {[...hints].reverse().map((h, i) => (
                    <div key={i} className="p-2 rounded-lg text-xs"
                      style={{ background: '#0d0d14', border: '1px solid #1e1e2e' }}>
                      <div className="font-mono mb-0.5" style={{ color: '#475569' }}>
                        {h.trigger?.replace(/_/g, ' ')}
                      </div>
                      <p style={{ color: '#94a3b8' }}>{h.hint}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Nudge history */}
            {nudgeHistory.length > 0 && (
              <div className="rounded-2xl overflow-hidden"
                style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
                <div className="px-4 py-3 border-b" style={{ borderColor: '#1e1e2e' }}>
                  <span className="text-sm font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
                    Coaching Nudges
                  </span>
                </div>
                <div className="p-3 space-y-1.5 max-h-40 overflow-y-auto">
                  {nudgeHistory.map((n, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs"
                      style={{ color: '#94a3b8' }}>
                      <span style={{ color: '#f59e0b' }}>→</span> {n}
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}
      </div>

      {/* ── Bottom stress compact bar (always visible when active) ───────────── */}
      {stressMonitorActive && activePanel !== 'voice' && activePanel !== 'split' && (
        <div className="px-4 py-2 flex-shrink-0" style={{ borderTop: '1px solid #1e1e2e', background: '#111118' }}>
          <StressMonitor
            active={stressMonitorActive}
            onFrame={handleStressFrame}
            latestFrame={latestStressFrame}
            compact
          />
        </div>
      )}
    </div>
  );
}
