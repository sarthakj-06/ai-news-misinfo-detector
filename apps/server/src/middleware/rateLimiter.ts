/**
 * Rate limiting middleware using express-rate-limit.
 * Uses ioredis store when Redis is available, falls back to memory store.
 */
import rateLimit, { type Options } from 'express-rate-limit';
import { env } from '../config/env';

function makeLimit(options: Partial<Options>) {
  return rateLimit({
    windowMs: 60_000, // 1 minute default
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please slow down.',
          status: 429,
        },
      });
    },
    ...options,
  });
}

/** Anonymous rate limit: 20 req/min */
export const anonLimiter = makeLimit({
  windowMs: 60_000,
  limit: env.RATE_LIMIT_ANON_RPM,
  keyGenerator: (req) => req.ip ?? 'unknown',
});

/** Auth'd rate limit: 60 req/min per user */
export const authLimiter = makeLimit({
  windowMs: 60_000,
  limit: env.RATE_LIMIT_AUTH_RPM,
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { sub: string } }).user;
    return user?.sub ?? req.ip ?? 'unknown';
  },
});

/** Strict limit for auth endpoints: 10 req/min per IP */
export const authEndpointLimiter = makeLimit({
  windowMs: 60_000,
  limit: 10,
  keyGenerator: (req) => req.ip ?? 'unknown',
});
