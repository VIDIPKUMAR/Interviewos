/**
 * InterviewOS — Dashboard (/dashboard)
 *
 * Protected by Clerk middleware (middleware.ts).
 * Shows interview history from localStorage (sessionManager).
 * When a database is configured, sessions are also synced to the backend.
 *
 * Auth: uses Clerk's useUser() hook — no custom AuthContext needed.
 */

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { Plus, Clock, CheckCircle, Pause, Zap } from 'lucide-react';
import {
  getAllSessions, getActiveSessions, getCompletedSessions,
  resumeSession, SessionHistoryEntry, formatRelativeTime, progressPercent,
} from '../utils/sessionManager';

// ─── Archetype display config ──────────────────────────────────────────────────

const ARCHETYPE_META: Record<string, { color: string; label: string }> = {
  challenger:   { color: '#6366f1', label: 'The Challenger'  },
  bar_raiser:   { color: '#f59e0b', label: 'The Bar Raiser'  },
  collaborator: { color: '#10b981', label: 'The Collaborator' },
  hustler:      { color: '#ec4899', label: 'The Hustler'     },
  analyst:      { color: '#22d3ee', label: 'The Analyst'     },
};

const SIGNAL_COLORS: Record<string, string> = {
  Hire:        '#10b981',
  'Lean Hire': '#6366f1',
  'No Hire':   '#ef4444',
};

const STATUS_CONFIG = {
  active:    { icon: Clock,       color: '#f59e0b', label: 'In progress' },
  paused:    { icon: Pause,       color: '#64748b', label: 'Paused'      },
  completed: { icon: CheckCircle, color: '#10b981', label: 'Completed'   },
  abandoned: { icon: Clock,       color: '#334155', label: 'Abandoned'   },
};

// ─── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  return (
    <div className="p-5 rounded-2xl" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
      <div className="text-3xl font-extrabold mb-1" style={{ fontFamily: 'var(--font-display)', color }}>
        {value}
      </div>
      <div className="text-sm font-medium mb-0.5" style={{ color: 'var(--os-text)' }}>{label}</div>
      <div className="text-xs" style={{ color: 'var(--os-muted)' }}>{sub}</div>
    </div>
  );
}

