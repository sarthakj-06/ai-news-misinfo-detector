import { Router } from 'express';
import { investigationController } from './investigation.controller';
import { requireAuth } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';

export const investigationRouter: Router = Router();

// All investigation routes require auth
investigationRouter.use(requireAuth);
investigationRouter.use(authLimiter);

investigationRouter.post('/', investigationController.create);
investigationRouter.get('/', investigationController.list);
investigationRouter.get('/:id', investigationController.get);
investigationRouter.post('/:id/cancel', investigationController.cancel);
investigationRouter.delete('/:id', investigationController.remove);
