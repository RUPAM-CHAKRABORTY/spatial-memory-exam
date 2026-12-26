import { useState } from 'react';
import {
  ArrowRight,
  Clock,
  Eye,
  Grid2x2,
  Lock,
  Settings2,
  Sparkles,
  Target,
} from 'lucide-react';
import { DEV_DURATION_PRESETS } from '../utils/constants';
import { formatTimeMMSS } from '../utils/questionGenerator';

interface StartScreenProps {
  durationSeconds: number;
  isUrlOverride: boolean;
  onChangeDuration: (seconds: number) => void;
  onStart: () => void;
}

export function StartScreen({
  durationSeconds,
  isUrlOverride,
  onChangeDuration,
  onStart,
}: StartScreenProps) {
  const [showDevPanel, setShowDevPanel] = useState(isUrlOverride);

  const rules = [
    {
      icon: Clock,
      title: `${formatTimeMMSS(durationSeconds)} Total Duration`,
      description:
        'A continuous global countdown runs at the top. Complete as many series as you can before 00:00.',
    },
    {
      icon: Eye,
      title: '5s Dot Blink',
      description:
        'Memorize each highlighted dot in the 4×5 grid. Five unique dots blink sequentially per series.',
    },
    {
      icon: Grid2x2,
      title: '6s Logic Questions',
      description:
        'After every dot, solve two quick pattern questions (6s each). Timeouts count as Not Marked.',
    },
    {
      icon: Target,
      title: '10s Recall Mapping',
      description:
        'After 5 rounds, map all 5 dots in exact order. Earn +1 partial credit per exact position match.',
    },
    {
      icon: Lock,
      title: 'Strictly Forward-Only',
      description:
        'No back buttons and no changing answers once clicked. Each series advances automatically.',
    },
  ];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-4 py-5 sm:px-6 sm:py-6">
      <div className="rounded-2xl border border-slate-800/90 bg-[#11161f] p-5 shadow-2xl shadow-black/40 sm:p-6">
        <div className="mb-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-sky-400">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cognitive Assessment</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Dual-Task Spatial Memory &amp; Logic Exam
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            Track a 5-dot sequence on a 4×5 grid while solving rapid pattern logic
            questions between each dot. Stay focused—the timer runs continuously.
          </p>
        </div>

        <ul className="mb-5 grid gap-2.5 sm:grid-cols-2">
          {rules.map(({ icon: Icon, title, description }, idx) => (
            <li
              key={title}
              className={`rounded-xl border border-slate-800/90 bg-[#0d121a] p-3 ${
                idx === rules.length - 1 ? 'sm:col-span-2' : ''
              }`}
            >
              <div className="mb-1 flex items-center gap-2">
                <Icon className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                {description}
              </p>
            </li>
          ))}
        </ul>

        <div className="mb-5 rounded-xl border border-slate-800/70 bg-slate-900/50 px-3.5 py-2.5 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">Scoring:</span> +1 point
          for each correct logic question and +1 point for each dot placed in its
          exact sequence position (0–5 per series). Incorrect and timed-out items
          score 0 points.
        </div>

        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            id="start-exam-btn"
            type="button"
            onClick={onStart}
            className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-400 px-7 text-sm font-semibold text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11161f]"
          >
            <span>Start Exam</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            id="toggle-dev-duration-btn"
            type="button"
            onClick={() => setShowDevPanel((prev) => !prev)}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:text-slate-300"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Test timer: {formatTimeMMSS(durationSeconds)}
            </span>
          </button>
        </div>

        {showDevPanel && (
          <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-amber-300">
                Developer / Testing Duration Override
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                ?duration=60
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {DEV_DURATION_PRESETS.map((preset) => {
                const active = durationSeconds === preset.seconds;
                return (
                  <button
                    key={preset.seconds}
                    id={`duration-preset-${preset.seconds}`}
                    type="button"
                    onClick={() => onChangeDuration(preset.seconds)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
