// Цасан домино (GAMES_SPEC §8.1): place the given dominoes on the board so every
// coloured region's rule holds. Pure functions only: generate, solve, check.
import { seededRandom } from './content';

/** [row, col] */
export type Cell = [number, number];
export type Rule =
  | { kind: 'sum'; n: number }
  | { kind: 'equal' }
  | { kind: 'different' }
  | { kind: 'more'; n: number }
  | { kind: 'less'; n: number };
/** cells are indexes into DominoPuzzle.cells */
export type Region = { cells: number[]; rule: Rule };
/** What the browser sees */
export type DominoPuzzle = {
  rows: number;
  cols: number;
  cells: Cell[];
  regions: Region[];
  dominoes: [number, number][];
};
/** dominoes[domino][0] goes on cell a, dominoes[domino][1] on cell b */
export type Placement = { domino: number; a: number; b: number };

const ROWS = 5;
const COLS = 5;
const DOMINOES = 7;
const MAX_PIP = 6;

/** Full 400 under 2 minutes, falling linearly to 0 at 15 minutes (§8.1). */
export function dominoBonus(durationMs: number): number {
  const s = durationMs / 1000;
  if (s <= 120) return 400;
  if (s >= 900) return 0;
  return Math.round((400 * (900 - s)) / 780);
}

const adjacent = (x: Cell, y: Cell) =>
  Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) === 1;

/** Can a region still be satisfied? `values` are the filled cells, `open` the empty ones. */
function regionOk(rule: Rule, values: number[], open: number) {
  const sum = values.reduce((s, v) => s + v, 0);
  switch (rule.kind) {
    case 'sum':
      return open === 0
        ? sum === rule.n
        : sum <= rule.n && sum + MAX_PIP * open >= rule.n;
    case 'equal':
      return values.every((v) => v === values[0]);
    case 'different':
      return new Set(values).size === values.length;
    case 'more':
      return sum + MAX_PIP * open > rule.n;
    case 'less':
      return sum < rule.n;
  }
}

function regionIndex(p: DominoPuzzle) {
  const of = new Array<number>(p.cells.length).fill(-1);
  p.regions.forEach((r, i) => r.cells.forEach((c) => (of[c] = i)));
  return of;
}

/** Counts solutions (placements), stopping at `limit`. */
export function countSolutions(p: DominoPuzzle, limit = 2): number {
  const n = p.cells.length;
  const at = new Map(p.cells.map(([r, c], i) => [r * 100 + c, i]));
  const values = new Array<number | null>(n).fill(null);
  const used = new Array<boolean>(p.dominoes.length).fill(false);
  const of = regionIndex(p);
  const check = (cell: number) => {
    const ri = of[cell];
    if (ri < 0) return true;
    const region = p.regions[ri];
    const filled = region.cells
      .map((c) => values[c])
      .filter((v): v is number => v !== null);
    return regionOk(region.rule, filled, region.cells.length - filled.length);
  };
  let found = 0;
  const walk = (): void => {
    const first = values.indexOf(null);
    if (first < 0) {
      found++;
      return;
    }
    const [r, c] = p.cells[first];
    // Every earlier cell is filled, so the partner is to the right or below
    for (const partner of [
      at.get(r * 100 + c + 1),
      at.get((r + 1) * 100 + c),
    ]) {
      if (partner === undefined || values[partner] !== null) continue;
      for (let d = 0; d < p.dominoes.length; d++) {
        if (used[d]) continue;
        const [x, y] = p.dominoes[d];
        for (const [u, v] of x === y
          ? [[x, y]]
          : [
              [x, y],
              [y, x],
            ]) {
          values[first] = u;
          values[partner] = v;
          used[d] = true;
          if (check(first) && check(partner)) walk();
          values[first] = null;
          values[partner] = null;
          used[d] = false;
          if (found >= limit) return;
        }
      }
    }
  };
  walk();
  return found;
}

/** Server-side check of a submitted solution. Returns the regions that fail. */
export function checkDominoes(
  p: DominoPuzzle,
  placements: unknown,
): { ok: boolean; reason?: 'shape' | 'rules'; failing: number[] } {
  const bad = { ok: false, reason: 'shape' as const, failing: [] };
  if (!Array.isArray(placements) || placements.length !== p.dominoes.length)
    return bad;
  const values = new Array<number | null>(p.cells.length).fill(null);
  const seen = new Set<number>();
  for (const raw of placements as Placement[]) {
    const { domino, a, b } = raw ?? {};
    const valid = (i: unknown): i is number =>
      Number.isInteger(i) &&
      (i as number) >= 0 &&
      (i as number) < p.cells.length;
    if (!Number.isInteger(domino) || domino < 0 || domino >= p.dominoes.length)
      return bad;
    if (seen.has(domino) || !valid(a) || !valid(b) || a === b) return bad;
    if (
      !adjacent(p.cells[a], p.cells[b]) ||
      values[a] !== null ||
      values[b] !== null
    )
      return bad;
    seen.add(domino);
    [values[a], values[b]] = p.dominoes[domino];
  }
  const failing = p.regions
    .map((r, i) =>
      regionOk(
        r.rule,
        r.cells.map((c) => values[c]!),
        0,
      )
        ? -1
        : i,
    )
    .filter((i) => i >= 0);
  return failing.length
    ? { ok: false, reason: 'rules', failing }
    : { ok: true, failing };
}

