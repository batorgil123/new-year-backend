// Mini games (GAMES_SPEC §8). Each game is a pure module; MiniGameService runs the
// shared flow: how-to-play → start (server timer) → moves or one submit → points.
import type { GameType } from './config/schedule';
import {
  connectionsMove,
  connectionsView,
  startProgress,
  type ConnectionsProgress,
} from './connections';
import type { ConnectionsGroup } from './content';
import { checkDominoes, dominoBonus, generateDominoes } from './dominoes';
import {
  buildMemory,
  memoryMove,
  memoryView,
  startProgress as memoryStart,
  type MemoryProgress,
} from './memory';
import {
  buildSpotDiff,
  spotDiffMove,
  spotDiffView,
  startProgress as spotDiffStart,
  type Spot,
  type SpotDiffProgress,
} from './spotdiff';
import {
  startProgress as wordGuessStart,
  wordGuessMove,
  wordGuessView,
  type WordGuessProgress,
} from './wordguess';

export const FINISH_POINTS = 600;

export type CheckResult = { ok: boolean; reason?: string; failing?: number[] };
export type MoveResult = {
  /** invalid / repeat moves change nothing and cost nothing */
  outcome: string;
  progress: unknown;
  finished?: { score: number; solved: boolean };
};

type Data = Record<string, unknown>;

export type MiniGame = {
  /** Faster than this is treated as scripted and rejected (§8) */
  minMs: number;
  /** Generated games build the day's puzzle; content games come from seed:content */
  build?: (day: string) => { data: object; solution: Record<string, unknown> };
  /** One-shot games: the whole solution is sent once */
  check?: (data: Data, submission: unknown) => CheckResult;
  bonus?: (durationMs: number) => number;
  /** Move games: each move is checked here; progress lives on the attempt */
  startProgress?: () => unknown;
  move?: (
    data: Data,
    solution: Data,
    progress: unknown,
    move: unknown,
    /** Since the server timer started */
    atMs: number,
  ) => MoveResult;
  /** What the browser may see of the progress (done: the game is over) */
  view?: (
    solution: Data,
    progress: unknown,
    done: boolean,
    atMs: number,
  ) => unknown;
};

export const MINI_GAMES: Partial<Record<GameType, MiniGame>> = {
  dominoes: {
    minMs: 5_000,
    build: (day) => {
      const { data, solution } = generateDominoes(`dominoes:${day}`);
      return { data, solution: { placements: solution } };
    },
    check: (data, submission) =>
      checkDominoes(data as Parameters<typeof checkDominoes>[0], submission),
    bonus: dominoBonus,
  },
  connections: {
    minMs: 5_000,
    startProgress,
    move: (data, solution, progress, guess) =>
      connectionsMove(
        data.words as string[],
        solution.groups as ConnectionsGroup[],
        progress as ConnectionsProgress | undefined,
        guess,
      ),
    view: (solution, progress, done) =>
      connectionsView(
        solution.groups as ConnectionsGroup[],
        progress as ConnectionsProgress | undefined,
        done,
      ),
  },
};

// The word never reaches the browser while playing (§8.3)
const wordOf = (solution: Data) => String(solution.word);

MINI_GAMES.wordguess = {
  minMs: 5_000,
  startProgress: wordGuessStart,
  move: (_data, solution, progress, guess) =>
    wordGuessMove(
      wordOf(solution),
      progress as WordGuessProgress | undefined,
      guess,
    ),
  view: (solution, progress, done) =>
    wordGuessView(
      wordOf(solution),
      progress as WordGuessProgress | undefined,
      done,
    ),
};

// The layout never reaches the browser while playing; each flip reveals one card (§8.4)
const layoutOf = (solution: Data) => solution.layout as string[];

MINI_GAMES.memory = {
  minMs: 5_000,
  build: buildMemory,
  startProgress: memoryStart,
  move: (_data, solution, progress, card) =>
    memoryMove(
      layoutOf(solution),
      progress as MemoryProgress | undefined,
      card,
    ),
  view: (solution, progress, done) =>
    memoryView(
      layoutOf(solution),
      progress as MemoryProgress | undefined,
      done,
    ),
};

// Coordinates never reach the browser while playing; each tap is checked here (§8.5)
const spotsOf = (solution: Data) => solution.spots as Spot[];

MINI_GAMES.spotdiff = {
  minMs: 5_000,
  build: buildSpotDiff,
  startProgress: spotDiffStart,
  move: (_data, solution, progress, tap, atMs) =>
    spotDiffMove(
      spotsOf(solution),
      progress as SpotDiffProgress | undefined,
      tap,
      atMs,
    ),
  view: (solution, progress, done, atMs) =>
    spotDiffView(
      spotsOf(solution),
      progress as SpotDiffProgress | undefined,
      done,
      atMs,
    ),
};

export const isMiniGame = (game: GameType | null): game is GameType =>
  !!game && game in MINI_GAMES;
