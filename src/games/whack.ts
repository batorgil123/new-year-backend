// Цасан хүн цохих (Whack a snowman), Dec 19: snowmen pop up from 9 snow mounds for 30 s.
// The day's pop-ups come from the server's seed; the browser records each tap and the
// server replays them with the shared rules (whack-rules.ts). The score the browser
// claims is never trusted. One round: points = 1000 × earned ÷ the most possible.
import type { MoveResult } from './mini-games';
import {
  GIFTS_FROM_MS,
  HOLES,
  ROUND_MS,
  maxEarned,
  replayTaps,
  whackPoints,
  type Pop,
  type PopKind,
  type Tally,
  type Tap,
} from './whack-rules';

/** Network and timer slack when checking the round against the server's clock */
const SLACK_MS = 1_500;
/** 12 a second for 30 s, and a little over */
const MAX_TAPS = 400;
/** A mound stays empty this long between two pop-ups */
const REST_MS = 350;

export type WhackData = { pops: Pop[]; roundMs: number; max: number };

export type WhackRound = Tally & {
  /**
   * mismatch: the browser claimed another score (the replay counts); too-fast: sent
   * sooner than a round lasts (0); abandoned: started but never sent (reload mid-round)
   */
  rejected?: 'mismatch' | 'too-fast' | 'abandoned';
};

export type WhackProgress = {
  /** When the browser said the round started (ms since the game was started) */
  begunAt?: number;
  round?: WhackRound;
};

/** FNV-1a: a seed string → 32-bit number */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** mulberry32 → a number in [0, 1) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The day's pop-ups. They come faster and stay up shorter as the round goes on
 * (every 0.75 s for 1.15 s at the start, about every 0.45 s for 0.65 s at the end);
 * from halfway, two can come at once. 1 in 12 is golden; gifts only from 10 s on.
 */
export function generatePops(seed: string): Pop[] {
  const r = rng(hash(seed));
  const free = new Array<number>(HOLES).fill(0);
  const pops: Pop[] = [];
  const kindAt = (t: number): PopKind => {
    if (r() < 1 / 12) return 'gold';
    if (t >= GIFTS_FROM_MS && r() < 0.16) return 'gift';
    return 'snowman';
  };
  const place = (t: number, up: number) => {
    const open = [...Array(HOLES).keys()].filter((h) => free[h] <= t);
    if (!open.length) return false;
    const hole = open[Math.floor(r() * open.length)];
    pops.push({ t, hole, kind: kindAt(t), up });
    free[hole] = t + up + REST_MS;
    return true;
  };
  let t = 600;
  while (t < ROUND_MS - 700) {
    const f = t / ROUND_MS;
    const up = Math.min(Math.round(1150 - 500 * f), ROUND_MS - t);
    if (!place(t, up)) {
      t += 100;
      continue;
    }
    if (f > 0.5 && r() < 0.25) place(t, up);
    t += Math.round(750 - 330 * f + r() * 250);
  }
  return pops;
}

export function generateWhack(seed: string) {
  const pops = generatePops(seed);
  const data: WhackData = { pops, roundMs: ROUND_MS, max: maxEarned(pops) };
  // Nothing to hide (the pop-ups show anyway): DEV "show answer" lets a bot tap
  return { data, solution: { autoplay: true } };
}

export const startProgress = (): WhackProgress => ({});

export const whackScore = (data: WhackData, p: WhackProgress) =>
  p.round ? whackPoints(p.round.earned, data.max) : 0;

type RoundMove = { taps: Tap[]; earned: number };

function parse(move: unknown): RoundMove | { begin: true } | null {
  const m = move as Partial<RoundMove & { begin: boolean }> | null;
  if (!m) return null;
  if (m.begin === true) return { begin: true };
  if (!Number.isInteger(m.earned)) return null;
  if (!Array.isArray(m.taps) || m.taps.length > MAX_TAPS) return null;
  let last = 0;
  for (const tap of m.taps as unknown[]) {
    if (!Array.isArray(tap) || tap.length !== 2) return null;
    const [t, hole] = tap as unknown[];
    if (!Number.isInteger(t) || !Number.isInteger(hole)) return null;
    if ((t as number) < last) return null;
    last = t as number;
  }
  return m as RoundMove;
}

const result = (
  data: WhackData,
  p: WhackProgress,
  outcome: string,
): MoveResult & { score: number } => {
  const score = whackScore(data, p);
  return {
    outcome,
    progress: p,
    score,
    ...(p.round && { finished: { score, solved: !p.round.rejected } }),
  };
};

const EMPTY: Tally = {
  earned: 0,
  snowmen: 0,
  gold: 0,
  gifts: 0,
  empty: 0,
  ignored: 0,
};

/**
 * {begin} as the round starts, then {taps, earned} when it ends. A second begin means the
 * page was reloaded mid-round: the round is lost (0), since there is only one a day.
 */
export function whackMove(
  data: WhackData,
  progress: WhackProgress | undefined,
  move: unknown,
  atMs: number,
): MoveResult & { score: number } {
  const p = progress ?? startProgress();
  if (p.round) return result(data, p, 'repeat');
  const m = parse(move);
  if (!m) return result(data, p, 'invalid');
  if ('begin' in m) {
    if (p.begunAt === undefined) return result(data, { begunAt: atMs }, 'ok');
    return result(
      data,
      { ...p, round: { ...EMPTY, rejected: 'abandoned' } },
      'abandoned',
    );
  }
  const tally = replayTaps(data.pops, m.taps);
  // A round lasts 30 s: from its own start if the server heard it, else from the game's
  if (atMs - (p.begunAt ?? 0) < ROUND_MS - SLACK_MS) {
    return result(
      data,
      { ...p, round: { ...EMPTY, rejected: 'too-fast' } },
      'too-fast',
    );
  }
  const round: WhackRound =
    m.earned === tally.earned ? tally : { ...tally, rejected: 'mismatch' };
  return result(data, { ...p, round }, round.rejected ?? 'ok');
}

/** The round as the server counted it, once it's over */
export function whackView(
  data: WhackData,
  progress: WhackProgress | undefined,
) {
  const p = progress ?? startProgress();
  return {
    begun: p.begunAt !== undefined,
    round: p.round ?? null,
    score: whackScore(data, p),
    max: data.max,
  };
}
