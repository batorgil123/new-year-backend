// Цасан хүн цохих: the rules both sides run. The browser uses them to show hits as they
// happen; the server replays the recorded taps with them and counts its own score.
// KEEP IN SYNC with new-year-user/src/components/games/whack/rules.ts (only the quotes differ).

export const ROUND_MS = 30_000;
export const HOLES = 9;
/** Gifts start popping up from this point in the round */
export const GIFTS_FROM_MS = 10_000;
/** Tapping an empty mound jams that mound for this long */
export const JAM_MS = 300;
/** No one reacts faster than this: a tap sooner after a pop-up doesn't count */
export const MIN_REACT_MS = 80;
/** More taps than this in any second don't count */
export const MAX_TAPS_PER_S = 12;

export type PopKind = 'snowman' | 'gold' | 'gift';
/** One pop-up: from t (ms into the round), for up ms, at a mound (0–8, row by row) */
export type Pop = { t: number; hole: number; kind: PopKind; up: number };
/** One tap: [ms into the round, mound] */
export type Tap = [number, number];

export const VALUE: Record<PopKind, number> = { snowman: 1, gold: 3, gift: -2 };

/** What a tap did: hit a pop (its index), hit an empty mound, or didn't count */
export type TapResult =
  | { kind: 'hit'; pop: number; value: number }
  | { kind: 'empty' }
  | { kind: 'jammed' | 'too-soon' | 'too-many' | 'out' };

export type Tally = {
  earned: number;
  snowmen: number;
  gold: number;
  gifts: number;
  empty: number;
  /** Taps that didn't count (jammed mound, too soon, too many, outside the round) */
  ignored: number;
};

/** The best score a round allows: every snowman and golden one, no gift */
export const maxEarned = (pops: Pop[]) =>
  pops.reduce((s, p) => s + Math.max(0, VALUE[p.kind]), 0);

/** Points for a round: 1000 × earned ÷ the most possible, never below 0 */
export const whackPoints = (earned: number, max: number) =>
  max > 0 ? Math.max(0, Math.min(1000, Math.round((1000 * earned) / max))) : 0;

/** The pop at a mound at time t that hasn't been hit, if any */
export function popAt(pops: Pop[], hit: Set<number>, hole: number, t: number) {
  for (let i = 0; i < pops.length; i++) {
    const p = pops[i];
    if (p.hole === hole && p.t <= t && t < p.t + p.up && !hit.has(i)) return i;
  }
  return -1;
}

/**
 * Plays taps one by one, in order. The browser calls tap() as the player taps; the server
 * feeds it the whole recorded list. Both end up with the same tally.
 */
export class Round {
  readonly hit = new Set<number>();
  readonly tally: Tally = {
    earned: 0,
    snowmen: 0,
    gold: 0,
    gifts: 0,
    empty: 0,
    ignored: 0,
  };
  private readonly jam: number[] = new Array<number>(HOLES).fill(-1);
  private readonly recent: number[] = [];

  constructor(readonly pops: Pop[]) {}

  /** Mound jammed until (ms into the round) */
  jammedUntil(hole: number) {
    return this.jam[hole];
  }

  tap(t: number, hole: number): TapResult {
    if (t < 0 || t > ROUND_MS || hole < 0 || hole >= HOLES)
      return this.ignore('out');
    while (this.recent.length && this.recent[0] <= t - 1000)
      this.recent.shift();
    this.recent.push(t);
    if (this.recent.length > MAX_TAPS_PER_S) return this.ignore('too-many');
    if (t < this.jam[hole]) return this.ignore('jammed');
    const i = popAt(this.pops, this.hit, hole, t);
    if (i < 0) {
      this.jam[hole] = t + JAM_MS;
      this.tally.empty++;
      return { kind: 'empty' };
    }
    if (t - this.pops[i].t < MIN_REACT_MS) return this.ignore('too-soon');
    this.hit.add(i);
    const kind = this.pops[i].kind;
    const value = VALUE[kind];
    this.tally.earned += value;
    if (kind === 'snowman') this.tally.snowmen++;
    else if (kind === 'gold') this.tally.gold++;
    else this.tally.gifts++;
    return { kind: 'hit', pop: i, value };
  }

  private ignore(kind: 'jammed' | 'too-soon' | 'too-many' | 'out') {
    this.tally.ignored++;
    return { kind } as const;
  }
}

/** The server's count of a recorded round */
export function replayTaps(pops: Pop[], taps: Tap[]): Tally {
  const round = new Round(pops);
  for (const [t, hole] of taps) round.tap(t, hole);
  return round.tally;
}

/** DEV "show answer" and tests: a perfect player, a quarter second after each pop-up */
export function perfectTaps(pops: Pop[], reactMs = 250): Tap[] {
  return pops
    .filter((p) => p.kind !== 'gift')
    .map((p): Tap => [p.t + Math.min(reactMs, p.up - 50), p.hole])
    .sort((a, b) => a[0] - b[0]);
}
