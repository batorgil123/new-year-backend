// Games schedule: 14–24 Dec 2026, one game per Ulaanbaatar day.
// Swap mini games between days here only; content and engine read from this file.

export const GAME_TIMEZONE = 'Asia/Ulaanbaatar';

export type GameType =
  'trivia' | 'dominoes' | 'connections' | 'wordguess' | 'memory' | 'spotdiff';

export const GAME_TYPES: readonly GameType[] = [
  'trivia',
  'dominoes',
  'connections',
  'wordguess',
  'memory',
  'spotdiff',
];

/** Where a game's daily content comes from. */
export const CONTENT_SOURCE: Record<GameType, 'content' | 'generated'> = {
  trivia: 'content',
  connections: 'content',
  wordguess: 'content',
  dominoes: 'generated',
  memory: 'generated',
  spotdiff: 'generated',
};

export type ScheduleDay = { day: string; game: GameType };

export const SCHEDULE: readonly ScheduleDay[] = [
  { day: '2026-12-14', game: 'trivia' },
  { day: '2026-12-15', game: 'dominoes' },
  { day: '2026-12-16', game: 'trivia' },
  { day: '2026-12-17', game: 'connections' },
  { day: '2026-12-18', game: 'trivia' },
  { day: '2026-12-19', game: 'wordguess' },
  { day: '2026-12-20', game: 'trivia' },
  { day: '2026-12-21', game: 'memory' },
  { day: '2026-12-22', game: 'trivia' },
  { day: '2026-12-23', game: 'spotdiff' },
  { day: '2026-12-24', game: 'trivia' },
];

export const FIRST_DAY = SCHEDULE[0].day;
export const LAST_DAY = SCHEDULE[SCHEDULE.length - 1].day;

/** No points after this instant (24 Dec 15:00 Ulaanbaatar). */
export const FINAL_CLOSE = new Date('2026-12-24T15:00:00+08:00');

export function gameForDay(day: string): GameType | null {
  return SCHEDULE.find((d) => d.day === day)?.game ?? null;
}

export function daysFor(game: GameType): string[] {
  return SCHEDULE.filter((d) => d.game === game).map((d) => d.day);
}
