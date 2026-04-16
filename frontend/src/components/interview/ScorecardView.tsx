/**
 * InterviewOS - ScorecardView Component
 * Full post-interview scorecard with hire recommendation, round scores, and next steps.
 */

import { Scorecard } from '../../types';

interface ScorecardViewProps {
  scorecard: Scorecard;
  sessionSummary: {
    total_questions: number;
    archetype: string;
    target_company?: string;
  };
  onRestart: () => void;
}

const RECOMMENDATION_CONFIG: Record<string, { color: string; bg: string; icon: string }> = {
  'Strong Hire': { color: '#10b981', bg: 'rgba(16,185,129,0.1)', icon: '🚀' },
  'Hire': { color: '#22d3ee', bg: 'rgba(34,211,238,0.1)', icon: '✅' },
  'Lean Hire': { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', icon: '📈' },
  'No Hire': { color: '#f97316', bg: 'rgba(249,115,22,0.1)', icon: '⚠️' },
  'Strong No Hire': { color: '#ef4444', bg: 'rgba(239,68,68,0.1)', icon: '❌' },
};

function RadarBar({ label, value }: { label: string; value: number }) {
  const color = value >= 8 ? '#10b981' : value >= 6 ? '#6366f1' : value >= 4 ? '#f59e0b' : '#ef4444';
  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className="text-xs">{label}</span>
        <span className="text-xs font-mono font-bold" style={{ color }}>{value}/10</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
        <div className="h-full rounded-full transition-all duration-1000"
             style={{ width: `${value * 10}%`, background: `linear-gradient(90deg, ${color}88, ${color})` }} />
      </div>
    </div>
  );
}

