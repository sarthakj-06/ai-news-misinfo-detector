import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../modules/auth/auth.service';
import { AppError } from './errorHandler';

export interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
    email: string;
    roles: string[];
    jti: string;
  };
  sessionId?: string;
}

/**
 * Verifies the JWT access token from the Authorization: Bearer header.
 * Attaches req.user on success.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  void (async () => {
    try {
      const authHeader = req.get('Authorization');
      if (!authHeader?.startsWith('Bearer ')) {
        throw new AppError(401, 'UNAUTHORIZED', 'Missing access token');
      }

      const token = authHeader.slice(7);
      const payload = await verifyAccessToken(token);

      (req as AuthenticatedRequest).user = payload;
      next();
    } catch (err) {
      next(err);
    }
  })();
}

/**
 * Verifies the user has one of the required roles.
 * Must be used after requireAuth.
 */
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Not authenticated'));
      return;
    }

    const hasRole = roles.some((r) => user.roles.includes(r));
    if (!hasRole) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions'));
      return;
    }

    next();
  };
}
