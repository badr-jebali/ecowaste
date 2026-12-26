const { PrismaClient } = require('@prisma/client');

// A single PrismaClient instance is shared across the whole backend.
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

module.exports = prisma;
