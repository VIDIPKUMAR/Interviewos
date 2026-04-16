/**
 * InterviewOS — /interviews
 *
 * "My Interviews" dashboard. Lists every session from localStorage:
 *   • Active / Paused  — with Resume and Exit buttons
 *   • Completed        — with score badge and View Analysis link
 *
 * No backend required — all data comes from sessionManager (localStorage).
 * The "Continue Interview" banner appears at the top when an active session exists.
 */

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Play, Pause, Trash2, BarChart3, Plus, Clock,
  CheckCircle, AlertCircle, Mic, Paintbrush, RefreshCw,
  ChevronRight, Calendar, Target,
} from 'lucide-react';
import {
  getAllSessions,
  getActiveSessions,
  getCompletedSessions,
  loadSession,
  resumeSession,
  pauseSession,
  abandonSession,
  deleteSession,
  formatRelativeTime,
  progressPercent,
  SessionHistoryEntry,
} from '../utils/sessionManager';

// ─── Archetype display config ─────────────────────────────────────────────────
const ARCHETYPE_META: Record<string, { color: string; emoji: string }> = {
  challenger:  { color: '#6366f1', emoji: '⚡' },
  bar_raiser:  { color: '#f59e0b', emoji: '🎯' },
  collaborator: { color: '#10b981', emoji: '🤝' },
  hustler:     { color: '#ec4899', emoji: '🚀' },
  analyst:     { color: '#22d3ee', emoji: '📐' },
};

const INTERVIEW_TYPE_ICONS: Record<string, React.ElementType> = {
  full:          Mic,
  coding:        Target,
  system_design: Paintbrush,
  behavioral:    Mic,
};

// ─── Status badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: SessionHistoryEntry['status'] }) {
  const cfg = {
    active:    { color: '#10b981', bg: 'rgba(16,185,129,0.1)',   border: 'rgba(16,185,129,0.25)',   label: 'Active' },
    paused:    { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)',   border: 'rgba(245,158,11,0.25)',   label: 'Paused' },
    completed: { color: '#6366f1', bg: 'rgba(99,102,241,0.1)',   border: 'rgba(99,102,241,0.25)',   label: 'Completed' },
    abandoned: { color: '#475569', bg: 'rgba(71,85,105,0.1)',    border: 'rgba(71,85,105,0.25)',    label: 'Abandoned' },
  }[status] ?? { color: '#475569', bg: 'transparent', border: '#475569', label: status };

  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider"
      style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}
    >
      {status === 'active' && <span className="w-1 h-1 rounded-full bg-green-400 animate-pulse inline-block" />}
      {cfg.label}
    </span>
  );
}

// ─── Progress bar ─────────────────────────────────────────────────────────────
function ProgressBar({ answered, total, color = '#6366f1' }: { answered: number; total: number; color?: string }) {
  const pct = progressPercent(answered, total);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px] font-mono" style={{ color: '#475569' }}>
        <span>{answered}/{total} questions</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#1e1e2e' }}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}80, ${color})` }}
        />
      </div>
    </div>
  );
}

// ─── Score ring (small, inline) ───────────────────────────────────────────────
function MiniScoreRing({ score }: { score: number }) {
  const color = score >= 7.5 ? '#10b981' : score >= 6 ? '#6366f1' : '#f59e0b';
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div
        className="text-xl font-bold"
        style={{ fontFamily: 'var(--font-display)', color }}
      >
        {score.toFixed(1)}
      </div>
      <div className="text-[9px] font-mono" style={{ color: '#475569' }}>/10</div>
    </div>
  );
}

