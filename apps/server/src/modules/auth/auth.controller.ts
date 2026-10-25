import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as authService from './auth.service';
import { AppError } from '../../middleware/errorHandler';
import { env } from '../../config/env';

// ── Cookie helpers ────────────────────────────────────────────────────────────

const REFRESH_COOKIE = 'verity_rt';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/api/v1/auth',
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
};

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, COOKIE_OPTIONS);
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { ...COOKIE_OPTIONS, maxAge: 0 });
}

function getRefreshToken(req: Request): string {
  const token = req.cookies[REFRESH_COOKIE] as string | undefined;
  if (!token) throw new AppError(401, 'UNAUTHORIZED', 'No refresh token');
  return token;
}

// ── Validation schemas ────────────────────────────────────────────────────────

const RegisterSchema = z.object({
  email: z.string().email().max(254),
  name: z.string().min(1).max(100).trim(),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Must contain uppercase')
    .regex(/[a-z]/, 'Must contain lowercase')
    .regex(/[0-9]/, 'Must contain number'),
});

const LoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

const VerifyEmailSchema = z.object({ token: z.string().length(64) });

const ForgotPasswordSchema = z.object({ email: z.string().email().max(254) });

const ResetPasswordSchema = z.object({
  token: z.string().length(64),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/),
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/),
});

const ResendVerificationSchema = z.object({ email: z.string().email().max(254) });

// ── Controllers ───────────────────────────────────────────────────────────────

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const body = RegisterSchema.parse(req.body);
      const { user, verificationToken } = await authService.register(body);

      // TODO M3-email: send verification email (Nodemailer + Mailpit)
      // For now log the token so it can be used in tests
      if (env.NODE_ENV !== 'production') {
        req.log?.info({ verificationToken }, 'DEV verification token');
      }

      res.status(201).json({
        data: {
          user: { id: user.id, email: user.email, name: user.name },
          emailSent: true,
        },
        meta: { message: 'Account created. Check your email to verify.' },
      });
    } catch (err) {
      next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const body = LoginSchema.parse(req.body);
      const { accessToken, refreshToken, session } = await authService.login({
        email: body.email,
        password: body.password,
        ...(req.get('user-agent') && { userAgent: req.get('user-agent') as string }),
        ...(req.ip && { ip: req.ip }),
      });

      setRefreshCookie(res, refreshToken);

      res.json({
        data: { accessToken, sessionId: session.id },
        meta: { expiresIn: 15 * 60 },
      });
    } catch (err) {
      next(err);
    }
  },

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = getRefreshToken(req);
      const { accessToken, refreshToken: newRefreshToken, session } = await authService.refreshTokens({
        refreshToken,
        ...(req.get('user-agent') && { userAgent: req.get('user-agent') as string }),
        ...(req.ip && { ip: req.ip }),
      });

      setRefreshCookie(res, newRefreshToken);

      res.json({
        data: { accessToken, sessionId: session.id },
        meta: { expiresIn: 15 * 60 },
      });
    } catch (err) {
      next(err);
    }
  },

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = req.cookies[REFRESH_COOKIE] as string | undefined;
      if (refreshToken) {
        await authService.logout(refreshToken);
      }
      clearRefreshCookie(res);
      res.json({ data: null, meta: { message: 'Logged out' } });
    } catch (err) {
      next(err);
    }
  },

  async verifyEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const { token } = VerifyEmailSchema.parse(req.body);
      await authService.verifyEmail(token);
      res.json({ data: null, meta: { message: 'Email verified successfully' } });
    } catch (err) {
      next(err);
    }
  },

  async resendVerification(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = ResendVerificationSchema.parse(req.body);
      await authService.resendVerification(email);
      // Always 200 to prevent email enumeration
      res.json({ data: null, meta: { message: 'If an unverified account exists, an email was sent' } });
    } catch (err) {
      next(err);
    }
  },

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = ForgotPasswordSchema.parse(req.body);
      const result = await authService.forgotPassword(email);

      if (result && env.NODE_ENV !== 'production') {
        req.log?.info({ resetToken: result.token }, 'DEV reset token');
      }

      // Always 200 to prevent email enumeration
      res.json({ data: null, meta: { message: 'If an account exists, a reset email was sent' } });
    } catch (err) {
      next(err);
    }
  },

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { token, password } = ResetPasswordSchema.parse(req.body);
      await authService.resetPassword(token, password);
      clearRefreshCookie(res);
      res.json({ data: null, meta: { message: 'Password reset successfully. Please sign in again.' } });
    } catch (err) {
      next(err);
    }
  },

  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const body = ChangePasswordSchema.parse(req.body);
      const userId = (req as Request & { user?: { sub: string } }).user?.sub;
      const sessionId = (req as Request & { sessionId?: string }).sessionId;
      if (!userId || !sessionId) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');

      await authService.changePassword(userId, body.currentPassword, body.newPassword, sessionId);
      clearRefreshCookie(res);
      res.json({ data: null, meta: { message: 'Password changed. Please sign in again.' } });
    } catch (err) {
      next(err);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as Request & { user?: { sub: string; email: string; roles: string[] } }).user;
      if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');

      const { prisma } = await import('../../database/prisma');
      const dbUser = await prisma.user.findUnique({
        where: { id: user.sub },
        select: { id: true, email: true, name: true, emailVerifiedAt: true, createdAt: true, avatarUrl: true },
      });

      if (!dbUser) throw new AppError(404, 'NOT_FOUND', 'User not found');

      res.json({ data: { user: { ...dbUser, roles: user.roles } } });
    } catch (err) {
      next(err);
    }
  },
};
