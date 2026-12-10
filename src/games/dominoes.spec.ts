import {
  checkDominoes,
  countSolutions,
  dominoBonus,
  generateDominoes,
  type Placement,
} from './dominoes';

const days = [
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  'a',
  'b',
  'c',
  'd',
  'e',
];

describe('dominoes generator', () => {
  it('builds the same puzzle from the same seed', () => {
    const a = generateDominoes('dominoes:2026-12-15');
    const b = generateDominoes('dominoes:2026-12-15');
    expect(a).toEqual(b);
  });

  it.each(days)(
    'has exactly one solution and its own solution passes (%s)',
    (day) => {
      const { data, solution } = generateDominoes(`dominoes:${day}`);
      expect(data.dominoes).toHaveLength(7);
      expect(data.cells).toHaveLength(14);
      expect(countSolutions(data, 5)).toBe(1);
      expect(checkDominoes(data, solution)).toEqual({ ok: true, failing: [] });
    },
  );

  it('is quick enough to build on the first request', () => {
    const t = Date.now();
    for (let i = 0; i < 20; i++) generateDominoes(`speed:${i}`);
    expect((Date.now() - t) / 20).toBeLessThan(500);
  });
});

describe('checkDominoes', () => {
  const { data, solution } = generateDominoes('dominoes:2026-12-15');

  it('rejects a missing, repeated or non-adjacent domino', () => {
    expect(checkDominoes(data, solution.slice(1)).reason).toBe('shape');
    expect(
      checkDominoes(data, [...solution.slice(1), solution[1]]).reason,
    ).toBe('shape');
    const far = data.cells.findIndex(
      (c, i) =>
        i !== solution[0].a &&
        Math.abs(c[0] - data.cells[solution[0].a][0]) +
          Math.abs(c[1] - data.cells[solution[0].a][1]) >
          1,
    );
    expect(
      checkDominoes(data, [{ ...solution[0], b: far }, ...solution.slice(1)])
        .reason,
    ).toBe('shape');
    expect(checkDominoes(data, 'nope').ok).toBe(false);
  });

  it('names the regions a wrong but well-formed placement breaks', () => {
    // Flip a non-double domino: same cells, values swapped
    const i = solution.findIndex(
      (p) => data.dominoes[p.domino][0] !== data.dominoes[p.domino][1],
    );
    const flipped: Placement[] = solution.map((p, k) =>
      k === i ? { ...p, a: p.b, b: p.a } : p,
    );
    const result = checkDominoes(data, flipped);
    // Unique solution, so any change must break at least one rule
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('rules');
    expect(result.failing.length).toBeGreaterThan(0);
  });
});

describe('dominoBonus', () => {
  it('is 400 up to 2 minutes, 0 from 15 minutes, linear between', () => {
    expect(dominoBonus(60_000)).toBe(400);
    expect(dominoBonus(120_000)).toBe(400);
    expect(dominoBonus(510_000)).toBe(200);
    expect(dominoBonus(900_000)).toBe(0);
    expect(dominoBonus(2_000_000)).toBe(0);
  });
});
