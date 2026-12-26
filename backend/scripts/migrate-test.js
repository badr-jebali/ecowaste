/* eslint-disable no-console */
// Resets the dedicated test database (waste_platform_test) and applies all migrations.
const path = require('path');
const { spawnSync } = require('child_process');
const dotenv = require('dotenv');

const backendRoot = path.resolve(__dirname, '..');
const parsed = dotenv.config({ path: path.join(backendRoot, '.env.test') }).parsed || {};
const databaseUrl = parsed.DATABASE_URL || process.env.TEST_DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL for tests is missing (.env.test)');
  process.exit(1);
}

const prismaCli = path.join(backendRoot, 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(
  process.execPath,
  [prismaCli, 'migrate', 'reset', '--force', '--skip-seed', '--skip-generate'],
  {
    cwd: backendRoot,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  }
);
process.exit(result.status ?? 1);
