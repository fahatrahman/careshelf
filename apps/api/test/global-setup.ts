import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { PrismaClient, PrismaPg } from '@careshelf/database';
import { useTestEnvironment } from './test-env';

/**
 * Creates the separate `careshelf_test` database if it does not exist yet, then applies any new migrations.
 * Nothing is ever deleted: every test makes its own uniquely named members and items.
 */
export default async function globalSetup() {
  useTestEnvironment();
  const testUrl = new URL(process.env.DATABASE_URL!);
  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl.toString() }) });
  try {
    const found = await admin.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = 'careshelf_test'`;
    if (!found.length) await admin.$executeRawUnsafe(`CREATE DATABASE careshelf_test WITH ENCODING 'UTF8' TEMPLATE template0`);
  } finally {
    await admin.$disconnect();
  }
  execSync('npx prisma migrate deploy', { cwd: resolve(__dirname, '../../../packages/database'), env: process.env, stdio: 'pipe' });
}
