import type { ExamPhase } from '../types/exam';
import { formatTimeMMSS } from '../utils/questionGenerator';
import { Clock } from 'lucide-react';

interface TopBarProps {
  globalSecondsRemaining: number;
  seriesNumber: number;
  roundNumber: number;
  phase: ExamPhase;
  currentScore: number;
  isDevDuration: boolean;
}

const PHASE_LABELS: Record<ExamPhase, string> = {
  'dot-blink': 'Dot Blink',
  'logic-q1': 'Logic Q1',
  'logic-q2': 'Logic Q2',
  recall: 'Recall Mapping',
};

export function TopBar({
  globalSecondsRemaining,
  seriesNumber,
  roundNumber,
  phase,
  currentScore,
  isDevDuration,
}: TopBarProps) {
  const isCritical = globalSecondsRemaining <= 30;
  const isWarning = globalSecondsRemaining <= 120 && !isCritical;

  const timerTone = isCritical
    ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
    : isWarning
    ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
    : 'text-slate-100 border-slate-700/70 bg-[#171e2a]';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0a0d12]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <span className="font-mono text-xs uppercase tracking-wider text-slate-400">
              Series
            </span>
            <span className="font-mono text-base font-semibold text-white tabular-nums">
              {seriesNumber}
            </span>
          </div>

          <span className="h-4 w-px bg-slate-800" aria-hidden="true" />

          <div className="text-sm text-slate-300 tabular-nums">
            {phase === 'recall' ? (
              <span className="font-medium text-cyan-300">Final Recall</span>
            ) : (
              <span>
                <span className="text-slate-400">Round </span>
                <span className="font-mono font-semibold text-slate-100">
                  {roundNumber}/5
                </span>
              </span>
            )}
          </div>

          <span className="hidden rounded-md border border-slate-700/70 bg-slate-900/90 px-2 py-0.5 text-xs font-medium text-slate-300 sm:inline-block">
            {PHASE_LABELS[phase]}
          </span>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-4">
          <div
            className="hidden items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-400 sm:flex"
            aria-label={`Current score ${currentScore} points`}
          >
            <span>Score</span>
            <span className="font-mono font-semibold text-slate-100 tabular-nums">
              {currentScore}
            </span>
          </div>

          <div
            id="global-timer"
            role="timer"
            aria-live="off"
            aria-label="Global exam countdown timer"
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-base font-bold tracking-tight tabular-nums transition-colors sm:text-lg ${timerTone}`}
          >
            <Clock className="h-4 w-4 opacity-80" aria-hidden="true" />
            <span>{formatTimeMMSS(globalSecondsRemaining)}</span>
            {isDevDuration && (
              <span className="ml-0.5 rounded bg-amber-500/20 px-1 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                Test
              </span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
