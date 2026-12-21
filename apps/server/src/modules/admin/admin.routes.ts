import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { UserStatus } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';

export const adminRouter: Router = Router();

adminRouter.use(requireAuth);
adminRouter.use(requireRole('ADMIN'));

const UpdateUserStatusSchema = z.object({
  status: z.nativeEnum(UserStatus),
});

adminRouter.get('/overview', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [users, investigations, jobs, failedJobs, evidenceSources, activeShares] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.investigation.count({ where: { deletedAt: null } }),
      prisma.investigationJob.count(),
      prisma.investigationJob.count({ where: { status: 'FAILED' } }),
      prisma.evidenceSource.count(),
      prisma.shareLink.count({ where: { revokedAt: null } }),
    ]);

    res.json({
      data: { users, investigations, jobs, failedJobs, evidenceSources, activeShares },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(Number(req.query['limit'] ?? 50), 100);
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { select: { role: { select: { name: true } } } },
        _count: { select: { investigations: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json({
      data: users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        status: u.status,
        emailVerifiedAt: u.emailVerifiedAt,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        roles: u.roles.map((r) => r.role.name),
        investigationCount: u._count.investigations,
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const targetId = String(req.params['id'] ?? '');
    const actorId = (req as AuthenticatedRequest).user.sub;
    const parsed = UpdateUserStatusSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { status: parsed.data.status },
      select: { id: true, email: true, status: true },
    });

    await prisma.auditLog.create({
      data: {
        actorId,
        action: 'ADMIN_USER_STATUS_UPDATED',
        targetType: 'USER',
        targetId,
        meta: { status: parsed.data.status },
      },
    });

    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/jobs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(Number(req.query['limit'] ?? 50), 100);
    const jobs = await prisma.investigationJob.findMany({
      select: {
        id: true,
        investigationId: true,
        status: true,
        stage: true,
        attempt: true,
        errorClass: true,
        errorMessage: true,
        startedAt: true,
        completedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.json({ data: jobs });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(Number(req.query['limit'] ?? 50), 100);
    const logs = await prisma.auditLog.findMany({
      include: { actor: { select: { email: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.json({ data: logs });
  } catch (err) {
    next(err);
  }
});

const ReviewFeedbackSchema = z.object({
  status: z.enum(['OPEN', 'REVIEWED', 'DISMISSED']),
  adminNote: z.string().max(1000).optional(),
});

adminRouter.get('/feedback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = typeof req.query['status'] === 'string' && req.query['status'] ? req.query['status'] : undefined;
    const items = await prisma.verdictFeedback.findMany({
      ...(status ? { where: { status } } : {}),
      include: {
        user: { select: { email: true, name: true } },
        investigation: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ data: items });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/feedback/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params['id'] ?? '');
    const actorId = (req as AuthenticatedRequest).user.sub;
    const body = ReviewFeedbackSchema.parse(req.body ?? {});
    const updated = await prisma.verdictFeedback.update({
      where: { id },
      data: {
        status: body.status,
        ...(body.adminNote !== undefined ? { adminNote: body.adminNote } : {}),
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId,
        action: 'ADMIN_FEEDBACK_REVIEWED',
        targetType: 'VERDICT_FEEDBACK',
        targetId: id,
        meta: { status: body.status },
      },
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});
