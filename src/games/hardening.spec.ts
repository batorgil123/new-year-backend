import { readFileSync } from 'fs';
import { join } from 'path';
import { DAILY_LOGIN_POINTS, PRIZE_PLACES } from './config/prizes';
import { SCHEDULE, daysFor } from './config/schedule';
import { connectionsScore } from './connections';
import {
  checkConnections,
  connectionsPuzzle,
  type ConnectionsSet,
} from './content';
import { countSolutions, dominoBonus, generateDominoes } from './dominoes';
import { MEMORY_ICONS, buildMemory, memoryBonus } from './memory';
import { MINI_GAMES } from './mini-games';
import { rankPlayers, type PlayerTotals } from './ranking';
import { MIN_R, TOTAL, spotDiffMove, spotDiffScore } from './spotdiff';
import { SPOTS } from './spotdiff/spots';
import { triviaPoints, TRIVIA_QUESTIONS } from './trivia-scoring';
import { wordGuessScore } from './wordguess';

// Step 8 hardening (GAMES_SPEC §12): cross-game rules the per-game specs don't cover.

const sample = <T>(name: string): T =>
  JSON.parse(
    readFileSync(join(__dirname, '../../content/sample', name), 'utf8'),
  ) as T;

/** Best possible score for each game type, from each game's own scoring. */
const BEST: Record<string, number> = {
  trivia: TRIVIA_QUESTIONS * triviaPoints(true, 0),
  dominoes: 600 + dominoBonus(0),
  connections: connectionsScore(4, 0),
  wordguess: wordGuessScore(1),
  memory: 600 + memoryBonus(10),
  spotdiff: spotDiffScore(TOTAL, 0),
};

describe('points across the event (§6)', () => {
  it('every game day is worth up to 1,000 points, trivia days 999', () => {
    for (const { game } of SCHEDULE) {
      expect(BEST[game]).toBe(game === 'trivia' ? 999 : 1000);
    }
  });

  it('daily login is 10 a day, 110 at most over the 11 days', () => {
    expect(DAILY_LOGIN_POINTS).toBe(10);
    expect(SCHEDULE.length * DAILY_LOGIN_POINTS).toBe(110);
  });

  it('every bonus stays within 0–400 and never grows with more time or moves', () => {
    const curves: [string, (n: number) => number, number[]][] = [
      ['dominoes', dominoBonus, range(0, 20 * 60_000, 15_000)],
      ['memory', memoryBonus, range(0, 60, 1)],
      [
        'spotdiff',
        (ms) => spotDiffScore(TOTAL, ms) - 600,
        range(0, 8 * 60_000, 5_000),
      ],
      ['trivia', (ms) => triviaPoints(true, ms) - 200, range(0, 20_000, 250)],
    ];
    for (const [name, bonus, xs] of curves) {
      const ys = xs.map(bonus);
      for (const [i, y] of ys.entries()) {
        expect([name, y >= 0 && y <= 400]).toEqual([name, true]);
        if (i) expect([name, y <= ys[i - 1]]).toEqual([name, true]);
      }
    }
  });

  it('every mini game day has a server game with a 5 s minimum time', () => {
    for (const { day, game } of SCHEDULE) {
      if (game === 'trivia') continue;
      expect([day, MINI_GAMES[game]?.minMs]).toEqual([day, 5_000]);
    }
  });
});

