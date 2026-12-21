import { Request, Response } from 'express';
import { prisma } from '../../database/prisma';
import { env } from '../../config/env';
import { logger } from '../../common/logging/logger';
import { Redis } from 'ioredis';

const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 0,
  connectTimeout: 1000,
  retryStrategy: () => null,
});

// Prevent unhandled error spam when Redis is temporarily unavailable
redis.on('error', () => {});

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function checkDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, 1500);
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    logger.warn({ err }, 'Health: database check failed');
    return { ok: false, latencyMs: Date.now() - start };
  }
}

async function checkRedis(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    if (redis.status === 'wait' || redis.status === 'close' || redis.status === 'end') {
      await withTimeout(redis.connect(), 1000).catch(() => {});
    }
    await withTimeout(redis.ping(), 1500);
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    logger.warn({ err }, 'Health: redis check failed');
    return { ok: false, latencyMs: Date.now() - start };
  }
}

async function checkAiService(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    const response = await fetch(`${env.AI_SERVICE_URL}/api/v1/ai/health`, {
      headers: { Authorization: `Bearer ${env.AI_SERVICE_TOKEN}` },
      signal: AbortSignal.timeout(1500),
    });
    return { ok: response.ok, latencyMs: Date.now() - start };
  } catch (err) {
    logger.warn({ err }, 'Health: AI service check failed');
    return { ok: false, latencyMs: Date.now() - start };
  }
}

export const healthController = {
  liveness(_req: Request, res: Response): void {
    res.status(200).json({
      data: {
        status: 'ok',
        service: 'verity-api',
        timestamp: new Date().toISOString(),
      },
    });
  },

  async readiness(req: Request, res: Response): Promise<void> {
    const [db, redisCheck, ai] = await Promise.all([
      checkDatabase(),
      checkRedis(),
      checkAiService(),
    ]);

    const allOk = db.ok && redisCheck.ok;
    const statusCode = allOk ? 200 : 503;

    res.status(statusCode).json({
      data: {
        status: allOk ? 'ready' : 'degraded',
        timestamp: new Date().toISOString(),
        checks: {
          database: db,
          redis: redisCheck,
          aiService: ai, // non-blocking: AI down doesn't prevent API from being ready
        },
      },
    });
  },
};
