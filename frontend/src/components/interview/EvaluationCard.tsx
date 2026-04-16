/**
 * InterviewOS - EvaluationCard Component
 * Displays multi-dimensional AI evaluation of an interview answer.
 */

import { Evaluation } from '../../types';

interface EvaluationCardProps {
  evaluation: Evaluation;
  questionText: string;
  onNext: () => void;
  questionNumber: number;
  totalQuestions: number;
  isLast: boolean;
}

const DIMENSION_LABELS: Record<string, string> = {
  technical_correctness: 'Technical Accuracy',
  completeness: 'Completeness',
  communication_clarity: 'Clarity',
  depth_of_knowledge: 'Depth',
  practical_experience: 'Experience',
};

const SIGNAL_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  strong_hire: { label: 'STRONG HIRE', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  hire: { label: 'HIRE', color: '#22d3ee', bg: 'rgba(34,211,238,0.1)' },
  lean_hire: { label: 'LEAN HIRE', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  no_hire: { label: 'NO HIRE', color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  strong_no_hire: { label: 'STRONG NO HIRE', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
};

function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const radius = size / 2 - 5;
  const circumference = 2 * Math.PI * radius;
  const fill = (score / 10) * circumference;
  
  const color = score >= 8 ? '#10b981' : score >= 6 ? '#6366f1' : score >= 4 ? '#f59e0b' : '#ef4444';

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke="#1e1e2e" strokeWidth="4" />
      <circle
        cx={size/2} cy={size/2} r={radius}
        fill="none" stroke={color} strokeWidth="4"
        strokeDasharray={`${fill} ${circumference}`}
        strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 1s ease' }}
      />
      <text
        x={size/2} y={size/2}
        textAnchor="middle" dominantBaseline="central"
        style={{ transform: 'rotate(90deg)', transformOrigin: `${size/2}px ${size/2}px`, fill: color, fontSize: '14px', fontWeight: 'bold', fontFamily: 'var(--font-display)' }}
      >
        {score.toFixed(1)}
      </text>
    </svg>
  );
}

export default function EvaluationCard({
  evaluation, questionText, onNext, questionNumber, totalQuestions, isLast
}: EvaluationCardProps) {
  const signal = SIGNAL_CONFIG[evaluation.hiring_signal] || SIGNAL_CONFIG.lean_hire;
  const textQ = evaluation.text_quality;

  return (
    <div className="w-full max-w-2xl mx-auto animate-slide-up space-y-4">
      {/* Header: score + signal */}
      <div className="rounded-xl p-5" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
        <div className="flex items-start justify-between mb-3">
          <div>
            <div className="text-xs font-mono uppercase tracking-widest mb-1" style={{ color: '#64748b' }}>
              Q{questionNumber}/{totalQuestions} Evaluation
            </div>
            <p className="text-sm leading-relaxed max-w-sm" style={{ color: '#94a3b8' }}>
              {questionText.slice(0, 120)}{questionText.length > 120 ? '...' : ''}
            </p>
          </div>
          <ScoreRing score={evaluation.overall_score} size={72} />
        </div>

        {/* Hiring signal */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono px-3 py-1.5 rounded-full font-bold"
                style={{ color: signal.color, background: signal.bg, border: `1px solid ${signal.color}30` }}>
            {signal.label}
          </span>
          <p className="text-sm" style={{ color: '#94a3b8' }}>{evaluation.one_line_summary}</p>
        </div>
      </div>

      {/* Dimension scores */}
      <div className="rounded-xl p-5" style={{ background: '#111118', border: '1px solid #1e1e2e' }}>
        <h3 className="text-xs font-mono uppercase tracking-widest mb-4" style={{ color: '#64748b' }}>
          Dimension Breakdown
        </h3>
        <div className="space-y-3">
          {Object.entries(evaluation.dimension_scores).map(([key, dim]) => {
            const score = dim.score;
            const color = score >= 8 ? '#10b981' : score >= 6 ? '#6366f1' : score >= 4 ? '#f59e0b' : '#ef4444';
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium">{DIMENSION_LABELS[key] || key}</span>
                  <span className="text-xs font-mono font-bold" style={{ color }}>{score}/10</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
                  <div className="h-full rounded-full transition-all duration-1000"
                       style={{ width: `${score * 10}%`, background: color }} />
                </div>
                {dim.comment && (
                  <p className="text-xs mt-1" style={{ color: '#64748b' }}>{dim.comment}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Text quality metrics */}
      {textQ && (
        <div className="rounded-xl p-5" style={{ background: '#0d0d14', border: '1px solid #1e1e2e' }}>
          <h3 className="text-xs font-mono uppercase tracking-widest mb-4" style={{ color: '#64748b' }}>
            Communication Metrics
          </h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-xl font-bold" style={{ color: textQ.word_count > 80 ? '#10b981' : '#f59e0b' }}>
                {textQ.word_count}
              </div>
              <div className="text-xs" style={{ color: '#64748b' }}>Words</div>
            </div>
            <div>
              <div className="text-xl font-bold"
                   style={{ color: textQ.filler_rate < 3 ? '#10b981' : textQ.filler_rate < 8 ? '#f59e0b' : '#ef4444' }}>
                {textQ.filler_rate.toFixed(1)}%
              </div>
              <div className="text-xs" style={{ color: '#64748b' }}>Filler Rate</div>
            </div>
            <div>
              <div className="text-xl font-bold" style={{ color: textQ.has_structure ? '#10b981' : '#f59e0b' }}>
                {textQ.has_structure ? 'Yes' : 'No'}
              </div>
              <div className="text-xs" style={{ color: '#64748b' }}>Structured</div>
            </div>
          </div>
          {textQ.filler_words_found && textQ.filler_words_found.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {textQ.filler_words_found.map(f => (
                <span key={f.word} className="text-xs px-2 py-0.5 rounded font-mono"
                      style={{ background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
                  "{f.word}" ×{f.count}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Strengths + improvements */}
      <div className="grid grid-cols-2 gap-4">
        {evaluation.strengths?.filter(Boolean).length > 0 && (
          <div className="rounded-xl p-4" style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.2)' }}>
            <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#10b981' }}>Strengths</h3>
            <ul className="space-y-2">
              {evaluation.strengths.filter(Boolean).map((s, i) => (
                <li key={i} className="flex gap-2 text-xs leading-relaxed">
                  <span style={{ color: '#10b981' }}>✓</span>
                  <span style={{ color: '#94a3b8' }}>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {evaluation.improvements?.filter(Boolean).length > 0 && (
          <div className="rounded-xl p-4" style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}>
            <h3 className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: '#f59e0b' }}>Improve</h3>
            <ul className="space-y-2">
              {evaluation.improvements.filter(Boolean).map((s, i) => (
                <li key={i} className="flex gap-2 text-xs leading-relaxed">
                  <span style={{ color: '#f59e0b' }}>→</span>
                  <span style={{ color: '#94a3b8' }}>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Coaching tip */}
      {evaluation.coaching_tip && (
        <div className="p-4 rounded-xl" style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <span className="text-xs font-mono" style={{ color: '#6366f1' }}>💡 COACHING TIP  </span>
          <span className="text-sm" style={{ color: '#94a3b8' }}>{evaluation.coaching_tip}</span>
        </div>
      )}

      {/* Next button */}
      <button
        onClick={onNext}
        className="w-full py-4 rounded-xl font-bold text-base transition-all duration-200 hover:scale-[1.01]"
        style={{
          background: isLast ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #6366f1, #818cf8)',
          color: '#fff',
          fontFamily: 'var(--font-display)',
        }}
      >
        {isLast ? 'View Full Scorecard →' : `Next Question (${questionNumber + 1}/${totalQuestions}) →`}
      </button>
    </div>
  );
}
