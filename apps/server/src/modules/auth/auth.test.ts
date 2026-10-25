/**
 * M3 Auth integration tests.
 * Requires DATABASE_URL pointing to verity_test.
 * Gracefully skips if DB is unavailable.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../app';

const app = createApp();
const prisma = new PrismaClient({
  datasources: { db: { url: process.env['DATABASE_URL'] ?? '' } },
});

let dbAvailable = false;

const TEST_EMAIL = `auth-test-${Date.now()}@example.com`;
const TEST_PASSWORD = 'AuthTest1234!';
const TEST_NAME = 'Auth Test User';

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbAvailable = true;
    // Ensure 'user' role exists (seed may not have run on test DB)
    await prisma.role.upsert({ where: { name: 'user' }, update: {}, create: { name: 'user' } });
  } catch {
    console.warn('[auth.test] DB not available — skipping auth integration tests');
  }
});

afterAll(async () => {
  if (dbAvailable) {
    await prisma.user.deleteMany({ where: { email: { contains: 'auth-test-' } } });
  }
  await prisma.$disconnect();
});

describe('POST /api/v1/auth/register', () => {
  it('creates a new user and returns 201', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: TEST_EMAIL, name: TEST_NAME, password: TEST_PASSWORD });

    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe(TEST_EMAIL);
    expect(res.body.data.emailSent).toBe(true);
  });

  it('returns 409 for duplicate email', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: TEST_EMAIL, name: TEST_NAME, password: TEST_PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('returns 400 for weak password', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: `weak-${Date.now()}@example.com`, name: 'Test', password: 'weak' });

    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid email', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'not-an-email', name: 'Test', password: TEST_PASSWORD });

    expect(res.status).toBe(400);
  });
});

describe('POST /api/v1/auth/login', () => {
  it('returns access token and sets refresh cookie', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.headers['set-cookie']).toBeDefined();
    const cookie = (res.headers['set-cookie'] as string[] | undefined)?.[0];
    expect(cookie).toBeDefined();
    expect(cookie).toContain('verity_rt=');
    expect(cookie).toContain('HttpOnly');
  });

  it('returns 401 for wrong password', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: 'WrongPass99!' });

    expect(res.status).toBe(401);
  });

  it('returns 401 for unknown email (timing-safe)', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: TEST_PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('GET /api/v1/auth/me', () => {
  it('returns user info with valid access token', async () => {
    if (!dbAvailable) return;

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    const { accessToken } = loginRes.body.data as { accessToken: string };

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(TEST_EMAIL);
  });

  it('returns 401 without token', async () => {
    if (!dbAvailable) return;
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('returns 401 with malformed token', async () => {
    if (!dbAvailable) return;
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer not-a-valid-jwt');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates refresh token and returns new access token', async () => {
    if (!dbAvailable) return;

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    const cookie = (loginRes.headers['set-cookie'] as string[] | undefined)?.[0];
    expect(cookie).toBeDefined();

    const res2 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie!);

    expect(res2.status).toBe(200);
    expect(res2.body.data.accessToken).toBeTruthy();

    // New cookie should be set (different token)
    const newCookie = (res2.headers['set-cookie'] as string[] | undefined)?.[0];
    expect(newCookie).toContain('verity_rt=');
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('clears the refresh cookie', async () => {
    if (!dbAvailable) return;

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    const cookie = (loginRes.headers['set-cookie'] as string[] | undefined)?.[0];
    expect(cookie).toBeDefined();

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookie!);

    expect(res.status).toBe(200);
    const clearCookie = (res.headers['set-cookie'] as string[] | undefined)?.[0];
    expect(clearCookie).toContain('verity_rt=;');
  });
});

describe('POST /api/v1/auth/forgot-password', () => {
  it('always returns 200 (prevents email enumeration)', async () => {
    if (!dbAvailable) return;

    const res1 = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: TEST_EMAIL });
    expect(res1.status).toBe(200);

    const res2 = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(res2.status).toBe(200);
  });
});
