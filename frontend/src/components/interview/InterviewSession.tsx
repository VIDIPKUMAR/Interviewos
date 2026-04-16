/**
 * InterviewOS - InterviewSession Component
 * Orchestrates live interview: loads questions, manages Q&A flow,
 * records voice responses, submits evaluations.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { interviewApi, evaluationApi } from '../../lib/api';
import { ParsedResume, InterviewConfig, Question, Evaluation } from '../../types';
import VoiceRecorder from './VoiceRecorder';
import EvaluationCard from './EvaluationCard';

interface Props {
  parsedResume: ParsedResume;
  config: InterviewConfig;
  onSessionStarted: (sessionId: string) => void;
  onComplete: () => void;
}

type SessionState = 'loading' | 'intro' | 'question' | 'answering' | 'evaluating' | 'reviewed' | 'done' | 'error';

interface QAPair {
  question: Question;
  answer: string;
  evaluation: Evaluation | null;
}

const ARCHETYPE_META: Record<string, { emoji: string; color: string; intro: string }> = {
  challenger: { emoji: '⚡', color: '#6366f1', intro: "I'm going to push your answers. If you say something good, I'll immediately ask 'What else?' Let's go." },
  bar_raiser: { emoji: '🎯', color: '#f59e0b', intro: "I focus on principles and ownership. I want specifics — no vague answers. Tell me exactly what YOU did, not the team." },
  collaborator: { emoji: '🤝', color: '#10b981', intro: "Think of this as a pair-programming session. I'll give hints if you're stuck. Let's work through this together." },
  hustler: { emoji: '🚀', color: '#ec4899', intro: "Fast-paced. I care about shipping. What's the MVP? What trade-offs did you make? How did it impact the product?" },
  analyst: { emoji: '📐', color: '#f97316', intro: "Precision matters here. I'll ask you to prove complexity and justify design choices. Some questions are timed." },
};

export default function InterviewSession({ parsedResume, config, onSessionStarted, onComplete }: Props) {
  const [state, setState] = useState<SessionState>('loading');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [qaPairs, setQaPairs] = useState<QAPair[]>([]);
  const [currentEval, setCurrentEval] = useState<Evaluation | null>(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const [error, setError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const archetypeMeta = ARCHETYPE_META[config.archetype] || ARCHETYPE_META.challenger;

  // Timer for session duration
  useEffect(() => {
    if (state === 'question' || state === 'answering') {
      timerRef.current = setInterval(() => setElapsedSeconds(s => s + 1), 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [state]);

  // Start the session
  useEffect(() => {
    startSession();
  }, []);

  const startSession = async () => {
    try {
      setState('loading');
      const result = await interviewApi.start({
        parsed_resume: parsedResume,
        archetype: config.archetype,
        target_company: config.targetCompany,
        interview_type: config.interviewType,
        num_questions: config.numQuestions,
        target_role: config.targetRole,
      });

      setSessionId(result.session_id);
      setQuestions(result.questions || []);
      onSessionStarted(result.session_id);

      // Fetch all questions for display
      const allQ = result.questions || (result.first_question ? [result.first_question] : []);
      setQuestions(allQ);
      setCurrentQuestion(allQ[0] || null);
      setState('intro');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not start interview. Make sure the backend is running.');
      setState('error');
    }
  };

  const handleVoiceAnswer = useCallback(async (transcribedText: string) => {
    await submitAnswer(transcribedText);
  }, [currentQuestion, sessionId, config]);

  const handleTextSubmit = useCallback(async () => {
    if (textAnswer.trim().length < 10) return;
    await submitAnswer(textAnswer.trim());
  }, [textAnswer, currentQuestion, sessionId, config]);

  const submitAnswer = async (answerText: string) => {
    if (!currentQuestion || !sessionId) return;

    setState('evaluating');

    try {
      const result = await evaluationApi.evaluate({
        question: currentQuestion,
        answer: answerText,
        candidate_context: {
          seniority_level: parsedResume.seniority_level,
          target_company: config.targetCompany,
          target_role: config.targetRole,
          strengths: parsedResume.strengths,
        },
        archetype: config.archetype,
        session_id: sessionId,
      });

      setCurrentEval(result.evaluation);
      setQaPairs(prev => [...prev, {
        question: currentQuestion,
        answer: answerText,
        evaluation: result.evaluation,
      }]);
      setState('reviewed');
    } catch (err: any) {
      setError('Evaluation failed. Check backend connection.');
      setState('error');
    }
  };

  const handleNextQuestion = () => {
    const nextIdx = currentIdx + 1;

    if (nextIdx >= questions.length) {
      // Complete the session
      if (sessionId) {
        interviewApi.complete(sessionId).catch(() => {});
      }
      setState('done');
      setTimeout(onComplete, 1500);
      return;
    }

    setCurrentIdx(nextIdx);
    setCurrentQuestion(questions[nextIdx]);
    setCurrentEval(null);
    setTextAnswer('');
    setState('question');
  };

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const progress = questions.length > 0 ? Math.round((currentIdx / questions.length) * 100) : 0;

  const QUESTION_TYPE_COLORS: Record<string, string> = {
    technical_deep_dive: '#6366f1',
    architecture: '#f59e0b',
    behavioral: '#10b981',
    bug_scenario: '#ef4444',
    system_design: '#ec4899',
    coding: '#f97316',
  };

  // ── Error ──────────────────────────────────────────────────────────────────
  if (state === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <div className="text-5xl mb-4">⚠️</div>
          <h2 className="text-xl font-bold mb-3" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Session Error
          </h2>
          <p className="text-sm mb-6" style={{ color: 'var(--os-muted)' }}>{error}</p>
          <button onClick={startSession} className="px-6 py-3 rounded-xl text-white" style={{ background: 'var(--os-accent)' }}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ── Loading ────────────────────────────────────────────────────────────────
  if (state === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-2 border-t-indigo-500 border-indigo-500/20 animate-spin mx-auto mb-4" />
          <p style={{ color: 'var(--os-muted)', fontFamily: 'var(--font-mono)' }}>
            Generating personalized questions...
          </p>
        </div>
      </div>
    );
  }

  // ── Done ───────────────────────────────────────────────────────────────────
  if (state === 'done') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center">
          <div className="text-6xl mb-4">🎉</div>
          <h2 className="text-2xl font-bold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Interview Complete!
          </h2>
          <p style={{ color: 'var(--os-muted)' }}>Generating your scorecard...</p>
        </div>
      </div>
    );
  }

  // ── Intro ──────────────────────────────────────────────────────────────────
  if (state === 'intro') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-lg w-full text-center">
          <div className="text-6xl mb-4">{archetypeMeta.emoji}</div>
          <h2 className="text-2xl font-bold mb-2" style={{ fontFamily: 'var(--font-display)', color: archetypeMeta.color }}>
            Your Interviewer is Ready
          </h2>
          {config.targetCompany && (
            <p className="text-sm mb-3" style={{ color: 'var(--os-muted)' }}>
              Simulating: <strong style={{ color: 'var(--os-text)' }}>{config.targetCompany}</strong> interview
            </p>
          )}
          <div className="p-5 rounded-2xl mb-8 text-left"
            style={{ background: 'var(--os-surface)', border: `1px solid ${archetypeMeta.color}40` }}>
            <p className="text-sm italic" style={{ color: 'var(--os-text)', lineHeight: 1.7 }}>
              "{archetypeMeta.intro}"
            </p>
          </div>
          <div className="flex gap-4 text-sm mb-8" style={{ color: 'var(--os-muted)' }}>
            <div className="flex-1 p-3 rounded-xl" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
              <div className="font-bold mb-1" style={{ color: 'var(--os-text)' }}>{questions.length}</div>
              <div>Questions</div>
            </div>
            <div className="flex-1 p-3 rounded-xl" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
              <div className="font-bold mb-1" style={{ color: 'var(--os-text)' }}>{questions.length * 5}m</div>
              <div>Est. time</div>
            </div>
            <div className="flex-1 p-3 rounded-xl" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
              <div className="font-bold capitalize mb-1" style={{ color: archetypeMeta.color }}>{config.archetype}</div>
              <div>Style</div>
            </div>
          </div>
          <button onClick={() => setState('question')}
            className="w-full py-4 rounded-xl text-white font-bold text-lg transition-all hover:opacity-90"
            style={{ background: archetypeMeta.color, fontFamily: 'var(--font-display)' }}>
            Begin Interview →
          </button>
        </div>
      </div>
    );
  }

  // ── Main Interview UI ──────────────────────────────────────────────────────
  return (
    <div className="min-h-screen px-4 py-8 max-w-3xl mx-auto">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2 text-xs" style={{ color: 'var(--os-muted)', fontFamily: 'var(--font-mono)' }}>
          <span>Question {currentIdx + 1} / {questions.length}</span>
          <span>{formatTime(elapsedSeconds)}</span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--os-border)' }}>
          <div className="h-full rounded-full transition-all duration-500"
            style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${archetypeMeta.color}, var(--os-accent))` }} />
        </div>
      </div>

      {/* Interviewer banner */}
      <div className="flex items-center gap-3 p-3 rounded-xl mb-6"
        style={{ background: 'var(--os-surface)', border: `1px solid ${archetypeMeta.color}30` }}>
        <span className="text-2xl">{archetypeMeta.emoji}</span>
        <div>
          <span className="text-xs font-semibold capitalize" style={{ color: archetypeMeta.color, fontFamily: 'var(--font-mono)' }}>
            {config.archetype.replace('_', ' ')} interviewer
          </span>
          {config.targetCompany && (
            <span className="text-xs ml-2" style={{ color: 'var(--os-muted)' }}>@ {config.targetCompany}</span>
          )}
        </div>
      </div>

      {/* Question card */}
      {currentQuestion && (
        <div className="p-6 rounded-2xl mb-6 animate-slide-up"
          style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
          <div className="flex items-center gap-2 mb-4">
            <span className="px-2 py-0.5 rounded-md text-xs font-mono"
              style={{
                background: `${QUESTION_TYPE_COLORS[currentQuestion.type] || '#6366f1'}20`,
                color: QUESTION_TYPE_COLORS[currentQuestion.type] || '#6366f1',
              }}>
              {currentQuestion.type.replace(/_/g, ' ')}
            </span>
            <span className="px-2 py-0.5 rounded-md text-xs capitalize"
              style={{ background: 'var(--os-border)', color: 'var(--os-muted)' }}>
              {currentQuestion.difficulty}
            </span>
            <span className="text-xs ml-auto" style={{ color: 'var(--os-muted)' }}>
              ~{currentQuestion.time_allocation}m
            </span>
          </div>

          <p className="text-lg leading-relaxed mb-4"
            style={{ color: 'var(--os-text)', fontFamily: 'var(--font-body)', lineHeight: 1.7 }}>
            {currentQuestion.question}
          </p>

          {currentQuestion.context && (
            <p className="text-xs italic" style={{ color: 'var(--os-muted)' }}>
              {currentQuestion.context}
            </p>
          )}
        </div>
      )}

      {/* Answer section */}
      {(state === 'question' || state === 'answering') && (
        <div>
          {/* Mode toggle */}
          <div className="flex rounded-xl p-1 mb-4" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
            {(['voice', 'text'] as const).map(mode => (
              <button key={mode} onClick={() => setInputMode(mode)}
                className="flex-1 py-2 rounded-lg text-sm font-medium transition-all capitalize"
                style={{
                  background: inputMode === mode ? 'var(--os-accent)' : 'transparent',
                  color: inputMode === mode ? 'white' : 'var(--os-muted)',
                }}>
                {mode === 'voice' ? '🎤 Voice' : '⌨️ Type'}
              </button>
            ))}
          </div>

          {inputMode === 'voice' ? (
            <VoiceRecorder
              onTranscript={handleVoiceAnswer}
              onSkip={() => setInputMode('text')}
            />
          ) : (
            <div>
              <textarea
                value={textAnswer}
                onChange={e => { setTextAnswer(e.target.value); setState('answering'); }}
                placeholder="Type your answer here... Be specific and technical."
                rows={8}
                className="w-full p-4 rounded-2xl text-sm resize-none outline-none"
                style={{
                  background: 'var(--os-surface)',
                  border: '1px solid var(--os-border)',
                  color: 'var(--os-text)',
                  fontFamily: 'var(--font-body)',
                  lineHeight: 1.7,
                }}
              />
              <div className="flex items-center justify-between mt-3">
                <span className="text-xs" style={{ color: 'var(--os-muted)', fontFamily: 'var(--font-mono)' }}>
                  {textAnswer.split(/\s+/).filter(Boolean).length} words
                </span>
                <button
                  onClick={handleTextSubmit}
                  disabled={textAnswer.trim().length < 10}
                  className="px-6 py-2 rounded-xl text-white font-semibold text-sm transition-all hover:opacity-90 disabled:opacity-40"
                  style={{ background: 'var(--os-accent)' }}>
                  Submit Answer →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Evaluating spinner */}
      {state === 'evaluating' && (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="w-10 h-10 rounded-full border-2 border-t-indigo-500 border-indigo-500/20 animate-spin mx-auto mb-3" />
            <p style={{ color: 'var(--os-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.875rem' }}>
              Evaluating your answer...
            </p>
          </div>
        </div>
      )}

      {/* Evaluation result */}
      {state === 'reviewed' && currentEval && currentQuestion && (
        <div>
          <EvaluationCard
            evaluation={currentEval}
            question={currentQuestion}
          />
          <button
            onClick={handleNextQuestion}
            className="w-full mt-4 py-4 rounded-xl text-white font-bold text-lg transition-all hover:opacity-90"
            style={{ background: currentIdx + 1 >= questions.length ? '#10b981' : 'var(--os-accent)', fontFamily: 'var(--font-display)' }}>
            {currentIdx + 1 >= questions.length ? 'Finish & View Scorecard →' : `Next Question (${currentIdx + 2}/${questions.length}) →`}
          </button>
        </div>
      )}
    </div>
  );
}
