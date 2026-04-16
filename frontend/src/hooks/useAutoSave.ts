/**
 * InterviewOS — useAutoSave hook
 *
 * Provides automatic session persistence with:
 *   - Periodic saves every SAVE_INTERVAL ms (default 5s)
 *   - Immediate save on critical state changes (answer submitted)
 *   - Emergency save via pagehide event (tab close/navigate away)
 *   - beforeunload warning while interview is in progress
 *   - Visual save indicator state ("Saving…" → "Saved ✓" → idle)
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { saveSession, PersistedSession } from '../utils/sessionManager';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface UseAutoSaveOptions {
  /** Session object to persist. Pass null to disable. */
  session: PersistedSession | null;
  /** Whether an interview is actively in progress (enables beforeunload warning). */
  interviewInProgress: boolean;
  /** Save interval in ms. Default 5000. */
  intervalMs?: number;
  /** Called after each successful save (for UI feedback). */
  onSave?: () => void;
}

export function useAutoSave({
  session,
  interviewInProgress,
  intervalMs = 5000,
  onSave,
}: UseAutoSaveOptions) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const sessionRef = useRef<PersistedSession | null>(null);
  const savedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Keep ref in sync so emergency save has the latest state
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  // ── Core save function ────────────────────────────────────────────────────
  const doSave = useCallback((quiet = false) => {
    const s = sessionRef.current;
    if (!s || s.status === 'completed' || s.status === 'abandoned') return;

    if (!quiet) setSaveStatus('saving');

    try {
      saveSession(s);
      if (!quiet) {
        setSaveStatus('saved');
        onSave?.();
        // Reset to idle after 2.5s
        if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
        savedTimerRef.current = setTimeout(() => setSaveStatus('idle'), 2500);
      }
    } catch (err) {
      console.error('[AutoSave] Save failed:', err);
      if (!quiet) setSaveStatus('error');
    }
  }, [onSave]);

  // ── Periodic interval save ────────────────────────────────────────────────
  useEffect(() => {
    if (!session) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => doSave(false), intervalMs);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [session, intervalMs, doSave]);

  // ── Emergency save on pagehide (tab close, navigate away) ─────────────────
  useEffect(() => {
    const handlePageHide = () => doSave(true);
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [doSave]);

  // ── beforeunload warning while interview is in progress ──────────────────
  useEffect(() => {
    if (!interviewInProgress) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Save silently first
      doSave(true);
      // Then warn
      e.preventDefault();
      e.returnValue = 'Your interview is in progress and has been auto-saved. Leave anyway?';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [interviewInProgress, doSave]);

  // ── Cleanup ───────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return {
    saveStatus,
    /** Call this immediately after a critical state change (e.g. answer submitted). */
    saveNow: () => doSave(false),
  };
}
