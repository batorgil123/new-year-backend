// Agenda and table screens. This used to live in the browser bundle; it moved here so
// nothing of it reaches the browser before its reveal date (config/reveals.ts).
// Everything marked `sample` is placeholder until the organisers send the real content.

export type AgendaContent = {
  sample: boolean;
  program: { time: string; title: string }[];
  games: { icon: string; title: string; text: string }[];
};

/** Хэрэглэгчийн ширээ: баг гэж байхгүй, нэг ширээнд суусан хүмүүс нэг групп */
export type TableContent = {
  sample: boolean;
  table: number | null;
  members: string[];
  gameTime: string;
};

export const SAMPLE_AGENDA: AgendaContent = {
  sample: true,
  program: [
    { time: '18:00', title: 'Зочдыг угтах' },
    { time: '18:30', title: 'TechPack-ийн 5 жилийн ойн нээлт' },
    { time: '19:00', title: 'Таван жилийн онцлох мөчүүд' },
    { time: '19:30', title: 'Ширээ хоорондын тоглоом' },
    { time: '20:30', title: 'Шагнал гардуулах' },
    { time: '21:00', title: 'Шинэ жилийн баярын хөтөлбөр' },
  ],
  games: [
    {
      icon: 'snow',
      title: 'Цасан бөмбөг',
      text: 'Ширээгээрээ өрсөлдөх хурдны тоглоом · 19:30',
    },
    {
      icon: 'cup',
      title: 'Шинэ жилийн квиз',
      text: 'TechPack-ийн 5 жилийн түүх, 20 асуулт',
    },
    { icon: 'gift', title: 'Нууц Санта', text: 'Бэлгээ солилцох · 20:00' },
  ],
};

const SAMPLE_TABLES = [
  { table: 3, members: ['Ану', 'Тэмүүлэн', 'Мөнхөө'] },
  { table: 6, members: ['Номин', 'Энхээ', 'Саруул'] },
  { table: 9, members: ['Хулан', 'Билгүүн', 'Төгөлдөр'] },
];
const GAME_TIME = '19:30';

/** Хэрэглэгчийн жинхэнэ ширээ, эсвэл ширээ хуваарилагдах хүртэл нэрээр сонгосон жишээ ширээ. */
export function tableFor(user: {
  name: string;
  tableNo?: number;
  tablemates: string[];
}): TableContent {
  if (user.tableNo)
    return {
      sample: false,
      table: user.tableNo,
      members: user.tablemates,
      gameTime: GAME_TIME,
    };
  const index =
    Array.from(user.name).reduce((s, c) => s + (c.codePointAt(0) ?? 0), 0) %
    SAMPLE_TABLES.length;
  const sample = SAMPLE_TABLES[index];
  return {
    sample: true,
    table: sample.table,
    members: [user.name, ...sample.members],
    gameTime: GAME_TIME,
  };
}
