import type {
  ComparisonPayload,
  LogicQuestion,
  OddOneOutItem,
  OddOneOutPayload,
  QuestionCategory,
  SequencePayload,
  ShapeKind,
  SymmetryPayload,
} from '../types/exam';
import { SEQUENCE_LENGTH, TOTAL_DOTS } from './constants';

let questionCounter = 0;

function nextId(): string {
  questionCounter += 1;
  return `q-${Date.now()}-${questionCounter}`;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateTargetSequence(): number[] {
  const indices = Array.from({ length: TOTAL_DOTS }, (_, i) => i);
  return shuffle(indices).slice(0, SEQUENCE_LENGTH);
}

export function formatTimeMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function createSymmetryQuestion(): LogicQuestion {
  const axis: 'vertical' | 'horizontal' = Math.random() < 0.5 ? 'vertical' : 'horizontal';
  const isSymmetric = Math.random() < 0.5;
  const grid: boolean[][] = Array.from({ length: 4 }, () => Array(4).fill(false));

  if (axis === 'vertical') {
    let filledCount = 0;
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        const val = Math.random() < 0.48;
        grid[r][c] = val;
        grid[r][3 - c] = val;
        if (val) filledCount += 2;
      }
    }
    // Avoid empty or completely full grids
    if (filledCount === 0) {
      const r = randInt(0, 3);
      grid[r][0] = true;
      grid[r][3] = true;
    } else if (filledCount === 16) {
      const r = randInt(0, 3);
      grid[r][1] = false;
      grid[r][2] = false;
    }
    if (!isSymmetric) {
      const flips = randInt(1, 2);
      for (let f = 0; f < flips; f += 1) {
        const r = randInt(0, 3);
        const c = randInt(0, 1);
        grid[r][3 - c] = !grid[r][3 - c];
      }
      // Guarantee actual asymmetry
      const stillSym = grid.every((row) => row[0] === row[3] && row[1] === row[2]);
      if (stillSym) {
        grid[0][3] = !grid[0][3];
      }
    }
  } else {
    let filledCount = 0;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const val = Math.random() < 0.48;
        grid[r][c] = val;
        grid[3 - r][c] = val;
        if (val) filledCount += 2;
      }
    }
    if (filledCount === 0) {
      const c = randInt(0, 3);
      grid[0][c] = true;
      grid[3][c] = true;
    } else if (filledCount === 16) {
      const c = randInt(0, 3);
      grid[1][c] = false;
      grid[2][c] = false;
    }
    if (!isSymmetric) {
      const flips = randInt(1, 2);
      for (let f = 0; f < flips; f += 1) {
        const r = randInt(0, 1);
        const c = randInt(0, 3);
        grid[3 - r][c] = !grid[3 - r][c];
      }
      const stillSym = [0, 1].every((r) =>
        grid[r].every((val, c) => val === grid[3 - r][c])
      );
      if (stillSym) {
        grid[3][0] = !grid[3][0];
      }
    }
  }

  const sig = `sym:${axis}:${grid.flat().map((b) => (b ? 1 : 0)).join('')}`;
  const payload: SymmetryPayload = { kind: 'symmetry', axis, grid };

  return {
    id: nextId(),
    signature: sig,
    category: 'symmetry',
    prompt:
      axis === 'vertical'
        ? 'Is this pattern vertically symmetrical?'
        : 'Is this pattern horizontally symmetrical?',
    payload,
    options: ['Yes', 'No'],
    correctIndex: isSymmetric ? 0 : 1,
  };
}

