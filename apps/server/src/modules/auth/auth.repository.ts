import { PrismaClient, User, Session, EmailVerificationToken, PasswordResetToken } from '@prisma/client';
import { prisma } from '../../database/prisma';

// ── User ─────────────────────────────────────────────────────────────────────

export async function findUserById(id: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { id } });
}

export async function findUserByEmail(email: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  });
}

export async function createUser(data: {
  email: string;
  name: string;
  passwordHash: string;
}): Promise<User> {
  return prisma.user.create({
    data: {
      ...data,
      email: data.email.toLowerCase(),
      preferences: {
        create: {},
      },
    },
  });
}

export async function updateUserEmailVerified(userId: string): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: { emailVerifiedAt: new Date() },
  });
}

export async function updateUserPassword(userId: string, passwordHash: string): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });
}

export async function updateUserLastLogin(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { lastLoginAt: new Date() },
  });
}

export async function getUserWithRoles(
  userId: string,
): Promise<(User & { roles: { role: { name: string } }[] }) | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: { include: { role: { select: { name: true } } } },
    },
  });
}

// ── Session ───────────────────────────────────────────────────────────────────

export async function createSession(data: {
  userId: string;
  refreshTokenHash: string;
  familyId: string;
  userAgent?: string;
  ip?: string;
  expiresAt: Date;
}): Promise<Session> {
  return prisma.session.create({ data });
}

export async function findSessionByTokenHash(hash: string): Promise<Session | null> {
  return prisma.session.findUnique({ where: { refreshTokenHash: hash } });
}

export async function revokeSession(sessionId: string): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
}

export async function revokeSessionFamily(familyId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function rotateSession(
  sessionId: string,
  newTokenHash: string,
  newSessionId: string,
  expiresAt: Date,
  db?: PrismaClient,
): Promise<Session> {
  const client = db ?? prisma;
  const [, newSession] = await Promise.all([
    client.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), replacedById: newSessionId },
    }),
    client.session.create({
      data: {
        id: newSessionId,
        userId: (await client.session.findUniqueOrThrow({ where: { id: sessionId } })).userId,
        refreshTokenHash: newTokenHash,
        familyId: (await client.session.findUniqueOrThrow({ where: { id: sessionId } })).familyId,
        expiresAt,
      },
    }),
  ]);
  return newSession;
}

export async function listActiveSessions(userId: string): Promise<Session[]> {
  return prisma.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: 'desc' },
  });
}

export async function revokeAllOtherSessions(userId: string, currentSessionId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { userId, id: { not: currentSessionId }, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function touchSession(sessionId: string): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { lastUsedAt: new Date() },
  });
}

// ── Email verification ────────────────────────────────────────────────────────

export async function createEmailVerificationToken(data: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<EmailVerificationToken> {
  return prisma.emailVerificationToken.create({ data });
}

export async function findEmailVerificationToken(hash: string): Promise<EmailVerificationToken | null> {
  return prisma.emailVerificationToken.findUnique({ where: { tokenHash: hash } });
}

export async function markEmailVerificationTokenUsed(tokenId: string): Promise<void> {
  await prisma.emailVerificationToken.update({
    where: { id: tokenId },
    data: { usedAt: new Date() },
  });
}

// ── Password reset ────────────────────────────────────────────────────────────

export async function createPasswordResetToken(data: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<PasswordResetToken> {
  return prisma.passwordResetToken.create({ data });
}

export async function findPasswordResetToken(hash: string): Promise<PasswordResetToken | null> {
  return prisma.passwordResetToken.findUnique({ where: { tokenHash: hash } });
}

export async function markPasswordResetTokenUsed(tokenId: string): Promise<void> {
  await prisma.passwordResetToken.update({
    where: { id: tokenId },
    data: { usedAt: new Date() },
  });
}
