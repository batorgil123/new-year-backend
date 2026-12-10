import {
  markGuess,
  startProgress,
  wordGuessMove,
  wordGuessScore,
  wordGuessView,
  type WordGuessProgress,
} from './wordguess';

const WORD = 'ӨВГӨН';

function play(guesses: unknown[]) {
  let progress: WordGuessProgress = startProgress();
  let last: ReturnType<typeof wordGuessMove> | undefined;
  for (const g of guesses) {
    last = wordGuessMove(WORD, progress, g);
    progress = last.progress;
  }
  return last!;
}

describe('wordguess scoring', () => {
  it('600 + bonus by guesses used; unsolved is 0', () => {
    expect([1, 2, 3, 4, 5, 6].map(wordGuessScore)).toEqual([
      1000, 950, 880, 800, 720, 650,
    ]);
    expect(wordGuessScore(null)).toBe(0);
  });
});

describe('markGuess', () => {
  it('marks right place, wrong place and absent letters', () => {
    expect(markGuess('САНАА', 'НАРАН')).toEqual([
      'present',
      'correct',
      'absent',
      'correct',
      'absent',
    ]);
  });

  it('does not mark a repeated letter present more often than the word has it', () => {
    // ӨВГӨН has two Ө: one in place, one elsewhere
    expect(markGuess(WORD, 'ӨӨӨАА')).toEqual([
      'correct',
      'present',
      'absent',
      'absent',
      'absent',
    ]);
    // БААГД has two А and one Г, all matched in place: the extra А and Г are absent
    expect(markGuess('БААГД', 'АААГГ')).toEqual([
      'absent',
      'correct',
      'correct',
      'correct',
      'absent',
    ]);
  });
});

describe('wordGuessMove', () => {
  it('solves in any letter case and scores by guesses used', () => {
    const r = play(['САНАА', 'өвгөн']);
    expect(r.outcome).toBe('solved');
    expect(r.finished).toEqual({ score: 950, solved: true });
  });

  it('ends after 6 misses with 0 points', () => {
    const r = play(['ААААА', 'ББББЬ', 'ВВВВВ', 'ГГГГГ', 'ДДДДД', 'ЕЕЕЕЕ']);
    expect(r.outcome).toBe('miss');
    expect(r.finished).toEqual({ score: 0, solved: false });
  });

  it('rejects anything but 5 Mongolian letters, and repeats, at no cost', () => {
    for (const bad of ['ӨВГӨ', 'ӨВГӨНН', 'HELLO', 'ӨВ1ӨН', 12345, null]) {
      expect(play([bad]).outcome).toBe('invalid');
    }
    const r = play(['САНАА', 'санаа']);
    expect(r.outcome).toBe('repeat');
    expect(r.progress.guesses).toHaveLength(1);
  });
});

describe('wordGuessView', () => {
  it('hides the word until the game is over', () => {
    const p = play(['САНАА']).progress;
    expect(wordGuessView(WORD, p, false).word).toBeUndefined();
    expect(wordGuessView(WORD, p, false).marks).toHaveLength(1);
    expect(wordGuessView(WORD, p, true).word).toBe(WORD);
  });
});
