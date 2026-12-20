import crypto from 'crypto';
import { prisma } from '../../database/prisma';
import type {
  EvidenceSource,
  ClaimEvidence,
  SourceType,
  EvidenceRelationship,
  Directness,
  FetchStatus,
} from '@prisma/client';

// ── Evidence Source ────────────────────────────────────────────────────────────

function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    u.searchParams.sort();
    return u.toString();
  } catch {
    return url;
  }
}

function urlHash(url: string): string {
  return crypto.createHash('sha256').update(url).digest('hex').slice(0, 32);
}

export async function upsertEvidenceSource(
  investigationId: string,
  data: {
    url: string;
    publisherDomain: string;
    sourceType: SourceType;
    title?: string | null;
    contentExcerpt: string;
    fetchStatus?: FetchStatus;
    publishedAt?: Date | null;
    lastFetchedAt?: Date;
    snippet?: string;
  },
): Promise<EvidenceSource> {
  const canonical = canonicalUrl(data.url);
  const hash = urlHash(canonical);

  return prisma.evidenceSource.upsert({
    where: { investigationId_canonicalUrlHash: { investigationId, canonicalUrlHash: hash } },
    update: {
      retrievedAt: data.lastFetchedAt ?? new Date(),
      ...(data.title ? { title: data.title } : {}),
      ...(data.fetchStatus ? { fetchStatus: data.fetchStatus } : {}),
      contentExcerpt: data.contentExcerpt,
    },
    create: {
      investigationId,
      url: data.url,
      canonicalUrl: canonical,
      canonicalUrlHash: hash,
      title: data.title ?? null,
      publisherDomain: data.publisherDomain,
      sourceType: data.sourceType,
      contentExcerpt: data.contentExcerpt,
      retrievedAt: data.lastFetchedAt ?? new Date(),
      ...(data.fetchStatus ? { fetchStatus: data.fetchStatus } : {}),
      ...(data.publishedAt ? { publishedAt: data.publishedAt } : {}),
      ...(data.snippet ? { snippet: data.snippet } : {}),
    },
  });
}

// ── Claim Evidence ─────────────────────────────────────────────────────────────

export async function createClaimEvidence(data: {
  claimId: string;
  assessmentId?: string;
  evidenceSourceId: string;
  relationship: EvidenceRelationship;
  directness?: Directness;
  relevanceScore: number;
  excerpt: string;
  relevanceNote: string;
  limitationNote?: string;
}): Promise<ClaimEvidence> {
  return prisma.claimEvidence.create({
    data: {
      claimId: data.claimId,
      ...(data.assessmentId ? { assessmentId: data.assessmentId } : {}),
      evidenceSourceId: data.evidenceSourceId,
      relationship: data.relationship,
      ...(data.directness ? { directness: data.directness } : {}),
      relevanceScore: data.relevanceScore,
      excerpt: data.excerpt,
      relevanceNote: data.relevanceNote,
      ...(data.limitationNote ? { limitationNote: data.limitationNote } : {}),
    },
  });
}

export async function findEvidenceByAssessment(assessmentId: string) {
  return prisma.claimEvidence.findMany({
    where: { assessmentId },
    include: { evidenceSource: true },
    orderBy: { relevanceScore: 'desc' },
  });
}