function createOddOneOutQuestion(): LogicQuestion {
  const shapes: ShapeKind[] = ['circle', 'square', 'triangle', 'diamond'];
  const baseShape = pick(shapes);
  const baseFilled = Math.random() < 0.5;
  const variant = pick(['shape', 'fill', 'rotation', 'dots'] as const);

  const items: OddOneOutItem[] = [];
  const oddIndex = randInt(0, 3);

  if (variant === 'shape') {
    const otherShape = pick(shapes.filter((s) => s !== baseShape));
    const dots = randInt(0, 2);
    for (let i = 0; i < 4; i += 1) {
      items.push({
        shape: i === oddIndex ? otherShape : baseShape,
        filled: baseFilled,
        rotation: 0,
        dots,
      });
    }
  } else if (variant === 'fill') {
    for (let i = 0; i < 4; i += 1) {
      items.push({
        shape: baseShape,
        filled: i === oddIndex ? !baseFilled : baseFilled,
        rotation: 0,
        dots: 0,
      });
    }
  } else if (variant === 'rotation') {
    const rotShape: ShapeKind = 'triangle';
    const baseRot = pick([0, 90, 180, 270]);
    const oddRot = (baseRot + pick([90, 180, 270])) % 360;
    for (let i = 0; i < 4; i += 1) {
      items.push({
        shape: rotShape,
        filled: baseFilled,
        rotation: i === oddIndex ? oddRot : baseRot,
        dots: 0,
      });
    }
  } else {
    const baseDots = randInt(1, 3);
    const oddDots = pick([1, 2, 3].filter((d) => d !== baseDots));
    const dotShape: ShapeKind = pick(['circle', 'square']);
    for (let i = 0; i < 4; i += 1) {
      items.push({
        shape: dotShape,
        filled: false,
        rotation: 0,
        dots: i === oddIndex ? oddDots : baseDots,
      });
    }
  }

  const sig = `odd:${variant}:${items
    .map((it) => `${it.shape[0]}${it.filled ? 1 : 0}${it.rotation}${it.dots}`)
    .join('-')}`;

  const payload: OddOneOutPayload = {
    kind: 'odd-one-out',
    items,
    reason: variant,
  };

  return {
    id: nextId(),
    signature: sig,
    category: 'odd-one-out',
    prompt: 'Select the odd one out.',
    payload,
    options: ['A', 'B', 'C', 'D'],
    correctIndex: oddIndex,
  };
}

function makeNumericOptions(answer: number): { options: string[]; correctIndex: number } {
  const distractors = new Set<number>();
  const deltas = shuffle([-6, -4, -3, -2, -1, 1, 2, 3, 4, 6]);
  for (const d of deltas) {
    if (distractors.size >= 3) break;
    const candidate = answer + d;
    if (candidate !== answer && candidate >= 0) {
      distractors.add(candidate);
    }
  }
  while (distractors.size < 3) {
    distractors.add(answer + distractors.size + 5);
  }
  const all = shuffle([answer, ...Array.from(distractors)]);
  return {
    options: all.map(String),
    correctIndex: all.indexOf(answer),
  };
}

function createSequenceQuestion(): LogicQuestion {
  const mode = pick(['arith', 'double', 'alternating', 'growing', 'letter'] as const);
  let tokens: string[] = [];
  let options: string[] = [];
  let correctIndex = 0;
  let prompt = 'What comes next in the sequence?';

  if (mode === 'arith') {
    const step = pick([2, 3, 4, 5, 6, 7, 8, -2, -3, -4]);
    const start = step > 0 ? randInt(1, 25) : randInt(25, 55);
    const nums = [0, 1, 2, 3].map((i) => start + i * step);
    const answer = start + 4 * step;
    tokens = nums.map(String);
    ({ options, correctIndex } = makeNumericOptions(answer));
  } else if (mode === 'double') {
    const start = randInt(1, 6);
    const nums = [start, start * 2, start * 4, start * 8];
    const answer = start * 16;
    tokens = nums.map(String);
    ({ options, correctIndex } = makeNumericOptions(answer));
  } else if (mode === 'alternating') {
    const a = randInt(2, 18);
    const b = a + randInt(3, 11);
    const stepA = pick([2, 3, 4, 5]);
    const stepB = pick([-1, -2, 2, 3]);
    const nums = [a, b, a + stepA, b + stepB];
    const answer = a + stepA * 2;
    tokens = nums.map(String);
    ({ options, correctIndex } = makeNumericOptions(answer));
  } else if (mode === 'growing') {
    const start = randInt(1, 12);
    const base = pick([1, 2]);
    const nums = [
      start,
      start + base,
      start + base + (base + 1),
      start + base + (base + 1) + (base + 2),
    ];
    const answer = nums[3] + (base + 3);
    tokens = nums.map(String);
    ({ options, correctIndex } = makeNumericOptions(answer));
  } else {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const step = pick([2, 3, 4]);
    const startIdx = randInt(0, alphabet.length - 1 - step * 4);
    const chars = [0, 1, 2, 3].map((i) => alphabet[startIdx + i * step]);
    const answer = alphabet[startIdx + 4 * step];
    tokens = chars;
    const distractorSet = new Set<string>();
    const offsets = shuffle([-3, -2, -1, 1, 2, 3]);
    for (const off of offsets) {
      if (distractorSet.size >= 3) break;
      const idx = startIdx + 4 * step + off;
      if (idx >= 0 && idx < alphabet.length && alphabet[idx] !== answer) {
        distractorSet.add(alphabet[idx]);
      }
    }
    const all = shuffle([answer, ...Array.from(distractorSet)]);
    options = all;
    correctIndex = all.indexOf(answer);
    prompt = 'Complete the letter pattern.';
  }

  const sig = `seq:${mode}:${tokens.join(',')}`;
  const payload: SequencePayload = { kind: 'sequence', tokens };

  return {
    id: nextId(),
    signature: sig,
    category: 'sequence',
    prompt,
    payload,
    options,
    correctIndex,
  };
}

