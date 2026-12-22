import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '../.pgdata');
const isInitialized = fs.existsSync(path.join(dataDir, 'PG_VERSION'));

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'caretrack',
  password: 'caretrack_local_dev',
  port: 5432,
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: () => {},
  onError: (msg) => console.error('[local-pg]', msg),
});

async function main() {
  if (!isInitialized) {
    console.log('Initialising local PostgreSQL data directory...');
    await pg.initialise();
  }
  console.log('Starting local PostgreSQL on 127.0.0.1:5432...');
  await pg.start();
  if (!isInitialized) {
    try {
      await pg.createDatabase('caretrack');
      console.log('Created database "caretrack".');
    } catch {
      // Already exists
    }
  }
  console.log('Local PostgreSQL ready!');

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
