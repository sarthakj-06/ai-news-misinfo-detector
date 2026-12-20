import 'dotenv/config';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './common/logging/logger';
import { prisma } from './database/prisma';

async function start() {
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV },
      `Verity AI API listening on port ${env.PORT}`,
    );
  });

  // ── Graceful shutdown ──────────────────────────────────────
  const gracefulShutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutdown signal received');

    server.close(async () => {
      logger.info('HTTP server closed');
      try {
        await prisma.$disconnect();
        logger.info('Database disconnected');
      } catch (err) {
        logger.error({ err }, 'Error during database disconnect');
      }
      process.exit(0);
    });

    // Force-close after 10 s
    setTimeout(() => {
      logger.error('Force closing after timeout');
      process.exit(1);
    }, 10_000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
  });

  process.on('uncaughtException', (err) => {
    logger.error({ err }, 'Uncaught exception');
    process.exit(1);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
