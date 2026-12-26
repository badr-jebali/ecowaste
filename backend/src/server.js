const app = require('./app');
const env = require('./config/environment');
const prisma = require('./config/database');

const server = app.listen(env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Waste Platform API listening on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
});

const shutdown = (signal) => {
  // eslint-disable-next-line no-console
  console.log(`\n${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  // eslint-disable-next-line no-console
  console.error('Unhandled rejection:', reason);
});
