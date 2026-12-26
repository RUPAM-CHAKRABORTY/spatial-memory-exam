import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  RotateCcw,
  Clock,
  XCircle,
  AlertCircle,
  Brain,
  Grid3X3,
  Zap,
  ShieldAlert,
  ArrowRight,
  Flag,
  Trash2,
  Trophy,
  BarChart3,
} from 'lucide-react';

// ============================================================================
// CONSTANTS & TIMING CONFIGURATION
// ============================================================================
const GRID_ROWS = 4;
const GRID_COLS = 5;
const TOTAL_DOTS = GRID_ROWS * GRID_COLS; // 20 dots
const DOTS_PER_SERIES = 5;

const DOT_BLINK_MS = 5000;      // 5 seconds
const LOGIC_QUESTION_MS = 6000; // 6 seconds
const RECALL_PHASE_MS = 10000;  // 10 seconds

const LOGIC_FEEDBACK_MS = 800;  // Brief pause on incorrect logic answer
const RECALL_FEEDBACK_MS = 1000; // Brief pause on imperfect recall

const DURATION_PRESETS = [
  { label: '15 Min (Exam)', minutes: 15 },
  { label: '3 Min (Quick)', minutes: 3 },
  { label: '1 Min (Test)', minutes: 1 },
];

// ============================================================================
// TYPES
// ============================================================================
type Screen = 'start' | 'exam' | 'results';
type Phase = 'dot_blink' | 'logic_1' | 'logic_2' | 'recall';

interface SymmetryQuestion {
  type: 'symmetry';
  prompt: string;
  grid: boolean[];
  options: string[];
  correctIndex: number;
}

interface OddOneOutTile {
  grid: boolean[];
  isOdd: boolean;
}

interface OddOneOutQuestion {
  type: 'odd_one_out';
  prompt: string;
  tiles: OddOneOutTile[];
  options: string[];
  correctIndex: number;
}

interface SequenceQuestion {
  type: 'sequence';
  prompt: string;
  sequenceDisplay: string[];
  options: string[];
  correctIndex: number;
}

type LogicQuestion = SymmetryQuestion | OddOneOutQuestion | SequenceQuestion;

type FeedbackState =
  | {
      type: 'logic_incorrect';
      selectedIndex: number;
      correctIndex: number;
    }
  | {
      type: 'recall_feedback';
      correctCount: number;
      userSequence: number[];
      targetSequence: number[];
    }
  | null;

interface LogicResult {
  series: number;
  round: number;
  qNum: 1 | 2;
  status: 'correct' | 'incorrect' | 'not_marked';
  responseTimeMs: number | null;
}

interface SeriesResult {
  series: number;
  targetDots: number[];
  userSequence: number[];
  correctCount: number;
  notMarkedCount: number;
  timedOut: boolean;
}

// ============================================================================
// HELPER FUNCTIONS: RANDOMIZATION & QUESTION GENERATORS
// ============================================================================

/**
 * Picks `count` unique random indices from 0 to `max - 1`.
 */
function pickUniqueIndices(count: number, max: number): number[] {
  const pool = Array.from({ length: max }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/**
 * Shuffles an array and returns a new copy.
 */
function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generator 1: Visual 4x4 Grid Vertical Symmetry Check
 */
function generateSymmetryQuestion(): SymmetryQuestion {
  const isSymmetrical = Math.random() < 0.5;
  const grid: boolean[] = Array(16).fill(false);

  // Fill left half (cols 0 and 1) randomly, ensuring at least 3 active cells
  let activeLeft = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      if (Math.random() < 0.48) {
        grid[r * 4 + c] = true;
        grid[r * 4 + (3 - c)] = true;
        activeLeft++;
      }
    }
  }
  if (activeLeft < 3) {
    // Guarantee visual richness
    const fallbackCells: [number, number][] = [
      [0, 0],
      [1, 1],
      [2, 0],
      [3, 1],
    ];
    fallbackCells.forEach(([r, c]) => {
      grid[r * 4 + c] = true;
      grid[r * 4 + (3 - c)] = true;
    });
  }

  if (!isSymmetrical) {
    // Flip 1 or 2 cells on the right half to break vertical symmetry clearly
    const flips = Math.random() < 0.5 ? 1 : 2;
    const rightIndices = [2, 3, 6, 7, 10, 11, 14, 15];
    const chosen = pickUniqueIndices(flips, rightIndices.length);
    chosen.forEach((idx) => {
      const cell = rightIndices[idx];
      grid[cell] = !grid[cell];
    });
  }

  return {
    type: 'symmetry',
    prompt: 'Is this 4×4 pattern vertically symmetrical?',
    grid,
    options: ['Yes', 'No'],
    correctIndex: isSymmetrical ? 0 : 1,
  };
}

/**
 * Generator 2: Odd-One-Out Pattern (4 mini 3x3 dot tiles)
 */
