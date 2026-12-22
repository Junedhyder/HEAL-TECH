import EmbeddedPostgres from 'embedded-postgres';
import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const dataDir = path.resolve(backendDir, '.pgdata');
const isInitialized = fs.existsSync(path.join(dataDir, 'PG_VERSION'));
const databaseUrl = 'postgresql://caretrack:caretrack_local_dev@127.0.0.1:5432/caretrack?schema=public';

function runStep(label, commandLine) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(commandLine, {
    cwd: backendDir,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'caretrack-test-jwt-secret-key-9876543210-abcdef',
      NODE_ENV: 'test',
    },
  });
  if (res.status !== 0) {
    throw new Error(`${label} failed with exit code ${res.status}`);
  }
}

async function main() {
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

  if (!isInitialized) {
    console.log('Initialising local PostgreSQL cluster...');
    await pg.initialise();
  }

  console.log('Starting local PostgreSQL on 127.0.0.1:5432...');
  await pg.start();

  try {
    try {
      await pg.createDatabase('caretrack');
      console.log('Created database "caretrack".');
    } catch {
      console.log('Database "caretrack" already exists.');
    }

    runStep('Prisma DB Push (Schema Sync)', 'npx prisma db push --schema=../prisma/schema.prisma --skip-generate');
    runStep('Seed Synthetic Demo Data', 'npx tsx src/db/seed.ts');
    runStep('Backend Automated Test Suite (Vitest)', 'npx vitest run');
    runStep('Re-seed Clean Demo State', 'npx tsx src/db/seed.ts');

    console.log('\nALL DATABASE & BACKEND INTEGRATION CHECKS PASSED!');
  } finally {
    console.log('Stopping local PostgreSQL...');
    try {
      await Promise.race([
        pg.stop(),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch {
      // Ignore shutdown timeout
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('\nVerification failed:', err.message || err);
  process.exit(1);
});
