import express, { Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './common/logging/logger';
import { requestIdMiddleware } from './middleware/requestId';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { healthRouter } from './modules/health/routes';
import { authRouter } from './modules/auth/auth.routes';
import { investigationRouter } from './modules/investigation/investigation.routes';
import { reportsRouter, publicShareRouter } from './modules/reports/reports.routes';
import { adminRouter } from './modules/admin/admin.routes';
import { analyticsRouter, sourcesRouter } from './modules/analytics/analytics.routes';
import { libraryRouter } from './modules/library/library.routes';
import { assistantRouter } from './modules/assistant/assistant.routes';
import { uploadRouter } from './modules/upload/upload.routes';
import { trendingRouter } from './modules/trending/trending.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';

export function createApp(): Application {
  const app = express();

  // ── Security headers ──────────────────────────────────────
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );

  // ── CORS ──────────────────────────────────────────────────
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          // allow non-browser clients (e.g. curl, Postman, health checks)
          callback(null, true);
          return;
        }
        if (env.CORS_ORIGINS.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS: origin '${origin}' not allowed`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id', 'Idempotency-Key'],
      exposedHeaders: ['X-Request-Id'],
    }),
  );

  // ── Body parsing ──────────────────────────────────────────
  app.use('/api/v1/upload', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(compression());

  // ── Request ID ────────────────────────────────────────────
  app.use(requestIdMiddleware);
  app.set('trust proxy', 1);

  // ── Request logging ───────────────────────────────────────
  if (env.NODE_ENV !== 'test') {
    app.use(
      pinoHttp({
        logger,
        customProps: (req) => ({ requestId: (req as express.Request).requestId }),
        customLogLevel: (_req, res) => {
          if (res.statusCode >= 500) return 'error';
          if (res.statusCode >= 400) return 'warn';
          return 'info';
        },
        redact: ['req.headers.authorization', 'req.headers.cookie'],
      }),
    );
  }

  // ── Routes ────────────────────────────────────────────────
  app.use('/api/v1', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/investigations', investigationRouter);
  app.use('/api/v1/investigations', reportsRouter);
  app.use('/api/v1/shares', publicShareRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/sources', sourcesRouter);
  app.use('/api/v1/library', libraryRouter);
  app.use('/api/v1/assistant', assistantRouter);
  app.use('/api/v1/upload', uploadRouter);
  app.use('/api/v1/trending', trendingRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/admin', adminRouter);

  // ── 404 + error handler ───────────────────────────────────
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
