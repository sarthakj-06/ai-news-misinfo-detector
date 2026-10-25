import { Queue, type ConnectionOptions } from 'bullmq';
import { env } from '../../config/env';
import { logger } from '../../common/logging/logger';

const redisConnection: ConnectionOptions = {
  host: new URL(env.REDIS_URL).hostname,
  port: Number(new URL(env.REDIS_URL).port) || 6379,
  lazyConnect: true,
};

export const INVESTIGATION_QUEUE = 'investigation';

let _queue: Queue | null = null;

export function getInvestigationQueue(): Queue {
  if (!_queue) {
    _queue = new Queue(INVESTIGATION_QUEUE, {
      connection: redisConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: { age: 86_400 },
        removeOnFail: { age: 7 * 86_400 },
      },
    });
    _queue.on('error', (err) => {
      logger.error({ err }, 'Investigation queue error');
    });
  }
  return _queue;
}

export async function enqueueInvestigation(
  investigationId: string,
  jobId: string,
): Promise<string | null> {
  try {
    const queue = getInvestigationQueue();
    const job = await queue.add(
      'investigate',
      { investigationId, jobId },
      { jobId: jobId },
    );
    logger.info({ investigationId, bullJobId: job.id }, 'Investigation enqueued');
    return job.id ?? null;
  } catch (err) {
    logger.error({ err, investigationId }, 'Failed to enqueue investigation — Redis unavailable?');
    return null;
  }
}

export async function cancelQueuedJob(bullJobId: string): Promise<void> {
  try {
    const queue = getInvestigationQueue();
    const job = await queue.getJob(bullJobId);
    if (job) await job.remove();
  } catch (err) {
    logger.warn({ err, bullJobId }, 'Failed to remove job from queue');
  }
}
