import { Router, type Request, type Response, type NextFunction } from 'express';
import { prisma } from '../../database/prisma';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';

export const analyticsRouter: Router = Router();
export const sourcesRouter: Router = Router();

// ── Analytics (/api/v1/analytics) ─────────────────────────────────────────────
analyticsRouter.use(requireAuth);
analyticsRouter.use(authLimiter);

analyticsRouter.get('/overview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;

    const [statusGroups, labelGroups, sourceTypeGroups, recentInvestigations, totalClaims] =
      await Promise.all([
        prisma.investigation.groupBy({
          by: ['status'],
          where: { userId, deletedAt: null },
          _count: { _all: true },
        }),
        prisma.claimAssessment.groupBy({
          by: ['label'],
          where: { claim: { investigation: { userId, deletedAt: null } } },
          _count: { _all: true },
        }),
        prisma.evidenceSource.groupBy({
          by: ['sourceType'],
          where: { investigation: { userId, deletedAt: null } },
          _count: { _all: true },
        }),
        prisma.investigation.findMany({
          where: { userId, deletedAt: null },
          select: { createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        prisma.claim.count({
          where: { investigation: { userId, deletedAt: null } },
        }),
      ]);

    const dailyMap = new Map<string, number>();
    for (const inv of recentInvestigations) {
      const day = inv.createdAt.toISOString().slice(0, 10);
      dailyMap.set(day, (dailyMap.get(day) ?? 0) + 1);
    }

    const totalInvestigations = statusGroups.reduce((sum, g) => sum + g._count._all, 0);
    const totalSources = sourceTypeGroups.reduce((sum, g) => sum + g._count._all, 0);

    res.json({
      data: {
        totals: {
          investigations: totalInvestigations,
          claims: totalClaims,
          sources: totalSources,
        },
        byStatus: statusGroups.map((g) => ({ status: g.status, count: g._count._all })),
        byLabel: labelGroups.map((g) => ({ label: g.label, count: g._count._all })),
        bySourceType: sourceTypeGroups.map((g) => ({ sourceType: g.sourceType, count: g._count._all })),
        timeline: Array.from(dailyMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-14)
          .map(([date, count]) => ({ date, count })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── Source Explorer (/api/v1/sources) ─────────────────────────────────────────
sourcesRouter.use(requireAuth);
sourcesRouter.use(authLimiter);

sourcesRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const query = String(req.query['q'] ?? '').trim().toLowerCase();
    const limit = Math.min(Number(req.query['limit'] ?? 50), 100);

    const sources = await prisma.evidenceSource.findMany({
      where: {
        investigation: { userId, deletedAt: null },
        ...(query ? { publisherDomain: { contains: query, mode: 'insensitive' } } : {}),
      },
      select: {
        publisherDomain: true,
        sourceType: true,
        fetchStatus: true,
        retrievedAt: true,
        url: true,
        title: true,
      },
      orderBy: { retrievedAt: 'desc' },
      take: 500,
    });

    const grouped = new Map<
      string,
      {
        domain: string;
        sourceType: string;
        count: number;
        retrievedCount: number;
        snippetOnlyCount: number;
        lastSeenAt: string;
        sampleUrl: string;
        sampleTitle: string | null;
      }
    >();

    for (const s of sources) {
      const existing = grouped.get(s.publisherDomain);
      if (existing) {
        existing.count += 1;
        if (s.fetchStatus === 'RETRIEVED') existing.retrievedCount += 1;
        if (s.fetchStatus === 'SNIPPET_ONLY') existing.snippetOnlyCount += 1;
      } else {
        grouped.set(s.publisherDomain, {
          domain: s.publisherDomain,
          sourceType: s.sourceType,
          count: 1,
          retrievedCount: s.fetchStatus === 'RETRIEVED' ? 1 : 0,
          snippetOnlyCount: s.fetchStatus === 'SNIPPET_ONLY' ? 1 : 0,
          lastSeenAt: s.retrievedAt.toISOString(),
          sampleUrl: s.url,
          sampleTitle: s.title,
        });
      }
    }

    const items = Array.from(grouped.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

    res.json({ data: items });
  } catch (err) {
    next(err);
  }
});
