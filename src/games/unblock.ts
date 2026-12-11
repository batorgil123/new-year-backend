// Машиныг гарга (Unblock the car): slide cars and buses along their own direction until
// the red car (vehicle 0) leaves through the exit on the right of row 3.
// Pure functions only: generate, solve, check.
import { seededRandom } from './content';

export const SIZE = 6;
/** The red car's row and the exit (0-based, so row 3 on screen) */
export const EXIT_ROW = 2;
/** The red car is out once its left end reaches this column */
const GOAL_COL = SIZE - 2;
/** The day's puzzle has a shortest solution in this range */
export const MIN_SHORTEST = 12;
export const MAX_SHORTEST = 20;
/** More than this is not a real attempt (a slow, careful solve is well under 100) */
const MAX_SUBMITTED = 400;
/** A component bigger than this is skipped: too slow to search on the first request */
const MAX_STATES = 60_000;

/** row, col: top-left cell. dir h slides left/right, v slides up/down. */
export type Vehicle = { row: number; col: number; len: 2 | 3; dir: 'h' | 'v' };
/** What the browser sees: the board and the shortest solution length, not the solution */
export type UnblockPuzzle = {
  size: number;
  exitRow: number;
  vehicles: Vehicle[];
  shortest: number;
};
/** Vehicle v slides so its top-left end lands on `to` (a column if h, a row if v) */
export type UnblockMove = { v: number; to: number };

/** 600 + 400 at the shortest length, falling linearly to 0 at three times it. */
export function unblockBonus(moves: number, shortest: number): number {
  if (moves <= shortest) return 400;
  const zero = shortest * 3;
  if (moves >= zero) return 0;
  return Math.round((400 * (zero - moves)) / (zero - shortest));
}

// ---- Board state: one number per vehicle (its column if h, its row if v) ----

type Shape = { fixed: number[]; len: number[]; h: boolean[] };

const shapeOf = (vehicles: Vehicle[]): Shape => ({
  fixed: vehicles.map((v) => (v.dir === 'h' ? v.row : v.col)),
  len: vehicles.map((v) => v.len),
  h: vehicles.map((v) => v.dir === 'h'),
});
const positionsOf = (vehicles: Vehicle[]) =>
  vehicles.map((v) => (v.dir === 'h' ? v.col : v.row));
const cellOf = (s: Shape, i: number, along: number) =>
  s.h[i] ? s.fixed[i] * SIZE + along : along * SIZE + s.fixed[i];

/** Which vehicle covers each cell, or -1 */
function grid(s: Shape, pos: number[]) {
  const g = new Int8Array(SIZE * SIZE).fill(-1);
  for (let i = 0; i < pos.length; i++)
    for (let k = 0; k < s.len[i]; k++) g[cellOf(s, i, pos[i] + k)] = i;
  return g;
}

// Positions are 0–5, so a state packs into one base-6 number (14 vehicles < 2^53)
const encode = (pos: number[]) => pos.reduceRight((k, p) => k * SIZE + p, 0);
function decode(key: number, n: number) {
  const pos = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    pos[i] = key % SIZE;
    key = Math.floor(key / SIZE);
  }
  return pos;
}

/** Every single-move neighbour: one vehicle slides any distance in one direction. */
function neighbours(s: Shape, pos: number[]): { v: number; to: number }[] {
  const g = grid(s, pos);
  const out: { v: number; to: number }[] = [];
  for (let i = 0; i < pos.length; i++) {
    for (let to = pos[i] - 1; to >= 0 && g[cellOf(s, i, to)] < 0; to--)
      out.push({ v: i, to });
    for (
      let end = pos[i] + s.len[i];
      end < SIZE && g[cellOf(s, i, end)] < 0;
      end++
    )
      out.push({ v: i, to: end - s.len[i] + 1 });
  }
  return out;
}

const solved = (pos: number[]) => pos[0] === GOAL_COL;

/** Shortest number of moves to get the red car out, or -1. Breadth-first search. */
export function shortestSolution(p: UnblockPuzzle): number {
  const s = shapeOf(p.vehicles);
  const start = positionsOf(p.vehicles);
  if (solved(start)) return 0;
  const seen = new Set([encode(start)]);
  let frontier = [start];
  for (let depth = 1; frontier.length; depth++) {
    const next: number[][] = [];
    for (const pos of frontier) {
      for (const { v, to } of neighbours(s, pos)) {
        const after = [...pos];
        after[v] = to;
        const key = encode(after);
        if (seen.has(key)) continue;
        if (solved(after)) return depth;
        seen.add(key);
        next.push(after);
      }
    }
    frontier = next;
  }
  return -1;
}

