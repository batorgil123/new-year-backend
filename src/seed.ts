// MongoDB seed — data/seed-data.json + тоглоомуудыг Atlas руу оруулна
// Ажиллуулах: pnpm seed
import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import { connect, connection, disconnect } from 'mongoose';

type SeedFile = {
  teams: Record<string, unknown>[];
  tents: Record<string, unknown>[];
  buses: Record<string, unknown>[];
  tables: Record<string, unknown>[];
  users: Record<string, unknown>[];
};

const GAMES = [
  {
    order: 1,
    name: 'Ус зөөх',
    detail: 'Удахгүй',
    icon: '/game-icons/water.jpeg',
    iconBg: 'rgba(34,211,238,.18)',
    status: 'upcoming',
  },
  {
    order: 2,
    name: 'Dodge ball',
    detail: 'Удахгүй',
    icon: '/game-icons/dodgeball.jpeg',
    iconBg: 'rgba(251,146,60,.18)',
    status: 'upcoming',
  },
  {
    order: 3,
    name: 'Space Tank',
    detail: 'Удахгүй',
    icon: '/game-icons/tank.jpg',
    iconBg: 'rgba(52,211,153,.18)',
    status: 'upcoming',
  },
  {
    order: 4,
    name: 'Grab a Bite',
    detail: 'Удахгүй',
    icon: '/game-icons/ufocatch.jpeg',
    iconBg: 'rgba(251,146,60,.18)',
    status: 'upcoming',
  },
  {
    order: 5,
    name: 'Maze runner',
    detail: 'Удахгүй',
    icon: '/game-icons/maze.jpeg',
    iconBg: 'rgba(129,140,248,.18)',
    status: 'upcoming',
  },
  {
    order: 6,
    name: 'Tetris',
    detail: 'Удахгүй',
    icon: '/game-icons/tetris.jpeg',
    iconBg: 'rgba(245,158,11,.18)',
    status: 'upcoming',
  },
];

// Agenda — admin toggles status live/upcoming/ended (latest update 2026-07)
const PROGRAM = [
  {
    id: 1,
    day: 1,
    time: '07:00-10:00',
    duration: '3h',
    title: 'Departure to Terelj',
  },
  {
    id: 2,
    day: 1,
    time: '10:00-10:30',
    duration: '30 min',
    title: 'Arrival to MCS Tech Festival',
  },
  { id: 3, day: 1, time: '10:30-11:00', duration: '30 min', title: 'Opening' },
  {
    id: 4,
    day: 1,
    time: '11:00-12:00',
    duration: '1h',
    title: 'Talent Showcase',
  },
  {
    id: 5,
    day: 1,
    time: '12:00-12:30',
    duration: '30 min',
    title: 'Chill time',
  },
  { id: 6, day: 1, time: '12:30-14:00', duration: '1h 30 min', title: 'Lunch' },
  { id: 7, day: 1, time: '14:00-17:00', duration: '3h', title: 'Activities' },
  { id: 8, day: 1, time: '17:00-18:00', duration: '1h', title: 'Awards' },
  {
    id: 9,
    day: 1,
    time: '18:00-19:30',
    duration: '1h 30 min',
    title: 'Dinner',
  },
  {
    id: 10,
    day: 1,
    time: '19:30-20:30',
    duration: '1h',
    title: 'Inhouse talents',
  },
  {
    id: 11,
    day: 1,
    time: '20:30-22:30',
    duration: '2h',
    title: 'Artists and Band',
  },
  {
    id: 12,
    day: 1,
    time: '22:30-00:00',
    duration: '1h 30 min',
    title: 'DJ Tenuun',
  },
  { id: 13, day: 1, time: '00:00-06:00', duration: '6h', title: 'Inhouse DJs' },
  {
    id: 14,
    day: 2,
    time: '10:00-11:30',
    duration: '1h 30 min',
    title: 'Breakfast',
  },
  { id: 15, day: 2, time: '11:30-13:30', duration: '2h', title: 'Chill time' },
  {
    id: 16,
    day: 2,
    time: '13:30-15:00',
    duration: '1h 30 min',
    title: 'Lunch',
  },
  { id: 17, day: 2, time: '15:00-17:00', duration: '2h', title: 'Chill time' },
  { id: 18, day: 2, time: '17:00', duration: '-', title: 'Departure to City' },
].map((it) => ({ ...it, status: 'upcoming' }));

const TICKER = {
  key: 'tickerEvent',
  value: 'Тавтай морил, Digital Galaxy 2026 · MCSTECH Festival эхэллээ',
};

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI тохируулаагүй байна (.env)');
  const dbName = process.env.MONGODB_DB ?? 'mcsevent';

  const seed = JSON.parse(
    readFileSync(join(__dirname, '..', 'data', 'seed-data.json'), 'utf8'),
  ) as SeedFile;

  await connect(uri, { dbName });
  const db = connection.db;
  if (!db) throw new Error('DB холболт амжилтгүй');
  console.log(`Холбогдлоо: ${dbName}`);

  const collections: [string, Record<string, unknown>[]][] = [
    ['teams', seed.teams],
    ['tents', seed.tents],
    ['buses', seed.buses],
    ['tables', seed.tables],
    ['users', seed.users],
    ['games', GAMES],
    ['program', PROGRAM],
    ['appstate', [TICKER]],
  ];

  // Mongoose-ийн `id` virtual-аас зайлсхийж native driver-ээр оруулна
  for (const [name, docs] of collections) {
    const col = db.collection(name);
    await col.deleteMany({});
    if (docs.length > 0) await col.insertMany(docs);
    console.log(`  ${name}: ${docs.length} мөр орлоо`);
  }

  await disconnect();
  console.log('Seed амжилттай ✓');
}

main().catch((e) => {
  console.error('Seed алдаа:', e instanceof Error ? e.message : e);
  process.exit(1);
});
