import {
  LOCK_MS,
  MIN_R,
  TOTAL,
  buildSpotDiff,
  spotDiffMove,
  spotDiffScore,
  spotDiffView,
  startProgress,
  type Spot,
  type SpotDiffProgress,
} from './spotdiff';

const { data, solution } = buildSpotDiff();
const spots: Spot[] = solution.spots;
/** A point on the image that is far from every difference */
const blank = { x: 0.95, y: 0.05 };

function play(taps: [unknown, number][]) {
  let progress: SpotDiffProgress = startProgress();
  let last: ReturnType<typeof spotDiffMove> | undefined;
  for (const [tap, at] of taps) {
    last = spotDiffMove(spots, progress, tap, at);
    progress = last.progress;
  }
  return last!;
}
const at = (s: Spot) => ({ x: s.x, y: s.y });

describe('spot the difference puzzle', () => {
  it('has 7 differences on the image and no coordinates in the browser data', () => {
    expect(TOTAL).toBe(7);
    expect(spots.every((s) => s.x > 0 && s.x < 1 && s.y > 0 && s.y < 1)).toBe(
      true,
    );
    expect(Object.keys(data).sort()).toEqual(['h', 'total', 'w']);
  });
});

describe('spotDiffScore', () => {
  it('600 × found ÷ 7; bonus 400 under a minute, 0 at 6 minutes, only if all 7', () => {
    expect(spotDiffScore(0, 30_000)).toBe(0);
    expect(spotDiffScore(4, 30_000)).toBe(343);
    expect(spotDiffScore(6, 30_000)).toBe(514);
    expect(
      [30_000, 60_000, 210_000, 359_000, 360_000, 900_000].map((ms) =>
        spotDiffScore(7, ms),
      ),
    ).toEqual([1000, 1000, 800, 601, 600, 600]);
  });
});

describe('spotDiffMove', () => {
  it('a tap within the circle finds that difference; the same one again costs nothing', () => {
    const s = spots[0];
    const first = play([[{ x: s.x + MIN_R * 0.9, y: s.y }, 6_000]]);
    expect(first.outcome).toBe('found');
    expect(first.progress.found).toEqual([s.id]);
    const again = spotDiffMove(spots, first.progress, at(s), 7_000);
    expect(again.outcome).toBe('repeat');
    expect(again.progress).toBe(first.progress);
  });

  it('when two circles overlap, the nearest not yet found wins', () => {
    const star = spots.find((s) => s.id === 'star')!;
    const box = spots.find((s) => s.id === 'roofbox')!;
    const mid = { x: (star.x + box.x) / 2, y: (star.y + box.y) / 2 };
    const r = play([
      [at(star), 6_000],
      [mid, 7_000],
    ]);
    expect(r.outcome).toBe('found');
    expect(r.progress.found).toEqual(['star', 'roofbox']);
  });

  it('3 wrong taps within 10 s lock the board for 5 s', () => {
    const two = play([
      [blank, 1_000],
      [blank, 2_000],
    ]);
    expect(two.outcome).toBe('miss');
    const third = spotDiffMove(spots, two.progress, blank, 3_000);
    expect(third.outcome).toBe('lock');
    expect(third.progress.lockedUntil).toBe(3_000 + LOCK_MS);
    // Even a right tap does nothing until the lock ends
    const blocked = spotDiffMove(spots, third.progress, at(spots[0]), 7_000);
    expect(blocked.outcome).toBe('locked');
    expect(blocked.progress).toBe(third.progress);
    expect(
      spotDiffMove(spots, third.progress, at(spots[0]), 8_000).outcome,
    ).toBe('found');
  });

  it('wrong taps spread over more than 10 s do not lock', () => {
    const r = play([
      [blank, 1_000],
      [blank, 8_000],
      [blank, 12_000],
    ]);
    expect(r.outcome).toBe('miss');
    expect(r.progress.misses).toBe(3);
  });

  it('finding all 7 finishes with the time bonus', () => {
    const r = play(spots.map((s, i) => [at(s), 6_000 + i * 5_000]));
    expect(r.finished).toEqual({ score: 1000, solved: true });
  });

  it('giving up scores what was found, without a bonus', () => {
    const r = play([
      [at(spots[0]), 6_000],
      [at(spots[1]), 9_000],
      [{ giveUp: true }, 20_000],
    ]);
    expect(r.outcome).toBe('giveup');
    expect(r.finished).toEqual({ score: 171, solved: false });
  });

  it('rejects anything that is not a tap on the image', () => {
    for (const bad of [null, 3, { x: 1.2, y: 0.5 }, { x: '0.4', y: 0.5 }]) {
      expect(play([[bad, 6_000]]).outcome).toBe('invalid');
    }
  });
});

describe('spotDiffView', () => {
  it('shows only found circles while playing, the missed ones at the end', () => {
    const r = play([[at(spots[2]), 6_000]]);
    const playing = spotDiffView(spots, r.progress, false, 7_000);
    expect(playing.found).toHaveLength(1);
    expect(playing.missed).toBeUndefined();
    expect(JSON.stringify(playing)).not.toContain(String(spots[3].x));
    const done = spotDiffView(spots, r.progress, true, 7_000);
    expect(done.missed).toHaveLength(6);
  });

  it('says how long the lock still has to run', () => {
    const r = play([
      [blank, 1_000],
      [blank, 2_000],
      [blank, 3_000],
    ]);
    expect(spotDiffView(spots, r.progress, false, 4_500).lockMs).toBe(3_500);
    expect(spotDiffView(spots, r.progress, false, 9_000).lockMs).toBe(0);
  });
});
