// Үг таах (GAMES_SPEC §8.3): a 5-letter Mongolian word in 6 tries. The word stays on
// the server; each guess comes back as colours only. Any 5 Cyrillic letters count.

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
const FINISH = 600;
/** Bonus by guesses used: 1 → 400 … 6 → 50 */
const BONUS = [400, 350, 280, 200, 120, 50];

/** Mongolian Cyrillic capitals, including Ө and Ү */
const LETTERS = /^[А-ЯЁӨҮ]{5}$/u;

export type Mark = 'correct' | 'present' | 'absent';
export type WordGuessProgress = { guesses: string[]; marks: Mark[][] };
export type WordGuessOutcome = 'solved' | 'miss' | 'repeat' | 'invalid';

export const startProgress = (): WordGuessProgress => ({
  guesses: [],
  marks: [],
});

/** Upper case, composed (so Ө typed two ways is the same letter), trimmed. */
export const normalise = (s: string) => s.normalize('NFC').trim().toUpperCase();

export function wordGuessScore(solvedAt: number | null): number {
  return solvedAt ? FINISH + BONUS[solvedAt - 1] : 0;
}

/**
 * Colours for one guess. Letters in the right place first; then each remaining
 * letter is "present" only as many times as the word still has it unmatched.
 */
export function markGuess(word: string, guess: string): Mark[] {
  const w = [...word];
  const g = [...guess];
  const marks: Mark[] = g.map((c, i) => (c === w[i] ? 'correct' : 'absent'));
  const left = new Map<string, number>();
  w.forEach((c, i) => {
    if (marks[i] !== 'correct') left.set(c, (left.get(c) ?? 0) + 1);
  });
  g.forEach((c, i) => {
    if (marks[i] === 'correct') return;
    const n = left.get(c) ?? 0;
    if (n > 0) {
      marks[i] = 'present';
      left.set(c, n - 1);
    }
  });
  return marks;
}

export function wordGuessMove(
  word: string,
  before: WordGuessProgress | undefined,
  input: unknown,
): {
  outcome: WordGuessOutcome;
  progress: WordGuessProgress;
  finished?: { score: number; solved: boolean };
} {
  const progress = before ?? startProgress();
  const guess = typeof input === 'string' ? normalise(input) : '';
  if (!LETTERS.test(guess) || progress.guesses.length >= MAX_GUESSES) {
    return { outcome: 'invalid', progress };
  }
  if (progress.guesses.includes(guess)) return { outcome: 'repeat', progress };

  const next: WordGuessProgress = {
    guesses: [...progress.guesses, guess],
    marks: [...progress.marks, markGuess(word, guess)],
  };
  const solved = guess === word;
  const over = solved || next.guesses.length >= MAX_GUESSES;
  return {
    outcome: solved ? 'solved' : 'miss',
    progress: next,
    finished: over
      ? { score: wordGuessScore(solved ? next.guesses.length : null), solved }
      : undefined,
  };
}

/** What the browser may see: guesses and colours; the word only once the game is over. */
export function wordGuessView(
  word: string,
  progress: WordGuessProgress | undefined,
  done: boolean,
) {
  const p = progress ?? startProgress();
  return {
    guesses: p.guesses,
    marks: p.marks,
    maxGuesses: MAX_GUESSES,
    word: done ? word : undefined,
  };
}
