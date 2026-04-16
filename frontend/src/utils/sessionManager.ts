/**
 * InterviewOS — sessionManager.ts
 *
 * Client-side session persistence layer using localStorage.
 * Serialises the full interview state so the user can close the tab,
 * return hours later, and resume exactly where they left off.
 *
 * Design choices:
 *   - localStorage is synchronous and available server-free (no DB needed for Phase 1)
 *   - Keys are namespaced under "ios:" to avoid collisions
 *   - One "active" pointer key + per-session data keys
 *   - Data is JSON-serialised; large objects (whiteboard strokes) are capped
 */

import { ParsedResume, InterviewConfig, Question, Evaluation, Scorecard } from '../types';

// ─── Constants ────────────────────────────────────────────────────────────────

const NS = 'ios:';
const ACTIVE_KEY = `${NS}active_session_id`;
const SESSION_PREFIX = `${NS}session:`;
const HISTORY_KEY = `${NS}session_history`;
const MAX_HISTORY = 20;
const MAX_STROKE_EVENTS = 500; // cap whiteboard replay data size

// ─── Types ────────────────────────────────────────────────────────────────────

export type SessionStatus = 'active' | 'paused' | 'completed' | 'abandoned';

export interface QAPair {
  question: Question;
  answer: string;
  evaluation: Evaluation;
  answered_at: string;
}

export interface PersistedSession {
  id: string;
  status: SessionStatus;
  created_at: string;
  last_activity: string;
  completed_at?: string;

  // Resume & config
  parsed_resume: ParsedResume;
  config: InterviewConfig;

  // Interview progress
  questions: Question[];
  current_question_index: number;
  qa_pairs: QAPair[];
  total_questions: number;

  // Session metadata
  session_id: string;         // backend session ID
  target_company?: string;
  target_role?: string;
  interview_type: string;
  archetype: string;

  // Result
  scorecard?: Scorecard;

  // Optional: whiteboard state (Phase 2)
  whiteboard_events?: any[];
}

export interface SessionHistoryEntry {
  id: string;
  status: SessionStatus;
  created_at: string;
  last_activity: string;
  completed_at?: string;
  target_company?: string;
  target_role?: string;
  archetype: string;
  interview_type: string;
  progress: { answered: number; total: number };
  overall_score?: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sessionKey(id: string) {
  return `${SESSION_PREFIX}${id}`;
}

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    // Storage full — try to free space by pruning oldest sessions
    pruneOldSessions();
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      console.warn('[SessionManager] localStorage write failed after pruning', e);
      return false;
    }
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Create a new persisted session and mark it as active.
 */
export function createSession(params: {
  session_id: string;
  parsed_resume: ParsedResume;
  config: InterviewConfig;
  questions: Question[];
}): PersistedSession {
  const now = new Date().toISOString();
  const session: PersistedSession = {
    id: params.session_id,
    session_id: params.session_id,
    status: 'active',
    created_at: now,
    last_activity: now,
    parsed_resume: params.parsed_resume,
    config: params.config,
    questions: params.questions,
    current_question_index: 0,
    qa_pairs: [],
    total_questions: params.questions.length,
    target_company: params.config.targetCompany,
    target_role: params.config.targetRole,
    interview_type: params.config.interviewType,
    archetype: params.config.archetype,
  };

  safeWrite(sessionKey(session.id), session);
  safeWrite(ACTIVE_KEY, session.id);
  updateHistoryEntry(session);

  return session;
}

/**
 * Save (auto-save) the current session state.
 * Called every N seconds from useAutoSave hook.
 */
export function saveSession(session: PersistedSession): void {
  const updated: PersistedSession = {
    ...session,
    last_activity: new Date().toISOString(),
    // Cap whiteboard events to avoid quota errors
    whiteboard_events: session.whiteboard_events?.slice(-MAX_STROKE_EVENTS),
  };
  safeWrite(sessionKey(session.id), updated);
  updateHistoryEntry(updated);
}

/**
 * Load a specific session by ID.
 */
export function loadSession(id: string): PersistedSession | null {
  return safeRead<PersistedSession | null>(sessionKey(id), null);
}

/**
 * Load the most recently active session (for "continue where you left off").
 */
export function loadActiveSession(): PersistedSession | null {
  const activeId = safeRead<string | null>(ACTIVE_KEY, null);
  if (!activeId) return null;
  const session = loadSession(activeId);
  // Only return if genuinely resumable
  if (!session || session.status === 'completed' || session.status === 'abandoned') return null;
  return session;
}

/**
 * Mark a session as paused (user clicked "Exit & Resume Later").
 */