type Rand = () => number;
const pick = <T>(rand: Rand, items: readonly T[]) =>
  items[Math.floor(rand() * items.length)];
/** Fisher–Yates with the seeded generator: identical on every machine */
function shuffle<T>(rand: Rand, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A random connected board tiled by 7 dominoes inside 5×5. */
function tiling(rand: Rand) {
  const taken = new Set<number>();
  const pairs: [Cell, Cell][] = [];
  const key = ([r, c]: Cell) => r * 100 + c;
  const free = ([r, c]: Cell) =>
    r >= 0 && c >= 0 && r < ROWS && c < COLS && !taken.has(key([r, c]));
  const steps: Cell[] = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  const place = (x: Cell, y: Cell) => {
    taken.add(key(x));
    taken.add(key(y));
    pairs.push([x, y]);
  };
  place([2, 1], [2, 2]);
  for (let guard = 0; pairs.length < DOMINOES && guard < 500; guard++) {
    const from = pick(rand, pairs.flat());
    const s1 = pick(rand, steps);
    const x: Cell = [from[0] + s1[0], from[1] + s1[1]];
    if (!free(x)) continue;
    const s2 = pick(rand, steps);
    const y: Cell = [x[0] + s2[0], x[1] + s2[1]];
    if (free(y)) place(x, y);
  }
  return pairs.length === DOMINOES ? pairs : null;
}

function ruleFor(rand: Rand, values: number[]): Rule {
  const sum = values.reduce((s, v) => s + v, 0);
  const allEqual = values.length > 1 && values.every((v) => v === values[0]);
  const allDifferent =
    values.length > 2 && new Set(values).size === values.length;
  const roll = rand();
  if (allEqual && roll < 0.7) return { kind: 'equal' };
  if (allDifferent && roll < 0.35) return { kind: 'different' };
  if (roll < 0.75 || values.length > 3) return { kind: 'sum', n: sum };
  // Inequalities: loose enough to need other clues, tight enough to help
  if (rand() < 0.5 && sum > 0)
    return { kind: 'more', n: sum - 1 - Math.floor(rand() * Math.min(2, sum)) };
  return { kind: 'less', n: sum + 1 + Math.floor(rand() * 2) };
}

/** Random connected regions of 1–4 cells; about 1 in 6 cells stays free. */
function regions(rand: Rand, cells: Cell[], values: number[]): Region[] {
  const owner = new Array<number>(cells.length).fill(-1);
  const order = shuffle(
    rand,
    cells.map((_, i) => i),
  );
  const out: Region[] = [];
  for (const start of order) {
    if (owner[start] >= 0) continue;
    if (rand() < 0.16) {
      owner[start] = -2;
      continue;
    }
    const size = pick(rand, [1, 2, 2, 3, 3, 3, 4]);
    const group = [start];
    owner[start] = out.length;
    while (group.length < size) {
      const options = cells
        .map((_, i) => i)
        .filter(
          (i) =>
            owner[i] === -1 && group.some((g) => adjacent(cells[g], cells[i])),
        );
      if (!options.length) break;
      const next = pick(rand, options);
      owner[next] = out.length;
      group.push(next);
    }
    out.push({
      cells: group.sort((a, b) => a - b),
      rule: ruleFor(
        rand,
        group.map((i) => values[i]),
      ),
    });
  }
  return out;
}

/** The day's puzzle: same seed, same puzzle; always exactly one solution. */
export function generateDominoes(seed: string): {
  data: DominoPuzzle;
  solution: Placement[];
} {
  const rand = seededRandom(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const pairs = tiling(rand);
    if (!pairs) continue;
    // Board cells in reading order; the solver relies on it
    const cells = pairs.flat().sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const at = (x: Cell) =>
      cells.findIndex((c) => c[0] === x[0] && c[1] === x[1]);
    const all: [number, number][] = [];
    for (let a = 0; a <= MAX_PIP; a++)
      for (let b = a; b <= MAX_PIP; b++) all.push([a, b]);
    const set = shuffle(rand, all).slice(0, DOMINOES);
    const values = new Array<number>(cells.length);
    const solution: Placement[] = pairs.map(([x, y], i) => {
      const [u, v] = set[i];
      values[at(x)] = u;
      values[at(y)] = v;
      return { domino: i, a: at(x), b: at(y) };
    });
    for (let tries = 0; tries < 30; tries++) {
      const data: DominoPuzzle = {
        rows: ROWS,
        cols: COLS,
        cells,
        regions: regions(rand, cells, values),
        dominoes: set,
      };
      // Medium: a few regions, not a cell-by-cell giveaway
      if (data.regions.length < 4 || data.regions.length > 7) continue;
      if (countSolutions(data, 2) === 1) return { data, solution };
    }
  }
  throw new Error(`No unique dominoes puzzle for seed ${seed}`);
}
