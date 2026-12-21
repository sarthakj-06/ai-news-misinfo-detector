import { Router, type Request, type Response, type NextFunction } from 'express';
import { prisma } from '../../database/prisma';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';
import { AppError } from '../../middleware/errorHandler';

export const notificationsRouter: Router = Router();

notificationsRouter.use(requireAuth);
notificationsRouter.use(authLimiter);

/** Lists the signed-in user's notifications and unread count. */
notificationsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const limit = Math.min(Math.max(Number(req.query['limit'] ?? 20) || 20, 1), 50);

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          data: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: { userId, readAt: null },
      }),
    ]);

    res.json({
      data: {
        items: items.map((n) => ({
          ...n,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
        unreadCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

/** Marks a single notification owned by the signed-in user as read. */
notificationsRouter.patch('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const id = String(req.params['id'] ?? '');
    if (!id) throw new AppError(400, 'VALIDATION_ERROR', 'Notification ID is required');

    const updated = await prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date() },
    });
    if (updated.count === 0) throw new AppError(404, 'NOT_FOUND', 'Notification not found');

    res.json({ data: { id, read: true } });
  } catch (err) {
    next(err);
  }
});

/** Marks all unread notifications owned by the signed-in user as read. */
notificationsRouter.post('/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user.sub;
    const result = await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });

    res.json({ data: { updatedCount: result.count } });
  } catch (err) {
    next(err);
  }
});
