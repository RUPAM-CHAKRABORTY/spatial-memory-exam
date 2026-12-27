import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  RotateCcw,
  Clock,
  XCircle,
  AlertCircle,
  Brain,
  Zap,
  ShieldAlert,
  ArrowDown,
  Flag,
  Trash2,
  Trophy,
  BarChart3,
  Layers,
  Flame,
  Sparkles,
} from 'lucide-react';

// ============================================================================
// CONSTANTS & TIMING CONFIGURATION
// ============================================================================
const TOTAL_DOTS = 20;
const DOTS_PER_SERIES = 5;

const DOT_BLINK_MS = 5000;       // 5 seconds per blinking dot
const LOGIC_QUESTION_MS = 40000; // 40 seconds per Switch-Challenge question
const RECALL_PHASE_MS = 10000;   // 10 seconds for final dot sequence recall

const LOGIC_FEEDBACK_MS = 800;   // Brief pause on incorrect logic answer
const RECALL_FEEDBACK_MS = 1000; // Brief pause on imperfect recall

const DURATION_PRESETS = [
  { label: '30 Min (Official Exam)', minutes: 30 },
  { label: '2 Min (Quick Test)', minutes: 2 },
];

// The 4 base Switch-Challenge shapes
const BASE_SHAPES = ['circle', 'triangle', 'square', 'cross'] as const;

// ============================================================================
// TYPES
// ============================================================================
type Screen = 'start' | 'exam' | 'results';
type Phase = 'dot_blink' | 'logic_1' | 'logic_2' | 'recall';
type Shape = (typeof BASE_SHAPES)[number];
type HiddenPart = 'input' | 'code1' | 'code2' | 'output';

interface DotPoint {
  x: number;
  y: number;
}

interface SwitchQuestion {
  level: 1 | 2;
  input: Shape[];
  code1: number[];
  code2: number[] | null;
  output: Shape[];
  hiddenPart: HiddenPart;
  optionType: 'code' | 'shapes';
  prompt: string;
  options: (number[] | Shape[])[];
  correctIndex: number;
}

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
  level: 1 | 2;
  status: 'correct' | 'incorrect' | 'not_marked';
  responseTimeMs: number | null;
}

interface SeriesResult {
  series: number;
  dotPositions: DotPoint[];
  targetDots: number[];
  userSequence: number[];
  correctCount: number;
  notMarkedCount: number;
  timedOut: boolean;
}

interface LevelStats {
  total: number;
  correct: number;
  incorrect: number;
  notMarked: number;
  accuracy: number;
  avgSec: string;
}

// ============================================================================
// HELPER FUNCTIONS: RANDOMIZATION & 20-DOT CONSTELLATION GENERATOR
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
function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates 20 non-overlapping dot coordinates (in percentages 10%..90%)
 * using rejection sampling with subtle silhouette variations per series.
 */
function generateRandomDotPattern(count = TOTAL_DOTS): DotPoint[] {
  const silhouettes = ['constellation', 'ring_cluster', 'diamond_scatter'] as const;
  const silhouette = silhouettes[Math.floor(Math.random() * silhouettes.length)];

  const points: DotPoint[] = [];
  let minDist = 14.2; // Safe spacing in percentage units
  let attempts = 0;

  while (points.length < count) {
    attempts++;
    // Gracefully relax spacing slightly if packing gets tight
    if (attempts > 400 && minDist > 11.5) {
      minDist -= 0.5;
      attempts = 0;
    }

    let x: number;
    let y: number;
    if (silhouette === 'ring_cluster' && points.length < 12) {
      // Biased toward an organic outer ring
      const angle = Math.random() * Math.PI * 2;
      const radius = 28 + Math.random() * 12;
      x = 50 + Math.cos(angle) * radius;
      y = 50 + Math.sin(angle) * radius;
    } else if (silhouette === 'diamond_scatter') {
      // Biased toward a diamond/polygon silhouette
      const u = Math.random() * 2 - 1;
      const v = Math.random() * 2 - 1;
      if (Math.abs(u) + Math.abs(v) > 1.25) continue;
      x = 50 + u * 38;
      y = 50 + v * 38;
    } else {
      // Organic scattered constellation
      x = 11 + Math.random() * 78;
      y = 11 + Math.random() * 78;
    }

    // Clamp to safe padding [10, 90]
    if (x < 10 || x > 90 || y < 10 || y > 90) continue;

    let tooClose = false;
    for (let i = 0; i < points.length; i++) {
      const dx = points[i].x - x;
      const dy = points[i].y - y;
      if (Math.hypot(dx, dy) < minDist) {
        tooClose = true;
        break;
      }
    }

    if (!tooClose) {
      points.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
    }
  }

  return points;
}