export default function ScorecardView({ scorecard, sessionSummary, onRestart }: ScorecardViewProps) {
  const rec = RECOMMENDATION_CONFIG[scorecard.final_recommendation] || RECOMMENDATION_CONFIG['Lean Hire'];
  const readiness = scorecard.readiness_percentage || 50;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-5 animate-slide-up">
      
      {/* Header card */}
      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid #1e1e2e' }}>
        <div className="p-6" style={{ background: '#111118' }}>
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-xs font-mono uppercase tracking-widest" style={{ color: '#64748b' }}>
                {scorecard.scorecard_title}
              </p>
              <h2 className="text-2xl font-bold mt-1" style={{ fontFamily: 'var(--font-display)' }}>
                {scorecard.candidate_name}
              </h2>
            </div>
            <div className="text-center">
              <div className="text-4xl font-extrabold" style={{ fontFamily: 'var(--font-display)', color: rec.color }}>
                {scorecard.overall_score?.toFixed(1)}
              </div>
              <div className="text-xs font-mono" style={{ color: '#64748b' }}>/ 10</div>
            </div>
          </div>

          {/* Final recommendation */}
          <div className="flex items-center gap-3 p-4 rounded-xl"
               style={{ background: rec.bg, border: `1px solid ${rec.color}30` }}>
            <span className="text-2xl">{rec.icon}</span>
            <div>
              <div className="font-bold" style={{ color: rec.color, fontFamily: 'var(--font-display)' }}>
                {scorecard.final_recommendation}
              </div>
              <div className="text-xs" style={{ color: '#94a3b8' }}>
                Confidence: {scorecard.confidence} · {sessionSummary.total_questions} questions · {sessionSummary.archetype}
                {sessionSummary.target_company ? ` · ${sessionSummary.target_company}` : ''}
              </div>
            </div>
          </div>
        </div>

        {/* Readiness meter */}
        <div className="px-6 py-4" style={{ background: '#0d0d14', borderTop: '1px solid #1e1e2e' }}>
          <div className="flex justify-between text-xs mb-2">
            <span className="font-mono" style={{ color: '#64748b' }}>INTERVIEW READINESS</span>
            <span className="font-mono font-bold" style={{ color: '#6366f1' }}>{readiness}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
            <div className="h-full rounded-full transition-all duration-1000"
                 style={{ width: `${readiness}%`, background: 'linear-gradient(90deg, #6366f1, #818cf8)' }} />
          </div>
          {scorecard.estimated_ready_date && (
            <p className="text-xs mt-2" style={{ color: '#64748b' }}>
              Estimated interview-ready: {scorecard.estimated_ready_date}
            </p>
          )}
        </div>
      </div>

      {/* Round scores */}
      {scorecard.round_scores && scorecard.round_scores.length > 0 && (
        <div className="rounded-xl p-5" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-4" style={{ color: '#64748b' }}>
            Round Scores
          </h3>
          <div className="space-y-3">
            {scorecard.round_scores.map((round, i) => {
              const score = round.score;
              const color = score >= 8 ? '#10b981' : score >= 6 ? '#6366f1' : score >= 4 ? '#f59e0b' : '#ef4444';
              return (
                <div key={i} className="flex items-center gap-4 p-3 rounded-lg"
                     style={{ background: '#0d0d14', border: '1px solid #1e1e2e' }}>
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm flex-shrink-0"
                       style={{ background: `${color}15`, color, fontFamily: 'var(--font-display)' }}>
                    {score}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold">{round.round}</div>
                    <div className="text-xs" style={{ color: '#64748b' }}>{round.summary}</div>
                  </div>
                  <span className="text-xs font-mono px-2 py-1 rounded"
                        style={{ color, background: `${color}15`, border: `1px solid ${color}30` }}>
                    {round.signal}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dimension averages */}
      {scorecard.dimension_averages && (
        <div className="rounded-xl p-5" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-4" style={{ color: '#64748b' }}>
            Skill Breakdown
          </h3>
          <div className="space-y-3">
            {Object.entries(scorecard.dimension_averages).map(([key, val]) => (
              <RadarBar
                key={key}
                label={key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
                value={val as number}
              />
            ))}
          </div>
        </div>
      )}

      {/* Strengths + Growth */}
      <div className="grid grid-cols-2 gap-4">
        {scorecard.key_strengths?.length > 0 && (
          <div className="rounded-xl p-4" style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}>
            <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#10b981' }}>Key Strengths</h3>
            <ul className="space-y-2">
              {scorecard.key_strengths.map((s, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <span style={{ color: '#10b981' }}>◈</span>
                  <span style={{ color: '#94a3b8' }}>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {scorecard.areas_for_growth?.length > 0 && (
          <div className="rounded-xl p-4" style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}>
            <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#f59e0b' }}>Growth Areas</h3>
            <ul className="space-y-2">
              {scorecard.areas_for_growth.map((s, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <span style={{ color: '#f59e0b' }}>→</span>
                  <span style={{ color: '#94a3b8' }}>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Interviewer notes */}
      {scorecard.interviewer_notes && (
        <div className="rounded-xl p-5" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#64748b' }}>
            Interviewer Notes
          </h3>
          <p className="text-sm leading-relaxed" style={{ color: '#94a3b8' }}>
            {scorecard.interviewer_notes}
          </p>
        </div>
      )}

      {/* Next steps */}
      {scorecard.next_steps && scorecard.next_steps.length > 0 && (
        <div className="rounded-xl p-5" style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#6366f1' }}>
            Your Study Plan
          </h3>
          <ol className="space-y-2">
            {scorecard.next_steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="w-5 h-5 rounded flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5"
                      style={{ background: 'rgba(99,102,241,0.2)', color: '#6366f1' }}>
                  {i + 1}
                </span>
                <span style={{ color: '#94a3b8' }}>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Restart */}
      <button
        onClick={onRestart}
        className="w-full py-4 rounded-xl font-bold text-base transition-all duration-200 hover:scale-[1.01]"
        style={{
          background: 'linear-gradient(135deg, #6366f1, #818cf8)',
          color: '#fff',
          fontFamily: 'var(--font-display)',
          boxShadow: '0 0 30px rgba(99,102,241,0.3)',
        }}
      >
        Start Another Interview →
      </button>
    </div>
  );
}
