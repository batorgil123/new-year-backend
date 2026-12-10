// Agenda and team screens. This used to live in the browser bundle; it moved here so
// nothing of it reaches the browser before its reveal date (config/reveals.ts).
// Everything marked `sample` is placeholder until the organisers send the real content.

export type AgendaContent = {
  sample: boolean;
  program: { time: string; title: string }[];
  games: { icon: string; title: string; text: string }[];
};

export type TeamContent = {
  sample: boolean;
  name: string;
  members: string[];
  table: number | null;
  gameTime: string;
};

export const SAMPLE_AGENDA: AgendaContent = {
  sample: true,
  program: [
    { time: '18:00', title: 'Зочдыг угтах' },
    { time: '18:30', title: 'TechPack-ийн 5 жилийн ойн нээлт' },
    { time: '19:00', title: 'Таван жилийн онцлох мөчүүд' },
    { time: '19:30', title: 'Багийн тоглоом' },
    { time: '20:30', title: 'Шагнал гардуулах' },
    { time: '21:00', title: 'Шинэ жилийн баярын хөтөлбөр' },
  ],
  games: [
    {
      icon: 'snow',
      title: 'Цасан бөмбөг',
      text: 'Багаараа өрсөлдөх хурдны тоглоом · 19:30',
    },
    {
      icon: 'cup',
      title: 'Шинэ жилийн квиз',
      text: 'TechPack-ийн 5 жилийн түүх, 20 асуулт',
    },
    { icon: 'gift', title: 'Нууц Санта', text: 'Бэлгээ солилцох · 20:00' },
  ],
};

const SAMPLE_TEAMS = [
  { name: 'TEAM 1', members: ['Ану', 'Тэмүүлэн', 'Мөнхөө'] },
  { name: 'Polaris', members: ['Номин', 'Энхээ', 'Саруул'] },
  { name: '3-р баг', members: ['Хулан', 'Билгүүн', 'Төгөлдөр'] },
];
const GAME_TIME = '19:30';

/** The player's real team, or a sample one picked from their name until teams are set. */
export function teamFor(user: {
  name: string;
  winterTeam?: string | null;
  tableNo?: number;
  teammates: string[];
}): TeamContent {
  if (user.winterTeam)
    return {
      sample: false,
      name: user.winterTeam,
      members: user.teammates,
      table: user.tableNo || null,
      gameTime: GAME_TIME,
    };
  const index =
    Array.from(user.name).reduce((s, c) => s + (c.codePointAt(0) ?? 0), 0) %
    SAMPLE_TEAMS.length;
  const team = SAMPLE_TEAMS[index];
  return {
    sample: true,
    name: team.name,
    members: [user.name, ...team.members],
    table: (index + 1) * 3,
    gameTime: GAME_TIME,
  };
}
