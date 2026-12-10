// Trivia points (GAMES_SPEC §6, §7). Server time only.

export const TRIVIA_QUESTIONS = 3;
export const QUESTION_MS = 20_000;
/** Network allowance: an answer this late still counts, with no speed bonus. */
export const ANSWER_GRACE_MS = 1_000;
export const CORRECT_POINTS = 200;
export const MAX_SPEED_BONUS = 133;

/** 200 if correct + 133 × (seconds left ÷ 20), rounded. Wrong or late: 0. */
export function triviaPoints(correct: boolean, elapsedMs: number): number {
  if (!correct || elapsedMs > QUESTION_MS + ANSWER_GRACE_MS) return 0;
  const left = Math.max(0, QUESTION_MS - Math.max(0, elapsedMs)) / QUESTION_MS;
  return CORRECT_POINTS + Math.round(MAX_SPEED_BONUS * left);
}

/** Whether an answer sent `elapsedMs` after the question was shown is accepted. */
export const answerInTime = (elapsedMs: number) =>
  elapsedMs <= QUESTION_MS + ANSWER_GRACE_MS;
