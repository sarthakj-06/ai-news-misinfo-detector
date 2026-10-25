import { logger } from './common/logging/logger';
import { prisma } from './database/prisma';

// ── Worker placeholder (M4 will implement the full BullMQ worker) ──
async function startWorker() {
  logger.info('Verity AI Worker starting...');

  // Verify DB connectivity
  await prisma.$queryRaw`SELECT 1`;
  logger.info('Worker: database connected');

  logger.info('Worker ready (pipeline jobs will be implemented in M4)');

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Worker shutdown signal received');
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Worker: unhandled promise rejection');
  });
}

startWorker().catch((err) => {
  console.error('Failed to start worker:', err);
  process.exit(1);
});
