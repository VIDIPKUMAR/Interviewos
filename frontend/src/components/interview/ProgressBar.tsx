/**
 * InterviewOS — ProgressBar
 *
 * Reusable progress bar for the interview flow.
 * Displays steps (Upload → Configure → Interview → Results)
 * with completion state, current step highlight, and optional
 * save status + exit controls.
 */

import { LogOut, Save } from 'lucide-react';
import AutoSaveIndicator from './AutoSaveIndicator';
import { SaveStatus } from '../../hooks/useAutoSave';

interface Step {
  label: string;
  key: string;
}

interface ProgressBarProps {
  steps: Step[];
  currentIndex: number;        // 0-based index of active step
  /** Optional: shown as "Q3/8" in the top bar during interview */
  questionProgress?: { current: number; total: number } | null;
  /** Auto-save state for the indicator pill */
  saveStatus?: SaveStatus;
  lastSaved?: Date | null;
  /** Show "Save & Exit" button — only during active interview */
  showExitButton?: boolean;
  onExitAndSave?: () => void;
}

const DEFAULT_STEPS: Step[] = [
  { label: 'Resume', key: 'upload' },
  { label: 'Configure', key: 'configure' },
  { label: 'Interview', key: 'interview' },
  { label: 'Results', key: 'results' },
];

export default function ProgressBar({
  steps = DEFAULT_STEPS,
  currentIndex,
  questionProgress,
  saveStatus = 'idle',
  lastSaved,
  showExitButton = false,
  onExitAndSave,
}: ProgressBarProps) {
  return (
    <div
      className="sticky top-[52px] z-30 flex items-center justify-between px-4 sm:px-6 py-2"
      style={{
        background: 'rgba(10,10,15,0.92)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid var(--os-border)',
        minHeight: 40,
      }}
    >
      {/* Step indicators */}
      <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
        {steps.map((step, i) => {
          const isDone    = i < currentIndex;
          const isCurrent = i === currentIndex;
          const isFuture  = i > currentIndex;

          return (
            <div key={step.key} className="flex items-center gap-1 flex-shrink-0">
              <div
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono transition-all"
                style={{
                  background: isCurrent
                    ? 'rgba(99,102,241,0.18)'
                    : 'transparent',
                  color: isDone
                    ? '#10b981'
                    : isCurrent
                    ? '#818cf8'
                    : '#334155',
                  border: isCurrent
                    ? '1px solid rgba(99,102,241,0.3)'
                    : '1px solid transparent',
                }}
              >
                {isDone && <span className="text-green-400">✓</span>}
                <span className="hidden sm:inline">{step.label}</span>
                {/* Mobile: show step number */}
                <span className="sm:hidden">{i + 1}</span>
              </div>
              {i < steps.length - 1 && (
                <span className="text-[10px]" style={{ color: '#1e1e2e' }}>›</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Right: question counter + save indicator + exit */}
      <div className="flex items-center gap-3 flex-shrink-0 ml-3">
        {questionProgress && (
          <div
            className="text-xs font-mono px-2 py-0.5 rounded-lg"
            style={{ color: '#64748b', background: 'rgba(255,255,255,0.03)' }}
          >
            Q{questionProgress.current}/{questionProgress.total}
          </div>
        )}

        {saveStatus !== 'idle' || lastSaved ? (
          <AutoSaveIndicator status={saveStatus} lastSaved={lastSaved} />
        ) : null}

        {showExitButton && onExitAndSave && (
          <button
            onClick={onExitAndSave}
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all hover:bg-white/5"
            style={{ border: '1px solid var(--os-border)', color: '#64748b' }}
            title="Save progress and return to My Interviews"
          >
            <Save size={11} />
            <span className="hidden sm:inline">Save & Exit</span>
            <LogOut size={11} className="sm:hidden" />
          </button>
        )}
      </div>
    </div>
  );
}
