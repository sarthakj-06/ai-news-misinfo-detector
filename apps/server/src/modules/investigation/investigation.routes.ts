import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { investigationController } from './investigation.controller';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';
import { prisma } from '../../database/prisma';
import { AppError } from '../../middleware/errorHandler';
import * as investigationService from './investigation.service';

export const investigationRouter: Router = Router();

// All investigation routes require auth
investigationRouter.use(requireAuth);
investigationRouter.use(authLimiter);

const CheckDuplicateSchema = z.object({
  inputType: z.enum(['URL', 'TEXT', 'CLAIM', 'CLAIM_BATCH']),
  rawInput: z.string().min(1).max(30_000),
  inputUrl: z.string().url().optional(),
});

const VisibilitySchema = z.object({ isPublic: z.boolean() });

const VerdictFeedbackSchema = z.object({
  reason: z.enum(['INCORRECT_LABEL', 'MISSING_SOURCE', 'MISINTERPRETED_CLAIM', 'OUTDATED_EVIDENCE', 'OTHER']),
  details: z.string().max(1000).optional(),
});

investigationRouter.post('/check-duplicate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const body = CheckDuplicateSchema.parse(req.body ?? {});
    const inputHash = investigationService.computeInputHash(body.inputType, body.rawInput, body.inputUrl);

    // Only match the user's own reports or reports explicitly opted into public visibility
    const matches = await prisma.investigation.findMany({
      where: {
        inputHash,
        deletedAt: null,
        OR: [{ userId }, { isPublic: true }],
      },
      select: { id: true, title: true, status: true, createdAt: true, completedAt: true, userId: true, isPublic: true },
      orderBy: { createdAt: 'desc' },
      take: 3,
    });

    res.json({
      data: matches.map((m) => ({
        id: m.id,
        title: m.title,
        status: m.status,
        createdAt: m.createdAt.toISOString(),
        completedAt: m.completedAt?.toISOString() ?? null,
        isOwn: m.userId === userId,
        isPublic: m.isPublic,
      })),
    });
  } catch (err) {
    next(err);
  }
});

investigationRouter.post('/', investigationController.create);
investigationRouter.get('/', investigationController.list);
investigationRouter.get('/:id', investigationController.get);
investigationRouter.post('/:id/cancel', investigationController.cancel);
investigationRouter.delete('/:id', investigationController.remove);

investigationRouter.post('/:id/rerun', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const id = String(req.params['id'] ?? '');
    const existing = await prisma.investigation.findFirst({ where: { id, userId, deletedAt: null } });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const result = await investigationService.createInvestigation(
      userId,
      {
        inputType: existing.inputType,
        rawInput: existing.rawInput,
        ...(existing.inputUrl ? { inputUrl: existing.inputUrl } : {}),
        reportLanguage: existing.reportLanguage === 'hi' ? 'hi' : 'en',
        ...(existing.topic ? { topic: existing.topic } : {}),
        ...(existing.contextNote ? { contextNote: existing.contextNote } : {}),
      },
      req.ip,
    );
    res.status(202).json({ data: result });
  } catch (err) {
    next(err);
  }
});

investigationRouter.patch('/:id/visibility', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const id = String(req.params['id'] ?? '');
    const { isPublic } = VisibilitySchema.parse(req.body ?? {});
    const updated = await prisma.investigation.updateMany({
      where: { id, userId, deletedAt: null },
      data: { isPublic },
    });
    if (updated.count === 0) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');
    res.json({ data: { id, isPublic } });
  } catch (err) {
    next(err);
  }
});

investigationRouter.post('/:id/claims/:claimId/report-verdict', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const id = String(req.params['id'] ?? '');
    const claimId = String(req.params['claimId'] ?? '');
    const body = VerdictFeedbackSchema.parse(req.body ?? {});

    const claim = await prisma.claim.findFirst({
      where: { id: claimId, investigationId: id, investigation: { userId, deletedAt: null } },
    });
    if (!claim) throw new AppError(404, 'NOT_FOUND', 'Claim not found');

    const feedback = await prisma.verdictFeedback.create({
      data: {
        investigationId: id,
        claimId,
        userId,
        reason: body.reason,
        details: body.details?.trim() || null,
      },
    });
    res.status(201).json({ data: feedback });
  } catch (err) {
    next(err);
  }
});
