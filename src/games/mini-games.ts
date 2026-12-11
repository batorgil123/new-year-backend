// Mini games (GAMES_SPEC §8). Each game is a pure module; MiniGameService runs the
// shared flow: how-to-play → start (server timer) → moves or one submit → points.
import {
  boatMove,
  boatView,
  generateBoat,
  startProgress as boatStart,
  type BoatProgress,
  type BoatSolution,
} from './boat';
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
  checkUnblock,
  generateUnblock,
  unblockBonus,
  type UnblockPuzzle,
} from './unblock';
import {
  startProgress as wordGuessStart,
  wordGuessMove,
  wordGuessView,
  type WordGuessProgress,
} from './wordguess';

export const FINISH_POINTS = 600;

export type CheckResult = {
  ok: boolean;
  reason?: string;
  failing?: number[];
  /** Move-scored games: the moves the server counted */
  moves?: number;
};
export type MoveResult = {
  /** invalid / repeat moves change nothing and cost nothing */
  outcome: string;
  progress: unknown;
  /** Boat race: a gate reached sooner than the boat can row; try again after this */
  waitMs?: number;
  /**
   * activeMs: the time that counts as the run's time (boat race: rowing only, not
   * paused or in the background); otherwise the time since the start
   */
  finished?: { score: number; solved: boolean; activeMs?: number };
};

type Data = Record<string, unknown>;

export type MiniGame = {
  /** Faster than this is treated as scripted and rejected (§8) */
  minMs: number;
  /** Generated games build the day's puzzle; content games come from seed:content */
  build?: (day: string) => { data: object; solution: Record<string, unknown> };
  /** One-shot games: the whole solution is sent once */
  check?: (data: Data, submission: unknown) => CheckResult;
  bonus?: (durationMs: number, check: CheckResult, data: Data) => number;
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
  unblock: {
    // 12+ moves can't honestly be dragged in under 10 s
    minMs: 10_000,
    build: (day) => {
      const { data, solution } = generateUnblock(`unblock:${day}`);
      return { data, solution: { path: solution } };
    },
    check: (data, submission) =>
      checkUnblock(data as UnblockPuzzle, submission),
    bonus: (_ms, check, data) =>
      unblockBonus(check.moves ?? Infinity, (data as UnblockPuzzle).shortest),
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

// Завиар уралдаан (§8.4): one move per gate; the server times every gate
MINI_GAMES.boat = {
  // The first question gate can't be reached before ~6.4 s (3 s countdown + rowing)
  minMs: 6_000,
  build: (day) => generateBoat(`boat:${day}`),
  startProgress: boatStart,
  move: (_data, solution, progress, move, atMs) =>
    boatMove(
      solution as BoatSolution,
      progress as BoatProgress | undefined,
      move,
      atMs,
    ),
  view: (solution, progress, done) =>
    boatView(
      solution as BoatSolution,
      progress as BoatProgress | undefined,
      done,
    ),
};

export const isMiniGame = (game: GameType | null): game is GameType =>
  !!game && game in MINI_GAMES;
