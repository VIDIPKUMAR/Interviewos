/**
 * InterviewOS — /app  (Interview Flow)
 *
 * Steps: upload → resume_review → configure → interview → evaluating
 *        → showing_eval → scorecard/loading_scorecard
 *
 * The "interview" step adapts based on question type:
 *   - system_design / architecture → split layout: question + whiteboard + submit
 *   - coding                       → question + whiteboard (code sketch) + submit
 *   - behavioral / technical       → question + voice recorder + skip/submit
 *
 * Submit button rules:
 *   - Voice questions:     enabled once recording exists OR text typed
 *   - Whiteboard questions: enabled once ≥1 stroke drawn OR text typed
 *   - Always shows "Submit Answer →" (last question: "Submit Final Answer →")
 *
 * Session persistence (auto-save every 5s) wired via useAutoSave + sessionManager.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  Play,
  CheckCircle,
  ArrowRight,
  Maximize2,
  Minimize2,
} from "lucide-react";
import Whiteboard from "../components/whiteboard/Whiteboard";
import type { WhiteboardStats, StrokeEvent } from "../types/phase2";

// ── Phase 1 components ───────────────────────────────────────────────────────
import ResumeUploader from "../components/resume/ResumeUploader";
import ResumeCard from "../components/resume/ResumeCard";
import InterviewConfigurator from "../components/interview/InterviewConfigurator";
import VoiceRecorder from "../components/interview/VoiceRecorder";
import EvaluationCard from "../components/interview/EvaluationCard";
import ScorecardView from "../components/interview/ScorecardView";
import ProgressBar from "../components/interview/ProgressBar";

// ── API ───────────────────────────────────────────────────────────────────────
import { interviewApi, evaluationApi } from "../lib/api";
import {
  ParsedResume,
  InterviewConfig,
  Question,
  Evaluation,
  Scorecard,
  InterviewSession,
} from "../types";

// ── Session persistence ───────────────────────────────────────────────────────
import { useAutoSave } from "../hooks/useAutoSave";
import {
  createSession,
  loadActiveSession,
  saveSession,
  pauseSession,
  completeSession,
  resumeSession,
  PersistedSession,
  QAPair as PersistedQAPair,
  formatRelativeTime,
  progressPercent,
} from "../utils/sessionManager";

// ─── Types ────────────────────────────────────────────────────────────────────

type Step =
  | "upload"
  | "resume_review"
  | "configure"
  | "interview"
  | "evaluating"
  | "showing_eval"
  | "scorecard"
  | "loading_scorecard";

interface QAPair {
  question: Question;
  answer: string;
  evaluation: Evaluation;
}

// Question types that use the whiteboard
const WHITEBOARD_TYPES = new Set(["system_design", "architecture", "coding"]);

const PROGRESS_STEPS = [
  { label: "Resume", key: "upload" },
  { label: "Configure", key: "configure" },
  { label: "Interview", key: "interview" },
  { label: "Results", key: "results" },
];

function stepToProgressIndex(step: Step): number {
  if (step === "upload" || step === "resume_review") return 0;
  if (step === "configure") return 1;
  if (step === "scorecard" || step === "loading_scorecard") return 3;
  return 2;
}

// ─── InterviewCanvas removed — Whiteboard component used directly ────────────
// See import at top of file and whiteboard layout in the interview step below.

// ─── Continue banner ──────────────────────────────────────────────────────────
function ContinueBanner({
  session,
  onContinue,
  onDismiss,
}: {
  session: PersistedSession;
  onContinue: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className="w-full max-w-xl mb-8 rounded-2xl p-5 animate-fade-in"
      style={{
        background:
          "linear-gradient(135deg,rgba(99,102,241,.1),rgba(16,185,129,.06))",
        border: "1px solid rgba(99,102,241,.25)",
      }}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span
              className="text-xs font-mono uppercase tracking-widest"
              style={{ color: "#10b981" }}
            >
              Saved interview found
            </span>
          </div>
          <p
            className="font-bold"
            style={{
              fontFamily: "var(--font-display)",
              color: "var(--os-text)",
            }}
          >
            {session.target_company
              ? `${session.target_company} — ${
                  session.target_role || "Engineer"
                }`
              : "Your Interview Session"}
          </p>
          <p className="text-xs mt-0.5" style={{ color: "#64748b" }}>
            {session.qa_pairs.length}/{session.total_questions} questions done ·{" "}
            {session.archetype.replace("_", " ")} · Last saved{" "}
            {formatRelativeTime(session.last_activity)}
          </p>
        </div>
        <button
          onClick={onDismiss}
          className="text-xs"
          style={{ color: "#334155" }}
        >
          ✕
        </button>
      </div>
      <div
        className="h-1.5 rounded-full overflow-hidden mb-4"
        style={{ background: "#1e1e2e" }}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${progressPercent(
              session.qa_pairs.length,
              session.total_questions
            )}%`,
            background: "linear-gradient(90deg,#6366f1,#818cf8)",
          }}
        />
      </div>
      <button
        onClick={onContinue}
        className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90 hover:scale-[1.02]"
        style={{
          background: "linear-gradient(135deg,#6366f1,#818cf8)",
          boxShadow: "0 0 16px rgba(99,102,241,.25)",
        }}
      >
        <Play size={13} />
        Continue Interview
      </button>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AppPage() {
  const router = useRouter();

  // ── Interview flow ────────────────────────────────────────────────────────
  const [step, setStep] = useState<Step>("upload");
  const [parsedResume, setParsedResume] = useState<ParsedResume | null>(null);
  const [backendSession, setBackendSession] = useState<InterviewSession | null>(
    null
  );
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [qaPairs, setQaPairs] = useState<QAPair[]>([]);
  const [currentEvaluation, setCurrentEvaluation] = useState<Evaluation | null>(
    null
  );
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [config, setConfig] = useState<InterviewConfig | null>(null);

  // ── Answer state ──────────────────────────────────────────────────────────
  const [voiceAnswer, setVoiceAnswer] = useState<string>("");
  const [textAnswer, setTextAnswer] = useState<string>("");
  const [hasDrawn, setHasDrawn] = useState(false);
  const [showWhiteboard, setShowWhiteboard] = useState(false); // manual override
  const [isWbFullscreen, setIsWbFullscreen] = useState(false);
  const strokeCountRef = useRef(0);
  // wbStats tracks stroke/erase counts — fed by Whiteboard's onStroke/onErase callbacks
  const [wbStats, setWbStats] = useState<WhiteboardStats>({
    stroke_count: 0,
    erase_count: 0,
    pause_count: 0,
    total_pause_seconds: 0,
    hint_count: 0,
  });

  // ── Persistence ───────────────────────────────────────────────────────────
  const [persistedSession, setPersistedSession] =
    useState<PersistedSession | null>(null);
  const [savedSession, setSavedSession] = useState<PersistedSession | null>(
    null
  );
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [showContinueBanner, setShowContinueBanner] = useState(false);

  // ── On mount: check for resumable session ─────────────────────────────────
  useEffect(() => {
    const active = loadActiveSession();
    if (active && active.qa_pairs.length > 0) {
      setSavedSession(active);
      setShowContinueBanner(true);
    }
  }, []);

  // ── Sync persistedSession ─────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !parsedResume || !config) return;
    setPersistedSession((prev) => {
      const base = prev ?? {
        id: sessionId,
        session_id: sessionId,
        status: "active" as const,
        created_at: new Date().toISOString(),
        last_activity: new Date().toISOString(),
        parsed_resume: parsedResume,
        config,
        questions: (backendSession as any)?.questions ?? [],
        current_question_index: 0,
        qa_pairs: [],
        total_questions: totalQuestions,
        target_company: config.targetCompany,
        target_role: config.targetRole,
        interview_type: config.interviewType,
        archetype: config.archetype,
      };
      const liveQuestions = (backendSession as any)?.questions;
      return {
        ...base,
        questions: liveQuestions ?? base.questions,
        current_question_index: questionNumber - 1,
        qa_pairs: qaPairs.map((p) => ({
          ...p,
          answered_at: new Date().toISOString(),
        })) as PersistedQAPair[],
        total_questions: totalQuestions,
        scorecard: scorecard ?? undefined,
        status: step === "scorecard" ? "completed" : "active",
      };
    });
  }, [
    sessionId,
    parsedResume,
    config,
    qaPairs,
    questionNumber,
    totalQuestions,
    scorecard,
    step,
    backendSession,
  ]);

  // ── Auto-save ─────────────────────────────────────────────────────────────
  const { saveStatus, saveNow } = useAutoSave({
    session: persistedSession,
    interviewInProgress:
      step === "interview" || step === "showing_eval" || step === "evaluating",
    intervalMs: 5000,
    onSave: () => setLastSavedAt(new Date()),
  });

  // ─── Derived: is the submit button enabled? ───────────────────────────────
  // Check type, category (fallback for AI-generated questions), and manual override
  const isWhiteboardQuestion = currentQuestion
    ? WHITEBOARD_TYPES.has(currentQuestion.type) ||
      currentQuestion.category === "system_design" ||
      currentQuestion.category === "coding" ||
      showWhiteboard
    : showWhiteboard;

  const canSubmit = isWhiteboardQuestion
    ? hasDrawn || textAnswer.trim().length > 10
    : voiceAnswer.trim().length > 0 || textAnswer.trim().length > 10;

  // ─── Keyboard: F toggles whiteboard fullscreen, Esc exits ─────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Never intercept while typing in an input/textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (!isWhiteboardQuestion) return;
      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsWbFullscreen((p) => !p);
      }
      if (e.key === "Escape" && isWbFullscreen) {
        setIsWbFullscreen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isWhiteboardQuestion, isWbFullscreen]);

  // ─── Reset per-question answer state when question changes ────────────────
  useEffect(() => {
    setVoiceAnswer("");
    setTextAnswer("");
    setHasDrawn(false);
    setShowWhiteboard(false); // reset manual override per question
    setIsWbFullscreen(false); // always start each question in normal view
    strokeCountRef.current = 0;
    setWbStats({
      stroke_count: 0,
      erase_count: 0,
      pause_count: 0,
      total_pause_seconds: 0,
      hint_count: 0,
    });
  }, [currentQuestion?.id]);

  // ─── The answer text we'll submit ────────────────────────────────────────
  const getAnswerText = () => {
    if (voiceAnswer.trim()) return voiceAnswer;
    if (textAnswer.trim()) return textAnswer;
    if (isWhiteboardQuestion && hasDrawn) {
      return `[Whiteboard answer — ${strokeCountRef.current} strokes drawn] ${textAnswer}`.trim();
    }
    return "";
  };

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleResumeParsed = (data: ParsedResume) => {
    setParsedResume(data);
    setStep("resume_review");
  };

  const handleStartConfig = () => setStep("configure");

  const handleStartInterview = async (cfg: InterviewConfig) => {
    if (!parsedResume) return;
    setConfig(cfg);
    setIsLoading(true);
    setError(null);
    try {
      const result = await interviewApi.start({
        parsed_resume: parsedResume,
        archetype: cfg.archetype,
        target_company: cfg.targetCompany,
        target_role: cfg.targetRole,
        interview_type: cfg.interviewType,
        num_questions: cfg.numQuestions,
      });
      setBackendSession(result);
      setSessionId(result.session_id);
      setCurrentQuestion(result.first_question);
      setTotalQuestions(result.total_questions);
      setQuestionNumber(1);
      setQaPairs([]);
      setStep("interview");
      createSession({
        session_id: result.session_id,
        parsed_resume: parsedResume,
        config: cfg,
        questions: (result as any).questions ?? [],
      });
    } catch (err: any) {
      setError(
        err.response?.data?.error ||
          "Failed to start. Is the backend running on port 5000?"
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleContinueSaved = useCallback(() => {
    if (!savedSession) return;
    const restored = resumeSession(savedSession.id);
    if (!restored) return;
    setParsedResume(restored.parsed_resume);
    setConfig(restored.config);
    setSessionId(restored.session_id);
    setQaPairs(restored.qa_pairs as any);
    setTotalQuestions(restored.total_questions);
    const nextIdx = restored.current_question_index;
    setQuestionNumber(nextIdx + 1);
    // Restore the current question from the saved questions array
    const nextQuestion = restored.questions?.[nextIdx] ?? null;
    setCurrentQuestion(nextQuestion);
    setPersistedSession(restored);
    setShowContinueBanner(false);
    setStep("interview");
  }, [savedSession]);

  /** Called by Submit button */
  const handleSubmitAnswer = async () => {
    const answer = getAnswerText();
    if (!answer || !currentQuestion || !sessionId) return;
    await handleAnswerSubmitted(answer);
  };

  const handleAnswerSubmitted = async (answerText: string) => {
    if (!currentQuestion || !sessionId) return;
    setStep("evaluating");
    try {
      const result = await evaluationApi.evaluate({
        question: currentQuestion,
        answer: answerText,
        candidate_context: {
          seniority_level: parsedResume?.seniority_level,
          target_company: config?.targetCompany,
          strengths: parsedResume?.strengths,
        },
        archetype: config?.archetype || "challenger",
        session_id: sessionId,
      });
      const newPairs = [
        ...qaPairs,
        {
          question: currentQuestion,
          answer: answerText,
          evaluation: result.evaluation,
        },
      ];
      setQaPairs(newPairs);
      setCurrentEvaluation(result.evaluation);
      setStep("showing_eval");
      setTimeout(saveNow, 100);
    } catch (err: any) {
      setError(err.response?.data?.error || "Evaluation failed.");
      setStep("interview");
    }
  };

  const handleNextQuestion = async () => {
    if (!sessionId) return;
    try {
      const result = await interviewApi.nextQuestion(sessionId);
      if (result.complete) {
        await handleGetScorecard();
        return;
      }
      setCurrentQuestion(result.question);
      setQuestionNumber(result.question_number);
      setCurrentEvaluation(null);
      setStep("interview");
    } catch {
      setError("Failed to load next question.");
    }
  };

  const handleGetScorecard = async () => {
    if (!sessionId) return;
    setStep("loading_scorecard");
    try {
      await interviewApi.complete(sessionId);
      const result = await evaluationApi.getScorecard(sessionId);
      setScorecard(result.scorecard);
      setStep("scorecard");
      completeSession(sessionId, result.scorecard);
    } catch {
      const avg =
        qaPairs.reduce((s, p) => s + (p.evaluation.overall_score || 5), 0) /
        Math.max(qaPairs.length, 1);
      const fb: Scorecard = {
        scorecard_title: `${config?.targetCompany || "Interview"} Results`,
        candidate_name: parsedResume?.candidate_name || "Candidate",
        overall_score: parseFloat(avg.toFixed(1)),
        final_recommendation:
          avg >= 7.5 ? "Hire" : avg >= 6 ? "Lean Hire" : "No Hire",
        confidence: "medium",
        round_scores: qaPairs.slice(0, 4).map((p, i) => ({
          round: `Q${i + 1}`,
          type: p.question.type,
          score: p.evaluation.overall_score,
          signal: p.evaluation.hiring_signal,
          summary: p.evaluation.one_line_summary,
        })),
        dimension_averages: {
          technical_skills: avg,
          communication: avg * 0.95,
          problem_solving: avg,
          culture_fit: avg * 0.9,
          leadership_potential: avg * 0.85,
        },
        key_strengths: qaPairs
          .flatMap((p) => p.evaluation.strengths || [])
          .filter(Boolean)
          .slice(0, 3),
        areas_for_growth: qaPairs
          .flatMap((p) => p.evaluation.improvements || [])
          .filter(Boolean)
          .slice(0, 3),
        interviewer_notes: `Completed ${qaPairs.length}-question session.`,
        next_steps: [
          "Practice system design",
          "Use STAR format for behaviorals",
          "Review CS fundamentals",
        ],
        readiness_percentage: Math.round(avg * 10),
        estimated_ready_date: avg >= 7 ? "1-2 weeks" : "3-4 weeks",
      };
      setScorecard(fb);
      setStep("scorecard");
      if (sessionId) completeSession(sessionId, fb);
    }
  };

  const handleSaveAndExit = useCallback(async () => {
    if (sessionId && persistedSession) {
      saveSession({ ...persistedSession, status: "paused" });
      pauseSession(sessionId);
    }
    router.push("/interviews");
  }, [sessionId, persistedSession, router]);

  const handleRestart = () => {
    setParsedResume(null);
    setBackendSession(null);
    setSessionId(null);
    setCurrentQuestion(null);
    setQaPairs([]);
    setCurrentEvaluation(null);
    setScorecard(null);
    setConfig(null);
    setError(null);
    setPersistedSession(null);
    setLastSavedAt(null);
    setVoiceAnswer("");
    setTextAnswer("");
    setHasDrawn(false);
    strokeCountRef.current = 0;
    setWbStats({
      stroke_count: 0,
      erase_count: 0,
      pause_count: 0,
      total_pause_seconds: 0,
      hint_count: 0,
    });
    setStep("upload");
  };

  const inInterview =
    step === "interview" || step === "showing_eval" || step === "evaluating";
  const isLastQuestion = questionNumber === totalQuestions;

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen grid-bg" style={{ background: "#0a0a0f" }}>
      <ProgressBar
        steps={PROGRESS_STEPS}
        currentIndex={stepToProgressIndex(step)}
        questionProgress={
          inInterview && totalQuestions > 0
            ? { current: questionNumber, total: totalQuestions }
            : null
        }
        saveStatus={saveStatus}
        lastSaved={lastSavedAt}
        showExitButton={inInterview}
        onExitAndSave={handleSaveAndExit}
      />

      <main className="px-4 py-10 flex flex-col items-center">
        {error && (
          <div
            className="w-full max-w-2xl mb-6 p-4 rounded-xl flex items-center gap-3"
            style={{
              background: "rgba(239,68,68,.1)",
              border: "1px solid rgba(239,68,68,.2)",
            }}
          >
            <span>⚠️</span>
            <span className="text-sm flex-1" style={{ color: "#f87171" }}>
              {error}
            </span>
            <button
              onClick={() => setError(null)}
              className="text-xs"
              style={{ color: "#64748b" }}
            >
              ✕
            </button>
          </div>
        )}

        {/* ── Upload ──────────────────────────────────────────────────────── */}
        {step === "upload" && (
          <div className="w-full max-w-xl animate-fade-in">
            {showContinueBanner && savedSession && (
              <ContinueBanner
                session={savedSession}
                onContinue={handleContinueSaved}
                onDismiss={() => setShowContinueBanner(false)}
              />
            )}
            <div className="text-center mb-10">
              <h1
                className="text-4xl font-extrabold mb-2"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Upload Your Resume
              </h1>
              <p style={{ color: "#64748b" }}>
                We'll generate questions tailored to YOUR exact experience.
              </p>
            </div>
            <ResumeUploader onParsed={handleResumeParsed} />
          </div>
        )}

        {/* ── Resume review ────────────────────────────────────────────────── */}
        {step === "resume_review" && parsedResume && (
          <ResumeCard resume={parsedResume} onContinue={handleStartConfig} />
        )}

        {/* ── Configure ────────────────────────────────────────────────────── */}
        {step === "configure" &&
          parsedResume &&
          (isLoading ? (
            <div className="flex flex-col items-center gap-4 py-20">
              <div className="w-12 h-12 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
              <p className="font-mono text-sm" style={{ color: "#6366f1" }}>
                Generating personalized questions…
              </p>
              <p className="text-xs" style={{ color: "#475569" }}>
                This may take 10–20 seconds with AI
              </p>
            </div>
          ) : (
            <InterviewConfigurator
              onStart={handleStartInterview}
              candidateName={parsedResume.candidate_name}
              seniority={parsedResume.seniority_level}
            />
          ))}

        {/* ── Interview ────────────────────────────────────────────────────── */}
        {step === "interview" && currentQuestion && (
          <div
            className="w-full animate-fade-in"
            style={{ maxWidth: isWhiteboardQuestion ? 900 : 672 }}
          >
            {/* Question card */}
            <div
              className="rounded-xl overflow-hidden mb-4"
              style={{ border: "1px solid #1e1e2e" }}
            >
              <div
                className="flex items-center justify-between px-5 py-3"
                style={{
                  background: "#111118",
                  borderBottom: "1px solid #1e1e2e",
                }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="text-xs font-mono px-2 py-1 rounded"
                    style={{
                      color: "#818cf8",
                      background: "rgba(99,102,241,.1)",
                    }}
                  >
                    {currentQuestion.type?.replace(/_/g, " ").toUpperCase()}
                  </span>
                  {/* category badge — helps users understand whiteboard trigger */}
                  {currentQuestion.category &&
                    currentQuestion.category !== currentQuestion.type && (
                      <span
                        className="text-xs font-mono px-2 py-1 rounded"
                        style={{
                          color: "#64748b",
                          background: "rgba(255,255,255,.04)",
                        }}
                      >
                        {currentQuestion.category.replace(/_/g, " ")}
                      </span>
                    )}
                  <span
                    className="text-xs font-mono px-2 py-1 rounded"
                    style={{
                      color:
                        currentQuestion.difficulty === "hard"
                          ? "#ef4444"
                          : currentQuestion.difficulty === "medium"
                          ? "#f59e0b"
                          : "#10b981",
                    }}
                  >
                    {currentQuestion.difficulty?.toUpperCase()}
                  </span>
                  {isWhiteboardQuestion ? (
                    <span
                      className="text-xs font-mono px-2 py-0.5 rounded"
                      style={{
                        color: "#818cf8",
                        background: "rgba(99,102,241,.08)",
                        border: "1px solid rgba(99,102,241,.2)",
                      }}
                    >
                      ◫ Draw your answer
                    </span>
                  ) : (
                    <button
                      onClick={() => setShowWhiteboard(true)}
                      className="text-xs font-mono px-2 py-0.5 rounded transition-all hover:opacity-90"
                      style={{
                        color: "#64748b",
                        background: "rgba(255,255,255,.04)",
                        border: "1px solid #1e1e2e",
                      }}
                      title="Open whiteboard for this question"
                    >
                      ◫ Add Whiteboard
                    </button>
                  )}
                </div>
                <span
                  className="text-xs font-mono"
                  style={{ color: "#64748b" }}
                >
                  ~{currentQuestion.time_allocation} min
                </span>
              </div>
              <div className="p-6" style={{ background: "#0d0d14" }}>
                <p
                  className="text-base leading-relaxed"
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "1.05rem",
                  }}
                >
                  {currentQuestion.question}
                </p>
                {currentQuestion.context && (
                  <p
                    className="text-xs mt-2 italic"
                    style={{ color: "#475569" }}
                  >
                    {currentQuestion.context}
                  </p>
                )}
              </div>
              {backendSession?.archetype && currentQuestion.follow_ups?.[0] && (
                <div
                  className="px-5 py-3 flex items-center gap-2"
                  style={{
                    background: "#111118",
                    borderTop: "1px solid #1e1e2e",
                  }}
                >
                  <span
                    className="text-xs font-mono"
                    style={{ color: "#64748b" }}
                  >
                    {backendSession.archetype.name}:
                  </span>
                  <span className="text-xs" style={{ color: "#475569" }}>
                    {currentQuestion.follow_ups[0]}
                  </span>
                </div>
              )}
            </div>

            {/* Answer area — layout depends on question type */}
            {isWhiteboardQuestion ? (
              /* ── Whiteboard layout ─────────────────────────────────────── */
              <>
                {/* ── FULLSCREEN PORTAL ───────────────────────────────────
                     Rendered via createPortal so it escapes any overflow:hidden
                     ancestor and covers the full viewport.
                     The <Whiteboard> inside is a fresh mount — drawings made in
                     normal mode are NOT carried over (same behaviour as
                     interview-p2 practice mode fullscreen). ──────────────── */}
                {isWbFullscreen &&
                  typeof window !== "undefined" &&
                  (() => {
                    const { createPortal } = require("react-dom");
                    return createPortal(
                      <div
                        className="fixed inset-0 z-50 flex flex-col"
                        style={{
                          background: "#0a0a0f",
                          animation: "fadeIn 0.15s ease-out",
                        }}
                      >
                        {/* Minimised question bar */}
                        <div
                          className="flex items-center gap-3 px-4 py-2.5 flex-shrink-0"
                          style={{
                            background: "#111118",
                            borderBottom: "1px solid #1e1e2e",
                            minHeight: 44,
                          }}
                        >
                          <span
                            className="text-[10px] font-mono uppercase tracking-widest flex-shrink-0"
                            style={{ color: "#334155" }}
                          >
                            Q
                          </span>
                          <p
                            className="text-sm flex-1 truncate"
                            style={{
                              color: "#94a3b8",
                              fontFamily: "var(--font-display)",
                            }}
                          >
                            {currentQuestion?.question ?? "Draw your answer"}
                          </p>
                          <button
                            onClick={() => setIsWbFullscreen(false)}
                            title="Exit fullscreen (Esc)"
                            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs hover:bg-white/5 flex-shrink-0 transition-all"
                            style={{
                              border: "1px solid #1e1e2e",
                              color: "#64748b",
                            }}
                          >
                            <Minimize2 size={12} />
                            <span>Exit</span>
                            <span
                              className="text-[9px] font-mono ml-0.5"
                              style={{ color: "#334155" }}
                            >
                              Esc
                            </span>
                          </button>
                        </div>

                        {/* Full-height Whiteboard */}
                        <div className="flex-1 overflow-hidden">
                          <Whiteboard
                            sessionId={sessionId ?? "interview_local"}
                            questionText={currentQuestion?.question ?? ""}
                            stats={wbStats}
                            onStroke={(stroke: StrokeEvent) => {
                              strokeCountRef.current += 1;
                              if (!hasDrawn) setHasDrawn(true);
                              setWbStats((prev) => ({
                                ...prev,
                                stroke_count: prev.stroke_count + 1,
                              }));
                            }}
                            onErase={() => {
                              setWbStats((prev) => ({
                                ...prev,
                                erase_count: prev.erase_count + 1,
                              }));
                            }}
                            onPause={(duration: number) => {
                              setWbStats((prev) => ({
                                ...prev,
                                pause_count: prev.pause_count + 1,
                                total_pause_seconds:
                                  prev.total_pause_seconds + duration,
                              }));
                            }}
                          />
                        </div>

                        {/* Fullscreen submit bar */}
                        <div
                          className="flex items-center justify-between gap-4 px-5 py-3 flex-shrink-0"
                          style={{
                            background: "#111118",
                            borderTop: "1px solid #1e1e2e",
                          }}
                        >
                          {/* Drawing status */}
                          <div
                            className="flex items-center gap-2 text-xs"
                            style={{
                              fontFamily: "var(--font-mono)",
                              color: "#475569",
                            }}
                          >
                            {hasDrawn ? (
                              <>
                                <span style={{ color: "#10b981" }}>✓</span>
                                <span>Drawing captured</span>
                              </>
                            ) : (
                              <span>
                                Draw on the canvas above to enable submit
                              </span>
                            )}
                          </div>

                          {/* Submit */}
                          <button
                            onClick={() => {
                              setIsWbFullscreen(false);
                              setTimeout(handleSubmitAnswer, 80);
                            }}
                            disabled={!canSubmit}
                            className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-all flex-shrink-0"
                            style={{
                              background: canSubmit
                                ? isLastQuestion
                                  ? "linear-gradient(135deg,#10b981,#059669)"
                                  : "linear-gradient(135deg,#6366f1,#818cf8)"
                                : "#1e1e2e",
                              color: canSubmit ? "#fff" : "#334155",
                              fontFamily: "var(--font-display)",
                              boxShadow: canSubmit
                                ? isLastQuestion
                                  ? "0 0 16px rgba(16,185,129,.4)"
                                  : "0 0 16px rgba(99,102,241,.4)"
                                : "none",
                              cursor: canSubmit ? "pointer" : "not-allowed",
                            }}
                          >
                            {isLastQuestion ? (
                              <>
                                <CheckCircle size={15} />
                                Submit Final Answer
                              </>
                            ) : (
                              <>
                                <ArrowRight size={15} />
                                Submit Answer
                              </>
                            )}
                          </button>
                        </div>
                      </div>,
                      document.body
                    );
                  })()}

                {/* ── NORMAL SPLIT VIEW ──────────────────────────────────── */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Whiteboard card — 2/3 */}
                  <div
                    className="lg:col-span-2 rounded-xl overflow-hidden"
                    style={{ border: "1px solid #1e1e2e", minHeight: 480 }}
                  >
                    {/* Card header */}
                    <div
                      className="px-4 py-2 flex items-center justify-between"
                      style={{
                        background: "#111118",
                        borderBottom: "1px solid #1e1e2e",
                      }}
                    >
                      <span
                        className="text-xs font-mono uppercase tracking-widest"
                        style={{ color: "#64748b" }}
                      >
                        Whiteboard
                      </span>
                      <div className="flex items-center gap-2">
                        {hasDrawn && (
                          <span
                            className="text-xs"
                            style={{ color: "#10b981" }}
                          >
                            ✓ Drawing captured
                          </span>
                        )}
                        <button
                          onClick={() => setIsWbFullscreen(true)}
                          title="Fullscreen (F)"
                          className="flex items-center gap-1.5 px-2 py-1 rounded text-xs hover:bg-white/5 transition-all"
                          style={{
                            border: "1px solid #1e1e2e",
                            color: "#64748b",
                          }}
                        >
                          <Maximize2 size={11} />
                          <span className="hidden sm:inline">Fullscreen</span>
                          <span
                            className="hidden sm:inline text-[9px] font-mono ml-0.5"
                            style={{ color: "#334155" }}
                          >
                            F
                          </span>
                        </button>
                      </div>
                    </div>
                    {/* Canvas */}
                    <div style={{ height: 480 }}>
                      <Whiteboard
                        sessionId={sessionId ?? "interview_local"}
                        questionText={currentQuestion?.question ?? ""}
                        stats={wbStats}
                        onStroke={(stroke: StrokeEvent) => {
                          strokeCountRef.current += 1;
                          if (!hasDrawn) setHasDrawn(true);
                          setWbStats((prev) => ({
                            ...prev,
                            stroke_count: prev.stroke_count + 1,
                          }));
                        }}
                        onErase={() => {
                          setWbStats((prev) => ({
                            ...prev,
                            erase_count: prev.erase_count + 1,
                          }));
                        }}
                        onPause={(duration: number) => {
                          setWbStats((prev) => ({
                            ...prev,
                            pause_count: prev.pause_count + 1,
                            total_pause_seconds:
                              prev.total_pause_seconds + duration,
                          }));
                        }}
                      />
                    </div>
                  </div>

                  {/* Notes panel — 1/3 */}
                  <div
                    className="rounded-xl overflow-hidden"
                    style={{ border: "1px solid #1e1e2e" }}
                  >
                    <div
                      className="px-4 py-2"
                      style={{
                        background: "#111118",
                        borderBottom: "1px solid #1e1e2e",
                      }}
                    >
                      <span
                        className="text-xs font-mono uppercase tracking-widest"
                        style={{ color: "#64748b" }}
                      >
                        Notes / Narration
                      </span>
                    </div>
                    <div className="p-3" style={{ background: "#0d0d14" }}>
                      <textarea
                        value={textAnswer}
                        onChange={(e) => setTextAnswer(e.target.value)}
                        placeholder="Explain your design… (optional but recommended for evaluation)"
                        rows={8}
                        className="w-full resize-none outline-none text-sm"
                        style={{
                          background: "transparent",
                          color: "#e2e8f0",
                          fontFamily: "var(--font-body)",
                          lineHeight: 1.6,
                        }}
                      />
                      <div
                        className="text-[10px] mt-1"
                        style={{ color: "#334155" }}
                      >
                        {textAnswer.split(/\s+/).filter(Boolean).length} words
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* ── Voice / text layout ───────────────────────────────────── */
              <div
                className="rounded-xl p-5"
                style={{ background: "#111118", border: "1px solid #1e1e2e" }}
              >
                <h3
                  className="text-xs font-mono uppercase tracking-widest mb-4"
                  style={{ color: "#64748b" }}
                >
                  Your Answer
                </h3>
                <VoiceRecorder
                  onTranscript={(text) => setVoiceAnswer(text)}
                  onSkip={handleNextQuestion}
                />
                {/* Text fallback */}
                <div
                  className="mt-4 pt-4"
                  style={{ borderTop: "1px solid #1e1e2e" }}
                >
                  <textarea
                    value={textAnswer}
                    onChange={(e) => setTextAnswer(e.target.value)}
                    placeholder="Or type your answer here…"
                    rows={4}
                    className="w-full resize-none outline-none text-sm rounded-xl p-3"
                    style={{
                      background: "#0d0d14",
                      border: "1px solid #1e1e2e",
                      color: "#e2e8f0",
                      fontFamily: "var(--font-body)",
                      lineHeight: 1.6,
                    }}
                  />
                </div>
              </div>
            )}

            {/* ── BIG SUBMIT BUTTON ─────────────────────────────────────── */}
            <div className="mt-5">
              <button
                onClick={handleSubmitAnswer}
                disabled={!canSubmit}
                className="w-full py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-all"
                style={{
                  background: canSubmit
                    ? isLastQuestion
                      ? "linear-gradient(135deg,#10b981,#059669)"
                      : "linear-gradient(135deg,#6366f1,#818cf8)"
                    : "#1e1e2e",
                  color: canSubmit ? "#fff" : "#334155",
                  fontFamily: "var(--font-display)",
                  boxShadow: canSubmit
                    ? isLastQuestion
                      ? "0 0 24px rgba(16,185,129,.35), 0 4px 16px rgba(0,0,0,.4)"
                      : "0 0 24px rgba(99,102,241,.35), 0 4px 16px rgba(0,0,0,.4)"
                    : "none",
                  cursor: canSubmit ? "pointer" : "not-allowed",
                  transform: canSubmit ? undefined : "none",
                }}
              >
                {isLastQuestion ? (
                  <>
                    <CheckCircle size={20} />
                    Submit Final Answer
                  </>
                ) : (
                  <>
                    <ArrowRight size={20} />
                    Submit Answer
                  </>
                )}
              </button>

              {/* Helper text */}
              {!canSubmit && (
                <p
                  className="text-center text-xs mt-2"
                  style={{ color: "#334155", fontFamily: "var(--font-mono)" }}
                >
                  {isWhiteboardQuestion
                    ? "Draw something on the whiteboard to enable submit"
                    : "Record your answer or type to enable submit"}
                </p>
              )}
            </div>
          </div>
        )}

        {/* ── Evaluating ────────────────────────────────────────────────────── */}
        {step === "evaluating" && (
          <div className="flex flex-col items-center gap-4 py-20">
            <div className="relative w-16 h-16">
              <div className="w-16 h-16 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center text-xl">
                🧠
              </div>
            </div>
            <p className="font-mono text-sm" style={{ color: "#6366f1" }}>
              Evaluating your answer…
            </p>
          </div>
        )}

        {/* ── Evaluation result ─────────────────────────────────────────────── */}
        {step === "showing_eval" && currentEvaluation && currentQuestion && (
          <EvaluationCard
            evaluation={currentEvaluation}
            questionText={currentQuestion.question}
            onNext={handleNextQuestion}
            questionNumber={questionNumber}
            totalQuestions={totalQuestions}
            isLast={isLastQuestion}
          />
        )}

        {/* ── Loading scorecard ─────────────────────────────────────────────── */}
        {step === "loading_scorecard" && (
          <div className="flex flex-col items-center gap-4 py-20">
            <div className="relative w-16 h-16">
              <div className="w-16 h-16 rounded-full border-4 border-green-500 border-t-transparent animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center text-xl">
                📊
              </div>
            </div>
            <p className="font-mono text-sm" style={{ color: "#10b981" }}>
              Building your scorecard…
            </p>
          </div>
        )}

        {/* ── Scorecard ─────────────────────────────────────────────────────── */}
        {step === "scorecard" && scorecard && (
          <div className="w-full max-w-2xl">
            <ScorecardView
              scorecard={scorecard}
              sessionSummary={{
                total_questions: qaPairs.length,
                archetype: config?.archetype || "challenger",
                target_company: config?.targetCompany,
              }}
              onRestart={handleRestart}
            />
            <div className="mt-6 flex gap-3 justify-center">
              <Link
                href="/interviews"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
                style={{
                  border: "1px solid var(--os-border)",
                  color: "var(--os-muted)",
                }}
              >
                ← My Interviews
              </Link>
              <Link
                href="/dashboard"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90"
                style={{ background: "var(--os-accent)" }}
              >
                Dashboard →
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
