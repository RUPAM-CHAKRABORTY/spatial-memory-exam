import type { LogicQuestion, OddOneOutItem } from '../types/exam';
import { XCircle } from 'lucide-react';

interface LogicQuestionCardProps {
  question: LogicQuestion;
  locked: boolean;
  selectedIndex: number | null;
  showIncorrectFeedback: boolean;
  onSelect: (optionIndex: number) => void;
}

function ShapeSvg({ item }: { item: OddOneOutItem }) {
  const fill = item.filled ? '#e2e8f0' : 'none';
  const stroke = '#e2e8f0';
  const strokeWidth = 2.5;

  const dotCoords: Record<number, [number, number][]> = {
    0: [],
    1: [[24, 24]],
    2: [
      [19, 24],
      [29, 24],
    ],
    3: [
      [24, 18],
      [18, 28],
      [30, 28],
    ],
  };

  return (
    <svg
      viewBox="0 0 48 48"
      className="h-12 w-12 sm:h-14 sm:w-14"
      aria-hidden="true"
    >
      <g transform={`rotate(${item.rotation} 24 24)`}>
        {item.shape === 'circle' && (
          <circle cx="24" cy="24" r="16" fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        )}
        {item.shape === 'square' && (
          <rect
            x="9"
            y="9"
            width="30"
            height="30"
            rx="4"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        )}
        {item.shape === 'triangle' && (
          <polygon
            points="24,7 41,38 7,38"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        )}
        {item.shape === 'diamond' && (
          <polygon
            points="24,6 42,24 24,42 6,24"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        )}
      </g>
      {(dotCoords[item.dots] ?? []).map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="2.6" fill="#38bdf8" />
      ))}
    </svg>
  );
}

function SymmetryGrid({
  grid,
  axis,
}: {
  grid: boolean[][];
  axis: 'vertical' | 'horizontal';
}) {
  return (
    <div className="relative inline-flex rounded-xl border border-slate-700/80 bg-[#0d121a] p-3">
      <div className="grid grid-cols-4 gap-2">
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <div
              key={`${r}-${c}`}
              className={`h-9 w-9 rounded-md border transition-colors sm:h-11 sm:w-11 ${
                cell
                  ? 'border-sky-300/70 bg-sky-400'
                  : 'border-slate-800 bg-slate-900/90'
              }`}
            />
          ))
        )}
      </div>
      {/* Subtle mirror axis guide */}
      {axis === 'vertical' ? (
        <div
          className="pointer-events-none absolute top-2 bottom-2 left-1/2 w-px -translate-x-1/2 border-l border-dashed border-amber-300/50"
          aria-hidden="true"
        />
      ) : (
        <div
          className="pointer-events-none absolute right-2 left-2 top-1/2 h-px -translate-y-1/2 border-t border-dashed border-amber-300/50"
          aria-hidden="true"
        />
      )}
    </div>
  );
}

function MiniMatrix3x3({ grid, label }: { grid: boolean[][]; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="font-mono text-xs font-medium uppercase tracking-wider text-slate-400">
        {label}
      </span>
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-700/80 bg-[#0d121a] p-2.5">
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <div
              key={`${r}-${c}`}
              className={`h-7 w-7 rounded-md border sm:h-8 sm:w-8 ${
                cell
                  ? 'border-sky-300/70 bg-sky-400'
                  : 'border-slate-800 bg-slate-900/90'
              }`}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function LogicQuestionCard({
  question,
  locked,
  selectedIndex,
  showIncorrectFeedback,
  onSelect,
}: LogicQuestionCardProps) {
  const { payload, prompt, options } = question;
  const isBinary = options.length === 2;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <div className="flex min-h-[32px] flex-col items-center gap-1.5 text-center">
        <h2 className="text-lg font-semibold tracking-tight text-slate-100 sm:text-xl">
          {prompt}
        </h2>
        {showIncorrectFeedback && (
          <div
            id="incorrect-feedback-banner"
            role="status"
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-0.5 text-xs font-semibold text-rose-300"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Incorrect</span>
          </div>
        )}
      </div>

      {/* Visual Stimulus Area */}
      <div className="flex min-h-[168px] w-full items-center justify-center sm:min-h-[196px]">
        {payload.kind === 'symmetry' && (
          <SymmetryGrid grid={payload.grid} axis={payload.axis} />
        )}

        {payload.kind === 'odd-one-out' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {payload.items.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0d121a] px-4 py-3.5"
              >
                <ShapeSvg item={item} />
                <span className="font-mono text-xs font-semibold text-slate-400">
                  {options[idx]}
                </span>
              </div>
            ))}
          </div>
        )}

        {payload.kind === 'sequence' && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            {payload.tokens.map((tok, idx) => (
              <div
                key={idx}
                className="flex h-14 min-w-[56px] items-center justify-center rounded-xl border border-slate-700/80 bg-[#0d121a] px-3 font-mono text-xl font-bold text-slate-100 tabular-nums sm:h-16 sm:min-w-[64px] sm:text-2xl"
              >
                {tok}
              </div>
            ))}
            <div className="flex h-14 min-w-[56px] items-center justify-center rounded-xl border-2 border-dashed border-sky-400/70 bg-sky-500/10 px-3 font-mono text-xl font-bold text-sky-300 sm:h-16 sm:min-w-[64px] sm:text-2xl">
              ?
            </div>
          </div>
        )}

        {payload.kind === 'comparison' && (
          <div className="flex items-center justify-center gap-5 sm:gap-8">
            <MiniMatrix3x3 grid={payload.gridA} label="Grid A" />
            <div className="font-mono text-lg font-bold text-slate-600" aria-hidden="true">
              vs
            </div>
            <MiniMatrix3x3 grid={payload.gridB} label="Grid B" />
          </div>
        )}
      </div>

      {/* Answer Controls — Locked Immediately on Click */}
      <div
        key={question.id}
        className={`grid w-full max-w-md gap-3 ${
          isBinary ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {options.map((option, idx) => {
          const isSelected = selectedIndex === idx;
          const isWrongSelection = showIncorrectFeedback && isSelected;

          let btnClass =
            'flex h-12 items-center justify-center rounded-xl border font-mono text-base font-semibold transition-all duration-150 select-none sm:h-13';

          if (isWrongSelection) {
            btnClass +=
              ' border-rose-400 bg-rose-500/20 text-rose-200 shadow-[0_0_0_1px_rgba(244,63,94,0.4)]';
          } else if (locked) {
            btnClass +=
              ' cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-500';
          } else {
            btnClass +=
              ' cursor-pointer border-slate-700 bg-[#171e2a] text-slate-100 hover:border-sky-400 hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11161f]';
          }

          return (
            <button
              key={`${question.id}-opt-${idx}`}
              id={`logic-option-${idx}`}
              type="button"
              disabled={locked}
              onClick={(e) => {
                e.currentTarget.blur();
                if (!locked) onSelect(idx);
              }}
              className={btnClass}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}
