import type { ConnectionsGroup } from './content';
import {
  connectionsMove,
  connectionsScore,
  connectionsView,
  startProgress,
  type ConnectionsProgress,
} from './connections';

const groups: ConnectionsGroup[] = [
  { title: 'A', words: ['a1', 'a2', 'a3', 'a4'], level: 1 },
  { title: 'B', words: ['b1', 'b2', 'b3', 'b4'], level: 2 },
  { title: 'C', words: ['c1', 'c2', 'c3', 'c4'], level: 3 },
  { title: 'D', words: ['d1', 'd2', 'd3', 'd4'], level: 4 },
];
const words = groups.flatMap((g) => g.words);
/** Distinct wrong guesses that avoid group A's words */
const wrong = (n: number) => ['b1', 'c1', `d${n}`, n === 1 ? 'b2' : 'c2'];

function play(guesses: unknown[]) {
  let progress: ConnectionsProgress = startProgress();
  let last: ReturnType<typeof connectionsMove> | undefined;
  for (const g of guesses) {
    last = connectionsMove(words, groups, progress, g);
    progress = last.progress;
  }
  return last!;
}

describe('connections scoring', () => {
  it('solved: 600 + 100 per unused mistake', () => {
    expect(connectionsScore(4, 0)).toBe(1000);
    expect(connectionsScore(4, 3)).toBe(700);
  });
  it('ended by the 4th mistake: 600 × found ÷ 4, no bonus', () => {
    expect(connectionsScore(0, 4)).toBe(0);
    expect(connectionsScore(1, 4)).toBe(150);
    expect(connectionsScore(3, 4)).toBe(450);
  });
});

describe('connectionsMove', () => {
  it('finds groups in any word order and finishes a clean solve with 1,000', () => {
    const r = play([
      ['a4', 'a1', 'a3', 'a2'],
      groups[1].words,
      groups[2].words,
      groups[3].words,
    ]);
    expect(r.outcome).toBe('correct');
    expect(r.progress.found).toEqual([0, 1, 2, 3]);
    expect(r.finished).toEqual({ score: 1000, solved: true });
  });

  it('ends the game on the 4th mistake', () => {
    const r = play([groups[0].words, wrong(1), wrong(2), wrong(3), wrong(4)]);
    expect(r.outcome).toBe('wrong');
    expect(r.finished).toEqual({ score: 150, solved: false });
  });

  it('does not charge a mistake for a repeated guess', () => {
    const r = play([wrong(1), ['b2', 'd1', 'c1', 'b1']]);
    expect(r.outcome).toBe('repeat');
    expect(r.progress.mistakes).toBe(1);
  });

  it('rejects malformed guesses and words already found, at no cost', () => {
    for (const bad of [
      'a1',
      ['a1', 'a2', 'a3'],
      ['a1', 'a1', 'a2', 'a3'],
      ['a1', 'a2', 'a3', 'zz'],
    ]) {
      expect(play([bad]).outcome).toBe('invalid');
    }
    const r = play([groups[0].words, groups[0].words]);
    expect(r.outcome).toBe('invalid');
    expect(r.progress.mistakes).toBe(0);
  });
});

describe('connectionsView', () => {
  it('shows only found groups while playing, and the rest once done', () => {
    const p = play([groups[2].words, ['a1', 'b1', 'd1', 'a2']]).progress;
    const playing = connectionsView(groups, p, false);
    expect(playing.found.map((g) => g.title)).toEqual(['C']);
    expect(playing.missed).toEqual([]);
    expect(playing.mistakes).toBe(1);
    expect(connectionsView(groups, p, true).missed.map((g) => g.title)).toEqual(
      ['A', 'B', 'D'],
    );
  });
});
