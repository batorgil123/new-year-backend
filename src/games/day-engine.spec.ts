import { calendar, getGameDay } from './day-engine';
import { isDevMode, requestNow } from './dev-mode';
import type { Request } from 'express';

const at = (iso: string) => getGameDay(new Date(iso));

describe('getGameDay', () => {
  it('is "before" until 14 Dec 00:00 Ulaanbaatar', () => {
    const d = at('2026-12-13T23:59:00+08:00');
    expect(d).toMatchObject({ state: 'before', day: '2026-12-13', game: null });
  });

  it('uses the Ulaanbaatar date, not UTC', () => {
    // 16:30 UTC on the 14th is already 00:30 on the 15th in Ulaanbaatar
    const d = at('2026-12-14T16:30:00Z');
    expect(d).toMatchObject({
      state: 'active',
      day: '2026-12-15',
      time: '00:30',
      game: 'dominoes',
    });
  });

  it('runs the schedule from 14 to 24 Dec', () => {
    expect(at('2026-12-14T00:00:00+08:00').game).toBe('trivia');
    expect(at('2026-12-17T12:00:00+08:00').game).toBe('unblock');
    expect(at('2026-12-21T12:00:00+08:00').game).toBe('boat');
    expect(at('2026-12-23T23:59:00+08:00').game).toBe('connections');
    expect(at('2026-12-24T14:59:00+08:00')).toMatchObject({
      state: 'active',
      game: 'trivia',
    });
  });

  it('closes at 24 Dec 15:00 and stays closed', () => {
    expect(at('2026-12-24T15:00:00+08:00')).toMatchObject({
      state: 'closed',
      game: null,
    });
    expect(at('2026-12-25T10:00:00+08:00').state).toBe('closed');
  });
});

describe('calendar', () => {
  it('marks played, missed, today and locked days', () => {
    const strip = calendar(
      at('2026-12-17T09:00:00+08:00'),
      new Set(['2026-12-14', '2026-12-16']),
    );
    expect(strip).toHaveLength(11);
    expect(strip.slice(0, 5).map((d) => d.status)).toEqual([
      'played',
      'missed',
      'played',
      'today',
      'locked',
    ]);
  });

  it('never marks a day after today as played (a test attempt from a later DEV date)', () => {
    const strip = calendar(
      at('2026-12-17T09:00:00+08:00'),
      new Set(['2026-12-14', '2026-12-17', '2026-12-21', '2026-12-23']),
    );
    const byDay = new Map(strip.map((d) => [d.day, d.status]));
    expect(byDay.get('2026-12-14')).toBe('played');
    expect(byDay.get('2026-12-17')).toBe('played');
    expect(byDay.get('2026-12-21')).toBe('locked');
    expect(byDay.get('2026-12-23')).toBe('locked');
    const before = calendar(
      at('2026-12-10T09:00:00+08:00'),
      new Set(['2026-12-14']),
    );
    expect(before.every((d) => d.status === 'locked')).toBe(true);
  });

  it('shows everything locked before the start and nothing playable after the close', () => {
    const before = calendar(at('2026-12-10T09:00:00+08:00'), new Set());
    expect(before.every((d) => d.status === 'locked')).toBe(true);
    const after = calendar(at('2026-12-24T16:00:00+08:00'), new Set());
    expect(after.every((d) => d.status === 'missed')).toBe(true);
  });
});

describe('developer mode', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });
  const req = (h: Record<string, string>) => ({ headers: h }) as Request;

  it('only turns on with DEV_MODE=true and NODE_ENV=development', () => {
    process.env.DEV_MODE = 'true';
    process.env.NODE_ENV = 'production';
    expect(isDevMode()).toBe(false);
    delete process.env.NODE_ENV;
    expect(isDevMode()).toBe(false);
    process.env.NODE_ENV = 'development';
    expect(isDevMode()).toBe(true);
  });

  it('ignores the clock override outside developer mode', () => {
    process.env.DEV_MODE = 'false';
    const now = requestNow(req({ 'x-dev-now': '2026-12-20T10:00:00+08:00' }));
    expect(Math.abs(now.getTime() - Date.now())).toBeLessThan(1000);
  });

  it('uses the clock override in developer mode', () => {
    process.env.DEV_MODE = 'true';
    process.env.NODE_ENV = 'development';
    expect(
      requestNow(
        req({ 'x-dev-now': '2026-12-20T10:00:00+08:00' }),
      ).toISOString(),
    ).toBe('2026-12-20T02:00:00.000Z');
  });
});
