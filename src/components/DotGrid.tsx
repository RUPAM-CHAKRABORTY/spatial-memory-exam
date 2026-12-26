import { GRID_COLS, TOTAL_DOTS } from '../utils/constants';

interface DotGridProps {
  mode: 'blink' | 'recall';
  activeDotIndex?: number | null;
  selectedSequence?: number[];
  feedbackState?: {
    targetSequence: number[];
    userSequence: (number | null)[];
  } | null;
  disabled?: boolean;
  onDotClick?: (index: number) => void;
}

export function DotGrid({
  mode,
  activeDotIndex = null,
  selectedSequence = [],
  feedbackState = null,
  disabled = false,
  onDotClick,
}: DotGridProps) {
  const dots = Array.from({ length: TOTAL_DOTS }, (_, i) => i);

  return (
    <div
      className="mx-auto grid w-full max-w-[360px] gap-4 sm:max-w-[420px] sm:gap-5"
      style={{ gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))` }}
      role="grid"
      aria-label="4 by 5 spatial dot grid"
    >
      {dots.map((dotIndex) => {
        const isBlinkTarget = mode === 'blink' && activeDotIndex === dotIndex;
        const selectedPos = mode === 'recall' ? selectedSequence.indexOf(dotIndex) : -1;
        const isSelected = selectedPos !== -1;

        let feedbackKind: 'none' | 'correct' | 'wrong' | 'missed' = 'none';
        let feedbackLabel: string | null = null;

        if (feedbackState) {
          const userPos = feedbackState.userSequence.indexOf(dotIndex);
          const targetPos = feedbackState.targetSequence.indexOf(dotIndex);
          if (userPos !== -1) {
            feedbackLabel = String(userPos + 1);
            if (feedbackState.targetSequence[userPos] === dotIndex) {
              feedbackKind = 'correct';
            } else {
              feedbackKind = 'wrong';
            }
          } else if (targetPos !== -1) {
            feedbackKind = 'missed';
          }
        }

        const isInteractive = mode === 'recall' && !disabled && !feedbackState;

        let circleClass =
          'relative flex aspect-square w-full items-center justify-center rounded-full border-2 font-mono text-base font-bold transition-all duration-150 select-none sm:text-lg';

        if (mode === 'blink') {
          if (isBlinkTarget) {
            circleClass +=
              ' border-sky-200 bg-sky-400 text-slate-950 animate-dot-pulse';
          } else {
            circleClass += ' border-slate-700/80 bg-slate-800/50';
          }
        } else if (feedbackState) {
          if (feedbackKind === 'correct') {
            circleClass +=
              ' border-emerald-300 bg-emerald-500 text-slate-950 shadow-[0_0_20px_rgba(52,211,153,0.45)]';
          } else if (feedbackKind === 'wrong') {
            circleClass +=
              ' border-rose-300 bg-rose-500 text-white animate-dot-shake shadow-[0_0_20px_rgba(244,63,94,0.45)]';
          } else if (feedbackKind === 'missed') {
            circleClass += ' border-emerald-500/60 border-dashed bg-emerald-500/10 text-emerald-300';
          } else {
            circleClass += ' border-slate-800 bg-slate-900/50 opacity-60';
          }
        } else if (isSelected) {
          circleClass +=
            ' border-sky-200 bg-sky-400 text-slate-950 shadow-[0_0_18px_rgba(56,189,248,0.4)]';
        } else if (isInteractive) {
          circleClass +=
            ' cursor-pointer border-slate-600/90 bg-slate-800/70 hover:border-sky-400 hover:bg-slate-700/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11161f]';
        } else {
          circleClass += ' border-slate-800 bg-slate-800/40';
        }

        const displayText = feedbackState
          ? feedbackLabel
          : isSelected
          ? String(selectedPos + 1)
          : null;

        return (
          <button
            key={dotIndex}
            id={`dot-${dotIndex}`}
            type="button"
            disabled={!isInteractive}
            onClick={() => isInteractive && onDotClick?.(dotIndex)}
            className={circleClass}
            aria-label={
              mode === 'recall'
                ? isSelected
                  ? `Selected dot position ${selectedPos + 1}`
                  : `Grid dot`
                : isBlinkTarget
                ? `Active target dot`
                : `Grid dot`
            }
          >
            {displayText && <span className="tabular-nums">{displayText}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface MiniDotGridProps {
  sequence: (number | null)[];
  compareTo?: number[];
  variant: 'target' | 'user';
}

export function MiniDotGrid({ sequence, compareTo, variant }: MiniDotGridProps) {
  const dots = Array.from({ length: TOTAL_DOTS }, (_, i) => i);

  return (
    <div
      className="grid w-[124px] gap-1.5"
      style={{ gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))` }}
      aria-label={variant === 'target' ? 'Target dot pattern' : 'Your mapped pattern'}
    >
      {dots.map((dotIndex) => {
        const pos = sequence.indexOf(dotIndex);
        const isPicked = pos !== -1;

        let classes =
          'flex aspect-square w-full items-center justify-center rounded-full border font-mono text-[10px] font-bold leading-none';

        if (!isPicked) {
          classes += ' border-slate-800 bg-slate-900/70 text-transparent';
        } else if (variant === 'target') {
          classes += ' border-sky-300/80 bg-sky-400/90 text-slate-950';
        } else {
          const isExactMatch = compareTo ? compareTo[pos] === dotIndex : false;
          classes += isExactMatch
            ? ' border-emerald-300/90 bg-emerald-400 text-slate-950'
            : ' border-rose-300/90 bg-rose-500 text-white';
        }

        return (
          <div key={dotIndex} className={classes}>
            {isPicked ? pos + 1 : ''}
          </div>
        );
      })}
    </div>
  );
}
