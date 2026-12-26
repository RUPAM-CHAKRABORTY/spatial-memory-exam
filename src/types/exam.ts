export type AppScreen = 'start' | 'exam' | 'results';

export type ExamPhase = 'dot-blink' | 'logic-q1' | 'logic-q2' | 'recall';

export type QuestionCategory = 'symmetry' | 'odd-one-out' | 'sequence' | 'comparison';

export type ShapeKind = 'circle' | 'square' | 'triangle' | 'diamond';

export interface SymmetryPayload {
  kind: 'symmetry';
  axis: 'vertical' | 'horizontal';
  grid: boolean[][]; // 4x4
}

export interface OddOneOutItem {
  shape: ShapeKind;
  filled: boolean;
  rotation: number; // degrees
  dots: number; // 0..3 inside or decorative
}

export interface OddOneOutPayload {
  kind: 'odd-one-out';
  items: OddOneOutItem[]; // length 4
  reason: string;
}

export interface SequencePayload {
  kind: 'sequence';
  tokens: string[]; // length 4 + '?' shown
}

export interface ComparisonPayload {
  kind: 'comparison';
  mode: 'count' | 'identical';
  gridA: boolean[][]; // 3x3
  gridB: boolean[][]; // 3x3
}

export type QuestionPayload =
  | SymmetryPayload
  | OddOneOutPayload
  | SequencePayload
  | ComparisonPayload;

export interface LogicQuestion {
  id: string;
  signature: string;
  category: QuestionCategory;
  prompt: string;
  payload: QuestionPayload;
  options: string[];
  correctIndex: number;
}

export type LogicOutcome = 'correct' | 'incorrect' | 'not-marked';

export interface LogicAttempt {
  questionId: string;
  seriesNumber: number;
  roundNumber: number; // 1..5
  slot: 1 | 2;
  category: QuestionCategory;
  prompt: string;
  selectedIndex: number | null;
  correctIndex: number;
  outcome: LogicOutcome;
  points: 0 | 1;
  responseTimeMs: number | null;
}

export interface SeriesRecord {
  seriesNumber: number;
  targetSequence: number[]; // length 5, indices 0..19
  userSequence: (number | null)[]; // length 5, null = Not Marked
  dotMatches: boolean[]; // length 5
  dotPoints: number; // 0..5
  notMarkedSlots: number; // 0..5
  completed: boolean; // true if recall phase finished (submitted or timed out)
  logicAttempts: LogicAttempt[];
}

export interface ExamSummary {
  totalScore: number;
  totalPossible: number;
  seriesAttempted: number;
  seriesCompleted: number;
  dotScore: number;
  dotPossible: number;
  perfectSeriesCount: number;
  dotNotMarkedCount: number;
  logicScore: number;
  logicTotal: number;
  logicCorrect: number;
  logicIncorrect: number;
  logicNotMarked: number;
  logicAccuracyPercent: number;
  logicAvgResponseMs: number | null;
  seriesRecords: SeriesRecord[];
  durationSeconds: number;
}