describe('puzzle uniqueness', () => {
  it('the real dominoes day and 60 other seeds each have exactly one solution', () => {
    const seeds = [
      ...daysFor('dominoes').map((d) => `dominoes:${d}`),
      ...Array.from({ length: 60 }, (_, i) => `hardening:${i}`),
    ];
    for (const seed of seeds) {
      const { data } = generateDominoes(seed);
      expect([seed, countSolutions(data, 3)]).toEqual([seed, 1]);
    }
  });

  it('connections: 16 different words, each in exactly one group, all on the board', () => {
    const set = sample<ConnectionsSet>('connections.json');
    expect(checkConnections(set).errors).toEqual([]);
    const words = set.groups.flatMap((g) => g.words);
    expect(new Set(words).size).toBe(16);
    const board = connectionsPuzzle(set).data.words;
    expect([...board].sort()).toEqual([...words].sort());
  });

  it('memory: 10 different icons, each exactly twice, one layout per day', () => {
    expect(new Set(MEMORY_ICONS).size).toBe(10);
    for (const day of daysFor('memory')) {
      const { layout } = buildMemory(day).solution;
      expect(layout).toHaveLength(20);
      for (const icon of MEMORY_ICONS) {
        expect(layout.filter((c) => c === icon)).toHaveLength(2);
      }
      expect(buildMemory(day)).toEqual(buildMemory(day));
    }
    expect(buildMemory('2026-12-21').solution.layout).not.toEqual(
      buildMemory('2026-12-22').solution.layout,
    );
  });

  it('spot the difference: 7 differences, and tapping each one finds that one', () => {
    expect(SPOTS).toHaveLength(7);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(7);
    for (const s of SPOTS) {
      expect(s.x > 0 && s.x < 1 && s.y > 0 && s.y < 1).toBe(true);
      const tap = spotDiffMove(SPOTS, undefined, { x: s.x, y: s.y }, 6_000);
      expect([s.id, tap.outcome, tap.progress.found]).toEqual([
        s.id,
        'found',
        [s.id],
      ]);
    }
    // Nowhere near a difference is a miss
    expect(
      spotDiffMove(SPOTS, undefined, { x: 0.05, y: 0.05 }, 6_000).outcome,
    ).toBe('miss');
    expect(MIN_R).toBeGreaterThan(0);
  });
});

describe('prize places with ties and organisers', () => {
  const at = (h: number) =>
    new Date(`2026-12-24T${String(h).padStart(2, '0')}:00:00+08:00`);
  const p = (
    id: string,
    points: number,
    over: Partial<PlayerTotals> = {},
  ): PlayerTotals => ({
    id,
    name: id,
    department: null,
    isOrganizer: false,
    points,
    durationMs: 100_000,
    lastFinishedAt: at(10),
    ...over,
  });

  it('gives the same order whatever order the players arrive in', () => {
    const players = Array.from({ length: 80 }, (_, i) =>
      p(`p${i}`, 1000 - Math.floor(i / 3) * 10, {
        durationMs: 100_000 + (i % 3) * 1_000,
        isOrganizer: i % 17 === 5,
      }),
    );
    const once = rankPlayers(players).map((r) => [r.id, r.rank]);
    for (let k = 0; k < 5; k++) {
      const shuffled = [...players].sort(() => Math.random() - 0.5);
      expect(rankPlayers(shuffled).map((r) => [r.id, r.rank])).toEqual(once);
    }
  });

  it('a tie on points at the prize line goes to the faster player, then the earlier finish', () => {
    const field = Array.from({ length: 49 }, (_, i) => p(`top${i}`, 2000 - i));
    const ranked = rankPlayers([
      ...field,
      p('slow', 500, { durationMs: 200_000 }),
      p('late', 500, { lastFinishedAt: at(12) }),
      p('early', 500, { lastFinishedAt: at(9) }),
    ]);
    const row = (id: string) => ranked.find((r) => r.id === id)!;
    expect(row('early')).toMatchObject({ rank: PRIZE_PLACES, prize: 10_000 });
    expect(row('late')).toMatchObject({ rank: 51, prize: null });
    expect(row('slow')).toMatchObject({ rank: 52, prize: null });
  });

  it('organisers between tied players do not take a place or shift the prizes', () => {
    const ranked = rankPlayers([
      p('a', 900, { durationMs: 1 }),
      p('org', 900, { durationMs: 2, isOrganizer: true }),
      p('b', 900, { durationMs: 3 }),
    ]);
    expect(ranked.map((r) => [r.id, r.rank, r.prize])).toEqual([
      ['a', 1, 100_000],
      ['org', null, null],
      ['b', 2, 90_000],
    ]);
  });
});

function range(from: number, to: number, step: number) {
  const out: number[] = [];
  for (let x = from; x <= to; x += step) out.push(x);
  return out;
}
