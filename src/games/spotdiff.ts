// Ялгааг ол (GAMES_SPEC §8.5): two renders of the city, the lower one with 7 changes.
// The images and coordinates come from new-year-user/scripts/render-spotdiff.mjs; the
// coordinates stay on the server and each tap is checked here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SPOT_IMAGE, SPOTS } from './spotdiff/spots';

export type Spot = { id: string; x: number; y: number; r: number };

export const TOTAL = SPOTS.length;
const FINISH = 600;
const FULL_BONUS_MS = 60_000;
const ZERO_BONUS_MS = 360_000;
/** 3 wrong taps within 10 seconds lock the board for 5 seconds (stops tap-spamming) */
export const LOCK_WRONG = 3;
export const LOCK_WINDOW_MS = 10_000;
export const LOCK_MS = 5_000;
/** The smallest circle a finger can hit: about 44px on a 360px-wide phone image */
export const MIN_R = 0.065;

/** 600 × found ÷ 7; the bonus (400 under a minute, 0 at 6 minutes) only when all 7 are found. */
export function spotDiffScore(found: number, durationMs: number): number {
  if (found < TOTAL) return Math.round((FINISH * found) / TOTAL);
  if (durationMs <= FULL_BONUS_MS) return FINISH + 400;
  if (durationMs >= ZERO_BONUS_MS) return FINISH;
  return (
    FINISH +
    Math.round(
      (400 * (ZERO_BONUS_MS - durationMs)) / (ZERO_BONUS_MS - FULL_BONUS_MS),
    )
  );
}

const images = new Map<string, Buffer>();
/** The upper (a) or lower (b) picture; nest-cli copies them next to this file in dist */
export function spotDiffImage(which: 'a' | 'b'): Buffer {
  let image = images.get(which);
  if (!image) {
    image = readFileSync(join(__dirname, 'spotdiff', `${which}.webp`));
    images.set(which, image);
  }
  return image;
}

export const buildSpotDiff = () => ({
  data: { w: SPOT_IMAGE.w, h: SPOT_IMAGE.h, total: TOTAL },
  solution: { spots: SPOTS },
});

export type SpotDiffProgress = {
  found: string[];
  /** Times of recent wrong taps, in ms since the game started */
  wrong: number[];
  lockedUntil: number;
  misses: number;
};
export type SpotDiffOutcome =
  'found' | 'miss' | 'lock' | 'locked' | 'repeat' | 'giveup' | 'invalid';

export const startProgress = (): SpotDiffProgress => ({
  found: [],
  wrong: [],
  lockedUntil: 0,
  misses: 0,
});

const inUnit = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

/** A tap {x, y} (fractions of the image) on either image, or {giveUp: true}. atMs: since start. */
export function spotDiffMove(
  spots: Spot[],
  before: SpotDiffProgress | undefined,
  input: unknown,
  atMs: number,
): {
  outcome: SpotDiffOutcome;
  progress: SpotDiffProgress;
  finished?: { score: number; solved: boolean };
} {
  const p = before ?? startProgress();
  const move = (input ?? {}) as { x?: unknown; y?: unknown; giveUp?: unknown };
  if (move.giveUp === true) {
    return {
      outcome: 'giveup',
      progress: p,
      finished: { score: spotDiffScore(p.found.length, atMs), solved: false },
    };
  }
  if (!inUnit(move.x) || !inUnit(move.y)) {
    return { outcome: 'invalid', progress: p };
  }
  if (atMs < p.lockedUntil) return { outcome: 'locked', progress: p };

  // Distances in image widths, so circles stay round
  const aspect = SPOT_IMAGE.h / SPOT_IMAGE.w;
  const { x, y } = move;
  const near = spots
    .map((s) => ({
      s,
      d: Math.hypot(x - s.x, (y - s.y) * aspect),
    }))
    .filter(({ s, d }) => d <= Math.max(s.r, MIN_R))
    .sort((a, b) => a.d - b.d);
  const hit = near.find(({ s }) => !p.found.includes(s.id));
  if (hit) {
    const found = [...p.found, hit.s.id];
    const done = found.length === spots.length;
    return {
      outcome: 'found',
      progress: { ...p, found },
      finished: done
        ? { score: spotDiffScore(found.length, atMs), solved: true }
        : undefined,
    };
  }
  if (near.length) return { outcome: 'repeat', progress: p };

  const wrong = [...p.wrong.filter((t) => atMs - t < LOCK_WINDOW_MS), atMs];
  const lock = wrong.length >= LOCK_WRONG;
  return {
    outcome: lock ? 'lock' : 'miss',
    progress: {
      ...p,
      wrong: lock ? [] : wrong,
      lockedUntil: lock ? atMs + LOCK_MS : p.lockedUntil,
      misses: p.misses + 1,
    },
  };
}

/** What the browser may see: circles for what was found; every circle once the game is over. */
export function spotDiffView(
  spots: Spot[],
  progress: SpotDiffProgress | undefined,
  done: boolean,
  atMs: number,
) {
  const p = progress ?? startProgress();
  const circle = (s: Spot) => ({ x: s.x, y: s.y, r: Math.max(s.r, MIN_R) });
  return {
    found: spots.filter((s) => p.found.includes(s.id)).map(circle),
    missed: done
      ? spots.filter((s) => !p.found.includes(s.id)).map(circle)
      : undefined,
    total: spots.length,
    misses: p.misses,
    lockMs: done ? 0 : Math.max(0, p.lockedUntil - atMs),
  };
}
