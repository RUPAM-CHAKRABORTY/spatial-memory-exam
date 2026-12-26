import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DotGrid } from './components/DotGrid';
import { LogicQuestionCard } from './components/LogicQuestionCard';
import { ResultsScreen } from './components/ResultsScreen';
import { StartScreen } from './components/StartScreen';
import { StepTimerBar } from './components/StepTimerBar';
import { TopBar } from './components/TopBar';
import type {
  AppScreen,
  ExamPhase,
  ExamSummary,
  LogicAttempt,
  LogicQuestion,
  SeriesRecord,
} from './types/exam';
import {
  DEFAULT_EXAM_DURATION_S,
  DOT_BLINK_MS,
  LOGIC_INCORRECT_FEEDBACK_MS,
  LOGIC_QUESTION_MS,
  LOGIC_QUESTIONS_PER_ROUND,
  RECALL_INCORRECT_FEEDBACK_MS,
  RECALL_MS,
  SEQUENCE_LENGTH,
} from './utils/constants';
import {
  generateSeriesQuestions,
  generateTargetSequence,
} from './utils/questionGenerator';
import { Eraser, Eye, Target } from 'lucide-react';

function getInitialDurationFromUrl(): { seconds: number; isOverride: boolean } {
  if (typeof window === 'undefined') {
    return { seconds: DEFAULT_EXAM_DURATION_S, isOverride: false };
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('duration');
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 3600) {
      return { seconds: Math.round(parsed), isOverride: true };
    }
  }
  return { seconds: DEFAULT_EXAM_DURATION_S, isOverride: false };
}

function buildExamSummary(
  records: SeriesRecord[],
  durationSeconds: number
): ExamSummary {
  let dotScore = 0;
  let dotPossible = 0;
  let perfectSeriesCount = 0;
  let dotNotMarkedCount = 0;
  let seriesCompleted = 0;

  let logicScore = 0;
  let logicTotal = 0;
  let logicCorrect = 0;
  let logicIncorrect = 0;
  let logicNotMarked = 0;
  let responseTimeSum = 0;
  let responseTimeCount = 0;

  for (const s of records) {
    dotScore += s.dotPoints;
    dotPossible += SEQUENCE_LENGTH;
    dotNotMarkedCount += s.notMarkedSlots;
    if (s.completed) {
      seriesCompleted += 1;
      if (s.dotPoints === SEQUENCE_LENGTH) {
        perfectSeriesCount += 1;
      }
    }

    for (const a of s.logicAttempts) {
      logicTotal += 1;
      logicScore += a.points;
      if (a.outcome === 'correct') logicCorrect += 1;
      else if (a.outcome === 'incorrect') logicIncorrect += 1;
      else logicNotMarked += 1;

      if (a.responseTimeMs !== null) {
        responseTimeSum += a.responseTimeMs;
        responseTimeCount += 1;
      }
    }
  }

  const logicAccuracyPercent =
    logicTotal > 0 ? Math.round((logicCorrect / logicTotal) * 100) : 0;
  const logicAvgResponseMs =
    responseTimeCount > 0 ? Math.round(responseTimeSum / responseTimeCount) : null;

  return {
    totalScore: dotScore + logicScore,
    totalPossible: dotPossible + logicTotal,
    seriesAttempted: records.length,
    seriesCompleted,
    dotScore,
    dotPossible,
    perfectSeriesCount,
    dotNotMarkedCount,
    logicScore,
    logicTotal,
    logicCorrect,
    logicIncorrect,
    logicNotMarked,
    logicAccuracyPercent,
    logicAvgResponseMs,
    seriesRecords: records,
    durationSeconds,
  };
}

function evaluateRecall(
  targetSequence: number[],
  picked: number[]
): {
  userSequence: (number | null)[];
  dotMatches: boolean[];
  dotPoints: number;
  notMarkedSlots: number;
} {
  const userSequence: (number | null)[] = Array.from(
    { length: SEQUENCE_LENGTH },
    (_, i) => (i < picked.length ? picked[i] : null)
  );
  let dotPoints = 0;
  let notMarkedSlots = 0;
  const dotMatches = targetSequence.map((targetDot, idx) => {
    const u = userSequence[idx];
    if (u === null) {
      notMarkedSlots += 1;
      return false;
    }
    const match = u === targetDot;
    if (match) dotPoints += 1;
    return match;
  });
  return { userSequence, dotMatches, dotPoints, notMarkedSlots };
}

