interface StepTimerBarProps {
  remainingMs: number;
  durationMs: number;
  label: string;
  isPaused?: boolean;
  tone?: 'cyan' | 'amber' | 'rose';
}

export function StepTimerBar({
  remainingMs,
  durationMs,
  label,
  isPaused = false,
  tone = 'cyan',
}: StepTimerBarProps) {
  const clampedMs = Math.max(0, Math.min(durationMs, remainingMs));
  const pct = durationMs > 0 ? (clampedMs / durationMs) * 100 : 0;
  const secondsDisplay = (clampedMs / 1000).toFixed(1);

  const isLow = clampedMs <= Math.min(2000, durationMs * 0.3);
  const barColor =
    tone === 'rose'
      ? 'bg-rose-500'
      : tone === 'amber' || isLow
      ? 'bg-amber-400'
      : 'bg-sky-400';

  const textColor =
    tone === 'rose'
      ? 'text-rose-300'
      : tone === 'amber' || isLow
      ? 'text-amber-300'
      : 'text-sky-300';

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium uppercase tracking-wider text-slate-400">
          {label}
          {isPaused ? ' · Paused' : ''}
        </span>
        <span
          id="step-timer-value"
          className={`font-mono font-semibold tabular-nums ${textColor}`}
        >
          {secondsDisplay}s
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
        <div
          className={`h-full rounded-full ${barColor} transition-[width] duration-75 ease-linear`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
