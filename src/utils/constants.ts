export const GRID_ROWS = 4;
export const GRID_COLS = 5;
export const TOTAL_DOTS = GRID_ROWS * GRID_COLS; // 20
export const SEQUENCE_LENGTH = 5; // 5 dots per series
export const LOGIC_QUESTIONS_PER_ROUND = 2; // 10 per series

export const DEFAULT_EXAM_DURATION_S = 15 * 60; // 900 seconds (15:00)

export const DOT_BLINK_MS = 5000;
export const LOGIC_QUESTION_MS = 6000;
export const RECALL_MS = 10000;

export const LOGIC_INCORRECT_FEEDBACK_MS = 800;
export const RECALL_INCORRECT_FEEDBACK_MS = 1000;

export const DEV_DURATION_PRESETS = [
  { label: '15:00 (Full)', seconds: 900 },
  { label: '02:00 (Quick)', seconds: 120 },
  { label: '01:00 (Demo)', seconds: 60 },
  { label: '00:30 (Test)', seconds: 30 },
];
