// Завь ба бодлого (Boat race): row through 7 question gates. Passing a question gate
// reveals the question and its 4 answers; the answer gate behind it has one lane per
// answer, and only the correct lane lets the boat through. A wrong lane ends the run.
// Pure functions only: generate, move, view. The browser never learns a correct lane
// before it has chosen one (§8).
import { seededRandom } from './content';

export const BOAT_QUESTIONS = 7;
export const LANES = 4;
/** Each correct gate: 100, plus up to 40 for passing near the lane centre */
export const GATE_POINTS = 100;
export const MAX_AIM_BONUS = 40;
/** Finishing all 7 gates */
export const FINISH_BONUS = 20;
/** The boat is this far from a lane centre at most and still in that lane */
export const MAX_OFFSET = 0.5;
/** Network jitter allowed on each gate before it counts as early */
export const TIMING_SLACK_MS = 400;
/** Network time allowed on top of the rowing time, per gate, in the run's time */
export const ACTIVE_GRACE_MS = 1_500;

/**
 * The boat's world, shared with the browser so both sides run the same race.
 * Distances in lake units, speed in units per second ("Дунд" speed of the original).
 */
export const PHYSICS = {
  /** Where the boat sits; a gate is passed when it reaches this distance */
  boatZ: 2.6,
  /** The first question gate starts here */
  firstQuestionZ: 24,
  /** The answer gate appears here when a question gate is passed */
  answerZ: 42,
  /** The next question gate appears here after a correct answer gate */
  nextQuestionZ: 28,
  baseSpeed: 5.6,
  /** Faster after each correct gate */
  speedStep: 0.5,
  /** 3-2-1 before the boat moves */
  countdownMs: 3000,
  /** Lane centres, left to right (A–D) */
  laneCentres: [-1.5, -0.5, 0.5, 1.5],
} as const;

export type BoatQuestion = { q: string; answers: string[] };
/** What the browser sees before playing: only how the race runs */
export type BoatData = { questions: number; physics: typeof PHYSICS };
/** Never sent (except the DEV "show answer" toggle) */
export type BoatSolution = { questions: BoatQuestion[]; lanes: number[] };

export type BoatGate = {
  lane: number | null;
  correct: boolean;
  points: number;
  /** null: the gate was skipped (a reload after the question showed) */
  offset: number | null;
};
export type BoatProgress = {
  /** Question gates passed */
  revealed: number;
  /** Answer gates passed, in order */
  gates: BoatGate[];
  /** Server time of the last accepted gate, ms since the attempt started */
  lastAt: number;
  /**
   * The run's time: the gaps between accepted gates, each capped at the rowing time
   * plus ACTIVE_GRACE_MS, so a pause, the background or a reload adds nothing
   */
  activeMs: number;
  score: number;
};

export type BoatOutcome =
  'revealed' | 'correct' | 'wrong' | 'skipped' | 'early' | 'invalid';

export const startProgress = (): BoatProgress => ({
  revealed: 0,
  gates: [],
  lastAt: 0,
  activeMs: 0,
  score: 0,
});

// ---- Questions (genQ levels 0–6 of the original, on the day's seed) ----

type Rand = () => number;
const between = (rand: Rand, a: number, b: number) =>
  a + Math.floor(rand() * (b - a + 1));

function wrongAnswers(rand: Rand, answer: number, n: number): string[] {
  const out = new Set<string>();
  const near = [-10, -2, -1, 1, 2, 10, -5, 5, -20, 20];
  let guard = 0;
  while (out.size < n && guard++ < 200) {
    const d =
      guard < 40
        ? near[between(rand, 0, near.length - 1)]
        : between(rand, -15, 15);
    const w = answer + d;
    if (w >= 0 && w !== answer) out.add(String(w));
  }
  return [...out];
}