// ============================================================================
// SWITCH-CHALLENGE (SHAPE PERMUTATION) ENGINE — OPTION A RULE
// ============================================================================

/**
 * Generates all 24 permutations of an array.
 */
function getAllPermutations<T>(arr: readonly T[]): T[][] {
  if (arr.length <= 1) return [[...arr]];
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const current = arr[i];
    const remaining = [...arr.slice(0, i), ...arr.slice(i + 1)];
    const perms = getAllPermutations(remaining);
    for (const p of perms) {
      result.push([current, ...p]);
    }
  }
  return result;
}

const ALL_CODES: number[][] = getAllPermutations([1, 2, 3, 4]).filter(
  (c) => c.join('') !== '1234' // Exclude trivial identity code
);

/**
 * Applies a 1-based permutation code using Option A ("Take from position"):
 * New position i takes the shape from old 1-based position code[i].
 * Example: [Circle, Triangle, Square, Cross] + [2, 3, 1, 4]
 *       => [Triangle, Square, Circle, Cross]
 */
function applyPermutation(shapes: Shape[], code: number[]): Shape[] {
  return code.map((pos) => shapes[pos - 1]);
}

/**
 * Builds 4 unique options (1 correct + 3 plausible distractors) for shape sequences.
 */
function buildShapeOptions(correctShapes: Shape[]): {
  options: Shape[][];
  correctIndex: number;
} {
  const correctKey = correctShapes.join(',');
  const allPerms = getAllPermutations(BASE_SHAPES);
  const distractors = shuffleArray(
    allPerms.filter((p) => p.join(',') !== correctKey)
  ).slice(0, 3);

  const options = shuffleArray([correctShapes, ...distractors]);
  const correctIndex = options.findIndex((o) => o.join(',') === correctKey);
  return { options, correctIndex };
}

/**
 * Builds 4 unique options (1 correct + 3 plausible distractors) for 4-digit codes.
 */
function buildCodeOptions(correctCode: number[]): {
  options: number[][];
  correctIndex: number;
} {
  const correctKey = correctCode.join('');
  const distractors = shuffleArray(
    ALL_CODES.filter((c) => c.join('') !== correctKey)
  ).slice(0, 3);

  const options = shuffleArray([correctCode, ...distractors]);
  const correctIndex = options.findIndex((o) => o.join('') === correctKey);
  return { options, correctIndex };
}

/**
 * Generates an Adaptive Switch-Challenge question for Level 1 or Level 2.
 */
function generateSwitchQuestion(level: 1 | 2): SwitchQuestion {
  // Randomized starting order of the 4 shapes on every question
  const input = shuffleArray(BASE_SHAPES);
  const code1 = ALL_CODES[Math.floor(Math.random() * ALL_CODES.length)];

  if (level === 1) {
    const output = applyPermutation(input, code1);
    const hideTargets = ['input', 'code1', 'output'] as const;
    const hiddenPart = hideTargets[Math.floor(Math.random() * hideTargets.length)];

    const isCodeOption = hiddenPart === 'code1';
    const { options, correctIndex } = isCodeOption
      ? buildCodeOptions(code1)
      : buildShapeOptions(hiddenPart === 'input' ? input : output);

    const promptMap: Record<'input' | 'code1' | 'output', string> = {
      input: 'Find the missing starting shape order:',
      code1: 'Find the missing jumbling code:',
      output: 'Find the resulting shape order:',
    };

    return {
      level: 1,
      input,
      code1,
      code2: null,
      output,
      hiddenPart,
      optionType: isCodeOption ? 'code' : 'shapes',
      prompt: promptMap[hiddenPart],
      options,
      correctIndex,
    };
  }

  // Level 2: Two-step chained permutation
  const mid = applyPermutation(input, code1);
  const remainingCodes = ALL_CODES.filter((c) => c.join('') !== code1.join(''));
  const code2 = remainingCodes[Math.floor(Math.random() * remainingCodes.length)];
  const output = applyPermutation(mid, code2);

  const hideTargets = ['input', 'code1', 'code2', 'output'] as const;
  const hiddenPart = hideTargets[Math.floor(Math.random() * hideTargets.length)];
  const isCodeOption = hiddenPart === 'code1' || hiddenPart === 'code2';

  const { options, correctIndex } = isCodeOption
    ? buildCodeOptions(hiddenPart === 'code1' ? code1 : code2)
    : buildShapeOptions(hiddenPart === 'input' ? input : output);

  const promptMap: Record<HiddenPart, string> = {
    input: 'Find the missing starting shape order (2-step):',
    code1: 'Find the missing 1st jumbling code:',
    code2: 'Find the missing 2nd jumbling code:',
    output: 'Find the final resulting shape order (2-step):',
  };

  return {
    level: 2,
    input,
    code1,
    code2,
    output,
    hiddenPart,
    optionType: isCodeOption ? 'code' : 'shapes',
    prompt: promptMap[hiddenPart],
    options,
    correctIndex,
  };
}

