/**
 * InterviewOS - ResultsDashboard Component
 * Displays comprehensive scorecard after interview session completes.
 */

import { useState, useEffect } from 'react';
import { evaluationApi } from '../../lib/api';
import { Scorecard } from '../../types';

interface Props {
  sessionId: string;
  onRestart: () => void;
}

const SIGNAL_STYLES: Record<string, { color: string; bg: string; label: string }> = {
  'Strong Hire': { color: '#10b981', bg: 'rgba(16,185,129,0.1)', label: 'Strong Hire ✦' },
  'Hire': { color: '#22d3ee', bg: 'rgba(34,211,238,0.1)', label: 'Hire ✓' },
  'Lean Hire': { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', label: 'Lean Hire ~' },
  'No Hire': { color: '#f97316', bg: 'rgba(249,115,22,0.1)', label: 'No Hire ✗' },
  'Strong No Hire': { color: '#ef4444', bg: 'rgba(239,68,68,0.1)', label: 'Strong No Hire ✗✗' },
};

function ScoreRing({ score, size = 80, color = '#6366f1' }: { score: number; size?: number; color?: string }) {
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 10) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="var(--os-border)" strokeWidth="6" />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="score-ring"
          style={{ transition: 'stroke-dashoffset 1.5s ease-in-out' }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-bold" style={{ fontSize: size * 0.22, color: 'var(--os-text)', fontFamily: 'var(--font-display)' }}>
          {score.toFixed(1)}
        </div>
        <div style={{ fontSize: size * 0.12, color: 'var(--os-muted)' }}>/10</div>
      </div>
    </div>
  );
}

function DimensionBar({ label, score, color = '#6366f1' }: { label: string; score: number; color?: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span style={{ color: 'var(--os-muted)' }}>{label}</span>
        <span style={{ color: 'var(--os-text)', fontFamily: 'var(--font-mono)' }}>{score.toFixed(1)}</span>
      </div>
      <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: 'var(--os-border)' }}>
        <div className="h-full rounded-full transition-all duration-1000"
          style={{ width: `${(score / 10) * 100}%`, background: color }} />
      </div>
    </div>
  );
}