export function App() {
  const initialUrlCfg = useMemo(() => getInitialDurationFromUrl(), []);

  const [screen, setScreen] = useState<AppScreen>('start');
  const [durationSeconds, setDurationSeconds] = useState<number>(
    initialUrlCfg.seconds
  );

  // Active exam UI state
  const [globalSecondsRemaining, setGlobalSecondsRemaining] = useState<number>(
    initialUrlCfg.seconds
  );
  const [seriesNumber, setSeriesNumber] = useState<number>(1);
  const [roundIndex, setRoundIndex] = useState<number>(0); // 0..4
  const [phase, setPhase] = useState<ExamPhase>('dot-blink');
  const [targetSequence, setTargetSequence] = useState<number[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<LogicQuestion | null>(
    null
  );

  // Step timer state
  const [stepDurationMs, setStepDurationMs] = useState<number>(DOT_BLINK_MS);
  const [stepRemainingMs, setStepRemainingMs] = useState<number>(DOT_BLINK_MS);
  const [stepPaused, setStepPaused] = useState<boolean>(false);

  // Logic feedback / lock state
  const [logicLocked, setLogicLocked] = useState<boolean>(false);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState<number | null>(
    null
  );
  const [showIncorrectFeedback, setShowIncorrectFeedback] =
    useState<boolean>(false);

  // Recall state
  const [recallSelection, setRecallSelection] = useState<number[]>([]);
  const [recallFeedback, setRecallFeedback] = useState<{
    targetSequence: number[];
    userSequence: (number | null)[];
  } | null>(null);

  // Live score & final summary
  const [liveScore, setLiveScore] = useState<number>(0);
  const [summary, setSummary] = useState<ExamSummary | null>(null);

  // Refs to prevent stale closures & overlapping timers
  const examActiveRef = useRef<boolean>(false);
  const globalIntervalRef = useRef<number | null>(null);
  const stepIntervalRef = useRef<number | null>(null);
  const feedbackTimeoutRef = useRef<number | null>(null);
  const globalEndTimeRef = useRef<number>(0);
  const stepStartTimeRef = useRef<number>(0);
  const stepEndTimeRef = useRef<number>(0);

  const usedSignaturesRef = useRef<Set<string>>(new Set());
  const seriesRecordsRef = useRef<SeriesRecord[]>([]);
  const currentSeriesNumberRef = useRef<number>(1);
  const currentTargetRef = useRef<number[]>([]);
  const currentSeriesQuestionsRef = useRef<LogicQuestion[]>([]);
  const currentSeriesLogicRef = useRef<LogicAttempt[]>([]);
  const currentRoundRef = useRef<number>(0);
  const currentPhaseRef = useRef<ExamPhase>('dot-blink');
  const logicLockedRef = useRef<boolean>(false);
  const recallLockedRef = useRef<boolean>(false);
  const recallSelectionRef = useRef<number[]>([]);
  const liveScoreRef = useRef<number>(0);
  const durationSecondsRef = useRef<number>(initialUrlCfg.seconds);

  const clearStepTimer = useCallback(() => {
    if (stepIntervalRef.current !== null) {
      window.clearInterval(stepIntervalRef.current);
      stepIntervalRef.current = null;
    }
  }, []);

  const clearFeedbackTimeout = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      window.clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    if (globalIntervalRef.current !== null) {
      window.clearInterval(globalIntervalRef.current);
      globalIntervalRef.current = null;
    }
    clearStepTimer();
    clearFeedbackTimeout();
  }, [clearStepTimer, clearFeedbackTimeout]);

  const finishExam = useCallback(() => {
    if (!examActiveRef.current) return;
    examActiveRef.current = false;
    clearAllTimers();

    // Flush active in-progress series cleanly
    const inProgressTarget = currentTargetRef.current;
    if (inProgressTarget.length === SEQUENCE_LENGTH) {
      const alreadySaved = seriesRecordsRef.current.some(
        (r) => r.seriesNumber === currentSeriesNumberRef.current
      );
      if (!alreadySaved) {
        const partial =
          currentPhaseRef.current === 'recall'
            ? evaluateRecall(inProgressTarget, recallSelectionRef.current)
            : {
                userSequence: Array<number | null>(SEQUENCE_LENGTH).fill(null),
                dotMatches: Array<boolean>(SEQUENCE_LENGTH).fill(false),
                dotPoints: 0,
                notMarkedSlots: SEQUENCE_LENGTH,
              };

        seriesRecordsRef.current.push({
          seriesNumber: currentSeriesNumberRef.current,
          targetSequence: [...inProgressTarget],
          userSequence: partial.userSequence,
          dotMatches: partial.dotMatches,
          dotPoints: partial.dotPoints,
          notMarkedSlots: partial.notMarkedSlots,
          completed: currentPhaseRef.current === 'recall',
          logicAttempts: [...currentSeriesLogicRef.current],
        });
      }
    }

    const finalSummary = buildExamSummary(
      seriesRecordsRef.current,
      durationSecondsRef.current
    );
    setSummary(finalSummary);
    setGlobalSecondsRemaining(0);
    setScreen('results');
  }, [clearAllTimers]);

  // Ref for mutually recursive transition functions
  const startPhaseRef = useRef<(phase: ExamPhase, round: number) => void>(
    () => {}
  );
  const startSeriesRef = useRef<(seriesNum: number) => void>(() => {});

  const commitSeriesAndAdvance = useCallback(
    (picked: number[]) => {
      const target = currentTargetRef.current;
      const evaluation = evaluateRecall(target, picked);

      seriesRecordsRef.current.push({
        seriesNumber: currentSeriesNumberRef.current,
        targetSequence: [...target],
        userSequence: evaluation.userSequence,
        dotMatches: evaluation.dotMatches,
        dotPoints: evaluation.dotPoints,
        notMarkedSlots: evaluation.notMarkedSlots,
        completed: true,
        logicAttempts: [...currentSeriesLogicRef.current],
      });

      liveScoreRef.current += evaluation.dotPoints;
      setLiveScore(liveScoreRef.current);

      return evaluation;
    },
    []
  );

  const handleStepTimeout = useCallback(() => {
    if (!examActiveRef.current) return;
    clearStepTimer();
    const activePhase = currentPhaseRef.current;
    const round = currentRoundRef.current;

    if (activePhase === 'dot-blink') {
      startPhaseRef.current('logic-q1', round);
    } else if (activePhase === 'logic-q1' || activePhase === 'logic-q2') {
      if (logicLockedRef.current) return;
      logicLockedRef.current = true;
      setLogicLocked(true);

      const slot: 1 | 2 = activePhase === 'logic-q1' ? 1 : 2;
      const qIdx = round * LOGIC_QUESTIONS_PER_ROUND + (slot - 1);
      const q = currentSeriesQuestionsRef.current[qIdx];
      if (q) {
        currentSeriesLogicRef.current.push({
          questionId: q.id,
          seriesNumber: currentSeriesNumberRef.current,
          roundNumber: round + 1,
          slot,
          category: q.category,
          prompt: q.prompt,
          selectedIndex: null,
          correctIndex: q.correctIndex,
          outcome: 'not-marked',
          points: 0,
          responseTimeMs: null,
        });
      }

      if (activePhase === 'logic-q1') {
        startPhaseRef.current('logic-q2', round);
      } else if (round < SEQUENCE_LENGTH - 1) {
        startPhaseRef.current('dot-blink', round + 1);
      } else {
        startPhaseRef.current('recall', round);
      }
    } else if (activePhase === 'recall') {
      if (recallLockedRef.current) return;
      recallLockedRef.current = true;
      commitSeriesAndAdvance(recallSelectionRef.current);
      if (examActiveRef.current) {
        startSeriesRef.current(currentSeriesNumberRef.current + 1);
      }
    }
  }, [clearStepTimer, commitSeriesAndAdvance]);

  const beginStepTimer = useCallback(
    (durationMs: number) => {
      clearStepTimer();
      const now = performance.now();
      stepStartTimeRef.current = now;
      stepEndTimeRef.current = now + durationMs;
      setStepDurationMs(durationMs);
      setStepRemainingMs(durationMs);
      setStepPaused(false);

      stepIntervalRef.current = window.setInterval(() => {
        if (!examActiveRef.current) {
          clearStepTimer();
          return;
        }
        const remaining = stepEndTimeRef.current - performance.now();
        if (remaining <= 0) {
          setStepRemainingMs(0);
          handleStepTimeout();
        } else {
          setStepRemainingMs(remaining);
        }
      }, 50);
    },
    [clearStepTimer, handleStepTimeout]
  );

  const startPhase = useCallback(
    (nextPhase: ExamPhase, nextRound: number) => {
      if (!examActiveRef.current) return;
      clearStepTimer();
      clearFeedbackTimeout();

      currentPhaseRef.current = nextPhase;
      currentRoundRef.current = nextRound;
      setPhase(nextPhase);
      setRoundIndex(nextRound);

      setShowIncorrectFeedback(false);
      setSelectedOptionIndex(null);
      setRecallFeedback(null);

      if (nextPhase === 'dot-blink') {
        logicLockedRef.current = true;
        recallLockedRef.current = true;
        setLogicLocked(true);
        setCurrentQuestion(null);
        beginStepTimer(DOT_BLINK_MS);
      } else if (nextPhase === 'logic-q1' || nextPhase === 'logic-q2') {
        const slot = nextPhase === 'logic-q1' ? 0 : 1;
        const qIdx = nextRound * LOGIC_QUESTIONS_PER_ROUND + slot;
        const q = currentSeriesQuestionsRef.current[qIdx] ?? null;
        logicLockedRef.current = false;
        recallLockedRef.current = true;
        setLogicLocked(false);
        setCurrentQuestion(q);
        beginStepTimer(LOGIC_QUESTION_MS);
      } else {
        // recall
        logicLockedRef.current = true;
        recallLockedRef.current = false;
        recallSelectionRef.current = [];
        setLogicLocked(true);
        setCurrentQuestion(null);
        setRecallSelection([]);
        beginStepTimer(RECALL_MS);
      }
    },
    [beginStepTimer, clearFeedbackTimeout, clearStepTimer]
  );

  const startSeries = useCallback(
    (seriesNum: number) => {
      if (!examActiveRef.current) return;
      const newTarget = generateTargetSequence();
      const newQuestions = generateSeriesQuestions(
        SEQUENCE_LENGTH * LOGIC_QUESTIONS_PER_ROUND,
        usedSignaturesRef.current
      );

      currentSeriesNumberRef.current = seriesNum;
      currentTargetRef.current = newTarget;
      currentSeriesQuestionsRef.current = newQuestions;
      currentSeriesLogicRef.current = [];

      setSeriesNumber(seriesNum);
      setTargetSequence(newTarget);
      startPhase('dot-blink', 0);
    },
    [startPhase]
  );

  useEffect(() => {
    startPhaseRef.current = startPhase;
    startSeriesRef.current = startSeries;
  }, [startPhase, startSeries]);

  const startExam = useCallback(() => {
    clearAllTimers();
    examActiveRef.current = true;
    durationSecondsRef.current = durationSeconds;
    usedSignaturesRef.current = new Set();
    seriesRecordsRef.current = [];
    liveScoreRef.current = 0;

    setSummary(null);
    setLiveScore(0);
    setGlobalSecondsRemaining(durationSeconds);
    setScreen('exam');

    globalEndTimeRef.current = performance.now() + durationSeconds * 1000;
    globalIntervalRef.current = window.setInterval(() => {
      const remainingSec =
        (globalEndTimeRef.current - performance.now()) / 1000;
      if (remainingSec <= 0) {
        finishExam();
      } else {
        setGlobalSecondsRemaining(remainingSec);
      }
    }, 100);

    startSeries(1);
  }, [clearAllTimers, durationSeconds, finishExam, startSeries]);

  const handleRestart = useCallback(() => {
    clearAllTimers();
    setScreen('start');
    setSummary(null);
    setGlobalSecondsRemaining(durationSeconds);
  }, [clearAllTimers, durationSeconds]);

  const handleLogicSelect = useCallback(
    (optionIndex: number) => {
      if (!examActiveRef.current || logicLockedRef.current) return;
      const activePhase = currentPhaseRef.current;
      if (activePhase !== 'logic-q1' && activePhase !== 'logic-q2') return;

      // Immediate lock
      logicLockedRef.current = true;
      setLogicLocked(true);
      setSelectedOptionIndex(optionIndex);
      clearStepTimer();

      const elapsedMs = Math.min(
        LOGIC_QUESTION_MS,
        Math.max(0, Math.round(performance.now() - stepStartTimeRef.current))
      );

      const round = currentRoundRef.current;
      const slot: 1 | 2 = activePhase === 'logic-q1' ? 1 : 2;
      const qIdx = round * LOGIC_QUESTIONS_PER_ROUND + (slot - 1);
      const q = currentSeriesQuestionsRef.current[qIdx];
      if (!q) return;

      const isCorrect = optionIndex === q.correctIndex;
      currentSeriesLogicRef.current.push({
        questionId: q.id,
        seriesNumber: currentSeriesNumberRef.current,
        roundNumber: round + 1,
        slot,
        category: q.category,
        prompt: q.prompt,
        selectedIndex: optionIndex,
        correctIndex: q.correctIndex,
        outcome: isCorrect ? 'correct' : 'incorrect',
        points: isCorrect ? 1 : 0,
        responseTimeMs: elapsedMs,
      });

      const advance = () => {
        if (!examActiveRef.current) return;
        if (activePhase === 'logic-q1') {
          startPhase('logic-q2', round);
        } else if (round < SEQUENCE_LENGTH - 1) {
          startPhase('dot-blink', round + 1);
        } else {
          startPhase('recall', round);
        }
      };

      if (isCorrect) {
        liveScoreRef.current += 1;
        setLiveScore(liveScoreRef.current);
        advance();
      } else {
        // Pause step timer and show brief red "Incorrect" feedback
        setStepPaused(true);
        setShowIncorrectFeedback(true);
        feedbackTimeoutRef.current = window.setTimeout(() => {
          advance();
        }, LOGIC_INCORRECT_FEEDBACK_MS);
      }
    },
    [clearStepTimer, startPhase]
  );

  const handleRecallDotClick = useCallback(
    (dotIndex: number) => {
      if (!examActiveRef.current || recallLockedRef.current) return;
      if (currentPhaseRef.current !== 'recall') return;

      const current = recallSelectionRef.current;
      if (current.includes(dotIndex)) return;
      if (current.length >= SEQUENCE_LENGTH) return;

      const next = [...current, dotIndex];
      recallSelectionRef.current = next;
      setRecallSelection(next);

      // Auto-submit once 5 dots are selected
      if (next.length === SEQUENCE_LENGTH) {
        recallLockedRef.current = true;
        clearStepTimer();
        const target = currentTargetRef.current;
        const evaluation = commitSeriesAndAdvance(next);

        if (evaluation.dotPoints === SEQUENCE_LENGTH) {
          // Perfect 5/5 -> advance immediately
          if (examActiveRef.current) {
            startSeries(currentSeriesNumberRef.current + 1);
          }
        } else {
          // Brief incorrect-position visual indicator (~1s)
          setStepPaused(true);
          setRecallFeedback({
            targetSequence: [...target],
            userSequence: evaluation.userSequence,
          });
          feedbackTimeoutRef.current = window.setTimeout(() => {
            if (examActiveRef.current) {
              startSeries(currentSeriesNumberRef.current + 1);
            }
          }, RECALL_INCORRECT_FEEDBACK_MS);
        }
      }
    },
    [clearStepTimer, commitSeriesAndAdvance, startSeries]
  );

  const handleClearRecall = useCallback(() => {
    if (!examActiveRef.current || recallLockedRef.current) return;
    if (currentPhaseRef.current !== 'recall') return;
    recallSelectionRef.current = [];
    setRecallSelection([]);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      examActiveRef.current = false;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  if (screen === 'start') {
    return (
      <StartScreen
        durationSeconds={durationSeconds}
        isUrlOverride={initialUrlCfg.isOverride}
        onChangeDuration={(secs) => {
          setDurationSeconds(secs);
          setGlobalSecondsRemaining(secs);
        }}
        onStart={startExam}
      />
    );
  }

  if (screen === 'results' && summary) {
    return <ResultsScreen summary={summary} onRestart={handleRestart} />;
  }

  const activeDotIndex =
    phase === 'dot-blink' ? targetSequence[roundIndex] ?? null : null;

  const stepLabel =
    phase === 'dot-blink'
      ? `Dot ${roundIndex + 1} of ${SEQUENCE_LENGTH}`
      : phase === 'logic-q1'
      ? `Logic Question 1 · Round ${roundIndex + 1}`
      : phase === 'logic-q2'
      ? `Logic Question 2 · Round ${roundIndex + 1}`
      : `Recall Mapping · ${recallSelection.length}/${SEQUENCE_LENGTH} Selected`;

  const stepTone = showIncorrectFeedback
    ? 'rose'
    : recallFeedback
    ? 'rose'
    : phase === 'recall'
    ? 'amber'
    : 'cyan';

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0d12]">
      <TopBar
        globalSecondsRemaining={globalSecondsRemaining}
        seriesNumber={seriesNumber}
        roundNumber={roundIndex + 1}
        phase={phase}
        currentScore={liveScore}
        isDevDuration={durationSeconds !== DEFAULT_EXAM_DURATION_S}
      />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-slate-800/90 bg-[#11161f] p-6 shadow-2xl shadow-black/40 sm:p-8">
          {/* Distinct Step Timer */}
          <div className="mb-8">
            <StepTimerBar
              remainingMs={stepRemainingMs}
              durationMs={stepDurationMs}
              label={stepLabel}
              isPaused={stepPaused}
              tone={stepTone}
            />
          </div>

          {/* Phase Body */}
          {phase === 'dot-blink' && (
            <div className="flex flex-col items-center gap-6">
              <div className="flex flex-col items-center gap-1 text-center">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 sm:text-base">
                  <Eye className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span>Memorize the highlighted dot</span>
                </div>
                <p className="text-xs text-slate-400">
                  Position {roundIndex + 1} of {SEQUENCE_LENGTH} in this series
                </p>
              </div>

              <DotGrid mode="blink" activeDotIndex={activeDotIndex} disabled />

              <div className="flex items-center gap-2" aria-hidden="true">
                {Array.from({ length: SEQUENCE_LENGTH }, (_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === roundIndex
                        ? 'w-7 bg-sky-400'
                        : idx < roundIndex
                        ? 'w-3 bg-sky-400/40'
                        : 'w-3 bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {(phase === 'logic-q1' || phase === 'logic-q2') && currentQuestion && (
            <LogicQuestionCard
              question={currentQuestion}
              locked={logicLocked}
              selectedIndex={selectedOptionIndex}
              showIncorrectFeedback={showIncorrectFeedback}
              onSelect={handleLogicSelect}
            />
          )}

          {phase === 'recall' && (
            <div className="flex flex-col items-center gap-6">
              <div className="flex flex-col items-center gap-1 text-center">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 sm:text-base">
                  <Target className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span>Map the 5 dots in the exact order they blinked.</span>
                </div>
                {recallFeedback ? (
                  <p
                    id="recall-feedback-banner"
                    role="status"
                    className="text-xs font-medium text-rose-300"
                  >
                    Some positions were incorrect — starting next series...
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">
                    Auto-submits on the 5th selection · Partial credit awarded per exact position
                  </p>
                )}
              </div>

              <DotGrid
                mode="recall"
                selectedSequence={recallSelection}
                feedbackState={recallFeedback}
                disabled={Boolean(recallFeedback)}
                onDotClick={handleRecallDotClick}
              />

              <div className="flex w-full max-w-[360px] items-center justify-between pt-1 sm:max-w-[420px]">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  Selected: <strong className="text-slate-100">{recallSelection.length}</strong> / {SEQUENCE_LENGTH}
                </span>
                <button
                  id="clear-recall-btn"
                  type="button"
                  disabled={recallSelection.length === 0 || Boolean(recallFeedback)}
                  onClick={handleClearRecall}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#171e2a] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
