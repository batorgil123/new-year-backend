import 'dotenv/config';
import { connect, disconnect } from 'mongoose';
import { mcstEmployees } from '../src/db/mcst';
import { importMcstUsers } from './mcst-user-import';

async function main() {
  const args = process.argv.slice(2);
  const apply = args[0] === '--apply';
  if (args.length && (!apply || args.length !== 1)) {
    throw new Error('Usage: npm run import:mcst-users -- [--apply]');
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');

  const mongo = await connect(uri, {
    dbName: process.env.MONGODB_DB ?? 'new-year',
    serverSelectionTimeoutMS: 8000,
    autoCreate: false,
    autoIndex: false,
  });
  const roster = await mcstEmployees(mongo.connection).find({}).toArray();
  if (!roster.length) throw new Error('mcst_employees has no records');
  await importMcstUsers(mongo.connection, roster, apply);
}

main()
  .catch((error: Error) => {
    // Driver errors can contain connection details or employee values.
    console.error(error.name === 'Error' ? error.message : error.name);
    process.exitCode = 1;
  })
  .finally(() => disconnect());