export default function ResultsDashboard({ sessionId, onRestart }: Props) {
  const [loading, setLoading] = useState(true);
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadScorecard();
  }, [sessionId]);

  const loadScorecard = async () => {
    try {
      setLoading(true);
      const result = await evaluationApi.getScorecard(sessionId);
      setScorecard(result.scorecard);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not generate scorecard.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-2 border-t-indigo-500 border-indigo-500/20 animate-spin mx-auto mb-4" />
          <p style={{ color: 'var(--os-muted)', fontFamily: 'var(--font-mono)' }}>
            Generating your scorecard...
          </p>
        </div>
      </div>
    );
  }

  if (error || !scorecard) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <div className="text-4xl mb-4">📊</div>
          <h2 className="text-xl font-bold mb-3" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Scorecard Unavailable
          </h2>
          <p className="text-sm mb-6" style={{ color: 'var(--os-muted)' }}>
            {error || 'No answers were recorded.'}
          </p>
          <button onClick={onRestart} className="px-6 py-3 rounded-xl text-white" style={{ background: 'var(--os-accent)' }}>
            Start New Interview
          </button>
        </div>
      </div>
    );
  }

  const signalStyle = SIGNAL_STYLES[scorecard.final_recommendation] || SIGNAL_STYLES['Lean Hire'];
  const dimAvg = scorecard.dimension_averages;

  return (
    <div className="min-h-screen px-4 py-12 max-w-3xl mx-auto animate-slide-up">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="text-sm font-mono mb-2" style={{ color: 'var(--os-muted)' }}>
          {scorecard.scorecard_title}
        </div>
        <h1 className="text-3xl font-bold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
          Your Interview Results
        </h1>
        <p style={{ color: 'var(--os-muted)' }}>{scorecard.candidate_name}</p>
      </div>

      {/* Overall verdict */}
      <div className="p-8 rounded-2xl mb-6 text-center"
        style={{ background: signalStyle.bg, border: `2px solid ${signalStyle.color}40` }}>
        <div className="flex items-center justify-center gap-8 mb-4">
          <ScoreRing score={scorecard.overall_score} size={100} color={signalStyle.color} />
          <div className="text-left">
            <div className="text-xs mb-1" style={{ color: 'var(--os-muted)', fontFamily: 'var(--font-mono)' }}>
              FINAL RECOMMENDATION
            </div>
            <div className="text-3xl font-bold" style={{ fontFamily: 'var(--font-display)', color: signalStyle.color }}>
              {signalStyle.label}
            </div>
            <div className="text-xs mt-2 capitalize" style={{ color: 'var(--os-muted)' }}>
              Confidence: {scorecard.confidence}
            </div>
          </div>
        </div>

        {scorecard.readiness_percentage != null && (
          <div className="mt-4">
            <div className="text-xs mb-2" style={{ color: 'var(--os-muted)' }}>
              Readiness Score: {scorecard.readiness_percentage}%
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden mx-auto max-w-xs" style={{ background: 'rgba(0,0,0,0.3)' }}>
              <div className="h-full rounded-full"
                style={{ width: `${scorecard.readiness_percentage}%`, background: signalStyle.color }} />
            </div>
          </div>
        )}
      </div>

      {/* Round scores */}
      {scorecard.round_scores && scorecard.round_scores.length > 0 && (
        <div className="p-6 rounded-2xl mb-6" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
          <h3 className="font-bold mb-4" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Round Breakdown
          </h3>
          <div className="space-y-3">
            {scorecard.round_scores.map((r, i) => {
              const rStyle = Object.values(SIGNAL_STYLES).find(s => s.label.startsWith(r.signal)) || SIGNAL_STYLES['Lean Hire'];
              return (
                <div key={i} className="flex items-center gap-4 p-3 rounded-xl"
                  style={{ background: 'var(--os-bg)' }}>
                  <div className="text-2xl font-bold w-10 text-center"
                    style={{ fontFamily: 'var(--font-display)', color: rStyle.color }}>
                    {r.score.toFixed(0)}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold" style={{ color: 'var(--os-text)' }}>{r.round}</div>
                    <div className="text-xs" style={{ color: 'var(--os-muted)' }}>{r.summary}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-xs" style={{ background: rStyle.bg, color: rStyle.color }}>
                    {r.signal}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dimension averages */}
      {dimAvg && (
        <div className="p-6 rounded-2xl mb-6" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
          <h3 className="font-bold mb-4" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Skill Dimensions
          </h3>
          <div className="space-y-4">
            {[
              { key: 'technical_skills', label: 'Technical Skills', color: '#6366f1' },
              { key: 'communication', label: 'Communication', color: '#10b981' },
              { key: 'problem_solving', label: 'Problem Solving', color: '#f59e0b' },
              { key: 'culture_fit', label: 'Culture Fit', color: '#ec4899' },
              { key: 'leadership_potential', label: 'Leadership Potential', color: '#f97316' },
            ].map(d => (
              <DimensionBar key={d.key}
                label={d.label}
                score={(dimAvg as any)[d.key] || 5}
                color={d.color} />
            ))}
          </div>
        </div>
      )}

      {/* Strengths & Growth */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {scorecard.key_strengths?.length > 0 && (
          <div className="p-5 rounded-2xl" style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.2)' }}>
            <h4 className="font-bold mb-3 text-sm" style={{ color: '#10b981', fontFamily: 'var(--font-display)' }}>
              ✦ Key Strengths
            </h4>
            <ul className="space-y-2">
              {scorecard.key_strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm" style={{ color: 'var(--os-text)' }}>
                  <span style={{ color: '#10b981' }}>→</span> {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        {scorecard.areas_for_growth?.length > 0 && (
          <div className="p-5 rounded-2xl" style={{ background: 'rgba(245,158,11,0.05)', border: '1px solid rgba(245,158,11,0.2)' }}>
            <h4 className="font-bold mb-3 text-sm" style={{ color: '#f59e0b', fontFamily: 'var(--font-display)' }}>
              ↑ Areas for Growth
            </h4>
            <ul className="space-y-2">
              {scorecard.areas_for_growth.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm" style={{ color: 'var(--os-text)' }}>
                  <span style={{ color: '#f59e0b' }}>→</span> {s}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Interviewer notes */}
      {scorecard.interviewer_notes && (
        <div className="p-6 rounded-2xl mb-6" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
          <h3 className="font-bold mb-3 text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-muted)' }}>
            INTERVIEWER NOTES
          </h3>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--os-text)', lineHeight: 1.8 }}>
            {scorecard.interviewer_notes}
          </p>
        </div>
      )}

      {/* Next steps */}
      {scorecard.next_steps?.length > 0 && (
        <div className="p-6 rounded-2xl mb-8" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
          <h3 className="font-bold mb-3 text-sm" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Recommended Next Steps
          </h3>
          <div className="space-y-2">
            {scorecard.next_steps.map((s, i) => (
              <div key={i} className="flex items-start gap-2 text-sm p-3 rounded-lg"
                style={{ background: 'var(--os-bg)', color: 'var(--os-text)' }}>
                <span style={{ color: 'var(--os-accent)' }}>{i + 1}.</span> {s}
              </div>
            ))}
          </div>
          {scorecard.estimated_ready_date && (
            <p className="text-xs mt-3" style={{ color: 'var(--os-muted)' }}>
              Estimated readiness: <strong style={{ color: 'var(--os-text)' }}>{scorecard.estimated_ready_date}</strong>
            </p>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-4">
        <button onClick={onRestart}
          className="flex-1 py-4 rounded-xl font-bold text-lg border transition-all hover:bg-white/5"
          style={{ borderColor: 'var(--os-border)', color: 'var(--os-muted)', fontFamily: 'var(--font-display)' }}>
          ↺ New Interview
        </button>
        <button onClick={() => window.print()}
          className="flex-1 py-4 rounded-xl text-white font-bold text-lg transition-all hover:opacity-90"
          style={{ background: 'var(--os-accent)', fontFamily: 'var(--font-display)' }}>
          Save Scorecard
        </button>
      </div>
    </div>
  );
}
