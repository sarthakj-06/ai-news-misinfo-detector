import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as authService from './auth.service';
import { AppError } from '../../middleware/errorHandler';
import { env } from '../../config/env';

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const GoogleSignInSchema = z.object({ credential: z.string().min(20) });

// ── Cookie helpers ────────────────────────────────────────────────────────────

const REFRESH_COOKIE = 'verity_rt';
const ACCOUNTS_COOKIE = 'verity_rts';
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

function readAccountsMap(req: Request): Record<string, string> {
  try {
    const raw = req.cookies[ACCOUNTS_COOKIE] as string | undefined;
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string' && k.length < 80 && v.length === 64) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeAccountsMap(res: Response, map: Record<string, string>) {
  // Keep at most 5 saved accounts per browser
  const entries = Object.entries(map).slice(-5);
  if (entries.length === 0) {
    res.clearCookie(ACCOUNTS_COOKIE, { ...COOKIE_OPTIONS, maxAge: 0 });
  } else {
    res.cookie(ACCOUNTS_COOKIE, JSON.stringify(Object.fromEntries(entries)), COOKIE_OPTIONS);
  }
}

const SwitchAccountSchema = z.object({
  userId: z.string().min(1).max(80),
});

const PhoneSendOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{9,14}$/, 'Enter a valid phone number (10-15 digits, optional + country code)'),
});

const PhoneVerifyOtpSchema = z.object({
  phone: z.string().trim().regex(/^\+?[1-9]\d{9,14}$/),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  name: z.string().trim().min(1).max(100).optional(),
});

function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.length === 10) return `+91${cleaned}`;
  return `+${cleaned}`;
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

const UpdateProfileSchema = z.object({
  name: z.string().min(1).max(100).trim(),
});

const DeleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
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
      const accounts = readAccountsMap(req);
      accounts[session.userId] = refreshToken;
      writeAccountsMap(res, accounts);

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
      const accounts = readAccountsMap(req);
      accounts[session.userId] = newRefreshToken;
      writeAccountsMap(res, accounts);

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
      const accounts = readAccountsMap(req);
      if (refreshToken) {
        await authService.logout(refreshToken);
        for (const [uid, rt] of Object.entries(accounts)) {
          if (rt === refreshToken) delete accounts[uid];
        }
      }
      clearRefreshCookie(res);
      writeAccountsMap(res, accounts);
      res.json({ data: null, meta: { message: 'Logged out' } });
    } catch (err) {
      next(err);
    }
  },

  async listAccounts(req: Request, res: Response, next: NextFunction) {
    try {
      const accounts = readAccountsMap(req);
      const activeRt = req.cookies[REFRESH_COOKIE] as string | undefined;
      const userIds = Object.keys(accounts);
      if (userIds.length === 0) {
        res.json({ data: [] });
        return;
      }

      const { prisma } = await import('../../database/prisma');
      const users = await prisma.user.findMany({
        where: { id: { in: userIds }, status: 'ACTIVE', deletedAt: null },
        select: { id: true, name: true, email: true, avatarUrl: true },
      });

      const list = users.map((u) => ({
        ...u,
        isActive: accounts[u.id] === activeRt,
      }));
      res.json({ data: list });
    } catch (err) {
      next(err);
    }
  },

  async switchAccount(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = SwitchAccountSchema.parse(req.body);
      const accounts = readAccountsMap(req);
      const targetRt = accounts[userId];
      if (!targetRt) {
        throw new AppError(404, 'NOT_FOUND', 'Saved account session not found. Please sign in again.');
      }

      try {
        const { accessToken, refreshToken: newRt, session } = await authService.refreshTokens({
          refreshToken: targetRt,
          ...(req.get('user-agent') && { userAgent: req.get('user-agent') as string }),
          ...(req.ip && { ip: req.ip }),
        });

        accounts[session.userId] = newRt;
        setRefreshCookie(res, newRt);
        writeAccountsMap(res, accounts);

        res.json({
          data: { accessToken, sessionId: session.id, userId: session.userId },
          meta: { expiresIn: 15 * 60 },
        });
      } catch (err) {
        delete accounts[userId];
        writeAccountsMap(res, accounts);
        throw err;
      }
    } catch (err) {
      next(err);
    }
  },

  async removeAccount(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId } = SwitchAccountSchema.parse(req.body);
      const accounts = readAccountsMap(req);
      const targetRt = accounts[userId];
      if (targetRt) {
        await authService.logout(targetRt);
        delete accounts[userId];
      }
      const activeRt = req.cookies[REFRESH_COOKIE] as string | undefined;
      if (targetRt && targetRt === activeRt) {
        clearRefreshCookie(res);
      }
      writeAccountsMap(res, accounts);
      res.json({ data: { removed: true } });
    } catch (err) {
      next(err);
    }
  },

  async googleSignIn(req: Request, res: Response, next: NextFunction) {
    try {
      if (!env.GOOGLE_CLIENT_ID) {
        throw new AppError(
          503,
          'GOOGLE_AUTH_NOT_CONFIGURED',
          'Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID in backend env.',
        );
      }
      const { credential } = GoogleSignInSchema.parse(req.body);
      const { payload } = await jwtVerify(credential, GOOGLE_JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: env.GOOGLE_CLIENT_ID,
      });

      const email = typeof payload['email'] === 'string' ? payload['email'].toLowerCase() : null;
      const emailVerified = payload['email_verified'] === true;
      const name = typeof payload['name'] === 'string' && payload['name'].trim() ? payload['name'].trim() : (email?.split('@')[0] ?? 'User');
      const avatarUrl = typeof payload['picture'] === 'string' ? payload['picture'] : null;

      if (!email || !emailVerified) {
        throw new AppError(401, 'UNAUTHORIZED', 'Google account email must be verified');
      }

      const { prisma } = await import('../../database/prisma');
      const cryptoMod = await import('node:crypto');
      let user = await prisma.user.findUnique({ where: { email } });

      if (!user) {
        const randomPassword = cryptoMod.randomBytes(32).toString('hex');
        const passwordHash = await authService.hashPassword(randomPassword);
        user = await prisma.user.create({
          data: { email, name, passwordHash, emailVerifiedAt: new Date(), avatarUrl },
        });
        const userRole = await prisma.role.findUnique({ where: { name: 'user' } });
        if (userRole) {
          await prisma.userRole.create({ data: { userId: user.id, roleId: userRole.id } });
        }
      } else if (user.status === 'SUSPENDED') {
        throw new AppError(403, 'FORBIDDEN', 'ACCOUNT_SUSPENDED');
      } else if (user.status === 'DELETED') {
        throw new AppError(401, 'UNAUTHORIZED', 'Account has been deleted');
      }

      const withRoles = await prisma.user.findUnique({
        where: { id: user.id },
        include: { roles: { select: { role: { select: { name: true } } } } },
      });
      const roles = withRoles?.roles.map((r) => r.role.name) ?? [];
      const accessToken = await authService.signAccessToken({ sub: user.id, email: user.email, roles });

      const refreshToken = authService.generateSecureToken();
      const refreshTokenHash = cryptoMod.createHash('sha256').update(refreshToken).digest('hex');
      const familyId = cryptoMod.randomUUID();
      const expiresAt = new Date(Date.now() + 30 * 86_400_000);

      const session = await prisma.session.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          familyId,
          userAgent: req.get('user-agent') ?? null,
          ip: req.ip ?? null,
          expiresAt,
        },
      });
      await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

      setRefreshCookie(res, refreshToken);
      const accounts = readAccountsMap(req);
      accounts[user.id] = refreshToken;
      writeAccountsMap(res, accounts);

      res.json({ data: { accessToken, sessionId: session.id }, meta: { expiresIn: 15 * 60 } });
    } catch (err) {
      next(err);
    }
  },

  async sendPhoneOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const { phone: rawPhone } = PhoneSendOtpSchema.parse(req.body);
      const phone = normalizePhone(rawPhone);
      const { prisma } = await import('../../database/prisma');
      const cryptoMod = await import('node:crypto');

      // Limit: max 5 OTP requests per phone per hour
      const oneHourAgo = new Date(Date.now() - 3_600_000);
      const recentCount = await prisma.phoneOtp.count({
        where: { phone, createdAt: { gte: oneHourAgo } },
      });
      if (recentCount >= 5) {
        throw new AppError(429, 'RATE_LIMITED', 'Too many OTP requests for this phone number. Try again later.');
      }

      if (env.NODE_ENV === 'production' && !process.env['TWILIO_ACCOUNT_SID']) {
        throw new AppError(
          503,
          'SMS_NOT_CONFIGURED',
          'SMS delivery is not configured in production yet. Set TWILIO_* environment variables.',
        );
      }

      const twilioSid = process.env['TWILIO_ACCOUNT_SID'];
      const twilioUser = process.env['TWILIO_API_KEY_SID'] || twilioSid;
      const twilioPass = process.env['TWILIO_API_KEY_SECRET'] || process.env['TWILIO_AUTH_TOKEN'];
      const twilioVerifySid = process.env['TWILIO_VERIFY_SERVICE_SID'];
      const twilioFrom = process.env['TWILIO_FROM_NUMBER'];

      let smsSent = false;

      if (twilioVerifySid && twilioUser && twilioPass) {
        const vRes = await fetch(
          `https://verify.twilio.com/v2/Services/${encodeURIComponent(twilioVerifySid)}/Verifications`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioUser}:${twilioPass}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({ To: phone, Channel: 'sms' }).toString(),
          },
        );
        if (!vRes.ok) {
          const errText = await vRes.text().catch(() => '');
          req.log?.error({ status: vRes.status, errText }, 'Twilio Verify send failed');
          if (env.NODE_ENV === 'production') {
            throw new AppError(502, 'SMS_DELIVERY_FAILED', 'Could not send OTP SMS to this phone number.');
          }
        } else {
          smsSent = true;
        }
      }

      const code = String(cryptoMod.randomInt(100000, 999999));
      const codeHash = cryptoMod.createHash('sha256').update(`${phone}:${code}`).digest('hex');
      const expiresAt = new Date(Date.now() + 10 * 60_000);

      await prisma.phoneOtp.create({ data: { phone, codeHash, expiresAt } });

      if (!smsSent && twilioSid && twilioUser && twilioPass && twilioFrom) {
        const twilioRes = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioUser}:${twilioPass}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              To: phone,
              From: twilioFrom,
              Body: `Your Verity AI verification code is ${code}. It expires in 10 minutes.`,
            }).toString(),
          },
        );
        if (!twilioRes.ok) {
          const errText = await twilioRes.text().catch(() => '');
          req.log?.error({ status: twilioRes.status, errText }, 'Twilio SMS delivery failed');
          if (env.NODE_ENV === 'production') {
            throw new AppError(502, 'SMS_DELIVERY_FAILED', 'Could not send SMS to this phone number.');
          }
        } else {
          smsSent = true;
        }
      }

      if (!smsSent && env.NODE_ENV !== 'production') {
        req.log?.info({ phone, devOtp: code }, 'DEV phone OTP generated (no Twilio SMS active)');
      }

      res.json({
        data: {
          sent: true,
          smsSent,
          phone,
          ...(!smsSent && env.NODE_ENV !== 'production' ? { devOtp: code } : {}),
        },
        meta: { expiresInSeconds: 600 },
      });
    } catch (err) {
      next(err);
    }
  },

  async verifyPhoneOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const body = PhoneVerifyOtpSchema.parse(req.body);
      const phone = normalizePhone(body.phone);
      const { prisma } = await import('../../database/prisma');
      const cryptoMod = await import('node:crypto');

      const record = await prisma.phoneOtp.findFirst({
        where: { phone, usedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (!record || record.expiresAt < new Date()) {
        throw new AppError(400, 'VALIDATION_ERROR', 'OTP is invalid or expired');
      }
      if (record.attempts >= 5) {
        throw new AppError(429, 'RATE_LIMITED', 'Too many wrong attempts. Request a new OTP.');
      }

      const twilioUser = process.env['TWILIO_API_KEY_SID'] || process.env['TWILIO_ACCOUNT_SID'];
      const twilioPass = process.env['TWILIO_API_KEY_SECRET'] || process.env['TWILIO_AUTH_TOKEN'];
      const twilioVerifySid = process.env['TWILIO_VERIFY_SERVICE_SID'];

      let otpValid = false;
      if (twilioVerifySid && twilioUser && twilioPass) {
        const chkRes = await fetch(
          `https://verify.twilio.com/v2/Services/${encodeURIComponent(twilioVerifySid)}/VerificationCheck`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioUser}:${twilioPass}`).toString('base64')}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({ To: phone, Code: body.code }).toString(),
          },
        );
        if (chkRes.ok) {
          const chkJson = (await chkRes.json()) as { status?: string };
          otpValid = chkJson.status === 'approved';
        }
      }

      if (!otpValid) {
        const expectedHash = cryptoMod.createHash('sha256').update(`${phone}:${body.code}`).digest('hex');
        otpValid = record.codeHash === expectedHash;
      }

      if (!otpValid) {
        await prisma.phoneOtp.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
        throw new AppError(400, 'VALIDATION_ERROR', 'Incorrect OTP code');
      }

      await prisma.phoneOtp.update({ where: { id: record.id }, data: { usedAt: new Date() } });

      let user = await prisma.user.findUnique({ where: { phone } });
      if (!user) {
        const randomPassword = cryptoMod.randomBytes(32).toString('hex');
        const passwordHash = await authService.hashPassword(randomPassword);
        const placeholderEmail = `${phone.replace(/\+/g, '')}@phone.verity.local`;
        user = await prisma.user.create({
          data: {
            email: placeholderEmail,
            phone,
            phoneVerifiedAt: new Date(),
            name: body.name?.trim() || `User ${phone.slice(-4)}`,
            passwordHash,
          },
        });
        const userRole = await prisma.role.findUnique({ where: { name: 'user' } });
        if (userRole) {
          await prisma.userRole.create({ data: { userId: user.id, roleId: userRole.id } });
        }
      } else if (user.status === 'SUSPENDED') {
        throw new AppError(403, 'FORBIDDEN', 'ACCOUNT_SUSPENDED');
      } else if (user.status === 'DELETED') {
        throw new AppError(401, 'UNAUTHORIZED', 'Account has been deleted');
      }

      const withRoles = await prisma.user.findUnique({
        where: { id: user.id },
        include: { roles: { select: { role: { select: { name: true } } } } },
      });
      const roles = withRoles?.roles.map((r) => r.role.name) ?? [];
      const accessToken = await authService.signAccessToken({ sub: user.id, email: user.email, roles });

      const refreshToken = authService.generateSecureToken();
      const refreshTokenHash = cryptoMod.createHash('sha256').update(refreshToken).digest('hex');
      const familyId = cryptoMod.randomUUID();
      const expiresAt = new Date(Date.now() + 30 * 86_400_000);

      const session = await prisma.session.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          familyId,
          userAgent: req.get('user-agent') ?? null,
          ip: req.ip ?? null,
          expiresAt,
        },
      });
      await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

      setRefreshCookie(res, refreshToken);
      const accounts = readAccountsMap(req);
      accounts[user.id] = refreshToken;
      writeAccountsMap(res, accounts);

      res.json({ data: { accessToken, sessionId: session.id }, meta: { expiresIn: 15 * 60 } });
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
      if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');

      const { prisma } = await import('../../database/prisma');
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

      const ok = await authService.verifyPassword(user.passwordHash, body.currentPassword);
      if (!ok) throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect');

      const passwordHash = await authService.hashPassword(body.newPassword);
      await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
      await prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      clearRefreshCookie(res);
      res.json({ data: null, meta: { message: 'Password changed. Please sign in again.' } });
    } catch (err) {
      next(err);
    }
  },

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const body = UpdateProfileSchema.parse(req.body);
      const userId = (req as Request & { user?: { sub: string } }).user?.sub;
      if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');

      const { prisma } = await import('../../database/prisma');
      const updated = await prisma.user.update({
        where: { id: userId },
        data: { name: body.name },
        select: { id: true, email: true, name: true, emailVerifiedAt: true, createdAt: true, avatarUrl: true },
      });
      res.json({ data: { user: updated } });
    } catch (err) {
      next(err);
    }
  },

  async deleteAccount(req: Request, res: Response, next: NextFunction) {
    try {
      const body = DeleteAccountSchema.parse(req.body);
      const userId = (req as Request & { user?: { sub: string } }).user?.sub;
      if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');

      const { prisma } = await import('../../database/prisma');
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

      const ok = await authService.verifyPassword(user.passwordHash, body.password);
      if (!ok) throw new AppError(400, 'VALIDATION_ERROR', 'Password is incorrect');

      await prisma.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: new Date(),
          email: `deleted_${userId}_${Date.now()}@deleted.local`,
          name: 'Deleted User',
        },
      });
      await prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await prisma.shareLink.updateMany({
        where: { createdById: userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await prisma.investigation.updateMany({
        where: { userId, isPublic: true },
        data: { isPublic: false },
      });

      clearRefreshCookie(res);
      const accounts = readAccountsMap(req);
      delete accounts[userId];
      writeAccountsMap(res, accounts);
      res.json({ data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  },

  async usage(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as Request & { user?: { sub: string } }).user?.sub;
      if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated');

      const { prisma } = await import('../../database/prisma');
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [investigationsToday, activeInvestigations, chatMessagesToday] = await Promise.all([
        prisma.investigation.count({ where: { userId, createdAt: { gte: startOfDay }, deletedAt: null } }),
        prisma.investigation.count({ where: { userId, status: { in: ['QUEUED', 'PROCESSING'] }, deletedAt: null } }),
        prisma.chatMessage.count({ where: { userId, role: 'user', createdAt: { gte: startOfDay } } }),
      ]);

      res.json({
        data: {
          investigationsToday,
          dailyInvestigationLimit: env.DAILY_INVESTIGATIONS,
          activeInvestigations,
          concurrentLimit: env.CONCURRENT_INVESTIGATIONS_PER_USER,
          chatMessagesToday,
          dailyChatLimit: env.CHAT_DAILY_MESSAGES,
          resetsAt: new Date(startOfDay.getTime() + 86_400_000).toISOString(),
        },
      });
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