export function pauseSession(id: string): void {
  const session = loadSession(id);
  if (!session) return;
  const updated = { ...session, status: 'paused' as SessionStatus, last_activity: new Date().toISOString() };
  safeWrite(sessionKey(id), updated);
  // Clear active pointer so dashboard doesn't immediately resume
  if (safeRead<string | null>(ACTIVE_KEY, null) === id) {
    localStorage.removeItem(ACTIVE_KEY);
  }
  updateHistoryEntry(updated);
}

/**
 * Mark a session as completed and store the scorecard.
 */
export function completeSession(id: string, scorecard?: Scorecard): void {
  const session = loadSession(id);
  if (!session) return;
  const updated: PersistedSession = {
    ...session,
    status: 'completed',
    completed_at: new Date().toISOString(),
    last_activity: new Date().toISOString(),
    scorecard,
  };
  safeWrite(sessionKey(id), updated);
  if (safeRead<string | null>(ACTIVE_KEY, null) === id) {
    localStorage.removeItem(ACTIVE_KEY);
  }
  updateHistoryEntry(updated);
}

/**
 * Abandon a session (user deleted it from dashboard).
 */
export function abandonSession(id: string): void {
  const session = loadSession(id);
  if (!session) return;
  const updated = { ...session, status: 'abandoned' as SessionStatus };
  safeWrite(sessionKey(id), updated);
  if (safeRead<string | null>(ACTIVE_KEY, null) === id) {
    localStorage.removeItem(ACTIVE_KEY);
  }
  updateHistoryEntry(updated);
}

/**
 * Resume a paused session — set it back to active.
 */
export function resumeSession(id: string): PersistedSession | null {
  const session = loadSession(id);
  if (!session) return null;
  const updated = { ...session, status: 'active' as SessionStatus, last_activity: new Date().toISOString() };
  safeWrite(sessionKey(id), updated);
  safeWrite(ACTIVE_KEY, id);
  updateHistoryEntry(updated);
  return updated;
}

/**
 * Get the history index (lightweight entries, not full session data).
 */
export function getSessionHistory(): SessionHistoryEntry[] {
  return safeRead<SessionHistoryEntry[]>(HISTORY_KEY, []);
}

/**
 * Get all non-abandoned sessions as lightweight entries, sorted newest-first.
 */
export function getAllSessions(): SessionHistoryEntry[] {
  return getSessionHistory()
    .filter(e => e.status !== 'abandoned')
    .sort((a, b) => new Date(b.last_activity).getTime() - new Date(a.last_activity).getTime());
}

/**
 * Get active/paused sessions only (for "My Active Interviews").
 */
export function getActiveSessions(): SessionHistoryEntry[] {
  return getAllSessions().filter(e => e.status === 'active' || e.status === 'paused');
}

/**
 * Get completed sessions (for "Past Interviews").
 */
export function getCompletedSessions(): SessionHistoryEntry[] {
  return getAllSessions().filter(e => e.status === 'completed');
}

/**
 * Delete all data for a session.
 */
export function deleteSession(id: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(sessionKey(id));
  const history = getSessionHistory().filter(e => e.id !== id);
  safeWrite(HISTORY_KEY, history);
  if (safeRead<string | null>(ACTIVE_KEY, null) === id) {
    localStorage.removeItem(ACTIVE_KEY);
  }
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function updateHistoryEntry(session: PersistedSession): void {
  const entry: SessionHistoryEntry = {
    id: session.id,
    status: session.status,
    created_at: session.created_at,
    last_activity: session.last_activity,
    completed_at: session.completed_at,
    target_company: session.target_company,
    target_role: session.target_role,
    archetype: session.archetype,
    interview_type: session.interview_type,
    progress: {
      answered: session.qa_pairs.length,
      total: session.total_questions,
    },
    overall_score: session.scorecard?.overall_score,
  };

  const history = getSessionHistory();
  const idx = history.findIndex(e => e.id === session.id);
  if (idx >= 0) {
    history[idx] = entry;
  } else {
    history.unshift(entry);
  }

  // Keep history bounded
  safeWrite(HISTORY_KEY, history.slice(0, MAX_HISTORY));
}

function pruneOldSessions(): void {
  if (typeof window === 'undefined') return;
  const history = getSessionHistory();
  // Remove oldest completed/abandoned sessions first
  const toRemove = history
    .filter(e => e.status === 'completed' || e.status === 'abandoned')
    .slice(-5); // remove 5 oldest
  toRemove.forEach(e => localStorage.removeItem(sessionKey(e.id)));
}

// ─── Formatting helpers (used by UI) ─────────────────────────────────────────

export function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatProgress(answered: number, total: number): string {
  return `${answered}/${total} questions`;
}

export function progressPercent(answered: number, total: number): number {
  return total > 0 ? Math.round((answered / total) * 100) : 0;
}