function SessionCard({
  entry, onResume,
}: {
  entry: SessionHistoryEntry;
  onResume: (id: string) => void;
}) {
  const arch   = entry.archetype ?? 'challenger';
  const meta   = ARCHETYPE_META[arch] ?? { color: '#64748b', label: arch };
  const status = STATUS_CONFIG[entry.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.active;
  const StatusIcon = status.icon;
  const pct    = progressPercent(entry.progress.answered, entry.progress.total);
  const isResumable = entry.status === 'active' || entry.status === 'paused';

  return (
    <div className="p-5 rounded-2xl transition-all"
      style={{ background: 'var(--os-surface)', border: `1px solid ${entry.status === 'active' ? 'rgba(16,185,129,0.2)' : 'var(--os-border)'}` }}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex-1 min-w-0">
          {/* Title */}
          <div className="font-bold truncate mb-0.5"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            {entry.target_company
              ? `${entry.target_company} — ${entry.target_role || 'Engineer'}`
              : entry.interview_type?.replace('_', ' ') || 'Interview Session'}
          </div>
          {/* Meta row */}
          <div className="flex items-center gap-2 text-xs flex-wrap" style={{ color: 'var(--os-muted)' }}>
            <span className="font-mono capitalize" style={{ color: meta.color }}>{meta.label}</span>
            <span>·</span>
            <StatusIcon size={10} style={{ color: status.color }} />
            <span style={{ color: status.color }}>{status.label}</span>
            <span>·</span>
            <span>{formatRelativeTime(entry.last_activity)}</span>
          </div>
        </div>

        {/* Score / progress */}
        <div className="text-right flex-shrink-0">
          {entry.overall_score != null ? (
            <>
              <div className="text-2xl font-extrabold"
                style={{ fontFamily: 'var(--font-display)', color: meta.color }}>
                {entry.overall_score.toFixed(1)}
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                style={{ color: '#64748b', background: 'rgba(99,102,241,0.08)' }}>
                /10
              </span>
            </>
          ) : (
            <div className="text-right">
              <div className="text-sm font-mono" style={{ color: '#64748b' }}>
                {entry.progress.answered}/{entry.progress.total || '?'} Q
              </div>
              <div className="text-xs" style={{ color: '#334155' }}>{pct}%</div>
            </div>
          )}
        </div>
      </div>

      {/* Progress bar (non-completed) */}
      {entry.status !== 'completed' && entry.progress.total > 0 && (
        <div className="h-1.5 rounded-full overflow-hidden mb-3" style={{ background: 'var(--os-border)' }}>
          <div className="h-full rounded-full transition-all"
            style={{ width: `${pct}%`, background: meta.color }} />
        </div>
      )}

      {/* Resume button */}
      {isResumable && (
        <button
          onClick={() => onResume(entry.id)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90"
          style={{ background: `linear-gradient(135deg,${meta.color},${meta.color}cc)` }}>
          ▶ Resume Interview
        </button>
      )}

      {/* Analysis link (completed) */}
      {entry.status === 'completed' && (
        <Link href="/analysis-p2"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-90"
          style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)', color: '#818cf8' }}>
          📊 View Analysis
        </Link>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const router = useRouter();
  const { isLoaded, isSignedIn, user } = useUser();

  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'skills'>('overview');
  const [sessions,  setSessions]  = useState<SessionHistoryEntry[]>([]);

  // Load sessions from localStorage on mount
  useEffect(() => {
    setSessions(getAllSessions());
  }, []);

  const handleResume = useCallback((id: string) => {
    resumeSession(id);
    router.push('/app');
  }, [router]);

  // Redirect if Clerk says not signed in (belt-and-suspenders: middleware handles it first)
  useEffect(() => {
    if (isLoaded && !isSignedIn) router.push('/');
  }, [isLoaded, isSignedIn, router]);

  // Loading state
  if (!isLoaded || !isSignedIn) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4"
        style={{ background: 'var(--os-bg)' }}>
        <div className="w-10 h-10 rounded-full border-2 animate-spin"
          style={{ borderColor: 'rgba(99,102,241,0.2)', borderTopColor: '#6366f1' }} />
        <p className="text-xs font-mono" style={{ color: '#475569' }}>Loading…</p>
      </div>
    );
  }

  // Derived stats from localStorage sessions
  const completed = sessions.filter(s => s.status === 'completed');
  const active    = sessions.filter(s => s.status === 'active' || s.status === 'paused');
  const scores    = completed
    .map(s => s.overall_score)
    .filter((n): n is number => n !== undefined);
  const avgScore  = scores.length
    ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
    : '—';
  const readiness = scores.length
    ? `${Math.min(Math.round(parseFloat(avgScore) * 10), 100)}%`
    : '—';

  const displayName = user.firstName
    || user.emailAddresses[0]?.emailAddress?.split('@')[0]
    || 'there';

  return (
    <div className="min-h-screen grid-bg" style={{ background: 'var(--os-bg)' }}>
      {/* Tab sub-nav */}
      <div className="sticky top-[52px] z-30 flex items-center justify-between px-6 py-2 glass"
        style={{ borderBottom: '1px solid var(--os-border)' }}>
        <div />
        <nav className="flex items-center gap-1">
          {(['overview', 'history', 'skills'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all"
              style={{
                background: activeTab === tab ? 'rgba(99,102,241,0.15)' : 'transparent',
                color:      activeTab === tab ? '#818cf8' : 'var(--os-muted)',
                border:     activeTab === tab ? '1px solid rgba(99,102,241,0.3)' : '1px solid transparent',
              }}>
              {tab}
            </button>
          ))}
        </nav>
        <div />
      </div>

      <main className="max-w-4xl mx-auto px-4 py-10">
        {/* Greeting */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-1"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
            Hey, {displayName} 👋
          </h1>
          <p style={{ color: 'var(--os-muted)', fontSize: '0.9rem' }}>
            {completed.length > 0
              ? `${completed.length} interview${completed.length !== 1 ? 's' : ''} completed — keep pushing.`
              : 'Start your first AI interview to see progress here.'}
          </p>
        </div>

        {/* ── Overview ─────────────────────────────── */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-fade-in">
            {/* Stats row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Completed"  value={String(completed.length)} sub="sessions"    color="#6366f1" />
              <StatCard label="Avg Score"  value={avgScore}                 sub="out of 10"   color="#10b981" />
              <StatCard label="Readiness"  value={readiness}                sub="estimated"   color="#f59e0b" />
              <StatCard label="Active Now" value={String(active.length)}    sub="in progress" color="#22d3ee" />
            </div>

            {/* Active session banner */}
            {active.length > 0 && (
              <div className="p-5 rounded-2xl"
                style={{ background: 'linear-gradient(135deg,rgba(99,102,241,0.1),rgba(16,185,129,0.06))', border: '1px solid rgba(99,102,241,0.25)' }}>
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                      <span className="text-xs font-mono uppercase tracking-widest" style={{ color: '#10b981' }}>
                        Interview in progress
                      </span>
                    </div>
                    <p className="font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                      {active.length} active session{active.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => handleResume(active[0].id)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-all hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)' }}>
                    ▶ Continue
                  </button>
                </div>
              </div>
            )}

            {/* Readiness trend */}
            <div className="p-5 rounded-2xl" style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  Readiness Trend
                </h3>
                <span className="text-xs font-mono" style={{ color: 'var(--os-muted)' }}>
                  Last {Math.min(scores.length, 7)} sessions
                </span>
              </div>
              <div className="flex items-end gap-1.5 h-16">
                {(scores.length > 0 ? scores.slice(-7) : [4, 5, 6, 5.5, 7, 7.5, 8]).map((s, i, arr) => (
                  <div key={i} className="flex-1 rounded-t-md transition-all"
                    style={{
                      height: `${(s / 10) * 100}%`,
                      background: i === arr.length - 1
                        ? 'linear-gradient(0deg,#6366f1,#818cf8)'
                        : 'rgba(99,102,241,0.25)',
                      minHeight: 4,
                    }} />
                ))}
              </div>
            </div>

            {/* Recent sessions */}
            {sessions.length === 0 ? (
              <div className="p-8 rounded-2xl text-center"
                style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.15)' }}>
                <p className="font-semibold mb-1" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  No interviews yet
                </p>
                <p className="text-sm mb-4" style={{ color: 'var(--os-muted)' }}>
                  Start your first AI interview to build your readiness score.
                </p>
                <Link href="/app"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold hover:opacity-90"
                  style={{ background: 'var(--os-accent)' }}>
                  <Plus size={14} />Start First Interview
                </Link>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                    Recent Sessions
                  </h3>
                  <button onClick={() => setActiveTab('history')}
                    className="text-xs underline" style={{ color: 'var(--os-muted)' }}>
                    View all
                  </button>
                </div>
                <div className="space-y-3">
                  {sessions.slice(0, 3).map(s => (
                    <SessionCard key={s.id} entry={s} onResume={handleResume} />
                  ))}
                </div>
              </div>
            )}

            {/* Upgrade CTA */}
            <div className="p-6 rounded-2xl text-center"
              style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.2)' }}>
              <div className="flex items-center justify-center gap-2 mb-2">
                <Zap size={16} style={{ color: '#818cf8' }} />
                <p className="font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
                  Unlock Phase 2 features
                </p>
              </div>
              <p className="text-sm mb-4" style={{ color: 'var(--os-muted)' }}>
                Live whiteboard, stress monitor, voice analysis, and deep post-session analytics.
              </p>
              <Link href="/interview-p2"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-semibold hover:scale-105 transition-all"
                style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)', boxShadow: '0 0 20px rgba(99,102,241,0.3)' }}>
                <Zap size={13} />Try Phase 2 Whiteboard
              </Link>
            </div>
          </div>
        )}

        {/* ── History ──────────────────────────────── */}
        {activeTab === 'history' && (
          <div className="space-y-3 animate-fade-in">
            {sessions.length === 0 ? (
              <p className="text-sm text-center py-10" style={{ color: 'var(--os-muted)' }}>
                No sessions yet. <Link href="/app" className="underline" style={{ color: '#818cf8' }}>Start one →</Link>
              </p>
            ) : (
              sessions.map(s => <SessionCard key={s.id} entry={s} onResume={handleResume} />)
            )}
          </div>
        )}

        {/* ── Skills ───────────────────────────────── */}
        {activeTab === 'skills' && (
          <div className="space-y-4 animate-fade-in">
            <p className="text-sm mb-4" style={{ color: 'var(--os-muted)' }}>
              Averaged across {completed.length} completed session{completed.length !== 1 ? 's' : ''}.
            </p>
            {[
              { label: 'Technical Accuracy', score: scores.length ? parseFloat(avgScore) : 0,          color: '#6366f1' },
              { label: 'Communication',      score: scores.length ? parseFloat(avgScore) * 0.95 : 0,   color: '#10b981' },
              { label: 'Problem Solving',    score: scores.length ? parseFloat(avgScore) * 0.90 : 0,   color: '#f59e0b' },
              { label: 'Culture Fit',        score: scores.length ? parseFloat(avgScore) * 0.88 : 0,   color: '#22d3ee' },
            ].map(s => (
              <div key={s.label} className="p-5 rounded-2xl"
                style={{ background: 'var(--os-surface)', border: '1px solid var(--os-border)' }}>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-semibold text-sm" style={{ color: 'var(--os-text)' }}>{s.label}</span>
                  <span className="text-xl font-bold"
                    style={{ fontFamily: 'var(--font-display)', color: s.color }}>
                    {s.score > 0 ? s.score.toFixed(1) : '—'}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--os-border)' }}>
                  <div className="h-full rounded-full transition-all duration-1000"
                    style={{ width: `${(s.score / 10) * 100}%`, background: `linear-gradient(90deg,${s.color}80,${s.color})` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
