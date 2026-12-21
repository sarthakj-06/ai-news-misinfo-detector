import { prisma } from '../../database/prisma';
import type {
  Investigation,
  InvestigationJob,
  InvestigationStatus,
  InputType,
  Prisma,
} from '@prisma/client';

// ── Investigation CRUD ────────────────────────────────────────────────────────

export async function createInvestigation(data: {
  userId: string;
  inputType: InputType;
  rawInput: string;
  inputUrl?: string;
  inputHash?: string;
  reportLanguage?: string;
  topic?: string;
  contextNote?: string;
  idempotencyKey?: string;
}): Promise<Investigation> {
  return prisma.investigation.create({
    data: {
      userId: data.userId,
      inputType: data.inputType,
      rawInput: data.rawInput,
      reportLanguage: data.reportLanguage ?? 'en',
      ...(data.inputUrl && { inputUrl: data.inputUrl }),
      ...(data.inputHash && { inputHash: data.inputHash }),
      ...(data.topic && { topic: data.topic }),
      ...(data.contextNote && { contextNote: data.contextNote }),
      ...(data.idempotencyKey && { idempotencyKey: data.idempotencyKey }),
    },
  });
}

export async function findInvestigationById(
  id: string,
  userId: string,
): Promise<Investigation | null> {
  return prisma.investigation.findFirst({
    where: { id, userId, deletedAt: null },
  });
}

export async function findInvestigationWithDetails(id: string, userId: string) {
  return prisma.investigation.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      jobs: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { status: true, stage: true, errorClass: true, errorMessage: true, completedAt: true },
      },
      claims: {
        orderBy: { ordinal: 'asc' },
        include: {
          assessments: {
            orderBy: { version: 'desc' },
            take: 1,
            include: {
              evidence: {
                include: { evidenceSource: true },
                orderBy: { relevanceScore: 'desc' },
              },
            },
          },
        },
      },
    },
  });
}

export async function findInvestigationByIdempotencyKey(
  userId: string,
  idempotencyKey: string,
): Promise<Investigation | null> {
  return prisma.investigation.findFirst({
    where: { userId, idempotencyKey, deletedAt: null },
  });
}

export type InvestigationListItem = Pick<
  Investigation,
  'id' | 'title' | 'inputType' | 'status' | 'isPublic' | 'createdAt' | 'updatedAt' | 'completedAt'
>;

export async function listInvestigations(
  userId: string,
  opts: {
    limit?: number;
    cursor?: string;
    status?: InvestigationStatus;
    search?: string;
  } = {},
): Promise<{ items: InvestigationListItem[]; nextCursor: string | null }> {
  const limit = Math.min(opts.limit ?? 20, 50);
  const search = opts.search?.trim();

  const where: Prisma.InvestigationWhereInput = {
    userId,
    deletedAt: null,
    ...(opts.status && { status: opts.status }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { rawInput: { contains: search, mode: 'insensitive' } },
        { inputUrl: { contains: search, mode: 'insensitive' } },
        { topic: { contains: search, mode: 'insensitive' } },
      ],
    }),
  };

  const items = await prisma.investigation.findMany({
    where,
    select: {
      id: true,
      title: true,
      inputType: true,
      status: true,
      isPublic: true,
      createdAt: true,
      updatedAt: true,
      completedAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(opts.cursor
      ? { cursor: { id: opts.cursor }, skip: 1 }
      : {}),
  });

  const hasMore = items.length > limit;
  const page = hasMore ? items.slice(0, limit) : items;
  const nextCursor = hasMore ? (page[page.length - 1]?.id ?? null) : null;

  return { items: page, nextCursor };
}

export async function updateInvestigationStatus(
  id: string,
  status: InvestigationStatus,
  completedAt?: Date,
): Promise<Investigation> {
  return prisma.investigation.update({
    where: { id },
    data: { status, ...(completedAt && { completedAt }) },
  });
}

export async function softDeleteInvestigation(id: string, userId: string): Promise<void> {
  await prisma.investigation.updateMany({
    where: { id, userId },
    data: { deletedAt: new Date() },
  });
}

export async function countActiveInvestigations(userId: string): Promise<number> {
  return prisma.investigation.count({
    where: {
      userId,
      status: { in: ['QUEUED', 'PROCESSING'] },
      deletedAt: null,
    },
  });
}

export async function countTodayInvestigations(userId: string): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  return prisma.investigation.count({
    where: { userId, createdAt: { gte: startOfDay }, deletedAt: null },
  });
}

// ── Job management ────────────────────────────────────────────────────────────

export async function createJob(investigationId: string): Promise<InvestigationJob> {
  return prisma.investigationJob.create({
    data: { investigationId },
  });
}

export async function findJobById(id: string): Promise<InvestigationJob | null> {
  return prisma.investigationJob.findUnique({ where: { id } });
}

export async function updateJobStatus(
  jobId: string,
  data: Partial<Pick<InvestigationJob, 'status' | 'stage' | 'errorClass' | 'errorMessage' | 'completedAt' | 'startedAt' | 'bullJobId' | 'heartbeatAt'>>,
): Promise<InvestigationJob> {
  return prisma.investigationJob.update({ where: { id: jobId }, data });
}

export async function requestJobCancellation(jobId: string): Promise<void> {
  await prisma.investigationJob.update({
    where: { id: jobId },
    data: { cancelRequested: true },
  });
}
