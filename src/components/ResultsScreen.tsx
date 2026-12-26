import type { ExamSummary } from '../types/exam';
import { MiniDotGrid } from './DotGrid';
import { formatTimeMMSS } from '../utils/questionGenerator';
import {
  Award,
  CheckCircle2,
  Clock,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';

interface ResultsScreenProps {
  summary: ExamSummary;
  onRestart: () => void;
}

export function ResultsScreen({ summary, onRestart }: ResultsScreenProps) {
  const avgSec =
    summary.logicAvgResponseMs !== null
      ? `${(summary.logicAvgResponseMs / 1000).toFixed(2)}s`
      : '—';

  const scorePct =
    summary.totalPossible > 0
      ? Math.round((summary.totalScore / summary.totalPossible) * 100)
      : 0;

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="rounded-2xl border border-slate-800/90 bg-[#11161f] p-6 shadow-2xl shadow-black/40 sm:p-8">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-sky-400">
              <Award className="h-4 w-4" aria-hidden="true" />
              <span>Assessment Complete</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Final Performance Report
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Exam duration: <span className="font-mono text-slate-200">{formatTimeMMSS(summary.durationSeconds)}</span> ·{' '}
              <span className="font-mono text-slate-200">{summary.seriesCompleted}</span> series completed ({summary.seriesAttempted} attempted)
            </p>
          </div>

          <button
            id="restart-exam-btn"
            type="button"
            onClick={onRestart}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-400 px-5 text-sm font-semibold text-slate-950 transition-all hover:bg-sky-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11161f]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Restart 15-Min Exam</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <section
          className="mt-6 grid gap-4 sm:grid-cols-3"
          aria-label="Score summary metrics"
        >
          {/* Total Score */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0d121a] p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Total Score
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                id="total-score-value"
                className="font-mono text-3xl font-bold text-white tabular-nums"
              >
                {summary.totalScore}
              </span>
              <span className="font-mono text-sm text-slate-500 tabular-nums">
                / {summary.totalPossible}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-400 tabular-nums">
              Overall efficiency: <span className="font-mono text-slate-200">{scorePct}%</span>
            </div>
          </div>

          {/* Dot Sequence Score */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0d121a] p-5">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
              <Target className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Dot Sequence Score</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                id="dot-score-value"
                className="font-mono text-3xl font-bold text-sky-300 tabular-nums"
              >
                {summary.dotScore}
              </span>
              <span className="font-mono text-sm text-slate-500 tabular-nums">
                / {summary.dotPossible}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>
                Perfect 5/5:{' '}
                <strong className="font-mono text-emerald-300">
                  {summary.perfectSeriesCount}
                </strong>
              </span>
              <span>
                Not Marked:{' '}
                <strong className="font-mono text-amber-300">
                  {summary.dotNotMarkedCount}
                </strong>
              </span>
            </div>
          </div>

          {/* Logic Question Score */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0d121a] p-5">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Logic Question Score</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                id="logic-score-value"
                className="font-mono text-3xl font-bold text-emerald-300 tabular-nums"
              >
                {summary.logicScore}
              </span>
              <span className="font-mono text-sm text-slate-500 tabular-nums">
                / {summary.logicTotal}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>
                Acc:{' '}
                <strong className="font-mono text-slate-200">
                  {summary.logicAccuracyPercent}%
                </strong>
              </span>
              <span>
                Avg:{' '}
                <strong className="font-mono text-slate-200">{avgSec}</strong>
              </span>
            </div>
          </div>
        </section>

        {/* Logic Detailed Breakdown */}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-800/70 bg-slate-900/40 px-4 py-3 text-xs sm:text-sm">
          <div className="flex items-center gap-1.5 text-slate-300 tabular-nums">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Correct:</span>
            <strong className="font-mono text-emerald-300">
              {summary.logicCorrect}
            </strong>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300 tabular-nums">
            <XCircle className="h-4 w-4 text-rose-400" aria-hidden="true" />
            <span>Incorrect:</span>
            <strong className="font-mono text-rose-300">
              {summary.logicIncorrect}
            </strong>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300 tabular-nums">
            <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Not Marked:</span>
            <strong className="font-mono text-amber-300">
              {summary.logicNotMarked}
            </strong>
          </div>
        </div>

        {/* Series-by-Series Review */}
        <section className="mt-8" aria-label="Series by series review">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Series-by-Series Review
            </h2>
            <span className="text-xs text-slate-500">
              Scroll to inspect target vs. mapped dot order
            </span>
          </div>

          {summary.seriesRecords.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#0d121a] p-8 text-center text-sm text-slate-400">
              No series data recorded.
            </div>
          ) : (
            <div className="custom-scrollbar max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {summary.seriesRecords.map((record) => {
                const logicPts = record.logicAttempts.reduce(
                  (sum, a) => sum + a.points,
                  0
                );
                const logicNM = record.logicAttempts.filter(
                  (a) => a.outcome === 'not-marked'
                ).length;

                return (
                  <div
                    key={record.seriesNumber}
                    className="rounded-xl border border-slate-800/90 bg-[#0d121a] p-4 sm:p-5"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-white">
                          Series {record.seriesNumber}
                        </span>
                        {!record.completed && (
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                            Cutoff before recall
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                        <span className="text-slate-400">
                          Dots:{' '}
                          <strong
                            className={`font-mono ${
                              record.dotPoints === 5
                                ? 'text-emerald-300'
                                : 'text-sky-300'
                            }`}
                          >
                            {record.dotPoints}/5
                          </strong>
                        </span>
                        <span className="text-slate-400">
                          Logic:{' '}
                          <strong className="font-mono text-slate-100">
                            {logicPts}/{record.logicAttempts.length}
                          </strong>
                          {logicNM > 0 && (
                            <span className="ml-1 text-amber-300">
                              ({logicNM} NM)
                            </span>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                      {/* Visual Mini Grids */}
                      <div className="flex flex-wrap items-center gap-6">
                        <div>
                          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                            Target Sequence
                          </div>
                          <MiniDotGrid
                            sequence={record.targetSequence}
                            variant="target"
                          />
                        </div>
                        <div>
                          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                            Your Mapping
                          </div>
                          <MiniDotGrid
                            sequence={record.userSequence}
                            compareTo={record.targetSequence}
                            variant="user"
                          />
                        </div>
                      </div>

                      {/* Slot-by-slot comparison */}
                      <div className="flex flex-wrap gap-2">
                        {record.targetSequence.map((targetDot, slotIdx) => {
                          const userDot = record.userSequence[slotIdx];
                          const isMatch = userDot !== null && userDot === targetDot;
                          const isNotMarked = userDot === null;

                          return (
                            <div
                              key={slotIdx}
                              className={`flex min-w-[68px] flex-col items-center rounded-lg border px-2.5 py-2 text-center font-mono text-[11px] tabular-nums ${
                                isMatch
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                  : isNotMarked
                                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                              }`}
                            >
                              <span className="text-[10px] uppercase text-slate-400">
                                Pos {slotIdx + 1}
                              </span>
                              <span className="mt-0.5 font-semibold">
                                {isMatch
                                  ? '+1'
                                  : isNotMarked
                                  ? 'NM'
                                  : '0'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