/** One mental-math question; harder with each level. */
export function makeQuestion(rand: Rand, level: number) {
  let q: string;
  let answer: number;
  let a: number;
  let b: number;
  let c: number;
  switch (level) {
    case 0:
      a = between(rand, 24, 79);
      b = between(rand, 13, 68);
      q = `${a} + ${b}`;
      answer = a + b;
      break;
    case 1:
      a = between(rand, 61, 140);
      b = between(rand, 18, a - 12);
      q = `${a} − ${b}`;
      answer = a - b;
      break;
    case 2:
      a = between(rand, 12, 19);
      b = between(rand, 3, 9);
      q = `${a} × ${b}`;
      answer = a * b;
      break;
    case 3:
      b = between(rand, 4, 12);
      answer = between(rand, 6, 15);
      a = b * answer;
      q = `${a} ÷ ${b}`;
      break;
    case 4: {
      const p = [10, 20, 25, 50, 75][between(rand, 0, 4)];
      const base = [40, 60, 80, 120, 160, 200, 240][between(rand, 0, 6)];
      q = `${base} × ${p}%`;
      answer = (base * p) / 100;
      break;
    }
    case 5:
      a = between(rand, 11, 19);
      b = between(rand, 4, 9);
      c = between(rand, 10, 40);
      q = `${a} × ${b} − ${c}`;
      answer = a * b - c;
      break;
    default:
      a = between(rand, 6, 12);
      b = between(rand, 5, 9);
      c = between(rand, 3, 9);
      q = `(${a} + ${b}) × ${c}`;
      answer = (a + b) * c;
  }
  return {
    q: `${q} = ?`,
    correct: String(answer),
    wrong: wrongAnswers(rand, answer, 3),
  };
}

/** At most this many of the day's correct answers share a lane */
export const MAX_PER_LANE = 3;

function fisherYates<T>(items: T[], rand: Rand): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * The lane of each correct answer, drawn from a shuffled deck with 3 cards per lane:
 * every lane is right 25% of the time over many days, and no lane more than 3 times
 * in one day (plain shuffling put 4 or more in one lane on about 1 day in 4).
 */
export function answerLanes(rand: Rand): number[] {
  const deck = Array.from(
    { length: LANES * MAX_PER_LANE },
    (_, k) => k % LANES,
  );
  return fisherYates(deck, rand).slice(0, BOAT_QUESTIONS);
}

/** The day's 7 questions, answers shuffled; the same for everyone with the same seed. */
export function generateBoat(seed: string): {
  data: BoatData;
  solution: BoatSolution;
} {
  const rand = seededRandom(seed);
  // Its own stream, so the questions stay what the seed always gave
  const lanes = answerLanes(seededRandom(`${seed}:lanes`));
  const questions: BoatQuestion[] = [];
  for (let level = 0; level < BOAT_QUESTIONS; level++) {
    const { q, correct, wrong } = makeQuestion(rand, level);
    const answers = fisherYates([...wrong], rand);
    answers.splice(lanes[level], 0, correct);
    questions.push({ q, answers });
  }
  return {
    data: { questions: BOAT_QUESTIONS, physics: PHYSICS },
    solution: { questions, lanes },
  };
}

// ---- Scoring ----

/** Up to 40 for the lane centre, falling linearly to 0 at the lane edge. */
export function aimBonus(offset: number): number {
  return Math.round(
    MAX_AIM_BONUS * Math.max(0, 1 - Math.abs(offset) / MAX_OFFSET),
  );
}

/** Points so far, plus the finish bonus when all 7 gates were correct. */
export function boatScore(gates: BoatGate[]): number {
  const sum = gates.reduce((s, g) => s + g.points, 0);
  const all = gates.length === BOAT_QUESTIONS && gates.every((g) => g.correct);
  return sum + (all ? FINISH_BONUS : 0);
}

/** Speed while heading for question i and its answer gate (i correct gates behind it). */
export const speedAt = (i: number) => PHYSICS.baseSpeed + PHYSICS.speedStep * i;

/**
 * The shortest honest time before a gate, measured from the gate before it
 * (or from the start, for the first question gate).
 */
export function minGapMs(gate: 'q' | 'a', i: number): number {
  const { boatZ, firstQuestionZ, answerZ, nextQuestionZ, countdownMs } =
    PHYSICS;
  const run = (from: number) => ((from - boatZ) / speedAt(i)) * 1000;
  if (gate === 'a') return run(answerZ);
  return i === 0 ? countdownMs + run(firstQuestionZ) : run(nextQuestionZ);
}

// ---- Moves ----

type BoatMove =
  | { gate: 'q'; i: number }
  | { gate: 'a'; i: number; lane: number; offset: number }
  | { gate: 'skip'; i: number };

