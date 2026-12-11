import {
  FINAL_CLOSE,
  FIRST_DAY,
  GAME_TIMEZONE,
  SCHEDULE,
  gameForDay,
  type GameType,
} from './config/schedule';

// The only place that decides which game day it is (GAMES_SPEC §10).
// The browser never decides the day; it asks the API.

export type GameState = 'before' | 'active' | 'closed';

export type GameDay = {
  /** Server time used for the decision (dev override included) */
  now: string;
  /** Ulaanbaatar date, YYYY-MM-DD */
  day: string;
  /** Ulaanbaatar time, HH:mm */
  time: string;
  state: GameState;
  /** Today's game while active, otherwise null */
  game: GameType | null;
  /** First game day starts (for the "Удахгүй" countdown) */
  startsAt: string;
  /** No more points after this */
  closesAt: string;
};

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: GAME_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function ubDateTime(now: Date) {
  const p = Object.fromEntries(
    parts.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
  };
}

export const STARTS_AT = new Date(`${FIRST_DAY}T00:00:00+08:00`);

export function getGameDay(now: Date): GameDay {
  const { day, time } = ubDateTime(now);
  const state: GameState =
    now < STARTS_AT ? 'before' : now >= FINAL_CLOSE ? 'closed' : 'active';
  return {
    now: now.toISOString(),
    day,
    time,
    state,
    game: state === 'active' ? gameForDay(day) : null,
    startsAt: STARTS_AT.toISOString(),
    closesAt: FINAL_CLOSE.toISOString(),
  };
}

export type CalendarStatus = 'played' | 'missed' | 'today' | 'locked';

/**
 * The 11-day strip: played / missed / today / locked for one player. A day after
 * today (the DEV clock's today in developer mode) is always locked, even if a test
 * attempt was saved for it.
 */
export function calendar(gameDay: GameDay, playedDays: ReadonlySet<string>) {
  return SCHEDULE.map(({ day, game }) => {
    let status: CalendarStatus;
    if (gameDay.state !== 'closed' && day > gameDay.day) status = 'locked';
    else if (playedDays.has(day)) status = 'played';
    else if (gameDay.state === 'active' && day === gameDay.day)
      status = 'today';
    else if (gameDay.state === 'closed' || day < gameDay.day) status = 'missed';
    else status = 'locked';
    return { day, game, status };
  });
}
