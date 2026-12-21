import { Router, type Request, type Response, type NextFunction } from 'express';
import { prisma } from '../../database/prisma';
import { anonLimiter } from '../../middleware/rateLimiter';
import { buildInvestigationReport } from '../reports/report.service';
import { AppError } from '../../middleware/errorHandler';

export const trendingRouter: Router = Router();

trendingRouter.use(anonLimiter);

/** Lists ONLY investigations whose owner explicitly opted into public visibility (isPublic = true). */
trendingRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.investigation.findMany({
      where: { isPublic: true, status: 'COMPLETED', deletedAt: null },
      select: {
        id: true,
        title: true,
        inputType: true,
        rawInput: true,
        reportLanguage: true,
        createdAt: true,
        completedAt: true,
        _count: { select: { claims: true, shareLinks: true } },
        claims: {
          take: 1,
          orderBy: { ordinal: 'asc' },
          include: {
            assessments: { take: 1, orderBy: { version: 'desc' }, select: { label: true, evidenceStrength: true } },
          },
        },
      },
      orderBy: { completedAt: 'desc' },
      take: 30,
    });

    res.json({
      data: items.map((i) => ({
        id: i.id,
        title: i.title || i.rawInput.slice(0, 90),
        inputType: i.inputType,
        reportLanguage: i.reportLanguage,
        createdAt: i.createdAt.toISOString(),
        completedAt: i.completedAt?.toISOString() ?? null,
        claimCount: i._count.claims,
        leadLabel: i.claims[0]?.assessments[0]?.label ?? null,
        leadStrength: i.claims[0]?.assessments[0]?.evidenceStrength ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

trendingRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params['id'] ?? '');
    const inv = await prisma.investigation.findFirst({
      where: { id, isPublic: true, deletedAt: null },
      select: { id: true },
    });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Public report not found');

    const report = await buildInvestigationReport(id);
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Public report not found');
    res.json({ data: report });
  } catch (err) {
    next(err);
  }
});