function createRandomGrid3x3(filledTarget?: number): boolean[][] {
  const count = filledTarget ?? randInt(3, 6);
  const flat = Array(9).fill(false);
  const indices = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  for (let i = 0; i < Math.min(9, Math.max(1, count)); i += 1) {
    flat[indices[i]] = true;
  }
  return [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
}

function countGridDots(grid: boolean[][]): number {
  return grid.flat().filter(Boolean).length;
}

function gridsEqual(a: boolean[][], b: boolean[][]): boolean {
  for (let r = 0; r < a.length; r += 1) {
    for (let c = 0; c < a[r].length; c += 1) {
      if (a[r][c] !== b[r][c]) return false;
    }
  }
  return true;
}

function createComparisonQuestion(): LogicQuestion {
  const mode: 'count' | 'identical' = Math.random() < 0.5 ? 'count' : 'identical';
  let gridA = createRandomGrid3x3();
  let gridB: boolean[][];
  let answerYes: boolean;

  if (mode === 'count') {
    const countA = countGridDots(gridA);
    answerYes = Math.random() < 0.5;
    if (answerYes) {
      gridB = createRandomGrid3x3(countA);
    } else {
      const delta = pick([-2, -1, 1, 2]);
      const countB = Math.min(8, Math.max(1, countA + delta));
      gridB = createRandomGrid3x3(countB === countA ? countA + 1 : countB);
    }
    answerYes = countGridDots(gridA) === countGridDots(gridB);
  } else {
    answerYes = Math.random() < 0.5;
    gridB = gridA.map((row) => [...row]);
    if (!answerYes) {
      const r = randInt(0, 2);
      const c = randInt(0, 2);
      gridB[r][c] = !gridB[r][c];
    }
    answerYes = gridsEqual(gridA, gridB);
  }

  const sig = `cmp:${mode}:${gridA.flat().map((b) => (b ? 1 : 0)).join('')}:${gridB
    .flat()
    .map((b) => (b ? 1 : 0))
    .join('')}`;

  const payload: ComparisonPayload = { kind: 'comparison', mode, gridA, gridB };

  return {
    id: nextId(),
    signature: sig,
    category: 'comparison',
    prompt:
      mode === 'count'
        ? 'Do both grids have the same number of active cells?'
        : 'Are these two patterns identical?',
    payload,
    options: ['Yes', 'No'],
    correctIndex: answerYes ? 0 : 1,
  };
}

export function generateLogicQuestion(usedSignatures: Set<string>): LogicQuestion {
  const categories: QuestionCategory[] = [
    'symmetry',
    'odd-one-out',
    'sequence',
    'comparison',
  ];

  for (let attempt = 0; attempt < 25; attempt += 1) {
    const cat = pick(categories);
    let q: LogicQuestion;
    if (cat === 'symmetry') q = createSymmetryQuestion();
    else if (cat === 'odd-one-out') q = createOddOneOutQuestion();
    else if (cat === 'sequence') q = createSequenceQuestion();
    else q = createComparisonQuestion();

    if (!usedSignatures.has(q.signature)) {
      usedSignatures.add(q.signature);
      return q;
    }
  }

  // Fallback guaranteed unique signature
  const q = createSymmetryQuestion();
  usedSignatures.add(`${q.signature}-${Date.now()}`);
  return q;
}

export function generateSeriesQuestions(
  count: number,
  usedSignatures: Set<string>
): LogicQuestion[] {
  const result: LogicQuestion[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(generateLogicQuestion(usedSignatures));
  }
  return result;
}
