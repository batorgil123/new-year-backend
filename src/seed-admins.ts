// admins collection-д 3 админ данс үүсгэнэ (DB-д нууц үг hash-аар хадгална).
// Ажиллуулах: pnpm seed:admins            — байхгүй дансыг л үүсгэнэ, байгаа дансны нууц үгэнд хүрэхгүй
//             pnpm seed:admins -- --reset — бүх дансанд шинэ нууц үг өгнө
// Данс бүр өөрийн санамсаргүй нууц үгтэй; нууц үгийг зөвхөн энэ терминалд нэг удаа хэвлэнэ.
import 'dotenv/config';
import { randomBytes } from 'crypto';
import { connect, connection, disconnect } from 'mongoose';
import { hashPassword } from './auth/password';

const COUNT = 3;
const RESET = process.argv.includes('--reset');

/** 16 тэмдэгт (96 бит), хуулахад хялбар: том, жижиг үсэг, тоо, - _ */
const newPassword = () => randomBytes(12).toString('base64url');

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI тохируулаагүй байна (.env)');
  const dbName = process.env.MONGODB_DB ?? 'mcsevent';

  await connect(uri, { dbName });
  const db = connection.db;
  if (!db) throw new Error('DB холболт амжилтгүй');
  console.log(`Холбогдлоо: ${dbName}`);

  const col = db.collection('admins');
  let issued = 0;

  for (let i = 1; i <= COUNT; i++) {
    const email = `admin${i}@mcs.mn`;
    const exists = await col.countDocuments({ email }, { limit: 1 });
    if (exists && !RESET) {
      console.log(`  ${email.padEnd(18)} байгаа (нууц үг хэвээр)`);
      continue;
    }
    const password = newPassword();
    await col.updateOne(
      { email },
      {
        $set: {
          id: `admin-${i}`,
          email,
          name: `Админ ${i}`,
          passwordHash: hashPassword(password),
        },
      },
      { upsert: true },
    );
    issued += 1;
    console.log(`  ${email.padEnd(18)} ${password}`);
  }

  await disconnect();
  console.log(
    issued
      ? `\n${issued} дансанд шинэ нууц үг өглөө ✓ Одоо хуулж, данс бүрийн эзэнд тусад нь өгнө үү — дахин харагдахгүй.`
      : '\nШинэ нууц үг өгөөгүй. Бүгдийг солих бол: pnpm seed:admins -- --reset',
  );
}

main().catch((e) => {
  console.error('Seed алдаа:', e instanceof Error ? e.message : e);
  process.exit(1);
});
