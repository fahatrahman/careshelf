// Starts a real local PostgreSQL server without Docker (data kept in .local-db/).
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const dir = resolve(import.meta.dirname, '..', '.local-db');
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: 'careshelf',
  password: 'careshelf',
  port: 5433,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

const fresh = !existsSync(dir);
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase('careshelf');
console.log('PostgreSQL running on localhost:5433 (database "careshelf"). Press Ctrl+C to stop.');

const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