/** Server-side replay of the player's moves. Consecutive slides of one vehicle count as one move. */
export function checkUnblock(
  p: UnblockPuzzle,
  submission: unknown,
): {
  ok: boolean;
  reason?: 'shape' | 'move' | 'unsolved';
  failing: number[];
  moves?: number;
} {
  if (
    !Array.isArray(submission) ||
    !submission.length ||
    submission.length > MAX_SUBMITTED
  )
    return { ok: false, reason: 'shape', failing: [] };
  const s = shapeOf(p.vehicles);
  const pos = positionsOf(p.vehicles);
  let moves = 0;
  for (const [i, raw] of (submission as unknown[]).entries()) {
    const bad = { ok: false, reason: 'move' as const, failing: [i] };
    if (solved(pos)) return bad; // nothing moves once the red car is out
    const { v, to } = (raw ?? {}) as Partial<UnblockMove>;
    if (!Number.isInteger(v) || v! < 0 || v! >= pos.length) return bad;
    if (!Number.isInteger(to) || to! < 0 || to! > SIZE - s.len[v!]) return bad;
    if (to === pos[v!]) return bad;
    // Every cell it passes over must be free
    const g = grid(s, pos);
    const [from, last] =
      to! < pos[v!]
        ? [to!, pos[v!] - 1]
        : [pos[v!] + s.len[v!], to! + s.len[v!] - 1];
    for (let k = from; k <= last; k++) if (g[cellOf(s, v!, k)] >= 0) return bad;
    // Every slide is a move, as the browser's counter shows it (a car let go in a new cell)
    moves++;
    pos[v!] = to!;
  }
  if (!solved(pos)) return { ok: false, reason: 'unsolved', failing: [] };
  return { ok: true, failing: [], moves };
}

// ---- Generator ----

type Rand = () => number;

/** A random crowded parking lot: the red car in the exit row, 10–13 others. */
function randomLot(rand: Rand): Vehicle[] {
  const vehicles: Vehicle[] = [
    { row: EXIT_ROW, col: Math.floor(rand() * 3), len: 2, dir: 'h' },
  ];
  const want = 11 + Math.floor(rand() * 4);
  const taken = new Set<number>([
    EXIT_ROW * SIZE + vehicles[0].col,
    EXIT_ROW * SIZE + vehicles[0].col + 1,
  ]);
  for (let tries = 0; vehicles.length < want && tries < 300; tries++) {
    const len = rand() < 0.28 ? 3 : 2;
    const dir = rand() < 0.5 ? 'h' : 'v';
    const along = Math.floor(rand() * (SIZE - len + 1));
    const across = Math.floor(rand() * SIZE);
    // Only the red car drives along the exit row
    if (dir === 'h' && across === EXIT_ROW) continue;
    const v: Vehicle =
      dir === 'h'
        ? { row: across, col: along, len, dir }
        : { row: along, col: across, len, dir };
    const cells = Array.from({ length: len }, (_, k) =>
      dir === 'h' ? across * SIZE + along + k : (along + k) * SIZE + across,
    );
    if (cells.some((c) => taken.has(c))) continue;
    cells.forEach((c) => taken.add(c));
    vehicles.push(v);
  }
  return vehicles;
}

/**
 * Every state reachable from this lot, and each one's distance to the nearest solved
 * state. Null if the red car can never get out or the search is too big.
 */
function distances(s: Shape, start: number[]) {
  const n = start.length;
  const index = new Map<number, number>([[encode(start), 0]]);
  const keys = [encode(start)];
  for (let i = 0; i < keys.length; i++) {
    const pos = decode(keys[i], n);
    for (const { v, to } of neighbours(s, pos)) {
      const after = [...pos];
      after[v] = to;
      const key = encode(after);
      if (index.has(key)) continue;
      if (keys.length >= MAX_STATES) return null;
      index.set(key, keys.length);
      keys.push(key);
    }
  }
  // Moves are reversible, so searching back from every solved state gives each distance
  const dist = new Int16Array(keys.length).fill(-1);
  let frontier: number[] = [];
  keys.forEach((k, i) => {
    if (k % SIZE === GOAL_COL) {
      dist[i] = 0;
      frontier.push(i);
    }
  });
  if (!frontier.length) return null;
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const pos = decode(keys[i], n);
      for (const { v, to } of neighbours(s, pos)) {
        const after = [...pos];
        after[v] = to;
        const j = index.get(encode(after))!;
        if (dist[j] >= 0) continue;
        dist[j] = d;
        next.push(j);
      }
    }
    frontier = next;
  }
  return { keys, index, dist };
}

/** The day's puzzle: same seed, same puzzle; shortest solution 12–20 moves. */
export function generateUnblock(seed: string): {
  data: UnblockPuzzle;
  solution: UnblockMove[];
} {
  const rand = seededRandom(seed);
  for (let attempt = 0; attempt < 5000; attempt++) {
    const lot = randomLot(rand);
    const s = shapeOf(lot);
    const found = distances(s, positionsOf(lot));
    if (!found) continue;
    const { keys, index, dist } = found;
    let deepest = 0;
    for (const d of dist) deepest = Math.max(deepest, d);
    if (deepest < MIN_SHORTEST) continue;
    // The hardest start this lot allows, capped at 20
    const target = Math.min(deepest, MAX_SHORTEST);
    const starts: number[] = [];
    dist.forEach((d, i) => d === target && starts.push(i));
    const n = lot.length;
    const start = decode(keys[starts[Math.floor(rand() * starts.length)]], n);
    // Walk downhill to a solved state: that is a shortest solution
    const path: UnblockMove[] = [];
    let pos = start;
    for (let d = target; d > 0; d--) {
      const step = neighbours(s, pos).find(({ v, to }) => {
        const after = [...pos];
        after[v] = to;
        return dist[index.get(encode(after))!] === d - 1;
      })!;
      path.push(step);
      pos = [...pos];
      pos[step.v] = step.to;
    }
    const vehicles = lot.map((v, i): Vehicle =>
      v.dir === 'h' ? { ...v, col: start[i] } : { ...v, row: start[i] },
    );
    return {
      data: { size: SIZE, exitRow: EXIT_ROW, vehicles, shortest: target },
      solution: path,
    };
  }
  throw new Error(`No unblock puzzle for seed ${seed}`);
}