function parseMove(raw: unknown): BoatMove | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (!Number.isInteger(m.i)) return null;
  const i = m.i as number;
  if (m.gate === 'q' || m.gate === 'skip') return { gate: m.gate, i };
  if (m.gate !== 'a') return null;
  const lane = m.lane;
  const offset = m.offset;
  if (
    !Number.isInteger(lane) ||
    (lane as number) < 0 ||
    (lane as number) >= LANES ||
    typeof offset !== 'number' ||
    !Number.isFinite(offset) ||
    Math.abs(offset) > MAX_OFFSET
  ) {
    return null;
  }
  return { gate: 'a', i, lane: lane as number, offset };
}

/**
 * One gate. The browser reports only which gate it reached and, at an answer gate,
 * its lane and its distance from the lane centre. The server decides right or
 * wrong and the points; anything else the browser sends is ignored.
 */
export function boatMove(
  solution: BoatSolution,
  before: BoatProgress | undefined,
  raw: unknown,
  atMs: number,
): {
  outcome: BoatOutcome;
  progress: BoatProgress;
  /** early: try again after this long */
  waitMs?: number;
  finished?: { score: number; solved: boolean; activeMs: number };
} {
  const progress = before ?? startProgress();
  /** Time rowed since the last gate: never more than the boat needs, plus the network */
  const active = (gate: 'q' | 'a', i: number) =>
    (progress.activeMs ?? 0) +
    Math.round(
      Math.min(
        Math.max(0, atMs - progress.lastAt),
        minGapMs(gate, i) + ACTIVE_GRACE_MS,
      ),
    );
  const move = parseMove(raw);
  const answered = progress.gates.length;
  const over =
    answered === BOAT_QUESTIONS || progress.gates.some((g) => !g.correct);
  if (!move || over) return { outcome: 'invalid', progress };

  // A reload after the question showed: that gate counts as wrong
  if (move.gate === 'skip') {
    if (move.i !== answered || progress.revealed !== answered + 1) {
      return { outcome: 'invalid', progress };
    }
    const gates = [
      ...progress.gates,
      { lane: null, correct: false, points: 0, offset: null },
    ];
    const next = {
      ...progress,
      gates,
      lastAt: atMs,
      activeMs: active('a', answered),
      score: boatScore(gates),
    };
    return {
      outcome: 'skipped',
      progress: next,
      finished: { score: next.score, solved: false, activeMs: next.activeMs },
    };
  }

  const expected =
    progress.revealed === answered
      ? { gate: 'q' as const, i: answered }
      : { gate: 'a' as const, i: answered };
  if (move.gate !== expected.gate || move.i !== expected.i) {
    return { outcome: 'invalid', progress };
  }

  // No faster than the boat can row from the last gate
  const earliest = progress.lastAt + minGapMs(move.gate, move.i);
  if (atMs < earliest - TIMING_SLACK_MS) {
    return {
      outcome: 'early',
      progress,
      waitMs: Math.ceil(earliest - TIMING_SLACK_MS - atMs),
    };
  }

  if (move.gate === 'q') {
    return {
      outcome: 'revealed',
      progress: {
        ...progress,
        revealed: progress.revealed + 1,
        lastAt: atMs,
        activeMs: active('q', move.i),
      },
    };
  }

  const correct = solution.lanes[move.i] === move.lane;
  const gate: BoatGate = {
    lane: move.lane,
    correct,
    points: correct ? GATE_POINTS + aimBonus(move.offset) : 0,
    offset: move.offset,
  };
  const gates = [...progress.gates, gate];
  const next: BoatProgress = {
    ...progress,
    gates,
    lastAt: atMs,
    activeMs: active('a', move.i),
    score: boatScore(gates),
  };
  const done = !correct || gates.length === BOAT_QUESTIONS;
  return {
    outcome: correct ? 'correct' : 'wrong',
    progress: next,
    finished: done
      ? { score: next.score, solved: correct, activeMs: next.activeMs }
      : undefined,
  };
}

/**
 * What the browser may see: the questions it has reached, its gates, and the
 * correct lane only for a gate it has already missed.
 */
export function boatView(
  solution: BoatSolution,
  before: BoatProgress | undefined,
  done: boolean,
) {
  const progress = before ?? startProgress();
  return {
    revealed: progress.revealed,
    questions: solution.questions.slice(0, progress.revealed),
    gates: progress.gates.map((g, i) => ({
      lane: g.lane,
      correct: g.correct,
      points: g.points,
      ...(!g.correct && { correctLane: solution.lanes[i] }),
    })),
    score: progress.score,
    done,
  };
}