/**
 * Formats seconds into MM:SS.
 */
function formatMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============================================================================
// SHAPE SVG RENDERER (HIGH CONTRAST ON WHITE)
// ============================================================================
function ShapeIcon({ shape, size = 32 }: { shape: Shape; size?: number }) {
  switch (shape) {
    case 'circle':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-label="Orange Circle">
          <circle cx="18" cy="18" r="13.5" fill="#f97316" stroke="#ea580c" strokeWidth="1.5" />
        </svg>
      );
    case 'triangle':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-label="Yellow Triangle">
          <polygon
            points="18,4 33,30 3,30"
            fill="#eab308"
            stroke="#ca8a04"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'square':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-label="Blue Square">
          <rect
            x="5.5"
            y="5.5"
            width="25"
            height="25"
            rx="3.5"
            fill="#2563eb"
            stroke="#1d4ed8"
            strokeWidth="1.5"
          />
        </svg>
      );
    case 'cross':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-label="Green Cross">
          <path
            d="M14 4.5 H22 V14 H31.5 V22 H22 V31.5 H14 V22 H4.5 V14 H14 Z"
            fill="#16a34a"
            stroke="#15803d"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

function ShapeRow({
  shapes,
  size = 32,
  showIndices = false,
}: {
  shapes: readonly Shape[];
  size?: number;
  showIndices?: boolean;
}) {
  return (
    <div className="flex items-center justify-center gap-3 sm:gap-4">
      {shapes.map((shape, idx) => (
        <div key={idx} className="flex flex-col items-center gap-1">
          <ShapeIcon shape={shape} size={size} />
          {showIndices && (
            <span className="text-[11px] font-bold text-slate-400 font-mono">
              {idx + 1}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // Screen & Configuration
  const [screen, setScreen] = useState<Screen>('start');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);

  // Global Exam Timer
  const [globalTimeLeftSec, setGlobalTimeLeftSec] = useState<number>(30 * 60);
  const examEndTimeRef = useRef<number | null>(null);
  const examActiveRef = useRef<boolean>(false);

  // Active Series & Phase State
  const [seriesNumber, setSeriesNumber] = useState<number>(1);
  const [phase, setPhase] = useState<Phase>('dot_blink');
  const [roundIndex, setRoundIndex] = useState<number>(0); // 0..4
  const [dotPositions, setDotPositions] = useState<DotPoint[]>([]); // 20 {x, y} coords fixed for current series
  const [targetDots, setTargetDots] = useState<number[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<SwitchQuestion | null>(null);
  const [userRecallSequence, setUserRecallSequence] = useState<number[]>([]);

  // Adaptive Difficulty State
  const [currentLevel, setCurrentLevel] = useState<1 | 2>(1); // 1 or 2
  const [correctStreak, setCorrectStreak] = useState<number>(0);

  // Step Timer State
  const [stepTimeLeftMs, setStepTimeLeftMs] = useState<number>(DOT_BLINK_MS);
  const [stepTotalMs, setStepTotalMs] = useState<number>(DOT_BLINK_MS);
  const stepStartTimeRef = useRef<number | null>(null);
  const stepDurationRef = useRef<number>(DOT_BLINK_MS);

  // Feedback / Lock State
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
    dotPositions: DotPoint[];
    targetDots: number[];
    currentQuestion: SwitchQuestion | null;
    userRecallSequence: number[];
    currentLevel: 1 | 2;
    correctStreak: number;
  }>({
    seriesNumber: 1,
    phase: 'dot_blink',
    roundIndex: 0,
    dotPositions: [],
    targetDots: [],
    currentQuestion: null,
    userRecallSequence: [],
    currentLevel: 1,
    correctStreak: 0,
  });

  useEffect(() => {
    stateRef.current = {
      seriesNumber,
      phase,
      roundIndex,
      dotPositions,
      targetDots,
      currentQuestion,
      userRecallSequence,
      currentLevel,
      correctStreak,
    };
  }, [
    seriesNumber,
    phase,
    roundIndex,
    dotPositions,
    targetDots,
    currentQuestion,
    userRecallSequence,
    currentLevel,
    correctStreak,
  ]);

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
      const newPattern = generateRandomDotPattern(TOTAL_DOTS);
      const newTargets = pickUniqueIndices(DOTS_PER_SERIES, TOTAL_DOTS);

      isLockedRef.current = false;
      setFeedbackState(null);
      setSeriesNumber(nextSeriesNum);
      setDotPositions(newPattern);
      setTargetDots(newTargets);
      setRoundIndex(0);
      setUserRecallSequence([]);
      setCurrentQuestion(null);
      setPhase('dot_blink');
      startStepTimer(DOT_BLINK_MS);
    },
    [startStepTimer]
  );

  const advanceAfterLogic = useCallback(
    (nextLevelOverride: 1 | 2 | null = null) => {
      if (!examActiveRef.current) return;
      const { phase: curPhase, roundIndex: curRound, currentLevel: curLvl } = stateRef.current;
      const levelToUse: 1 | 2 = nextLevelOverride !== null ? nextLevelOverride : curLvl;

      isLockedRef.current = false;
      setFeedbackState(null);

      if (curPhase === 'logic_1') {
        const nextQ = generateSwitchQuestion(levelToUse);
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
          // All 5 rounds done -> enter 10s Recall Phase on the EXACT SAME 20-dot pattern
          setCurrentQuestion(null);
          setUserRecallSequence([]);
          setPhase('recall');
          startStepTimer(RECALL_PHASE_MS);
        }
      }
    },
    [startStepTimer]
  );

  const handleStepTimeout = useCallback(() => {
    if (!examActiveRef.current || isLockedRef.current) return;
    const {
      seriesNumber: curSeries,
      phase: curPhase,
      roundIndex: curRound,
      dotPositions: curDotPositions,
      targetDots: curTargetDots,
      userRecallSequence: curUserSeq,
      currentLevel: curLvl,
    } = stateRef.current;

    if (curPhase === 'dot_blink') {
      const nextQ = generateSwitchQuestion(curLvl);
      setCurrentQuestion(nextQ);
      setPhase('logic_1');
      startStepTimer(LOGIC_QUESTION_MS);
    } else if (curPhase === 'logic_1' || curPhase === 'logic_2') {
      // Timeout -> Not Marked (0 pts), reset streak and drop to Level 1
      setLogicResults((prev) => [
        ...prev,
        {
          series: curSeries,
          round: curRound + 1,
          qNum: curPhase === 'logic_1' ? 1 : 2,
          level: curLvl,
          status: 'not_marked',
          responseTimeMs: null,
        },
      ]);
      setCorrectStreak(0);
      setCurrentLevel(1);
      advanceAfterLogic(1);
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
          dotPositions: [...curDotPositions],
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
    setCurrentLevel(1);
    setCorrectStreak(0);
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
        level: currentQuestion.level,
        status: isCorrect ? 'correct' : 'incorrect',
        responseTimeMs,
      },
    ]);

    if (isCorrect) {
      const nextStreak = correctStreak + 1;
      const nextLevel: 1 | 2 = nextStreak >= 2 ? 2 : 1;
      setCorrectStreak(nextStreak);
      setCurrentLevel(nextLevel);
      advanceAfterLogic(nextLevel);
    } else {
      // Incorrect -> reset streak & drop to Level 1, show brief red feedback
      setCorrectStreak(0);
      setCurrentLevel(1);
      setFeedbackState({
        type: 'logic_incorrect',
        selectedIndex: optionIndex,
        correctIndex: currentQuestion.correctIndex,
      });
      clearFeedbackTimeout();
      feedbackTimeoutRef.current = window.setTimeout(() => {
        advanceAfterLogic(1);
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
          dotPositions: [...dotPositions],
          targetDots: [...targetDots],
          userSequence: [...nextSeq],
          correctCount,
          notMarkedCount: 0,
          timedOut: false,
        },
      ]);

      if (correctCount === DOTS_PER_SERIES) {
        // Perfect 5/5 -> immediately start next series with a new random 20-dot pattern
        startNewSeries(seriesNumber + 1);
      } else {
        // Brief 1s visual feedback before next series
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
  // COMPUTED METRICS (LIVE & RESULTS)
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

  // Level 1 vs Level 2 Breakdown
  const computeLevelStats = (lvl: 1 | 2): LevelStats => {
    const subset = logicResults.filter((q) => q.level === lvl);
    const correct = subset.filter((q) => q.status === 'correct').length;
    const incorrect = subset.filter((q) => q.status === 'incorrect').length;
    const notMarked = subset.filter((q) => q.status === 'not_marked').length;
    const total = subset.length;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const answered = subset.filter(
      (q): q is LogicResult & { responseTimeMs: number } => q.responseTimeMs !== null
    );
    const avgSec =
      answered.length > 0
        ? (answered.reduce((acc, q) => acc + q.responseTimeMs, 0) / answered.length / 1000).toFixed(1)
        : '0.0';
    return { total, correct, incorrect, notMarked, accuracy, avgSec };
  };

  const level1Stats = computeLevelStats(1);
  const level2Stats = computeLevelStats(2);

  const totalCombinedScore = totalDotPoints + logicCorrect;
  const totalPossibleCombined = totalPossibleDotPoints + logicTotal;

  // --------------------------------------------------------------------------
  // RENDER: START SCREEN (CLEAN WHITE THEME)
  // --------------------------------------------------------------------------
  if (screen === 'start') {
    return (
      <div className="min-h-screen bg-white text-slate-900 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-lg shadow-slate-200/60 p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600">
              <Brain className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Spatial Memory &amp; Switch-Challenge
              </h1>
              <p className="text-slate-600 text-sm mt-0.5">
                30-minute adaptive dual-task cognitive assessment
              </p>
            </div>
          </div>

          {/* Rules Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-900">5s Random Dot Pattern (×5)</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Each series generates a unique 20-dot constellation. Memorize 5 blinking dots (5s each) — the layout stays identical until recall finishes.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <Zap className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-900">Two 40s Switch Puzzles</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  After each dot, solve 2 shape-permutation puzzles (40s each). Two consecutive correct answers unlock 2-step Level 2 puzzles.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-900">10s Exact-Order Recall</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Map the 5 blinked dots in exact order within 10s on the same constellation (+1 partial credit per exact position).
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-sm text-slate-900">Strictly Forward-Only</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  No going back. Unanswered questions auto-advance as <span className="font-semibold text-slate-800">Not Marked</span>. Series loop until 00:00.
                </p>
              </div>
            </div>
          </div>

          {/* Shape Legend */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Switch Shapes (Randomized Order)
            </span>
            <ShapeRow shapes={BASE_SHAPES} size={26} />
          </div>

          {/* Duration Selector */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-sm font-semibold text-slate-900">Exam Duration</span>
                <p className="text-xs text-slate-600">
                  Choose Official 30-Min Exam or 2-Min Quick Test.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {DURATION_PRESETS.map((preset) => {
                  const active = durationMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      onClick={() => setDurationMinutes(preset.minutes)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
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
            className="w-full py-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 transition-all active:scale-[0.99] cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            Start {durationMinutes}-Minute Exam
          </button>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // RENDER: RESULTS SCREEN (CLEAN WHITE THEME)
  // --------------------------------------------------------------------------
  if (screen === 'results') {
    return (
      <div className="min-h-screen bg-white text-slate-900 p-4 sm:p-8 flex justify-center">
        <div className="w-full max-w-4xl space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="p-3.5 rounded-xl bg-amber-100 border border-amber-200 text-amber-600">
                <Trophy className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Exam Complete</h1>
                <p className="text-slate-600 text-sm">
                  {durationMinutes}-minute Spatial Memory &amp; Adaptive Switch-Challenge Summary
                </p>
              </div>
            </div>
            <button
              onClick={() => setScreen('start')}
              className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Exam
            </button>
          </div>

          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Combined Score
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-indigo-600">
                  {totalCombinedScore}
                </span>
                <span className="text-slate-400 font-semibold">/ {totalPossibleCombined}</span>
              </div>
              <p className="text-xs text-slate-600 mt-2">
                {seriesResults.length} full series completed
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Dot Sequence Recall
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-emerald-600">
                  {totalDotPoints}
                </span>
                <span className="text-slate-400 font-semibold">/ {totalPossibleDotPoints}</span>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-slate-600">
                <span>
                  Perfect 5/5: <strong className="text-slate-900">{perfectSeriesCount}</strong>
                </span>
                <span>•</span>
                <span>
                  Not Marked: <strong className="text-amber-600">{totalNotMarkedDotSlots}</strong>
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Overall Logic Accuracy
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold text-blue-600">{logicAccuracy}%</span>
                <span className="text-slate-500 text-sm font-medium">
                  ({logicCorrect}/{logicTotal})
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="text-emerald-600 font-semibold">✓ {logicCorrect}</span>
                <span className="text-rose-600 font-semibold">✗ {logicIncorrect}</span>
                <span className="text-amber-600 font-semibold">⊘ {logicNotMarked} Not Marked</span>
              </div>
            </div>
          </div>

          {/* Level 1 vs Level 2 Adaptive Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: 'Level 1 (Single-Step Switch)', stats: level1Stats, badge: 'bg-blue-50 text-blue-700 border-blue-200' },
              { label: 'Level 2 (Two-Step Chained)', stats: level2Stats, badge: 'bg-purple-50 text-purple-700 border-purple-200' },
            ].map(({ label, stats, badge }) => (
              <div key={label} className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${badge}`}>
                    {label}
                  </span>
                  <span className="text-sm font-bold text-slate-900">{stats.accuracy}% Accuracy</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <div className="text-lg font-bold text-emerald-600">{stats.correct}</div>
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Correct</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <div className="text-lg font-bold text-rose-600">{stats.incorrect}</div>
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Wrong</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <div className="text-lg font-bold text-amber-600">{stats.notMarked}</div>
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Not Marked</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-2">
                    <div className="text-lg font-bold text-slate-800">{stats.avgSec}s</div>
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Avg Time</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Series-by-Series Constellation Review */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-bold text-slate-900">Series-by-Series Constellation Review</h2>
            </div>

            {seriesResults.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-sm border border-dashed border-slate-300 rounded-xl bg-slate-50">
                No full series were completed before the exam ended.
              </div>
            ) : (
              <div className="space-y-4 max-h-[480px] overflow-y-auto pr-1">
                {seriesResults.map((s) => (
                  <div
                    key={s.series}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">Series {s.series}</span>
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                            s.correctCount === DOTS_PER_SERIES
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {s.correctCount} / {DOTS_PER_SERIES} pts
                        </span>
                        {s.timedOut && (
                          <span className="text-xs text-amber-600 font-semibold">
                            (Timed out — {s.notMarkedCount} Not Marked)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Exact random 20-dot constellation used in Series {s.series}.
                      </p>
                    </div>

                    {/* Mini Constellation Comparison */}
                    <div className="flex items-center gap-5">
                      {/* Target Constellation */}
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 text-center font-semibold">
                          Target Order
                        </p>
                        <div className="relative w-32 h-32 bg-white border border-slate-200 rounded-xl">
                          {s.dotPositions.map((pos, idx) => {
                            const order = s.targetDots.indexOf(idx);
                            return (
                              <div
                                key={idx}
                                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                  order !== -1
                                    ? 'w-5 h-5 bg-indigo-600 text-white z-10 shadow-sm'
                                    : 'w-2 h-2 bg-slate-200'
                                }`}
                              >
                                {order !== -1 ? order + 1 : ''}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* User Mapped Constellation */}
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 text-center font-semibold">
                          Your Map
                        </p>
                        <div className="relative w-32 h-32 bg-white border border-slate-200 rounded-xl">
                          {s.dotPositions.map((pos, idx) => {
                            const order = s.userSequence.indexOf(idx);
                            const isExactMatch = order !== -1 && s.targetDots[order] === idx;
                            return (
                              <div
                                key={idx}
                                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center text-[9px] font-bold ${
                                  order === -1
                                    ? 'w-2 h-2 bg-slate-200'
                                    : isExactMatch
                                    ? 'w-5 h-5 bg-emerald-600 text-white z-10 shadow-sm'
                                    : 'w-5 h-5 bg-rose-600 text-white z-10 shadow-sm'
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
  // RENDER: ACTIVE EXAM SCREEN (CLEAN WHITE THEME)
  // --------------------------------------------------------------------------
  const stepProgressPct = Math.max(0, Math.min(100, (stepTimeLeftMs / stepTotalMs) * 100));
  const stepSecondsDisplay = (stepTimeLeftMs / 1000).toFixed(1);

  const globalUrgent = globalTimeLeftSec <= 15;
  const globalWarning = globalTimeLeftSec > 15 && globalTimeLeftSec <= 60;

  const phaseLabel =
    phase === 'dot_blink'
      ? `Round ${roundIndex + 1}/${DOTS_PER_SERIES} • Dot Blink`
      : phase === 'logic_1'
      ? `Round ${roundIndex + 1}/${DOTS_PER_SERIES} • Switch Q1`
      : phase === 'logic_2'
      ? `Round ${roundIndex + 1}/${DOTS_PER_SERIES} • Switch Q2`
      : 'Final Recall';

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Persistent Top Status Bar */}
      <header className="w-full bg-white/95 border-b border-slate-200 px-4 sm:px-6 py-3 sticky top-0 z-20 backdrop-blur">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          {/* Left: Series, Round & Adaptive Level Badge */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800">
              Series {seriesNumber}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              {phaseLabel}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                currentLevel === 2
                  ? 'bg-purple-50 border-purple-200 text-purple-700'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Level {currentLevel}
            </span>
            {correctStreak > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                {correctStreak}
              </span>
            )}
          </div>

          {/* Center: Global Countdown Timer */}
          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono text-base sm:text-lg font-bold tracking-wider ${
              globalUrgent
                ? 'bg-rose-50 border-rose-300 text-rose-600 animate-pulse'
                : globalWarning
                ? 'bg-amber-50 border-amber-300 text-amber-700'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatMMSS(globalTimeLeftSec)}</span>
          </div>

          {/* Right: Live Score & End Early */}
          <div className="flex items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
              Score: {totalCombinedScore}
            </div>
            <button
              onClick={endExam}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="End exam early and view current score"
            >
              <Flag className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">End Early</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Stage */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-lg shadow-slate-200/60 p-5 sm:p-7 space-y-6">
          {/* Step Timer Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="uppercase tracking-wider text-slate-500">
                {phase === 'dot_blink'
                  ? 'Memorize Blinking Dot Position'
                  : phase === 'recall'
                  ? 'Map the 5 Dots in Exact Order'
                  : `Switch-Challenge • Level ${currentQuestion?.level || currentLevel}`}
              </span>
              <span
                className={`font-mono text-sm ${
                  stepTimeLeftMs <= 3000 ? 'text-rose-600 font-bold' : 'text-indigo-600 font-bold'
                }`}
              >
                {stepSecondsDisplay}s
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/80">
              <div
                className={`h-full transition-all duration-75 ease-linear rounded-full ${
                  stepTimeLeftMs <= 3000
                    ? 'bg-rose-500'
                    : phase === 'dot_blink'
                    ? 'bg-indigo-600'
                    : phase === 'recall'
                    ? 'bg-emerald-500'
                    : 'bg-blue-600'
                }`}
                style={{ width: `${stepProgressPct}%` }}
              />
            </div>
          </div>

          {/* ============================================================== */}
          {/* PHASE 1: DOT BLINK (5 SECONDS — RANDOM 20-DOT CONSTELLATION)   */}
          {/* ============================================================== */}
          {phase === 'dot_blink' && (
            <div className="flex flex-col items-center space-y-4">
              <div className="relative w-full max-w-md aspect-square bg-slate-50 border border-slate-200 rounded-2xl shadow-inner overflow-hidden">
                {dotPositions.map((pos, idx) => {
                  const isTarget = idx === targetDots[roundIndex];
                  return (
                    <div
                      key={idx}
                      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2"
                    >
                      {isTarget && (
                        <span className="absolute inset-0 -m-2 rounded-full bg-indigo-500/35 animate-ping" />
                      )}
                      <div
                        className={`relative rounded-full transition-all duration-300 ${
                          isTarget
                            ? 'w-9 h-9 sm:w-10 sm:h-10 bg-indigo-600 ring-4 ring-indigo-300 shadow-lg shadow-indigo-600/40 scale-110'
                            : 'w-7 h-7 sm:w-8 sm:h-8 bg-white border-2 border-slate-300 shadow-xs'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500 text-center">
                Observe the highlighted dot ({roundIndex + 1} of {DOTS_PER_SERIES}). Clicking is disabled during this phase.
              </p>
            </div>
          )}

          {/* ============================================================== */}
          {/* PHASE 2 & 3: ADAPTIVE SWITCH-CHALLENGE (40 SECONDS EACH)       */}
          {/* ============================================================== */}
          {(phase === 'logic_1' || phase === 'logic_2') && currentQuestion && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {currentQuestion.prompt}
                </h2>
                {feedbackState?.type === 'logic_incorrect' && (
                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold">
                    <XCircle className="w-3.5 h-3.5" />
                    Incorrect
                  </span>
                )}
              </div>

              {/* Switch-Challenge Flow Diagram */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col items-center gap-3">
                {/* Input Row */}
                <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl py-3 px-4 flex flex-col items-center gap-1 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Input Order
                  </span>
                  {currentQuestion.hiddenPart === 'input' ? (
                    <div className="h-9 flex items-center justify-center px-6 rounded-lg bg-indigo-50 border-2 border-dashed border-indigo-400 text-indigo-700 font-bold text-lg">
                      ?
                    </div>
                  ) : (
                    <ShapeRow shapes={currentQuestion.input} size={32} showIndices />
                  )}
                </div>

                <ArrowDown className="w-4 h-4 text-slate-400" />

                {/* Code 1 Box */}
                <div
                  className={`px-5 py-2 rounded-xl font-mono text-xl font-extrabold tracking-[0.3em] border ${
                    currentQuestion.hiddenPart === 'code1'
                      ? 'bg-indigo-50 border-2 border-dashed border-indigo-400 text-indigo-700 tracking-normal'
                      : 'bg-white border-slate-300 text-slate-900 shadow-xs'
                  }`}
                >
                  {currentQuestion.hiddenPart === 'code1'
                    ? '?'
                    : currentQuestion.code1.join('')}
                </div>

                {/* Level 2 Second Step */}
                {currentQuestion.level === 2 && currentQuestion.code2 !== null && (
                  <>
                    <ArrowDown className="w-4 h-4 text-slate-400" />
                    <div
                      className={`px-5 py-2 rounded-xl font-mono text-xl font-extrabold tracking-[0.3em] border ${
                        currentQuestion.hiddenPart === 'code2'
                          ? 'bg-purple-50 border-2 border-dashed border-purple-400 text-purple-700 tracking-normal'
                          : 'bg-white border-slate-300 text-slate-900 shadow-xs'
                      }`}
                    >
                      {currentQuestion.hiddenPart === 'code2'
                        ? '?'
                        : currentQuestion.code2.join('')}
                    </div>
                  </>
                )}

                <ArrowDown className="w-4 h-4 text-slate-400" />

                {/* Output Row */}
                <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl py-3 px-4 flex flex-col items-center gap-1 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {currentQuestion.level === 2 ? 'Final Output Order' : 'Output Order'}
                  </span>
                  {currentQuestion.hiddenPart === 'output' ? (
                    <div className="h-9 flex items-center justify-center px-6 rounded-lg bg-indigo-50 border-2 border-dashed border-indigo-400 text-indigo-700 font-bold text-lg">
                      ?
                    </div>
                  ) : (
                    <ShapeRow shapes={currentQuestion.output} size={32} />
                  )}
                </div>
              </div>

              {/* 4 Multiple-Choice Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      className={`py-3.5 px-4 rounded-xl border-2 flex items-center justify-center transition-all cursor-pointer ${
                        isSelectedWrong
                          ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-200'
                          : isCorrectReveal
                          ? 'bg-emerald-50 border-emerald-500'
                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-indigo-400 active:scale-[0.98] shadow-xs'
                      }`}
                    >
                      {currentQuestion.optionType === 'code' ? (
                        <span className="font-mono text-xl font-extrabold tracking-[0.28em] text-slate-900">
                          {(opt as number[]).join('')}
                        </span>
                      ) : (
                        <ShapeRow shapes={opt as Shape[]} size={28} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* PHASE 4: FINAL RECALL (10 SECONDS — SAME 20-DOT CONSTELLATION) */}
          {/* ============================================================== */}
          {phase === 'recall' && (
            <div className="flex flex-col items-center space-y-4">
              <div className="w-full max-w-md flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-700">
                  Selected:{' '}
                  <strong className="text-indigo-600">{userRecallSequence.length}</strong> /{' '}
                  {DOTS_PER_SERIES}
                </p>

                {feedbackState?.type === 'recall_feedback' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-700 text-xs font-bold">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {feedbackState.correctCount}/{DOTS_PER_SERIES} Correct
                  </span>
                ) : (
                  <button
                    onClick={handleClearRecall}
                    disabled={userRecallSequence.length === 0 || !!feedbackState}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-semibold text-slate-700 border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>

              <div className="relative w-full max-w-md aspect-square bg-slate-50 border border-slate-200 rounded-2xl shadow-inner overflow-hidden">
                {dotPositions.map((pos, idx) => {
                  const seqIdx = userRecallSequence.indexOf(idx);
                  const isSelected = seqIdx !== -1;

                  let dotClasses =
                    'w-8 h-8 sm:w-9 sm:h-9 bg-white border-2 border-slate-300 hover:border-indigo-500 hover:bg-indigo-50 text-transparent shadow-xs';

                  if (feedbackState?.type === 'recall_feedback') {
                    if (isSelected) {
                      const isExact = feedbackState.targetSequence[seqIdx] === idx;
                      dotClasses = isExact
                        ? 'w-9 h-9 sm:w-10 sm:h-10 bg-emerald-600 border-2 border-emerald-700 text-white ring-4 ring-emerald-200 z-10'
                        : 'w-9 h-9 sm:w-10 sm:h-10 bg-rose-600 border-2 border-rose-700 text-white ring-4 ring-rose-200 z-10';
                    } else {
                      dotClasses = 'w-7 h-7 sm:w-8 sm:h-8 bg-white/70 border-2 border-slate-200 text-transparent';
                    }
                  } else if (isSelected) {
                    dotClasses =
                      'w-9 h-9 sm:w-10 sm:h-10 bg-indigo-600 border-2 border-indigo-700 text-white shadow-md shadow-indigo-600/30 scale-105 z-10';
                  }

                  return (
                    <button
                      key={idx}
                      onClick={() => handleRecallDotClick(idx)}
                      disabled={!!feedbackState || isSelected}
                      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center font-bold text-sm sm:text-base transition-all cursor-pointer ${dotClasses}`}
                      aria-label={`Dot ${idx + 1}`}
                    >
                      {isSelected ? seqIdx + 1 : ''}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-500 text-center">
                Map the 5 dots in the exact order they blinked. Auto-submits on the 5th selection.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
