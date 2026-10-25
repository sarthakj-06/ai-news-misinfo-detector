import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import type { JobStage } from '@prisma/client';
import { INVESTIGATION_QUEUE } from './modules/investigation/investigation.queue';
import * as repo from './modules/investigation/investigation.repository';
import { logger } from './common/logging/logger';
import { env } from './config/env';
import { prisma } from './database/prisma';

const REDIS_CONNECTION = {
  host: new URL(env.REDIS_URL).hostname,
  port: Number(new URL(env.REDIS_URL).port) || 6379,
};

type JobData = { investigationId: string; jobId: string };

async function advanceStage(jobId: string, stage: JobStage) {
  await repo.updateJobStatus(jobId, { stage, heartbeatAt: new Date() });
}

async function processInvestigation(job: Job<JobData>): Promise<void> {
  const { investigationId, jobId } = job.data;
  const startedAt = new Date();

  logger.info({ investigationId, jobId, attempt: job.attemptsMade + 1 }, 'Processing investigation job');

  await repo.updateJobStatus(jobId, { status: 'RUNNING', startedAt, stage: 'FETCHING' });
  await repo.updateInvestigationStatus(investigationId, 'PROCESSING');

  // Check for cancellation at each stage
  async function checkCancelled() {
    const j = await repo.findJobById(jobId);
    if (j?.cancelRequested) {
      await repo.updateJobStatus(jobId, { status: 'CANCELLED', completedAt: new Date() });
      await repo.updateInvestigationStatus(investigationId, 'CANCELLED');
      throw new Error('CANCELLED');
    }
  }

  try {
    // ── Stage: FETCHING ───────────────────────────────────────
    // M5: fetch and parse URL if inputType=URL
    await checkCancelled();
    await advanceStage(jobId, 'EXTRACTING_CLAIMS');

    // ── Stage: EXTRACTING_CLAIMS ──────────────────────────────
    // M5: call AI service to extract claims from article text
    await checkCancelled();
    await advanceStage(jobId, 'SEARCHING');

    // ── Stage: SEARCHING ──────────────────────────────────────
    // M6: build search queries, call Serper API
    await checkCancelled();
    await advanceStage(jobId, 'RETRIEVING_EVIDENCE');

    // ── Stage: RETRIEVING_EVIDENCE ────────────────────────────
    // M6: fetch candidate evidence pages
    await checkCancelled();
    await advanceStage(jobId, 'ASSESSING');

    // ── Stage: ASSESSING ──────────────────────────────────────
    // M7: call AI service to assess each claim against evidence
    await checkCancelled();
    await advanceStage(jobId, 'VALIDATING_CITATIONS');

    // ── Stage: VALIDATING_CITATIONS ───────────────────────────
    // M7: validate that evidence source URLs still exist and match excerpt
    await checkCancelled();
    await advanceStage(jobId, 'FINALIZING');

    // ── Stage: FINALIZING ─────────────────────────────────────
    // M7: compute overall verdict, generate report text
    const completedAt = new Date();
    await repo.updateJobStatus(jobId, {
      status: 'SUCCEEDED',
      stage: 'DONE',
      completedAt,
      heartbeatAt: completedAt,
    });
    await repo.updateInvestigationStatus(investigationId, 'COMPLETED', completedAt);

    logger.info({ investigationId, jobId, durationMs: Date.now() - startedAt.getTime() }, 'Investigation completed');
  } catch (err) {
    if (err instanceof Error && err.message === 'CANCELLED') return;

    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error({ investigationId, jobId, err }, 'Investigation job failed');

    await repo.updateJobStatus(jobId, {
      status: 'FAILED',
      errorClass: 'INTERNAL',
      errorMessage: errorMessage.slice(0, 500),
      completedAt: new Date(),
    });
    await repo.updateInvestigationStatus(investigationId, 'FAILED');
    throw err; // Let BullMQ handle retries
  }
}

// ── Worker startup ────────────────────────────────────────────────────────────

async function start() {
  logger.info('Worker starting...');

  // Verify DB connectivity
  try {
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Worker: DB connected');
  } catch (err) {
    logger.fatal({ err }, 'Worker: DB connection failed — exiting');
    process.exit(1);
  }

  const worker = new Worker<JobData>(INVESTIGATION_QUEUE, processInvestigation, {
    connection: REDIS_CONNECTION,
    concurrency: 3,
    lockDuration: env.JOB_TIMEOUT_MS,
  });

  worker.on('completed', (job) => {
    logger.info({ jobId: job.id, investigationId: job.data.investigationId }, 'BullMQ job completed');
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'BullMQ job failed');
  });

  worker.on('error', (err) => {
    logger.error({ err }, 'Worker error');
  });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Worker shutting down');
    await worker.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  logger.info({ queue: INVESTIGATION_QUEUE, concurrency: 3 }, 'Worker ready');
}

void start();
