import { generatePops, generateWhack, whackMove, whackView } from './whack';
import {
  GIFTS_FROM_MS,
  HOLES,
  JAM_MS,
  ROUND_MS,
  Round,
  maxEarned,
  perfectTaps,
  replayTaps,
  whackPoints,
  type Pop,
  type Tap,
} from './whack-rules';

const SEED = 'whack:2026-12-19';
const { data } = generateWhack(SEED);
const AFTER = ROUND_MS + 3_000; // the round's end, as the server sees it

/** begin at 3 s (after the countdown), then the round's taps at the end */
function play(taps: Tap[], earned: number, sentAt = AFTER) {
  const begun = whackMove(data, undefined, { begin: true }, 3_000);
  return whackMove(
    data,
    begun.progress as never,
    { taps, earned },
    sentAt + 3_000,
  );
}

describe('whack: the day’s pop-ups', () => {
  it('the same seed gives the same sequence; another day another', () => {
    expect(generatePops(SEED)).toEqual(generatePops(SEED));
    expect(generatePops('whack:2026-12-20')).not.toEqual(generatePops(SEED));
  });

  it('fits the round, never doubles up a mound, gifts only from 10 s', () => {
    for (const day of ['12-19', '12-20', '12-21', '12-22', '12-23']) {
      const pops = generatePops(`whack:2026-${day}`);
      expect(pops.length).toBeGreaterThan(35);
      expect(pops.length).toBeLessThan(80);
      for (const p of pops) {
        expect(p.hole).toBeGreaterThanOrEqual(0);
        expect(p.hole).toBeLessThan(HOLES);
        expect(p.t + p.up).toBeLessThanOrEqual(ROUND_MS);
        if (p.kind === 'gift')
          expect(p.t).toBeGreaterThanOrEqual(GIFTS_FROM_MS);
      }
      for (let h = 0; h < HOLES; h++) {
        const at = pops.filter((p) => p.hole === h);
        for (let i = 1; i < at.length; i++)
          expect(at[i].t).toBeGreaterThanOrEqual(at[i - 1].t + at[i - 1].up);
      }
      const gold = pops.filter((p) => p.kind === 'gold').length;
      expect(gold).toBeGreaterThan(0);
      expect(gold).toBeLessThan(pops.length / 5);
      expect(pops.some((p) => p.kind === 'gift')).toBe(true);
    }
  });
});

describe('whack: the rules', () => {
  const pops: Pop[] = [
    { t: 1000, hole: 0, kind: 'snowman', up: 1000 },
    { t: 1000, hole: 4, kind: 'gold', up: 1000 },
    { t: 12000, hole: 8, kind: 'gift', up: 900 },
  ];

  it('snowman +1, golden +3, gift −2', () => {
    const t = replayTaps(pops, [
      [1300, 0],
      [1400, 4],
      [12300, 8],
    ]);
    expect(t).toMatchObject({ earned: 2, snowmen: 1, gold: 1, gifts: 1 });
    expect(maxEarned(pops)).toBe(4);
  });

  it('a tap under 80 ms after a pop-up doesn’t count', () => {
    const t = replayTaps(pops, [
      [1050, 0],
      [1079, 4],
    ]);
    expect(t).toMatchObject({ earned: 0, ignored: 2 });
    // ...but the snowman is still there to hit
    expect(
      replayTaps(pops, [
        [1050, 0],
        [1080, 0],
      ]).earned,
    ).toBe(1);
  });

  it('an empty mound jams that mound for 0.3 s, not the others', () => {
    const r = new Round(pops);
    expect(r.tap(800, 0).kind).toBe('empty');
    expect(r.tap(1000 + 99, 0).kind).toBe('jammed'); // jammed until 1100
    expect(r.tap(1099, 4).kind).toBe('hit');
    expect(r.tap(800 + JAM_MS, 0).kind).toBe('hit');
  });

  it('more than 12 taps in a second don’t count', () => {
    const taps: Tap[] = Array.from({ length: 13 }, (_, i) => [
      2000 + i * 70,
      1 + (i % 3),
    ]);
    taps.push([2000 + 13 * 70, 0]); // the snowman is gone by then anyway
    const r = new Round(pops);
    const kinds = taps.map(([t, h]) => r.tap(t, h).kind);
    expect(kinds.slice(0, 12).every((k) => k !== 'too-many')).toBe(true);
    expect(kinds[12]).toBe('too-many');
  });

  it('points = 1000 × earned ÷ max, never below 0', () => {
    expect(whackPoints(4, 4)).toBe(1000);
    expect(whackPoints(1, 3)).toBe(333);
    expect(whackPoints(-4, 10)).toBe(0);
  });
});

describe('whack: on the server', () => {
  it('a perfect round scores 1000', () => {
    const taps = perfectTaps(data.pops);
    const res = play(taps, data.max);
    expect(res.outcome).toBe('ok');
    expect(res.finished).toEqual({ score: 1000, solved: true });
  });

  it('a faked score is rejected: the replay counts', () => {
    const taps = perfectTaps(data.pops).slice(0, 10);
    const res = play(taps, data.max);
    expect(res.outcome).toBe('mismatch');
    const counted = replayTaps(data.pops, taps).earned;
    expect(counted).toBeLessThan(data.max);
    expect(res.score).toBe(whackPoints(counted, data.max));
    expect(res.finished?.solved).toBe(false);
  });

  it('a bot tapping the instant things pop up gets nothing', () => {
    const taps: Tap[] = data.pops.map((p) => [p.t + 10, p.hole]);
    expect(play(taps, 0).score).toBe(0);
  });

  it('a round sent sooner than 30 s counts 0', () => {
    const res = play(perfectTaps(data.pops), data.max, 20_000);
    expect(res.outcome).toBe('too-fast');
    expect(res.finished).toEqual({ score: 0, solved: false });
  });

  it('a reload mid-round loses the round; one round a day', () => {
    const begun = whackMove(data, undefined, { begin: true }, 3_000);
    const again = whackMove(
      data,
      begun.progress as never,
      { begin: true },
      9_000,
    );
    expect(again.outcome).toBe('abandoned');
    expect(again.finished).toEqual({ score: 0, solved: false });
    const late = whackMove(
      data,
      again.progress as never,
      { taps: perfectTaps(data.pops), earned: data.max },
      40_000,
    );
    expect(late.outcome).toBe('repeat');
    expect(late.score).toBe(0);
  });

  it('rejects malformed moves without changing anything', () => {
    for (const move of [
      null,
      {},
      { taps: 'x', earned: 1 },
      { taps: [[5, 1, 2]], earned: 0 },
      {
        taps: [
          [500, 1],
          [400, 1],
        ],
        earned: 0,
      },
    ]) {
      const res = whackMove(data, undefined, move, AFTER);
      expect(res.outcome).toBe('invalid');
      expect(res.finished).toBeUndefined();
    }
  });

  it('the view shows the round only once it’s over', () => {
    expect(whackView(data, undefined)).toEqual({
      begun: false,
      round: null,
      score: 0,
      max: data.max,
    });
    const res = play(perfectTaps(data.pops), data.max);
    expect(whackView(data, res.progress as never)).toMatchObject({
      score: 1000,
      round: { earned: data.max },
    });
  });
});
