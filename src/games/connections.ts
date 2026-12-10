// Холбоос (GAMES_SPEC §8.2): 16 words, 4 hidden groups of 4, up to 4 mistakes.
// Every guess is checked here on the server; the browser only learns a group once
// it is found (or every group once the game is over).
import type { ConnectionsGroup } from './content';

export const MAX_MISTAKES = 4;
const FINISH = 600;
const PER_UNUSED_MISTAKE = 100;

export type ConnectionsProgress = {
  /** Group indexes in the order they were found */
  found: number[];
  mistakes: number;
  /** Every guess so far (sorted words joined), so a repeat costs nothing */
  tried: string[];
};

export type ConnectionsOutcome = 'correct' | 'wrong' | 'repeat' | 'invalid';

export const startProgress = (): ConnectionsProgress => ({
  found: [],
  mistakes: 0,
  tried: [],
});

/** Solved: 600 + 100 per unused mistake. Ended by the 4th mistake: 600 × found ÷ 4. */
export function connectionsScore(found: number, mistakes: number): number {
  if (found === 4)
    return FINISH + PER_UNUSED_MISTAKE * (MAX_MISTAKES - mistakes);
  return Math.round((FINISH * found) / 4);
}

export function connectionsMove(
  words: string[],
  groups: ConnectionsGroup[],
  before: ConnectionsProgress | undefined,
  guess: unknown,
): {
  outcome: ConnectionsOutcome;
  progress: ConnectionsProgress;
  group?: number;
  finished?: { score: number; solved: boolean };
} {
  const progress = before ?? startProgress();
  const taken = new Set(progress.found.flatMap((g) => groups[g].words));
  const valid =
    Array.isArray(guess) &&
    guess.length === 4 &&
    new Set(guess).size === 4 &&
    guess.every(
      (w): w is string =>
        typeof w === 'string' && words.includes(w) && !taken.has(w),
    );
  if (!valid) return { outcome: 'invalid', progress };

  const key = [...guess].sort().join('|');
  if (progress.tried.includes(key)) return { outcome: 'repeat', progress };

  const group = groups.findIndex((g) =>
    guess.every((w) => g.words.includes(w)),
  );
  const next: ConnectionsProgress = {
    found: group >= 0 ? [...progress.found, group] : progress.found,
    mistakes: progress.mistakes + (group >= 0 ? 0 : 1),
    tried: [...progress.tried, key],
  };
  const solved = next.found.length === groups.length;
  const over = solved || next.mistakes >= MAX_MISTAKES;
  return {
    outcome: group >= 0 ? 'correct' : 'wrong',
    progress: next,
    group: group >= 0 ? group : undefined,
    finished: over
      ? { score: connectionsScore(next.found.length, next.mistakes), solved }
      : undefined,
  };
}

/** What the browser may see: found groups, and the rest only after the game. */
export function connectionsView(
  groups: ConnectionsGroup[],
  progress: ConnectionsProgress | undefined,
  done: boolean,
) {
  const p = progress ?? startProgress();
  return {
    found: p.found.map((g) => groups[g]),
    missed: done ? groups.filter((_, i) => !p.found.includes(i)) : [],
    mistakes: p.mistakes,
    maxMistakes: MAX_MISTAKES,
  };
}
