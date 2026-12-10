// Developer-mode seed (GAMES_SPEC §11): 5 test accounts. `npm run seed:dev` also loads
// the sample content. Refuses to run unless developer mode is on, so it can't touch prod.
import 'dotenv/config';
import { connect, disconnect, model } from 'mongoose';
import { UserSchema } from '../src/db/schemas';
import { isDevMode } from '../src/games/dev-mode';

const TEST_USERS = [
  { n: 1, name: 'Тест Болд', color: '#e8b54a' },
  { n: 2, name: 'Тест Сарнай', color: '#c9773a' },
  { n: 3, name: 'Тест Тэмүүлэн', color: '#3b4a6b' },
  { n: 4, name: 'Тест Номин', color: '#a5582a' },
  { n: 5, name: 'Тест Ганаа', color: '#1d3570', organizer: true },
];

async function main() {
  if (!isDevMode()) {
    throw new Error(
      'seed:dev needs DEV_MODE=true and NODE_ENV=development in .env',
    );
  }
  await connect(process.env.MONGODB_URI!, {
    dbName: process.env.MONGODB_DB ?? 'mcsevent',
  });
  const User = model('UserEntity', UserSchema);
  for (const t of TEST_USERS) {
    const email = `test${t.n}@dev.local`;
    await User.updateOne(
      { email },
      {
        // test5 is an organiser, to try the admin screen locally
        $set: {
          name: t.name,
          isTest: true,
          department: 'Тест',
          isOrganizer: !!t.organizer,
        },
        $setOnInsert: {
          id: `test-${t.n}`,
          email,
          company: 'TechPack',
          initials: `Т${t.n}`,
          color: t.color,
          teamId: 0,
          tentNo: 0,
          busNo: 0,
          tableNo: 0,
          captain: false,
          createdAt: new Date(),
        },
      },
      { upsert: true },
    );
  }
  console.log(
    `test users: ${TEST_USERS.length} (test1–5@dev.local; test5 is an organiser)`,
  );
}

main()
  .catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnect());
