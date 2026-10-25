import { PrismaClient } from '@prisma/client';
import { logger } from '../common/logging/logger';

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

// In development, reuse the instance across hot reloads
export const prisma =
  global.__prisma ??
  new PrismaClient({
    log: [
      { level: 'warn', emit: 'event' },
      { level: 'error', emit: 'event' },
    ],
  });

prisma.$on('warn' as never, (e: unknown) => {
  logger.warn({ prisma: e }, 'Prisma warning');
});

prisma.$on('error' as never, (e: unknown) => {
  logger.error({ prisma: e }, 'Prisma error');
});

if (process.env['NODE_ENV'] !== 'production') {
  global.__prisma = prisma;
}
