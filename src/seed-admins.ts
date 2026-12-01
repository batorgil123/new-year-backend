// admins collection-д 3 админ данс үүсгэнэ (DB-д нууц үг hash-аар хадгална).
// Ажиллуулах: pnpm seed:admins
import 'dotenv/config';
import { connect, connection, disconnect } from 'mongoose';
import { hashPassword } from './auth/password';

const COUNT = 3;

// Бүх дансны нууц үг — дотоод хэрэглээ тул зориуд амархан
const PASSWORD = '1234';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI тохируулаагүй байна (.env)');
  const dbName = process.env.MONGODB_DB ?? 'mcsevent';

  await connect(uri, { dbName });
  const db = connection.db;
  if (!db) throw new Error('DB холболт амжилтгүй');
  console.log(`Холбогдлоо: ${dbName}`);

  const col = db.collection('admins');

  for (let i = 1; i <= COUNT; i++) {
    const email = `admin${i}@mcs.mn`;
    await col.updateOne(
      { email },
      {
        $set: {
          id: `admin-${i}`,
          email,
          name: `Админ ${i}`,
          passwordHash: hashPassword(PASSWORD),
        },
      },
      { upsert: true },
    );
    console.log(`  ${email.padEnd(18)} ${PASSWORD}`);
  }

  await disconnect();
  console.log(`\n${COUNT} админ данс бэлэн боллоо ✓`);
}

main().catch((e) => {
  console.error('Seed алдаа:', e instanceof Error ? e.message : e);
  process.exit(1);
});
