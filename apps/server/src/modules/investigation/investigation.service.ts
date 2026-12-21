import crypto from 'node:crypto';
import { z } from 'zod';
import { InputType } from '@prisma/client';
import { AppError } from '../../middleware/errorHandler';
import { env } from '../../config/env';
import { logger } from '../../common/logging/logger';
import * as repo from './investigation.repository';
import { enqueueInvestigation, cancelQueuedJob } from './investigation.queue';

import { prisma } from '../../database/prisma';

async function checkIpDailyLimit(ip: string | undefined, limit: number): Promise<void> {
  if (!ip) return;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const count = await prisma.auditLog.count({
    where: {
      action: 'INVESTIGATION_CREATED',
      ip,
      createdAt: { gte: startOfDay },
    },
  });
  if (count >= limit) {
    throw new AppError(429, 'RATE_LIMITED', `Daily IP investigation limit (${limit}) reached`);
  }
}

export function computeInputHash(inputType: string, rawInput: string, inputUrl?: string): string {
  const basis = (inputType === 'URL' && inputUrl ? inputUrl : rawInput)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return crypto.createHash('sha256').update(`${inputType}:${basis}`).digest('hex').slice(0, 32);
}

// ── Validation schema ─────────────────────────────────────────────────────────

export const CreateInvestigationSchema = z.object({
  inputType: z.nativeEnum(InputType),
  rawInput: z.string().min(1).max(env.MAX_ARTICLE_CHARS),
  inputUrl: z.string().url().optional(),
  reportLanguage: z.enum(['en', 'hi']).default('en'),
  topic: z.string().max(200).optional(),
  contextNote: z.string().max(500).optional(),
  idempotencyKey: z.string().max(128).optional(),
});

export type CreateInvestigationInput = z.infer<typeof CreateInvestigationSchema>;

// ── Service functions ─────────────────────────────────────────────────────────

export async function createInvestigation(
  userId: string,
  input: CreateInvestigationInput,
  ip?: string,
): Promise<{ investigationId: string; jobId: string; queued: boolean; idempotent: boolean }> {

  // Idempotency: return existing if key matches
  if (input.idempotencyKey) {
    const existing = await repo.findInvestigationByIdempotencyKey(userId, input.idempotencyKey);
    if (existing) {
      logger.info({ investigationId: existing.id }, 'Idempotent investigation found');
      const latestJob = await repo.findJobById(existing.id);
      return {
        investigationId: existing.id,
        jobId: latestJob?.id ?? '',
        queued: false,
        idempotent: true,
      };
    }
  }

  // Daily user quota check
  const todayCount = await repo.countTodayInvestigations(userId);
  if (todayCount >= env.DAILY_INVESTIGATIONS) {
    throw new AppError(429, 'RATE_LIMITED', `Daily investigation limit (${env.DAILY_INVESTIGATIONS}) reached`);
  }

  // Daily IP quota check (DB-backed via AuditLog so limits persist across restarts)
  await checkIpDailyLimit(ip, env.DAILY_INVESTIGATIONS_PER_IP);

  // Concurrent limit
  const activeCount = await repo.countActiveInvestigations(userId);
  if (activeCount >= env.CONCURRENT_INVESTIGATIONS_PER_USER) {
    throw new AppError(429, 'RATE_LIMITED', `Max concurrent investigations (${env.CONCURRENT_INVESTIGATIONS_PER_USER}) reached`);
  }

  const inputHash = computeInputHash(input.inputType, input.rawInput, input.inputUrl);

  // Create investigation record
  const investigation = await repo.createInvestigation({
    userId,
    inputType: input.inputType,
    rawInput: input.rawInput,
    inputHash,
    reportLanguage: input.reportLanguage,
    ...(input.inputUrl && { inputUrl: input.inputUrl }),
    ...(input.topic && { topic: input.topic }),
    ...(input.contextNote && { contextNote: input.contextNote }),
    ...(input.idempotencyKey && { idempotencyKey: input.idempotencyKey }),
  });

  // Create job record
  const job = await repo.createJob(investigation.id);

  // Record persistent IP usage entry
  await prisma.auditLog
    .create({
      data: {
        actorId: userId,
        action: 'INVESTIGATION_CREATED',
        targetType: 'INVESTIGATION',
        targetId: investigation.id,
        ip: ip ?? null,
      },
    })
    .catch((err) => logger.warn({ err }, 'Failed to record investigation audit log'));

  // Enqueue
  const bullJobId = await enqueueInvestigation(investigation.id, job.id);
  const queued = bullJobId !== null;

  if (bullJobId) {
    await repo.updateJobStatus(job.id, { bullJobId });
  } else {
    // Redis not available — mark as queued, worker will pick up on reconnect
    logger.warn({ investigationId: investigation.id }, 'Redis unavailable; job created but not enqueued');
  }

  logger.info({ investigationId: investigation.id, jobId: job.id, queued }, 'Investigation created');
  return { investigationId: investigation.id, jobId: job.id, queued, idempotent: false };
}

export async function getInvestigation(id: string, userId: string) {
  const investigation = await repo.findInvestigationWithDetails(id, userId);
  if (!investigation) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');
  return investigation;
}

export async function listInvestigations(
  userId: string,
  opts: { limit?: number; cursor?: string; status?: string; search?: string },
) {
  const { InvestigationStatus } = await import('@prisma/client');
  const statusValues = Object.values(InvestigationStatus);
  const validStatus = opts.status && statusValues.includes(opts.status as never)
    ? (opts.status as import('@prisma/client').InvestigationStatus)
    : undefined;

  return repo.listInvestigations(userId, {
    ...(opts.limit !== undefined && { limit: opts.limit }),
    ...(opts.cursor && { cursor: opts.cursor }),
    ...(validStatus && { status: validStatus }),
    ...(opts.search && { search: opts.search }),
  });
}

export async function cancelInvestigation(id: string, userId: string): Promise<void> {
  const investigation = await repo.findInvestigationById(id, userId);
  if (!investigation) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');

  if (!['QUEUED', 'PROCESSING'].includes(investigation.status)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Investigation is not in a cancellable state');
  }

  // Cancel active jobs
  const { prisma } = await import('../../database/prisma');
  const activeJobs = await prisma.investigationJob.findMany({
    where: { investigationId: id, status: { in: ['QUEUED', 'RUNNING'] } },
  });

  await Promise.all(
    activeJobs.map(async (job) => {
      await repo.requestJobCancellation(job.id);
      if (job.bullJobId) await cancelQueuedJob(job.bullJobId);
    }),
  );

  await repo.updateInvestigationStatus(id, 'CANCELLED');
  logger.info({ investigationId: id, userId }, 'Investigation cancelled');
}

export async function deleteInvestigation(id: string, userId: string): Promise<void> {
  const investigation = await repo.findInvestigationById(id, userId);
  if (!investigation) throw new AppError(404, 'NOT_FOUND', 'Investigation not found');
  await repo.softDeleteInvestigation(id, userId);
  logger.info({ investigationId: id, userId }, 'Investigation deleted');
}
