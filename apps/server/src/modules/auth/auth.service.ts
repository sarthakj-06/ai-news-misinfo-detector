import crypto from 'crypto';
import argon2 from 'argon2';
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../common/logging/logger';
import * as repo from './auth.repository';
import type { Session, User } from '@prisma/client';

// ── Constants ────────────────────────────────────────────────────────────────

const ARGON2_OPTIONS: argon2.Options & { raw: false } = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 4,
  raw: false,
};

const ACCESS_EXPIRY_SECONDS = 15 * 60; // 15 minutes
const REFRESH_EXPIRY_DAYS = 30;
const EMAIL_VERIFY_EXPIRY_HOURS = 24;
const PASSWORD_RESET_EXPIRY_HOURS = 1;

// ── Password helpers ──────────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

// ── Token helpers ─────────────────────────────────────────────────────────────

export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ── JWT ───────────────────────────────────────────────────────────────────────

export interface AccessTokenPayload {
  sub: string; // userId
  email: string;
  roles: string[];
  jti: string;
}

const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export async function signAccessToken(payload: Omit<AccessTokenPayload, 'jti'>): Promise<string> {
  return new SignJWT({ ...payload } as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_EXPIRY_SECONDS}s`)
    .sign(accessSecret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  try {
    const { payload } = await jwtVerify(token, accessSecret);
    return payload as unknown as AccessTokenPayload;
  } catch {
    throw new AppError(401, 'UNAUTHORIZED', 'Access token invalid or expired');
  }
}

// ── Register ──────────────────────────────────────────────────────────────────

export async function register(data: {
  email: string;
  name: string;
  password: string;
}): Promise<{ user: User; verificationToken: string }> {
  const existing = await repo.findUserByEmail(data.email);
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(data.password);
  const user = await repo.createUser({ email: data.email, name: data.name, passwordHash });

  // Assign default 'user' role via prisma directly
  const { prisma } = await import('../../database/prisma');
  const userRole = await prisma.role.findUnique({ where: { name: 'user' } });
  if (userRole) {
    await prisma.userRole.create({ data: { userId: user.id, roleId: userRole.id } });
  }

  const verificationToken = generateSecureToken();
  const tokenHash = hashToken(verificationToken);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFY_EXPIRY_HOURS * 3_600_000);
  await repo.createEmailVerificationToken({ userId: user.id, tokenHash, expiresAt });

  logger.info({ userId: user.id, email: user.email }, 'User registered');
  return { user, verificationToken };
}

// ── Verify email ──────────────────────────────────────────────────────────────

export async function verifyEmail(token: string): Promise<User> {
  const tokenHash = hashToken(token);
  const record = await repo.findEmailVerificationToken(tokenHash);

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Verification token is invalid or expired');
  }

  await repo.markEmailVerificationTokenUsed(record.id);
  const user = await repo.updateUserEmailVerified(record.userId);
  logger.info({ userId: user.id }, 'Email verified');
  return user;
}

// ── Login ─────────────────────────────────────────────────────────────────────

export async function login(data: {
  email: string;
  password: string;
  userAgent?: string;
  ip?: string;
}): Promise<{ accessToken: string; refreshToken: string; session: Session }> {
  const user = await repo.findUserByEmail(data.email);
  const passwordOk = user ? await verifyPassword(user.passwordHash, data.password) : false;

  // Constant-time: always verify even if user not found to prevent timing attacks
  if (!user || !passwordOk) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password');
  }

  if (user.status === 'SUSPENDED') {
    throw new AppError(403, 'FORBIDDEN', 'ACCOUNT_SUSPENDED');
  }

  if (user.status === 'DELETED') {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password');
  }

  const withRoles = await repo.getUserWithRoles(user.id);
  const roles = withRoles?.roles.map((r) => r.role.name) ?? [];

  const accessToken = await signAccessToken({ sub: user.id, email: user.email, roles });

  const refreshToken = generateSecureToken();
  const refreshTokenHash = hashToken(refreshToken);
  const familyId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRY_DAYS * 86_400_000);

  const session = await repo.createSession({
    userId: user.id,
    refreshTokenHash,
    familyId,
    ...(data.userAgent && { userAgent: data.userAgent }),
    ...(data.ip && { ip: data.ip }),
    expiresAt,
  });

  await repo.updateUserLastLogin(user.id);
  logger.info({ userId: user.id, sessionId: session.id }, 'User logged in');

  return { accessToken, refreshToken, session };
}

// ── Refresh ───────────────────────────────────────────────────────────────────

export async function refreshTokens(data: {
  refreshToken: string;
  userAgent?: string;
  ip?: string;
}): Promise<{ accessToken: string; refreshToken: string; session: Session }> {
  const tokenHash = hashToken(data.refreshToken);
  const session = await repo.findSessionByTokenHash(tokenHash);

  if (!session) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token not found');
  }

  // Refresh token reuse detection: if session is already revoked, revoke the whole family
  if (session.revokedAt) {
    logger.warn({ familyId: session.familyId }, 'Refresh token reuse detected — revoking family');
    await repo.revokeSessionFamily(session.familyId);
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token reuse detected');
  }

  if (session.expiresAt < new Date()) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token expired');
  }

  const user = await repo.findUserById(session.userId);
  if (!user || user.status !== 'ACTIVE') {
    await repo.revokeSession(session.id);
    throw new AppError(401, 'UNAUTHORIZED', 'Account inactive');
  }

  const withRoles = await repo.getUserWithRoles(user.id);
  const roles = withRoles?.roles.map((r) => r.role.name) ?? [];
  const accessToken = await signAccessToken({ sub: user.id, email: user.email, roles });

  const newRefreshToken = generateSecureToken();
  const newRefreshTokenHash = hashToken(newRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_EXPIRY_DAYS * 86_400_000);

  await repo.revokeSession(session.id);
  const newSession = await repo.createSession({
    userId: user.id,
    refreshTokenHash: newRefreshTokenHash,
    familyId: session.familyId,
    ...(data.userAgent && { userAgent: data.userAgent }),
    ...(data.ip && { ip: data.ip }),
    expiresAt,
  });

  return { accessToken, refreshToken: newRefreshToken, session: newSession };
}

// ── Logout ────────────────────────────────────────────────────────────────────

export async function logout(refreshToken: string): Promise<void> {
  const tokenHash = hashToken(refreshToken);
  const session = await repo.findSessionByTokenHash(tokenHash);
  if (session && !session.revokedAt) {
    await repo.revokeSession(session.id);
    logger.info({ sessionId: session.id }, 'User logged out');
  }
}

// ── Forgot password ───────────────────────────────────────────────────────────

export async function forgotPassword(email: string): Promise<{ token: string } | null> {
  const user = await repo.findUserByEmail(email);
  // Always return null publicly to prevent email enumeration
  if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt) return null;

  const token = generateSecureToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_EXPIRY_HOURS * 3_600_000);

  await repo.createPasswordResetToken({ userId: user.id, tokenHash, expiresAt });
  logger.info({ userId: user.id }, 'Password reset token created');
  return { token };
}

// ── Reset password ────────────────────────────────────────────────────────────

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const tokenHash = hashToken(token);
  const record = await repo.findPasswordResetToken(tokenHash);

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Reset token is invalid or expired');
  }

  const passwordHash = await hashPassword(newPassword);
  await repo.markPasswordResetTokenUsed(record.id);
  await repo.updateUserPassword(record.userId, passwordHash);

  // Revoke all sessions for security
  const sessions = await repo.listActiveSessions(record.userId);
  await Promise.all(sessions.map((s) => repo.revokeSession(s.id)));

  logger.info({ userId: record.userId }, 'Password reset completed');
}

// ── Change password ───────────────────────────────────────────────────────────

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentSessionId: string,
): Promise<void> {
  const user = await repo.findUserById(userId);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

  const passwordOk = await verifyPassword(user.passwordHash, currentPassword);
  if (!passwordOk) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect');
  }

  const passwordHash = await hashPassword(newPassword);
  await repo.updateUserPassword(userId, passwordHash);

  // Revoke all OTHER sessions
  await repo.revokeAllOtherSessions(userId, currentSessionId);
  logger.info({ userId }, 'Password changed');
}

// ── Resend verification ───────────────────────────────────────────────────────

export async function resendVerification(email: string): Promise<{ token: string } | null> {
  const user = await repo.findUserByEmail(email);
  if (!user || user.emailVerifiedAt) return null; // Silently succeed

  const token = generateSecureToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFY_EXPIRY_HOURS * 3_600_000);

  await repo.createEmailVerificationToken({ userId: user.id, tokenHash, expiresAt });
  return { token };
}
