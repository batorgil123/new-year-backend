import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { connect, disconnect } from 'mongoose';
import {
  allowedDomains,
  domainAllowed,
  normalizeEmail,
} from '../src/auth/email';
import { mcstEmployees, McstEmployee, zodiacFor } from '../src/db/mcst';

function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

async function main() {
  const [path, flag] = process.argv.slice(2);
  if (!path || (flag && flag !== '--apply')) {
    throw new Error('Usage: npm run import:mcst -- <workbook.xlsx> [--apply]');
  }
  const employees = JSON.parse(
    execFileSync('python3', [join(__dirname, 'read-mcst.py'), path], {
      encoding: 'utf8',
    }),
  ) as McstEmployee[];
  if (!employees.length) throw new Error('MCST sheet has no employees');

  const ids = new Set<number>();
  const emails = new Set<string>();
  for (const employee of employees) {
    const { employeeNo, birthDay, hiredOn } = employee;
    const email = normalizeEmail(employee.email);
    if (
      !Number.isSafeInteger(employeeNo) ||
      ids.has(employeeNo) ||
      !validDate(birthDay) ||
      !validDate(hiredOn) ||
      (employee.email && !email) ||
      (email && emails.has(email))
    ) {
      throw new Error(`Invalid or duplicate data for employee #${employeeNo}`);
    }
    if (email && !domainAllowed(email, allowedDomains())) {
      throw new Error(`Domain is disabled for employee #${employeeNo}`);
    }
    ids.add(employeeNo);
    if (email) emails.add(email);
    employee.email = email;
    employee.birthDay = birthDay.slice(5);
    employee.zodiac = zodiacFor(employee.birthDay);
  }

  const summary = {
    employees: ids.size,
    withEmail: emails.size,
    withoutEmail: ids.size - emails.size,
  };
  if (flag !== '--apply') {
    console.log('Validated MCST roster', summary);
    return;
  }

  const mongo = await connect(process.env.MONGODB_URI!, {
    dbName: process.env.MONGODB_DB ?? 'new-year',
    serverSelectionTimeoutMS: 8000,
  });
  const roster = mcstEmployees(mongo.connection);
  await roster.createIndex({ employeeNo: 1 }, { unique: true });
  await roster.createIndex(
    { email: 1 },
    {
      unique: true,
      partialFilterExpression: { email: { $type: 'string' } },
    },
  );
  await roster.bulkWrite(
    employees.map((employee) => ({
      updateOne: {
        filter: { employeeNo: employee.employeeNo },
        update: { $set: employee },
        upsert: true,
      },
    })),
  );
  console.log('Imported MCST roster', summary);
}

main()
  .catch((error: Error & { code?: string }) => {
    // Database errors may include connection details or roster values.
    console.error(
      error.code ?? error.name,
      error.name === 'Error' && !error.code ? error.message : '',
    );
    process.exitCode = 1;
  })
  .finally(() => disconnect());
