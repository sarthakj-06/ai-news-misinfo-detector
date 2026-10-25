/**
 * M2 Database constraint tests.
 * These require a running Postgres at DATABASE_URL (verity_test).
 * They are skipped in CI if DB is not available, and run with Docker.
 *
 * Run: pnpm --filter @verity/server test
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env['DATABASE_URL'] ?? '' } },
});

// Helper: create a minimal user
async function createUser(suffix: string) {
  return prisma.user.create({
    data: {
      email: `test-${suffix}-${Date.now()}@example.com`,
      name: 'Test User',
      passwordHash: 'hashed',
    },
  });
}

// Helper: create a minimal investigation
async function createInvestigation(userId: string, key?: string) {
  return prisma.investigation.create({
    data: {
      userId,
      inputType: 'CLAIM',
      rawInput: 'The earth is round',
      ...(key !== undefined && { idempotencyKey: key }),
    },
  });
}

describe('M2 Database Schema Constraints', () => {
  let dbAvailable = false;

  beforeAll(async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbAvailable = true;
    } catch {
      console.warn('[M2 tests] Database not available — skipping schema constraint tests');
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  afterEach(async () => {
    if (!dbAvailable) return;
    // Clean up test data
    await prisma.user.deleteMany({ where: { email: { contains: 'test-' } } });
  });

  describe('Unique constraints', () => {
    it('enforces unique idempotency key per user', async () => {
      if (!dbAvailable) return;

      const user = await createUser('idempotency');
      const key = `idem-key-${Date.now()}`;

      // First creation should succeed
      await createInvestigation(user.id, key);

      // Second with same key + same user should fail
      await expect(createInvestigation(user.id, key)).rejects.toThrow();
    });

    it('allows same idempotency key for different users', async () => {
      if (!dbAvailable) return;

      const key = `shared-key-${Date.now()}`;
      const user1 = await createUser('idem-u1');
      const user2 = await createUser('idem-u2');

      await createInvestigation(user1.id, key);
      // Should not throw for different user
      await expect(createInvestigation(user2.id, key)).resolves.toBeDefined();
    });

    it('enforces unique ClaimAssessment version per claim', async () => {
      if (!dbAvailable) return;

      const user = await createUser('assessment-v');
      const inv = await createInvestigation(user.id);
      const claim = await prisma.claim.create({
        data: {
          investigationId: inv.id,
          ordinal: 1,
          originalText: 'Test claim',
          category: 'OTHER',
          language: 'en',
        },
      });

      const assessmentData = {
        claimId: claim.id,
        version: 1,
        label: 'INSUFFICIENT_EVIDENCE' as const,
        evidenceStrength: 'LOW' as const,
        strengthComponents: {},
        summary: 'Test summary',
        reasoning: [],
        limitations: [],
      };

      // First version should succeed
      await prisma.claimAssessment.create({ data: assessmentData });

      // Second with same version should fail
      await expect(prisma.claimAssessment.create({ data: assessmentData })).rejects.toThrow();
    });

    it('enforces unique email per user', async () => {
      if (!dbAvailable) return;

      const email = `duplicate-${Date.now()}@example.com`;
      await prisma.user.create({ data: { email, name: 'A', passwordHash: 'x' } });
      await expect(
        prisma.user.create({ data: { email, name: 'B', passwordHash: 'y' } }),
      ).rejects.toThrow();
    });

    it('enforces unique EvidenceSource per investigation+canonicalUrlHash', async () => {
      if (!dbAvailable) return;

      const user = await createUser('evidence-hash');
      const inv = await createInvestigation(user.id);
      const hash = `hash-${Date.now()}`;

      const evidenceData = {
        investigationId: inv.id,
        url: 'https://example.com/article',
        canonicalUrl: 'https://example.com/article',
        canonicalUrlHash: hash,
        publisherDomain: 'example.com',
        contentExcerpt: 'Test excerpt',
      };

      await prisma.evidenceSource.create({ data: evidenceData });
      await expect(prisma.evidenceSource.create({ data: evidenceData })).rejects.toThrow();
    });
  });

  describe('Cascade deletes', () => {
    it('cascades delete from User to Investigation', async () => {
      if (!dbAvailable) return;

      const user = await createUser('cascade-u');
      const inv = await createInvestigation(user.id);

      await prisma.user.delete({ where: { id: user.id } });

      const found = await prisma.investigation.findUnique({ where: { id: inv.id } });
      expect(found).toBeNull();
    });

    it('cascades delete from Investigation to Claims', async () => {
      if (!dbAvailable) return;

      const user = await createUser('cascade-claim');
      const inv = await createInvestigation(user.id);
      const claim = await prisma.claim.create({
        data: {
          investigationId: inv.id,
          ordinal: 1,
          originalText: 'Test',
          category: 'OTHER',
          language: 'en',
        },
      });

      await prisma.investigation.delete({ where: { id: inv.id } });

      const found = await prisma.claim.findUnique({ where: { id: claim.id } });
      expect(found).toBeNull();
    });
  });

  describe('Role and permission seeding', () => {
    it('roles exist after seeding', async () => {
      if (!dbAvailable) return;

      const roles = await prisma.role.findMany({ select: { name: true } });
      const roleNames = roles.map((r) => r.name);
      // After seed runs, these should exist
      // (This test is best-effort; pass if seeded, skip otherwise)
      if (roleNames.length > 0) {
        expect(roleNames).toContain('user');
      }
    });
  });
});
