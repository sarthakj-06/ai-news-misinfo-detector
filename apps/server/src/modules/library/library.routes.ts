import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';
import { AppError } from '../../middleware/errorHandler';

export const libraryRouter: Router = Router();

libraryRouter.use(requireAuth);
libraryRouter.use(authLimiter);

const CreateCollectionSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
});

const AddItemSchema = z.object({
  investigationId: z.string().min(1),
});

const BookmarkSchema = z.object({
  targetType: z.enum(['INVESTIGATION', 'CLAIM', 'SOURCE']),
  targetId: z.string().min(1),
});

libraryRouter.get('/collections', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const collections = await prisma.researchCollection.findMany({
      where: { userId },
      include: {
        items: {
          include: {
            investigation: {
              select: { id: true, title: true, inputType: true, status: true, createdAt: true },
            },
          },
          orderBy: { addedAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ data: collections });
  } catch (err) {
    next(err);
  }
});

libraryRouter.post('/collections', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const parsed = CreateCollectionSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);

    const collection = await prisma.researchCollection.create({
      data: {
        userId,
        name: parsed.data.name,
        ...(parsed.data.description ? { description: parsed.data.description } : {}),
      },
    });
    res.status(201).json({ data: collection });
  } catch (err) {
    next(err);
  }
});

libraryRouter.post('/collections/:collectionId/items', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const collectionId = String(req.params['collectionId'] ?? '');
    const parsed = AddItemSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);

    const col = await prisma.researchCollection.findFirst({ where: { id: collectionId, userId } });
    if (!col) throw new AppError(404, 'NOT_FOUND', 'Collection not found');

    const inv = await prisma.investigation.findFirst({
      where: { id: parsed.data.investigationId, userId, deletedAt: null },
    });
    if (!inv) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

    const item = await prisma.collectionItem.upsert({
      where: { collectionId_investigationId: { collectionId, investigationId: inv.id } },
      update: {},
      create: { collectionId, investigationId: inv.id },
    });
    res.status(201).json({ data: item });
  } catch (err) {
    next(err);
  }
});

libraryRouter.delete('/collections/:collectionId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const collectionId = String(req.params['collectionId'] ?? '');
    await prisma.researchCollection.deleteMany({ where: { id: collectionId, userId } });
    res.json({ data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

libraryRouter.get('/bookmarks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const bookmarks = await prisma.bookmark.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: bookmarks });
  } catch (err) {
    next(err);
  }
});

libraryRouter.post('/bookmarks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const parsed = BookmarkSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.message);

    const bookmark = await prisma.bookmark.upsert({
      where: {
        userId_targetType_targetId: {
          userId,
          targetType: parsed.data.targetType,
          targetId: parsed.data.targetId,
        },
      },
      update: {},
      create: {
        userId,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
      },
    });
    res.status(201).json({ data: bookmark });
  } catch (err) {
    next(err);
  }
});

libraryRouter.delete('/bookmarks/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const id = String(req.params['id'] ?? '');
    await prisma.bookmark.deleteMany({ where: { id, userId } });
    res.json({ data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});
