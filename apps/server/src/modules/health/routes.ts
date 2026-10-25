import { Router } from 'express';
import { healthController } from './controller';

export const healthRouter: Router = Router();

// GET /api/v1/health — liveness
healthRouter.get('/health', healthController.liveness);

// GET /api/v1/ready — readiness (DB + Redis + AI service)
healthRouter.get('/ready', healthController.readiness);
