import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as investigationService from './investigation.service';
import { CreateInvestigationSchema } from './investigation.service';
import type { AuthenticatedRequest } from '../../middleware/auth';

function getUserId(req: Request): string {
  return (req as AuthenticatedRequest).user.sub;
}

const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional(),
  cursor: z.string().optional(),
  status: z.string().optional(),
  search: z.string().max(200).optional(),
});

export const investigationController = {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = getUserId(req);
      const input = CreateInvestigationSchema.parse(req.body);
      const result = await investigationService.createInvestigation(userId, input, req.ip);

      res.status(result.idempotent ? 200 : 202).json({
        data: result,
        meta: {
          message: result.idempotent
            ? 'Existing investigation returned (idempotent)'
            : 'Investigation queued for processing',
        },
      });
    } catch (err) {
      next(err);
    }
  },

  async get(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = getUserId(req);
      const { id } = req.params as { id: string };
      const investigation = await investigationService.getInvestigation(id, userId);
      res.json({ data: investigation });
    } catch (err) {
      next(err);
    }
  },

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = getUserId(req);
      const query = ListQuerySchema.parse(req.query);
      const result = await investigationService.listInvestigations(userId, {
        ...(query.limit !== undefined && { limit: query.limit }),
        ...(query.cursor && { cursor: query.cursor }),
        ...(query.status && { status: query.status }),
        ...(query.search && { search: query.search }),
      });
      res.json({ data: result.items, meta: { nextCursor: result.nextCursor } });
    } catch (err) {
      next(err);
    }
  },

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = getUserId(req);
      const { id } = req.params as { id: string };
      await investigationService.cancelInvestigation(id, userId);
      res.json({ data: null, meta: { message: 'Investigation cancelled' } });
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = getUserId(req);
      const { id } = req.params as { id: string };
      await investigationService.deleteInvestigation(id, userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
};