function generateOddOneOutQuestion(): OddOneOutQuestion {
  // Base patterns for 3x3 grids (indices 0..8)
  const patternSets = [
    {
      name: 'diagonal',
      normal: [0, 4, 8],
      alt: [2, 4, 6],
      odd: [0, 1, 2],
    },
    {
      name: 'corners',
      normal: [0, 2, 6, 8],
      alt: [0, 2, 6, 8],
      odd: [0, 2, 4, 6],
    },
    {
      name: 'plus',
      normal: [1, 3, 4, 5, 7],
      alt: [1, 3, 4, 5, 7],
      odd: [0, 2, 4, 6, 8],
    },
    {
      name: 'count4',
      normal: [0, 1, 3, 4],
      alt: [4, 5, 7, 8],
      odd: [0, 4, 8],
    },
    {
      name: 'centerRow',
      normal: [3, 4, 5],
      alt: [1, 4, 7],
      odd: [0, 2, 7],
    },
    {
      name: 'L-shape',
      normal: [0, 3, 6, 7],
      alt: [2, 5, 8, 7],
      odd: [0, 1, 2, 4],
    },
  ];

  const chosenSet = patternSets[Math.floor(Math.random() * patternSets.length)];
  const oddPosition = Math.floor(Math.random() * 4);

  // Build 4 tiles: 3 follow the normal rule (with slight valid variation), 1 is the odd pattern
  const tiles: OddOneOutTile[] = Array.from({ length: 4 }, (_, idx) => {
    const activeCells =
      idx === oddPosition
        ? chosenSet.odd
        : idx % 2 === 0
        ? chosenSet.normal
        : chosenSet.alt;
    const grid: boolean[] = Array(9).fill(false);
    activeCells.forEach((c) => (grid[c] = true));
    return { grid, isOdd: idx === oddPosition };
  });

  return {
    type: 'odd_one_out',
    prompt: 'Select the odd pattern out:',
    tiles,
    options: ['Tile A', 'Tile B', 'Tile C', 'Tile D'],
    correctIndex: oddPosition,
  };
}

/**
 * Generator 3: Quick Sequence Completion (Numbers or Arrow Rotations)
 */
function generateSequenceQuestion(): SequenceQuestion {
  const useArrows = Math.random() < 0.35;

  if (useArrows) {
    const arrows = ['↑', '→', '↓', '←'];
    const clockwise = Math.random() < 0.5;
    const startIdx = Math.floor(Math.random() * 4);
    const step = clockwise ? 1 : 3; // +1 or -1 mod 4

    const seq: string[] = [];
    for (let i = 0; i < 4; i++) {
      seq.push(arrows[(startIdx + i * step) % 4]);
    }
    const answer = arrows[(startIdx + 4 * step) % 4];
    const shuffledOptions = shuffleArray(arrows);
    const correctIndex = shuffledOptions.indexOf(answer);

    return {
      type: 'sequence',
      prompt: 'What comes next in the rotation?',
      sequenceDisplay: [...seq, '?'],
      options: shuffledOptions,
      correctIndex,
    };
  }

  // Number sequence: either constant step or increasing step
  const isIncreasingStep = Math.random() < 0.45;
  const seq: number[] = [];
  let answer = 0;

  if (isIncreasingStep) {
    const start = Math.floor(Math.random() * 5) + 1;
    const baseDiff = Math.floor(Math.random() * 3) + 1;
    let curr = start;
    seq.push(curr);
    for (let i = 0; i < 3; i++) {
      curr += baseDiff + i;
      seq.push(curr);
    }
    answer = curr + baseDiff + 3;
  } else {
    const start = Math.floor(Math.random() * 12) + 2;
    const diff = (Math.floor(Math.random() * 6) + 2) * (Math.random() < 0.25 ? -1 : 1);
    const safeStart = diff < 0 ? start + Math.abs(diff) * 5 : start;
    for (let i = 0; i < 4; i++) {
      seq.push(safeStart + i * diff);
    }
    answer = safeStart + 4 * diff;
  }

  // Build 3 unique distractors close to the answer
  const distractorSet = new Set<number>([answer]);
  const offsets = [-3, -2, -1, 1, 2, 3, 4, -4];
  while (distractorSet.size < 4) {
    const offset = offsets[Math.floor(Math.random() * offsets.length)];
    const candidate = answer + offset;
    if (candidate >= 0) distractorSet.add(candidate);
  }
  const options = shuffleArray(Array.from(distractorSet).map(String));
  const correctIndex = options.indexOf(String(answer));

  return {
    type: 'sequence',
    prompt: 'Complete the number pattern:',
    sequenceDisplay: [...seq.map(String), '?'],
    options,
    correctIndex,
  };
}

/**
 * Generates a balanced, varied logic question.
 */