// ─── Delete confirmation modal ────────────────────────────────────────────────
function DeleteConfirmModal({
  session,
  onConfirm,
  onCancel,
}: {
  session: SessionHistoryEntry;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }}>
      <div
        className="w-full max-w-sm rounded-2xl p-6"
        style={{ background: '#111118', border: '1px solid rgba(239,68,68,0.3)' }}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.1)' }}>
            <Trash2 size={16} style={{ color: '#ef4444' }} />
          </div>
          <div>
            <div className="font-bold text-sm" style={{ fontFamily: 'var(--font-display)' }}>Delete Interview</div>
            <div className="text-xs" style={{ color: '#64748b' }}>This cannot be undone</div>
          </div>
        </div>
        <p className="text-sm mb-5" style={{ color: '#94a3b8', lineHeight: 1.6 }}>
          Delete the{' '}
          <strong style={{ color: 'var(--os-text)' }}>
            {session.target_company || session.interview_type} interview
          </strong>
          {' '}session? All progress and analysis data will be permanently removed.
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-all hover:bg-white/5"
            style={{ border: '1px solid var(--os-border)', color: 'var(--os-muted)' }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
            style={{ background: '#ef4444' }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Session card ─────────────────────────────────────────────────────────────
function SessionCard({
  entry,
  onResume,
  onPause,
  onDelete,
}: {
  entry: SessionHistoryEntry;
  onResume: (id: string) => void;
  onPause: (id: string) => void;
  onDelete: (entry: SessionHistoryEntry) => void;
}) {
  const arch = ARCHETYPE_META[entry.archetype] ?? { color: '#64748b', emoji: '🎤' };
  const TypeIcon = INTERVIEW_TYPE_ICONS[entry.interview_type] ?? Mic;
  const isActive = entry.status === 'active' || entry.status === 'paused';
  const isCompleted = entry.status === 'completed';

  return (
    <div
      className="rounded-2xl p-5 transition-all"
      style={{
        background: 'var(--os-surface)',
        border: `1px solid ${entry.status === 'active' ? 'rgba(16,185,129,0.2)' : 'var(--os-border)'}`,
      }}
    >
      <div className="flex items-start gap-4">
        {/* Left: archetype emoji */}
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center text-lg flex-shrink-0"
          style={{ background: `${arch.color}12`, border: `1px solid ${arch.color}25` }}
        >
          {arch.emoji}
        </div>

        {/* Center: info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            {/* Title */}
            <span className="font-semibold text-sm truncate" style={{ fontFamily: 'var(--font-display)' }}>
              {entry.target_company
                ? `${entry.target_company} — ${entry.target_role || 'Engineer'}`
                : entry.target_role || 'Interview Session'}
            </span>
            <StatusBadge status={entry.status} />
          </div>

          {/* Meta row */}
          <div className="flex items-center gap-3 text-xs mb-3 flex-wrap" style={{ color: '#475569' }}>
            <span className="flex items-center gap-1">
              <TypeIcon size={10} />
              <span className="capitalize">{entry.interview_type.replace('_', ' ')}</span>
            </span>
            <span style={{ color: arch.color }} className="font-mono text-[10px] capitalize">
              {entry.archetype.replace('_', ' ')}
            </span>
            <span className="flex items-center gap-1">
              <Calendar size={10} />
              {formatRelativeTime(entry.last_activity)}
            </span>
          </div>

          {/* Progress (active/paused) */}
          {isActive && (
            <ProgressBar
              answered={entry.progress.answered}
              total={entry.progress.total}
              color={arch.color}
            />
          )}

          {/* Score (completed) */}
          {isCompleted && entry.overall_score != null && (
            <div className="flex items-center gap-3">
              <MiniScoreRing score={entry.overall_score} />
              <div className="text-xs" style={{ color: '#475569' }}>
                {entry.progress.answered} questions answered
                {entry.completed_at && ` · ${formatRelativeTime(entry.completed_at)}`}
              </div>
            </div>
          )}
        </div>

        {/* Right: actions */}
        <div className="flex flex-col gap-2 flex-shrink-0">
          {/* Resume */}
          {(entry.status === 'active' || entry.status === 'paused') && (
            <button
              onClick={() => onResume(entry.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90 hover:scale-[1.02]"
              style={{ background: `linear-gradient(135deg, ${arch.color}, ${arch.color}cc)` }}
            >
              <Play size={11} />
              Resume
            </button>
          )}

          {/* View analysis (completed) */}
          {isCompleted && (
            <Link
              href={`/analysis?session=${entry.id}`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:opacity-90"
              style={{ background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.25)', color: '#818cf8' }}
            >
              <BarChart3 size={11} />
              Analysis
            </Link>
          )}

          {/* Pause (active only) */}
          {entry.status === 'active' && (
            <button
              onClick={() => onPause(entry.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:bg-white/5"
              style={{ border: '1px solid var(--os-border)', color: '#64748b' }}
            >
              <Pause size={11} />
              Pause
            </button>
          )}

          {/* Delete */}
          <button
            onClick={() => onDelete(entry)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-all hover:bg-red-500/10"
            style={{ color: '#475569' }}
            title="Delete session"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function InterviewsPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionHistoryEntry[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<SessionHistoryEntry | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'completed'>('all');

  const refresh = useCallback(() => {
    setSessions(getAllSessions());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleResume = useCallback((id: string) => {
    resumeSession(id);
    router.push('/app');
  }, [router]);

  const handlePause = useCallback((id: string) => {
    pauseSession(id);
    refresh();
  }, [refresh]);

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteTarget) return;
    deleteSession(deleteTarget.id);
    setDeleteTarget(null);
    refresh();
  }, [deleteTarget, refresh]);

  // Split sessions
  const activeSessions = sessions.filter(s => s.status === 'active' || s.status === 'paused');
  const completedSessions = sessions.filter(s => s.status === 'completed');

  const displayed = activeTab === 'all'
    ? sessions
    : activeTab === 'active'
    ? activeSessions
    : completedSessions;

  // Most recent active session for "Continue" banner
  const topActive = activeSessions[0] ?? null;

  const TAB_COUNTS = {
    all: sessions.length,
    active: activeSessions.length,
    completed: completedSessions.length,
  };

  return (
    <div className="min-h-screen grid-bg" style={{ background: 'var(--os-bg)' }}>
      <div className="max-w-3xl mx-auto px-4 py-10">

        {/* ── "Continue" banner ───────────────────────────────────────── */}
        {topActive && (
          <div
            className="rounded-2xl p-5 mb-8 animate-fade-in"
            style={{
              background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(16,185,129,0.06))',
              border: '1px solid rgba(99,102,241,0.25)',
            }}
          >
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  <span className="text-xs font-mono uppercase tracking-widest" style={{ color: '#10b981' }}>
                    Interview in progress
                  </span>
                </div>
                <div className="font-bold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  {topActive.target_company
                    ? `${topActive.target_company} — ${topActive.target_role || 'Engineer'}`
                    : 'Your Interview Session'}
                </div>
                <div className="text-sm" style={{ color: '#64748b' }}>
                  {topActive.progress.answered}/{topActive.progress.total} questions answered
                  {' · '}Last saved {formatRelativeTime(topActive.last_activity)}
                </div>
              </div>
              <button
                onClick={() => handleResume(topActive.id)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white font-semibold text-sm transition-all hover:scale-[1.02] hover:opacity-90 flex-shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #6366f1, #818cf8)',
                  boxShadow: '0 0 20px rgba(99,102,241,0.3)',
                }}
              >
                <Play size={14} />
                Continue Interview
              </button>
            </div>

            {/* Progress bar */}
            <div className="mt-4">
              <ProgressBar
                answered={topActive.progress.answered}
                total={topActive.progress.total}
                color="#6366f1"
              />
            </div>
          </div>
        )}

        {/* ── Page header ──────────────────────────────────────────────── */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
              My Interviews
            </h1>
            <p style={{ color: 'var(--os-muted)', fontSize: '0.875rem' }}>
              {sessions.length === 0
                ? 'No sessions yet — start your first interview below'
                : `${sessions.length} session${sessions.length !== 1 ? 's' : ''} · ${activeSessions.length} active`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={refresh}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:bg-white/5"
              style={{ border: '1px solid var(--os-border)', color: '#64748b' }}
              title="Refresh"
            >
              <RefreshCw size={14} />
            </button>
            <Link
              href="/app"
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90"
              style={{ background: 'var(--os-accent)' }}
            >
              <Plus size={14} />
              New Interview
            </Link>
          </div>
        </div>

        {/* ── Tab filter ───────────────────────────────────────────────── */}
        <div
          className="flex rounded-xl p-1 mb-6"
          style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}
        >
          {(['all', 'active', 'completed'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium capitalize transition-all"
              style={{
                background: activeTab === tab ? '#6366f1' : 'transparent',
                color: activeTab === tab ? 'white' : '#64748b',
              }}
            >
              {tab}
              {TAB_COUNTS[tab] > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                  style={{
                    background: activeTab === tab ? 'rgba(255,255,255,0.2)' : 'rgba(99,102,241,0.15)',
                    color: activeTab === tab ? 'white' : '#818cf8',
                  }}
                >
                  {TAB_COUNTS[tab]}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── Session list ──────────────────────────────────────────────── */}
        {displayed.length === 0 ? (
          <div
            className="rounded-2xl p-12 text-center"
            style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}
          >
            {activeTab === 'active' ? (
              <>
                <CheckCircle size={32} className="mx-auto mb-4" style={{ color: '#334155' }} />
                <p className="font-semibold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  No active sessions
                </p>
                <p className="text-sm mb-5" style={{ color: 'var(--os-muted)' }}>
                  Start a new interview to get going.
                </p>
              </>
            ) : activeTab === 'completed' ? (
              <>
                <BarChart3 size={32} className="mx-auto mb-4" style={{ color: '#334155' }} />
                <p className="font-semibold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  No completed interviews yet
                </p>
                <p className="text-sm mb-5" style={{ color: 'var(--os-muted)' }}>
                  Finish an interview to see analysis and scores here.
                </p>
              </>
            ) : (
              <>
                <Mic size={32} className="mx-auto mb-4" style={{ color: '#334155' }} />
                <p className="font-semibold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  No interviews yet
                </p>
                <p className="text-sm mb-5" style={{ color: 'var(--os-muted)' }}>
                  Upload your resume and start your first AI interview session.
                </p>
              </>
            )}
            <Link
              href="/app"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90"
              style={{ background: 'var(--os-accent)' }}
            >
              <Plus size={14} />
              Start First Interview
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Active/paused first */}
            {activeTab === 'all' && activeSessions.length > 0 && (
              <div className="mb-1">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: '#475569' }}>
                    Active & Paused
                  </span>
                </div>
                <div className="space-y-3">
                  {activeSessions.map(s => (
                    <SessionCard
                      key={s.id}
                      entry={s}
                      onResume={handleResume}
                      onPause={handlePause}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Completed section divider */}
            {activeTab === 'all' && completedSessions.length > 0 && (
              <div className="mt-6 mb-1">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle size={11} style={{ color: '#475569' }} />
                  <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: '#475569' }}>
                    Completed
                  </span>
                </div>
                <div className="space-y-3">
                  {completedSessions.map(s => (
                    <SessionCard
                      key={s.id}
                      entry={s}
                      onResume={handleResume}
                      onPause={handlePause}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Filtered view */}
            {activeTab !== 'all' && displayed.map(s => (
              <SessionCard
                key={s.id}
                entry={s}
                onResume={handleResume}
                onPause={handlePause}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>
        )}

        {/* ── Bottom CTA ────────────────────────────────────────────────── */}
        {sessions.length > 0 && (
          <div
            className="mt-8 p-6 rounded-2xl text-center"
            style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.15)' }}
          >
            <p className="text-sm font-semibold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
              Keep building interview confidence
            </p>
            <p className="text-xs mb-4" style={{ color: 'var(--os-muted)' }}>
              Consistent practice is the single biggest predictor of offer success.
            </p>
            <Link
              href="/app"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90 hover:scale-[1.02]"
              style={{ background: 'linear-gradient(135deg, #6366f1, #818cf8)', boxShadow: '0 0 16px rgba(99,102,241,0.25)' }}
            >
              <Plus size={13} />
              Start New Interview
              <ChevronRight size={13} />
            </Link>
          </div>
        )}
      </div>

      {/* ── Delete confirm modal ──────────────────────────────────────── */}
      {deleteTarget && (
        <DeleteConfirmModal
          session={deleteTarget}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
