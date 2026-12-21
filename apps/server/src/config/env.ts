import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  APP_URL: z.string().url().default('http://localhost:5173'),
  API_URL: z.string().url().default('http://localhost:3001'),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // CORS
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((val) => val.split(',').map((s) => s.trim())),

  // Auth
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters')
    .optional(),
  COOKIE_SECRET: z
    .string()
    .min(32, 'COOKIE_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  GOOGLE_CLIENT_ID: z.string().optional(),

  // Rate limits
  RATE_LIMIT_ANON_RPM: z.coerce.number().int().positive().default(20),
  RATE_LIMIT_ANON_RPH: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_AUTH_RPM: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_AUTH_INVESTIGATION_PER_DAY: z.coerce.number().int().positive().default(30),
  DAILY_INVESTIGATIONS_PER_IP: z.coerce.number().int().positive().default(25),
  CHAT_DAILY_MESSAGES: z.coerce.number().int().positive().default(40),
  CHAT_DAILY_MESSAGES_PER_IP: z.coerce.number().int().positive().default(20),

  // Email
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  EMAIL_FROM: z.string().default('noreply@verity-ai.local'),

  // AI service
  AI_SERVICE_URL: z.string().url().default('http://localhost:8001'),
  AI_SERVICE_TOKEN: z.string().min(32, 'AI_SERVICE_TOKEN must be at least 32 characters'),

  // Search
  SEARCH_PROVIDER: z.enum(['serper', 'mock']).default('serper'),
  SERPER_API_KEY: z.string().optional(),

  // Seed
  SEED_ADMIN_EMAIL: z.string().email().optional(),
  SEED_ADMIN_PASSWORD: z.string().min(10).optional(),

  // Pipeline limits
  MAX_ARTICLE_CHARS: z.coerce.number().int().positive().default(30000),
  MAX_CLAIMS: z.coerce.number().int().positive().default(8),
  QUERIES_PER_CLAIM: z.coerce.number().int().positive().default(3),
  MAX_SEARCH_REQUESTS: z.coerce.number().int().positive().default(20),
  MAX_SOURCES_PER_CLAIM: z.coerce.number().int().positive().default(6),
  MAX_SOURCE_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024),
  CONCURRENT_INVESTIGATIONS_PER_USER: z.coerce.number().int().positive().default(2),
  DAILY_INVESTIGATIONS: z.coerce.number().int().positive().default(10),
  MONTHLY_INVESTIGATIONS: z.coerce.number().int().positive().default(100),
  DAILY_AI_TOKENS: z.coerce.number().int().positive().default(500000),

  // Worker
  JOB_TIMEOUT_MS: z.coerce.number().int().positive().default(6 * 60 * 1000),
  EVIDENCE_CHARS: z.coerce.number().int().positive().default(1500),

  // E2E
  E2E_FAKE_PROVIDERS: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
});

function validateEnv() {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const errors = result.error.flatten().fieldErrors;
    const messages = Object.entries(errors)
      .map(([field, msgs]) => `  ${field}: ${msgs?.join(', ')}`)
      .join('\n');
    console.error('[CONFIG] Environment validation failed:\n' + messages);
    process.exit(1);
  }

  const env = result.data;

  // Production guards
  if (env.NODE_ENV === 'production') {
    if (env.E2E_FAKE_PROVIDERS) {
      console.error('[CONFIG] E2E_FAKE_PROVIDERS must not be set in production');
      process.exit(1);
    }
    if (!env.SERPER_API_KEY && env.SEARCH_PROVIDER === 'serper') {
      console.error('[CONFIG] SERPER_API_KEY is required in production with serper provider');
      process.exit(1);
    }
  }

  return env;
}

export const env = validateEnv();
export type Env = typeof env;