function generateLogicQuestion(lastType: LogicQuestion['type'] | null = null): LogicQuestion {
  const types: LogicQuestion['type'][] = ['symmetry', 'odd_one_out', 'sequence'];
  const filtered = lastType ? types.filter((t) => t !== lastType) : types;
  const chosen = filtered[Math.floor(Math.random() * filtered.length)];

  if (chosen === 'symmetry') return generateSymmetryQuestion();
  if (chosen === 'odd_one_out') return generateOddOneOutQuestion();
  return generateSequenceQuestion();
}

/**
 * Formats seconds into MM:SS
 */
function formatMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // Screen & Configuration
  const [screen, setScreen] = useState<Screen>('start');
  const [durationMinutes, setDurationMinutes] = useState<number>(15);

  // Global Exam Timer
  const [globalTimeLeftSec, setGlobalTimeLeftSec] = useState<number>(15 * 60);
  const examEndTimeRef = useRef<number | null>(null);
  const examActiveRef = useRef<boolean>(false);

  // Active Series & Phase State
  const [seriesNumber, setSeriesNumber] = useState<number>(1);
  const [phase, setPhase] = useState<Phase>('dot_blink');
  const [roundIndex, setRoundIndex] = useState<number>(0); // 0..4
  const [targetDots, setTargetDots] = useState<number[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<LogicQuestion | null>(null);
  const [userRecallSequence, setUserRecallSequence] = useState<number[]>([]);

  // Step Timer State
  const [stepTimeLeftMs, setStepTimeLeftMs] = useState<number>(DOT_BLINK_MS);
  const [stepTotalMs, setStepTotalMs] = useState<number>(DOT_BLINK_MS);
  const stepStartTimeRef = useRef<number | null>(null);
  const stepDurationRef = useRef<number>(DOT_BLINK_MS);

  // Feedback / Lock State (pauses step timer briefly on incorrect answers)
  const [feedbackState, setFeedbackState] = useState<FeedbackState>(null);
  const feedbackTimeoutRef = useRef<number | null>(null);
  const isLockedRef = useRef<boolean>(false);

  // Results Tracking
  const [logicResults, setLogicResults] = useState<LogicResult[]>([]);
  const [seriesResults, setSeriesResults] = useState<SeriesResult[]>([]);

  // Mutable refs for clean timer callbacks (avoids stale closures)
  const stateRef = useRef<{
    seriesNumber: number;
    phase: Phase;
    roundIndex: number;
    targetDots: number[];
    currentQuestion: LogicQuestion | null;
    userRecallSequence: number[];
  }>({
    seriesNumber: 1,
    phase: 'dot_blink',
    roundIndex: 0,
    targetDots: [],
    currentQuestion: null,
    userRecallSequence: [],
  });

  useEffect(() => {
    stateRef.current = {
      seriesNumber,
      phase,
      roundIndex,
      targetDots,
      currentQuestion,
      userRecallSequence,
    };
  }, [seriesNumber, phase, roundIndex, targetDots, currentQuestion, userRecallSequence]);

  // --------------------------------------------------------------------------
  // CLEANUP HELPERS
  // --------------------------------------------------------------------------
  const clearFeedbackTimeout = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      window.clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
  }, []);

  const endExam = useCallback(() => {
    examActiveRef.current = false;
    isLockedRef.current = true;
    clearFeedbackTimeout();
    setFeedbackState(null);
    setScreen('results');
  }, [clearFeedbackTimeout]);

  // --------------------------------------------------------------------------
  // PHASE TRANSITION ENGINE
  // --------------------------------------------------------------------------
  const startStepTimer = useCallback((durationMs: number) => {
    stepStartTimeRef.current = Date.now();
    stepDurationRef.current = durationMs;
    setStepTotalMs(durationMs);
    setStepTimeLeftMs(durationMs);
  }, []);

  const startNewSeries = useCallback(
    (nextSeriesNum: number) => {
      if (!examActiveRef.current) return;
      const newDots = pickUniqueIndices(DOTS_PER_SERIES, TOTAL_DOTS);
      isLockedRef.current = false;
      setFeedbackState(null);
      setSeriesNumber(nextSeriesNum);
      setTargetDots(newDots);
      setRoundIndex(0);
      setUserRecallSequence([]);
      setCurrentQuestion(null);
      setPhase('dot_blink');
      startStepTimer(DOT_BLINK_MS);
    },
    [startStepTimer]
  );

  const advanceAfterLogic = useCallback(() => {
    if (!examActiveRef.current) return;
    const { phase: curPhase, roundIndex: curRound, currentQuestion: curQ } = stateRef.current;

    isLockedRef.current = false;
    setFeedbackState(null);

    if (curPhase === 'logic_1') {
      const nextQ = generateLogicQuestion(curQ?.type ?? null);
      setCurrentQuestion(nextQ);
      setPhase('logic_2');
      startStepTimer(LOGIC_QUESTION_MS);
    } else if (curPhase === 'logic_2') {
      if (curRound < DOTS_PER_SERIES - 1) {
        setRoundIndex(curRound + 1);
        setCurrentQuestion(null);
        setPhase('dot_blink');
        startStepTimer(DOT_BLINK_MS);
      } else {
        // All 5 rounds done -> enter 10s Recall Phase
        setCurrentQuestion(null);
        setUserRecallSequence([]);
        setPhase('recall');
        startStepTimer(RECALL_PHASE_MS);
      }
    }
  }, [startStepTimer]);

  const handleStepTimeout = useCallback(() => {
    if (!examActiveRef.current || isLockedRef.current) return;
    const {
      seriesNumber: curSeries,
      phase: curPhase,
      roundIndex: curRound,
      targetDots: curTargetDots,
      userRecallSequence: curUserSeq,
    } = stateRef.current;

    if (curPhase === 'dot_blink') {
      const nextQ = generateLogicQuestion(null);
      setCurrentQuestion(nextQ);
      setPhase('logic_1');
      startStepTimer(LOGIC_QUESTION_MS);
    } else if (curPhase === 'logic_1' || curPhase === 'logic_2') {
      // Mark as "Not Marked" and advance immediately
      setLogicResults((prev) => [
        ...prev,
        {
          series: curSeries,
          round: curRound + 1,
          qNum: curPhase === 'logic_1' ? 1 : 2,
          status: 'not_marked',
          responseTimeMs: null,
        },
      ]);
      advanceAfterLogic();
    } else if (curPhase === 'recall') {
      // Score partial credit for whatever dots were mapped in exact positions
      let correctCount = 0;
      for (let i = 0; i < curUserSeq.length; i++) {
        if (curUserSeq[i] === curTargetDots[i]) {
          correctCount++;
        }
      }
      const notMarkedCount = DOTS_PER_SERIES - curUserSeq.length;

      setSeriesResults((prev) => [
        ...prev,
        {
          series: curSeries,
          targetDots: [...curTargetDots],
          userSequence: [...curUserSeq],
          correctCount,
          notMarkedCount,
          timedOut: true,
        },
      ]);

      startNewSeries(curSeries + 1);
    }
  }, [advanceAfterLogic, startNewSeries, startStepTimer]);

  // --------------------------------------------------------------------------
  // GLOBAL & STEP TIMER LOOP
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'exam') return;

    const intervalId = window.setInterval(() => {
      if (!examActiveRef.current || examEndTimeRef.current === null) return;
      const now = Date.now();

      // 1. Check Global Exam Timer
      const remainingGlobalMs = examEndTimeRef.current - now;
      if (remainingGlobalMs <= 0) {
        setGlobalTimeLeftSec(0);
        endExam();
        return;
      }
      setGlobalTimeLeftSec(remainingGlobalMs / 1000);

      // 2. Check Step Timer (paused while showing brief incorrect feedback)
      if (!isLockedRef.current && stepStartTimeRef.current !== null) {
        const elapsed = now - stepStartTimeRef.current;
        const remainingStep = Math.max(0, stepDurationRef.current - elapsed);
        setStepTimeLeftMs(remainingStep);

        if (remainingStep <= 0) {
          handleStepTimeout();
        }
      }
    }, 50);

    return () => window.clearInterval(intervalId);
  }, [screen, endExam, handleStepTimeout]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      examActiveRef.current = false;
      clearFeedbackTimeout();
    };
  }, [clearFeedbackTimeout]);

  // --------------------------------------------------------------------------
  // USER INTERACTION HANDLERS
  // --------------------------------------------------------------------------
  const handleStartExam = () => {
    clearFeedbackTimeout();
    const totalMs = durationMinutes * 60 * 1000;
    examEndTimeRef.current = Date.now() + totalMs;
    examActiveRef.current = true;

    setGlobalTimeLeftSec(durationMinutes * 60);
    setLogicResults([]);
    setSeriesResults([]);
    setScreen('exam');
    startNewSeries(1);
  };

  const handleSelectLogicOption = (optionIndex: number) => {
    if (!examActiveRef.current || isLockedRef.current || !currentQuestion) return;
    if (phase !== 'logic_1' && phase !== 'logic_2') return;

    isLockedRef.current = true;
    const responseTimeMs = Math.min(
      LOGIC_QUESTION_MS,
      Math.max(0, Date.now() - (stepStartTimeRef.current ?? Date.now()))
    );
    const isCorrect = optionIndex === currentQuestion.correctIndex;

    setLogicResults((prev) => [
      ...prev,
      {
        series: seriesNumber,
        round: roundIndex + 1,
        qNum: phase === 'logic_1' ? 1 : 2,
        status: isCorrect ? 'correct' : 'incorrect',
        responseTimeMs,
      },
    ]);

    if (isCorrect) {
      // Advance immediately on correct answer
      advanceAfterLogic();
    } else {
      // Pause step timer and show brief incorrect feedback
      setFeedbackState({
        type: 'logic_incorrect',
        selectedIndex: optionIndex,
        correctIndex: currentQuestion.correctIndex,
      });
      clearFeedbackTimeout();
      feedbackTimeoutRef.current = window.setTimeout(() => {
        advanceAfterLogic();
      }, LOGIC_FEEDBACK_MS);
    }
  };

  const handleRecallDotClick = (dotIndex: number) => {
    if (!examActiveRef.current || isLockedRef.current || phase !== 'recall') return;
    if (userRecallSequence.includes(dotIndex)) return;
    if (userRecallSequence.length >= DOTS_PER_SERIES) return;

    const nextSeq = [...userRecallSequence, dotIndex];
    setUserRecallSequence(nextSeq);

    if (nextSeq.length === DOTS_PER_SERIES) {
      // Auto-submit once 5 dots are selected
      isLockedRef.current = true;

      let correctCount = 0;
      for (let i = 0; i < DOTS_PER_SERIES; i++) {
        if (nextSeq[i] === targetDots[i]) {
          correctCount++;
        }
      }

      setSeriesResults((prev) => [
        ...prev,
        {
          series: seriesNumber,
          targetDots: [...targetDots],
          userSequence: [...nextSeq],
          correctCount,
          notMarkedCount: 0,
          timedOut: false,
        },
      ]);

      if (correctCount === DOTS_PER_SERIES) {
        // Perfect 5/5 -> immediately start next series
        startNewSeries(seriesNumber + 1);
      } else {
        // Show brief visual feedback (green/red rings) for 1000ms
        setFeedbackState({
          type: 'recall_feedback',
          correctCount,
          userSequence: nextSeq,
          targetSequence: targetDots,
        });
        clearFeedbackTimeout();
        feedbackTimeoutRef.current = window.setTimeout(() => {
          startNewSeries(seriesNumber + 1);
        }, RECALL_FEEDBACK_MS);
      }
    }
  };

  const handleClearRecall = () => {
    if (!examActiveRef.current || isLockedRef.current || phase !== 'recall') return;
    setUserRecallSequence([]);
  };

  // --------------------------------------------------------------------------
  // COMPUTED METRICS FOR RESULTS SCREEN
  // --------------------------------------------------------------------------
  const totalDotPoints = seriesResults.reduce((acc, s) => acc + s.correctCount, 0);
  const totalPossibleDotPoints = seriesResults.length * DOTS_PER_SERIES;
  const perfectSeriesCount = seriesResults.filter((s) => s.correctCount === DOTS_PER_SERIES).length;
  const totalNotMarkedDotSlots = seriesResults.reduce((acc, s) => acc + s.notMarkedCount, 0);

  const logicCorrect = logicResults.filter((q) => q.status === 'correct').length;
  const logicIncorrect = logicResults.filter((q) => q.status === 'incorrect').length;
  const logicNotMarked = logicResults.filter((q) => q.status === 'not_marked').length;
  const logicTotal = logicResults.length;
  const logicAccuracy = logicTotal > 0 ? Math.round((logicCorrect / logicTotal) * 100) : 0;

  const answeredLogic = logicResults.filter(
    (q): q is LogicResult & { responseTimeMs: number } => q.responseTimeMs !== null
  );
  const avgResponseSec =
    answeredLogic.length > 0
      ? (
          answeredLogic.reduce((acc, q) => acc + q.responseTimeMs, 0) /
          answeredLogic.length /
          1000
        ).toFixed(2)
      : '0.00';

  const totalCombinedScore = totalDotPoints + logicCorrect;
  const totalPossibleCombined = totalPossibleDotPoints + logicTotal;

  // --------------------------------------------------------------------------
  // RENDER: START SCREEN
  // --------------------------------------------------------------------------
  if (screen === 'start') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-2xl bg-slate-900/90 border border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
              <Brain className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Spatial Memory &amp; Logic Assessment
              </h1>
              <p className="text-slate-400 text-sm mt-0.5">
                Continuous dual-task cognitive span evaluation
              </p>
            </div>
          </div>

          {/* Rules Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex items-start gap-3">
              <Grid3X3 className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-200">5s Dot Blink (×5)</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Watch 1 blinking dot on a 20-dot (4×5) grid for 5 seconds and memorize its position.
                </p>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex items-start gap-3">
              <Zap className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-200">Two 6s Logic Questions</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  After each dot, solve 2 rapid pattern questions (6s each). Unanswered questions are marked <span className="text-slate-300 font-medium">Not Marked</span>.
                </p>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-200">10s Exact-Order Recall</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  After 5 dots, map them in the exact order they blinked within 10 seconds. Partial credit (+1 per exact position).
                </p>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-200">Strictly Forward-Only</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  No going back. Series loop continuously until the global exam timer hits 00:00.
                </p>
              </div>
            </div>
          </div>

          {/* Duration Selector */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-sm font-semibold text-slate-200">Exam Duration</span>
                <p className="text-xs text-slate-400">
                  Use 1 Min or 3 Min presets to test the full loop and score report quickly.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {DURATION_PRESETS.map((preset) => {
                  const active = durationMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      onClick={() => setDurationMinutes(preset.minutes)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Start Button */}
          <button
            onClick={handleStartExam}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 font-bold text-lg flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition-all active:scale-[0.99] cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            Start {durationMinutes}-Minute Exam
          </button>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // RENDER: RESULTS SCREEN
  // --------------------------------------------------------------------------
  if (screen === 'results') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-8 flex justify-center">
        <div className="w-full max-w-4xl space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <div className="flex items-center gap-4">
              <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                <Trophy className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Exam Complete</h1>
                <p className="text-slate-400 text-sm">
                  {durationMinutes}-minute dual-task assessment summary
                </p>
              </div>
            </div>
            <button
              onClick={() => setScreen('start')}
              className="px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Exam
            </button>
          </div>

          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Combined Score
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-cyan-400">
                  {totalCombinedScore}
                </span>
                <span className="text-slate-500 font-semibold">/ {totalPossibleCombined}</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                {seriesResults.length} full series completed
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Dot Sequence Recall
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-emerald-400">
                  {totalDotPoints}
                </span>
                <span className="text-slate-500 font-semibold">/ {totalPossibleDotPoints}</span>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-slate-400">
                <span>Perfect 5/5: <strong className="text-slate-200">{perfectSeriesCount}</strong></span>
                <span>•</span>
                <span>Not Marked: <strong className="text-amber-400">{totalNotMarkedDotSlots}</strong></span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Logic Questions
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-blue-400">
                  {logicAccuracy}%
                </span>
                <span className="text-slate-500 text-sm font-medium">
                  ({logicCorrect}/{logicTotal})
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span className="text-emerald-400">✓ {logicCorrect}</span>
                <span className="text-rose-400">✗ {logicIncorrect}</span>
                <span className="text-amber-400">⊘ {logicNotMarked} Not Marked</span>
                <span>• Avg {avgResponseSec}s</span>
              </div>
            </div>
          </div>

          {/* Series-by-Series Review */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-5 h-5 text-cyan-400" />
              <h2 className="text-lg font-bold text-white">Series-by-Series Recall Review</h2>
            </div>

            {seriesResults.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-sm border border-dashed border-slate-800 rounded-xl">
                No full series were completed before the exam ended.
              </div>
            ) : (
              <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                {seriesResults.map((s) => (
                  <div
                    key={s.series}
                    className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">Series {s.series}</span>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            s.correctCount === DOTS_PER_SERIES
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {s.correctCount} / {DOTS_PER_SERIES} pts
                        </span>
                        {s.timedOut && (
                          <span className="text-xs text-amber-400 font-medium">
                            (Timed out — {s.notMarkedCount} Not Marked)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        Exact-order partial credit applied for each matching position.
                      </p>
                    </div>

                    {/* Mini Visual Comparison */}
                    <div className="flex items-center gap-6">
                      {/* Target Grid */}
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 text-center font-semibold">
                          Target Order
                        </p>
                        <div className="grid grid-cols-5 gap-1">
                          {Array.from({ length: TOTAL_DOTS }, (_, idx) => {
                            const order = s.targetDots.indexOf(idx);
                            return (
                              <div
                                key={idx}
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                  order !== -1
                                    ? 'bg-cyan-500/25 border border-cyan-400 text-cyan-200'
                                    : 'bg-slate-800/70 border border-slate-800'
                                }`}
                              >
                                {order !== -1 ? order + 1 : ''}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* User Grid */}
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 text-center font-semibold">
                          Your Map
                        </p>
                        <div className="grid grid-cols-5 gap-1">
                          {Array.from({ length: TOTAL_DOTS }, (_, idx) => {
                            const order = s.userSequence.indexOf(idx);
                            const isExactMatch =
                              order !== -1 && s.targetDots[order] === idx;
                            return (
                              <div
                                key={idx}
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                  order === -1
                                    ? 'bg-slate-800/70 border border-slate-800'
                                    : isExactMatch
                                    ? 'bg-emerald-500/30 border border-emerald-400 text-emerald-200'
                                    : 'bg-rose-500/30 border border-rose-400 text-rose-200'
                                }`}
                              >
                                {order !== -1 ? order + 1 : ''}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // RENDER: ACTIVE EXAM SCREEN
  // --------------------------------------------------------------------------
  const stepProgressPct = Math.max(0, Math.min(100, (stepTimeLeftMs / stepTotalMs) * 100));
  const stepSecondsDisplay = (stepTimeLeftMs / 1000).toFixed(1);

  const globalUrgent = globalTimeLeftSec <= 15;
  const globalWarning = globalTimeLeftSec > 15 && globalTimeLeftSec <= 60;

  const phaseLabel =
    phase === 'dot_blink'
      ? `Dot ${roundIndex + 1} of ${DOTS_PER_SERIES}`
      : phase === 'logic_1'
      ? `Dot ${roundIndex + 1} • Logic Q1`
      : phase === 'logic_2'
      ? `Dot ${roundIndex + 1} • Logic Q2`
      : 'Final Recall';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Persistent Top Status Bar */}
      <header className="w-full bg-slate-900/90 border-b border-slate-800 px-4 sm:px-6 py-3 sticky top-0 z-20 backdrop-blur">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          {/* Left: Series & Phase */}
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-cyan-400">
              Series {seriesNumber}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-200">
              {phaseLabel}
            </span>
          </div>

          {/* Center: Global Countdown Timer */}
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono text-base sm:text-lg font-bold tracking-wider ${
              globalUrgent
                ? 'bg-rose-500/15 border-rose-500/50 text-rose-400 animate-pulse'
                : globalWarning
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-slate-950 border-slate-700 text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatMMSS(globalTimeLeftSec)}</span>
          </div>

          {/* Right: End Early */}
          <button
            onClick={endExam}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="End exam early and view current score"
          >
            <Flag className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">End Early</span>
          </button>
        </div>
      </header>

      {/* Main Centered Stage */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl bg-slate-900/90 border border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-7 space-y-6">
          {/* Step Timer Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="uppercase tracking-wider text-slate-400">
                {phase === 'dot_blink'
                  ? 'Memorize Blinking Dot'
                  : phase === 'recall'
                  ? 'Map Sequence in Exact Order'
                  : 'Pattern Logic Check'}
              </span>
              <span
                className={`font-mono text-sm ${
                  stepTimeLeftMs <= 2000 ? 'text-rose-400 font-bold' : 'text-cyan-400'
                }`}
              >
                {stepSecondsDisplay}s
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ease-linear rounded-full ${
                  stepTimeLeftMs <= 2000
                    ? 'bg-rose-500'
                    : phase === 'dot_blink'
                    ? 'bg-cyan-400'
                    : phase === 'recall'
                    ? 'bg-emerald-400'
                    : 'bg-blue-400'
                }`}
                style={{ width: `${stepProgressPct}%` }}
              />
            </div>
          </div>

          {/* ============================================================== */}
          {/* PHASE 1: DOT BLINK (5 SECONDS)                                 */}
          {/* ============================================================== */}
          {phase === 'dot_blink' && (
            <div className="flex flex-col items-center space-y-5 py-2">
              <div className="grid grid-cols-5 gap-4 sm:gap-5 p-5 sm:p-6 bg-slate-950/80 border border-slate-800 rounded-2xl">
                {Array.from({ length: TOTAL_DOTS }, (_, idx) => {
                  const isTarget = idx === targetDots[roundIndex];
                  return (
                    <div
                      key={idx}
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full transition-all duration-300 ${
                        isTarget
                          ? 'bg-cyan-400 shadow-[0_0_28px_rgba(34,211,238,0.9)] ring-4 ring-cyan-300/40 animate-pulse scale-110'
                          : 'bg-slate-800/80 border border-slate-700/70'
                      }`}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-slate-400">
                Observe the highlighted dot. Clicking is disabled during this phase.
              </p>
            </div>
          )}

          {/* ============================================================== */}
          {/* PHASE 2 & 3: LOGIC QUESTIONS (6 SECONDS EACH)                  */}
          {/* ============================================================== */}
          {(phase === 'logic_1' || phase === 'logic_2') && currentQuestion && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  {currentQuestion.prompt}
                </h2>
                {feedbackState?.type === 'logic_incorrect' && (
                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-bold">
                    <XCircle className="w-3.5 h-3.5" />
                    Incorrect
                  </span>
                )}
              </div>

              {/* Visual Stimulus */}
              {currentQuestion.type === 'symmetry' && (
                <div className="flex justify-center py-2">
                  <div className="relative p-4 bg-slate-950 border border-slate-800 rounded-xl">
                    {/* Subtle vertical symmetry axis guide */}
                    <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-cyan-500/35 pointer-events-none" />
                    <div className="grid grid-cols-4 gap-2">
                      {currentQuestion.grid.map((filled, i) => (
                        <div
                          key={i}
                          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-lg transition-colors ${
                            filled
                              ? 'bg-cyan-400/90 shadow-inner shadow-cyan-200/40'
                              : 'bg-slate-800/80 border border-slate-700/60'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {currentQuestion.type === 'odd_one_out' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-1">
                  {currentQuestion.tiles.map((tile, idx) => {
                    const isSelectedWrong =
                      feedbackState?.type === 'logic_incorrect' &&
                      feedbackState.selectedIndex === idx;
                    const isCorrectReveal =
                      feedbackState?.type === 'logic_incorrect' &&
                      feedbackState.correctIndex === idx;

                    return (
                      <button
                        key={idx}
                        onClick={() => handleSelectLogicOption(idx)}
                        disabled={!!feedbackState}
                        className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                          isSelectedWrong
                            ? 'bg-rose-500/20 border-rose-500 ring-2 ring-rose-500/40'
                            : isCorrectReveal
                            ? 'bg-emerald-500/15 border-emerald-400'
                            : 'bg-slate-950 border-slate-800 hover:border-cyan-400/60 hover:bg-slate-900 active:scale-95'
                        }`}
                      >
                        <div className="grid grid-cols-3 gap-1.5">
                          {tile.grid.map((filled, cIdx) => (
                            <div
                              key={cIdx}
                              className={`w-4 h-4 rounded-sm ${
                                filled ? 'bg-amber-400' : 'bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-semibold text-slate-400">
                          {currentQuestion.options[idx]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'sequence' && (
                <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-3 py-4 bg-slate-950 border border-slate-800 rounded-xl px-3">
                  {currentQuestion.sequenceDisplay.map((item, idx) => (
                    <React.Fragment key={idx}>
                      <div
                        className={`min-w-[44px] h-11 px-3 rounded-lg flex items-center justify-center font-mono text-lg sm:text-xl font-bold ${
                          item === '?'
                            ? 'bg-cyan-500/20 border-2 border-dashed border-cyan-400 text-cyan-300'
                            : 'bg-slate-800 border border-slate-700 text-white'
                        }`}
                      >
                        {item}
                      </div>
                      {idx < currentQuestion.sequenceDisplay.length - 1 && (
                        <ArrowRight className="w-4 h-4 text-slate-600" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}

              {/* Answer Buttons (for Symmetry and Sequence; Odd-One-Out tiles are clickable directly) */}
              {currentQuestion.type !== 'odd_one_out' && (
                <div
                  className={`grid gap-3 ${
                    currentQuestion.options.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {currentQuestion.options.map((opt, idx) => {
                    const isSelectedWrong =
                      feedbackState?.type === 'logic_incorrect' &&
                      feedbackState.selectedIndex === idx;
                    const isCorrectReveal =
                      feedbackState?.type === 'logic_incorrect' &&
                      feedbackState.correctIndex === idx;

                    return (
                      <button
                        key={idx}
                        onClick={() => handleSelectLogicOption(idx)}
                        disabled={!!feedbackState}
                        className={`py-3.5 px-4 rounded-xl font-bold text-base border transition-all cursor-pointer ${
                          isSelectedWrong
                            ? 'bg-rose-500/25 border-rose-500 text-rose-200 ring-2 ring-rose-500/40'
                            : isCorrectReveal
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 hover:border-cyan-400/60 text-white active:scale-[0.98]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* PHASE 4: FINAL RECALL (10 SECONDS)                             */}
          {/* ============================================================== */}
          {phase === 'recall' && (
            <div className="flex flex-col items-center space-y-5">
              <div className="w-full flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-300">
                  Selected: <strong className="text-cyan-400">{userRecallSequence.length}</strong> /{' '}
                  {DOTS_PER_SERIES}
                </p>

                {feedbackState?.type === 'recall_feedback' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {feedbackState.correctCount}/{DOTS_PER_SERIES} Correct
                  </span>
                ) : (
                  <button
                    onClick={handleClearRecall}
                    disabled={userRecallSequence.length === 0 || !!feedbackState}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>

              <div className="grid grid-cols-5 gap-4 sm:gap-5 p-5 sm:p-6 bg-slate-950/80 border border-slate-800 rounded-2xl">
                {Array.from({ length: TOTAL_DOTS }, (_, idx) => {
                  const seqIdx = userRecallSequence.indexOf(idx);
                  const isSelected = seqIdx !== -1;

                  let dotClasses =
                    'bg-slate-800/80 border-2 border-slate-700 hover:border-cyan-400/70 hover:bg-slate-800 text-transparent';

                  if (feedbackState?.type === 'recall_feedback') {
                    if (isSelected) {
                      const isExact = feedbackState.targetSequence[seqIdx] === idx;
                      dotClasses = isExact
                        ? 'bg-emerald-500/30 border-2 border-emerald-400 text-emerald-200 ring-4 ring-emerald-500/25'
                        : 'bg-rose-500/30 border-2 border-rose-500 text-rose-200 ring-4 ring-rose-500/25';
                    } else {
                      dotClasses = 'bg-slate-800/50 border-2 border-slate-800 text-transparent';
                    }
                  } else if (isSelected) {
                    dotClasses =
                      'bg-cyan-500 border-2 border-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/30 scale-105';
                  }

                  return (
                    <button
                      key={idx}
                      onClick={() => handleRecallDotClick(idx)}
                      disabled={!!feedbackState || isSelected}
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center font-bold text-base sm:text-lg transition-all cursor-pointer ${dotClasses}`}
                      aria-label={`Dot ${idx + 1}`}
                    >
                      {isSelected ? seqIdx + 1 : ''}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-400 text-center">
                Tap the 5 dots in the exact order they blinked. Auto-submits on the 5th selection.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
