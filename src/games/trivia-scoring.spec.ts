import { answerInTime, triviaPoints } from './trivia-scoring';

describe('triviaPoints', () => {
  it('gives 200 + up to 133 speed bonus for a correct answer', () => {
    expect(triviaPoints(true, 0)).toBe(333);
    expect(triviaPoints(true, 10_000)).toBe(267); // 200 + round(66.5)
    expect(triviaPoints(true, 15_000)).toBe(233); // 200 + round(33.25)
    expect(triviaPoints(true, 20_000)).toBe(200);
  });

  it('makes a perfect day 999', () => {
    expect(3 * triviaPoints(true, 0)).toBe(999);
  });

  it('gives 0 for a wrong answer, however fast', () => {
    expect(triviaPoints(false, 500)).toBe(0);
  });

  it('accepts a correct answer inside the 1 s grace with no bonus, and nothing later', () => {
    expect(triviaPoints(true, 20_800)).toBe(200);
    expect(answerInTime(21_000)).toBe(true);
    expect(answerInTime(21_001)).toBe(false);
    expect(triviaPoints(true, 21_001)).toBe(0);
  });
});
