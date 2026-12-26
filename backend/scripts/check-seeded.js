/* eslint-disable no-console */
// Used by start.bat: exit code 0 when the database already has users (seeded), 2 otherwise.
const path = require('path');
const dotenv = require('dotenv');
const { PrismaClient } = require('@prisma/client');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function main() {
  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.count();
    process.exitCode = users > 0 ? 0 : 2;
  } catch (err) {
    process.exitCode = 2;
  } finally {
    await prisma.$disconnect();
  }
}

main();
