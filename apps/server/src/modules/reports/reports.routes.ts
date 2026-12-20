import crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';
import { AppError } from '../../middleware/errorHandler';
import { buildInvestigationReport, renderMarkdownReport } from './report.service';
import { askAssistant } from '../ai/aiClient';

export const reportsRouter: Router = Router();
export const publicShareRouter: Router = Router();

const CreateShareSchema = z.object({
  expiresInDays: z.number().int().min(1).max(365).default(30),
  includeEvidence: z.boolean().default(true),
});

const AskSchema = z.object({
  question: z.string().min(3).max(1000),
  language: z.enum(['en', 'hi']).optional(),
});

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ── Authenticated report, share & assistant routes under /investigations ──────
reportsRouter.use(requireAuth);
reportsRouter.use(authLimiter);

reportsRouter.get('/:id/report', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const invId = String(req.params['id'] ?? '');
    const inv = await prisma.investigation.findFirst({ where: { id: invId, userId, deletedAt: null } });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const report = await buildInvestigationReport(invId);
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found');
    res.json({ data: report });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/:id/report/markdown', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const invId = String(req.params['id'] ?? '');
    const inv = await prisma.investigation.findFirst({ where: { id: invId, userId, deletedAt: null } });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const report = await buildInvestigationReport(invId);
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found');

    const md = renderMarkdownReport(report);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="verity-report-${invId}.md"`);
    res.send(md);
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/:id/share', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const invId = String(req.params['id'] ?? '');
    const parsed = CreateShareSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);

    const inv = await prisma.investigation.findFirst({ where: { id: invId, userId, deletedAt: null } });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000);

    const share = await prisma.shareLink.create({
      data: {
        investigationId: inv.id,
        version: Math.max(1, inv.currentVersion),
        createdById: userId,
        tokenHash: hashToken(rawToken),
        expiresAt,
        includeEvidence: parsed.data.includeEvidence,
      },
    });

    res.status(201).json({
      data: {
        id: share.id,
        token: rawToken,
        path: `/share/${rawToken}`,
        expiresAt: share.expiresAt?.toISOString() ?? null,
        includeEvidence: share.includeEvidence,
      },
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/:id/shares', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const invId = String(req.params['id'] ?? '');
    const inv = await prisma.investigation.findFirst({ where: { id: invId, userId, deletedAt: null } });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const shares = await prisma.shareLink.findMany({
      where: { investigationId: inv.id, revokedAt: null },
      select: { id: true, expiresAt: true, accessCount: true, lastAccessedAt: true, includeEvidence: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: shares });
  } catch (err) {
    next(err);
  }
});

reportsRouter.delete('/:id/shares/:shareId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const invId = String(req.params['id'] ?? '');
    const shareId = String(req.params['shareId'] ?? '');
    await prisma.shareLink.updateMany({
      where: { id: shareId, investigationId: invId, createdById: userId },
      data: { revokedAt: new Date() },
    });
    res.json({ data: { revoked: true } });
  } catch (err) {
    next(err);
  }
});

reportsRouter.post('/:id/ask', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const invId = String(req.params['id'] ?? '');
    const parsed = AskSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);

    const inv = await prisma.investigation.findFirst({ where: { id: invId, userId, deletedAt: null } });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const report = await buildInvestigationReport(invId);
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found');

    const context = report.claims
      .map((c) => {
        const sources = c.evidence
          .map((e) => `- ${e.publisherDomain} (${e.relationship}, ${e.url}): ${e.excerpt.slice(0, 300)}`)
          .join('\n');
        return `Claim ${c.ordinal}: ${c.originalText}\nLabel: ${c.assessment?.label ?? 'PENDING'}\nSummary: ${c.assessment?.summary ?? ''}\n${sources}`;
      })
      .join('\n\n');

    const result = await askAssistant(
      parsed.data.question,
      context,
      parsed.data.language ?? (report.reportLanguage === 'hi' ? 'hi' : 'en'),
    );
    res.json({ data: result });
  } catch (err) {
    next(err);
  }
});

// ── Public shared report route (/api/v1/shares/:token) ────────────────────────
publicShareRouter.get('/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawToken = String(req.params['token'] ?? '');
    if (!rawToken || rawToken.length < 16) throw new AppError(404, 'NOT_FOUND', 'Share link not found');

    const share = await prisma.shareLink.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!share || share.revokedAt) throw new AppError(404, 'NOT_FOUND', 'Share link not found');
    if (share.expiresAt && share.expiresAt < new Date()) {
      throw new AppError(410, 'NOT_FOUND', 'Share link has expired');
    }

    const report = await buildInvestigationReport(share.investigationId, share.version);
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Shared report not found');

    await prisma.shareLink.update({
      where: { id: share.id },
      data: { accessCount: { increment: 1 }, lastAccessedAt: new Date() },
    });

    if (!share.includeEvidence) {
      for (const claim of report.claims) claim.evidence = [];
    }

    res.json({ data: report });
  } catch (err) {
    next(err);
  }
});
