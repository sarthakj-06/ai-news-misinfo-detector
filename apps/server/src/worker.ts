/**
 * Verity AI Worker — Full Pipeline
 * Stage machine: QUEUED → FETCHING → EXTRACTING_CLAIMS → SEARCHING →
 *                RETRIEVING_EVIDENCE → ASSESSING → VALIDATING_CITATIONS →
 *                FINALIZING → DONE
 */
import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import {
  AssessmentLabel,
  ClaimCategory,
  Directness,
  EvidenceRelationship,
  EvidenceStrength,
  type JobStage,
} from '@prisma/client';
import { INVESTIGATION_QUEUE } from './modules/investigation/investigation.queue';
import * as repo from './modules/investigation/investigation.repository';
import * as evidenceRepo from './modules/search/evidence.repository';
import { multiSearch } from './modules/search/serper';
import { fetchPages } from './modules/search/fetcher';
import { validateCitations, type CitationCandidate } from './modules/search/citationValidator';
import { scoreSource, recencyScore } from './modules/search/sourceQuality';
import { extractClaims, assessClaim, generateSearchQueries } from './modules/ai/aiClient';
import { logger } from './common/logging/logger';
import { env } from './config/env';
import { prisma } from './database/prisma';

const CLAIM_CATEGORIES = new Set<string>(Object.values(ClaimCategory));
const ASSESSMENT_LABELS = new Set<string>(Object.values(AssessmentLabel));
const EVIDENCE_STRENGTHS = new Set<string>(Object.values(EvidenceStrength));
const EVIDENCE_RELATIONSHIPS = new Set<string>(Object.values(EvidenceRelationship));
const DIRECTNESS_VALUES = new Set<string>(Object.values(Directness));

function toClaimCategory(value: string | undefined): ClaimCategory {
  if (value && CLAIM_CATEGORIES.has(value)) return value as ClaimCategory;
  return ClaimCategory.OTHER;
}

function toAssessmentLabel(value: string | undefined): AssessmentLabel {
  if (value && ASSESSMENT_LABELS.has(value)) return value as AssessmentLabel;
  return AssessmentLabel.INSUFFICIENT_EVIDENCE;
}

function toEvidenceStrength(value: string | undefined): EvidenceStrength {
  if (value && EVIDENCE_STRENGTHS.has(value)) return value as EvidenceStrength;
  return EvidenceStrength.LOW;
}

function toEvidenceRelationship(value: string | undefined): EvidenceRelationship {
  if (value && EVIDENCE_RELATIONSHIPS.has(value)) return value as EvidenceRelationship;
  return EvidenceRelationship.CONTEXT;
}

function toDirectness(value: string | undefined): Directness {
  if (value && DIRECTNESS_VALUES.has(value)) return value as Directness;
  return Directness.INDIRECT;
}

function parsePublishedDate(value: string | null): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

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

  logger.info({ investigationId, jobId, attempt: job.attemptsMade + 1 }, 'Processing investigation');

  await repo.updateJobStatus(jobId, { status: 'RUNNING', startedAt, stage: 'FETCHING' });
  await repo.updateInvestigationStatus(investigationId, 'PROCESSING');

  const investigation = await prisma.investigation.findUnique({
    where: { id: investigationId },
  });
  if (!investigation) {
    throw new Error(`Investigation ${investigationId} not found`);
  }

  async function checkCancelled() {
    const j = await repo.findJobById(jobId);
    if (j?.cancelRequested) {
      await repo.updateJobStatus(jobId, { status: 'CANCELLED', completedAt: new Date() });
      await repo.updateInvestigationStatus(investigationId, 'CANCELLED');
      throw new Error('CANCELLED');
    }
  }

  try {
    // Clear any partial claims/sources from an earlier failed attempt before retrying
    if (job.attemptsMade > 0) {
      await prisma.claim.deleteMany({ where: { investigationId } });
      await prisma.evidenceSource.deleteMany({ where: { investigationId } });
    }

    // ── Stage 1: FETCHING ─────────────────────────────────────────────────────
    // If inputType=URL, fetch the article. Otherwise rawInput is already the text.
    let articleText = investigation.rawInput;

    if (investigation.inputType === 'URL' && investigation.inputUrl) {
      await advanceStage(jobId, 'FETCHING');
      const pages = await fetchPages([investigation.inputUrl], 1);
      const page = pages[0];
      if (!page || page.excerpt.length <= 100) {
        const statusHint = page && page.httpStatus >= 400 ? ` (HTTP ${page.httpStatus})` : '';
        throw new Error(
          `Could not extract readable article text from this URL${statusHint}. The site may block automated fetchers or require JavaScript — please copy the article text and submit it using "Paste text".`,
        );
      }
      articleText = page.excerpt;
      await prisma.investigation.update({
        where: { id: investigationId },
        data: { title: page.title?.slice(0, 500) || null },
      });
    }

    await checkCancelled();

    // ── Stage 2: EXTRACTING_CLAIMS ────────────────────────────────────────────
    await advanceStage(jobId, 'EXTRACTING_CLAIMS');

    const extractResult = await extractClaims(
      articleText,
      investigation.reportLanguage,
      investigationId,
      investigation.contextNote ?? undefined,
    );

    // Update investigation language from extraction when valid
    if (
      !investigation.title &&
      (extractResult.article_language === 'en' || extractResult.article_language === 'hi')
    ) {
      await prisma.investigation.update({
        where: { id: investigationId },
        data: {
          reportLanguage: extractResult.article_language,
        },
      });
    }

    // Persist extracted claims
    const claimRecords = await Promise.all(
      extractResult.claims.map((c) =>
        prisma.claim.create({
          data: {
            investigationId,
            ordinal: c.ordinal,
            originalText: c.original_text,
            normalizedText: c.normalized_text ?? c.original_text,
            category: toClaimCategory(c.category),
            language: c.language,
            ...(c.span_start != null ? { spanStart: c.span_start } : {}),
            ...(c.span_end != null ? { spanEnd: c.span_end } : {}),
            ...(c.context_snippet ? { contextSnippet: c.context_snippet } : {}),
            entities: c.entities,
            datesMentioned: c.dates_mentioned,
          },
        }),
      ),
    );

    logger.info({ investigationId, claimCount: claimRecords.length }, 'Claims extracted');
    await checkCancelled();

    // ── Stage 3: SEARCHING ────────────────────────────────────────────────────
    await advanceStage(jobId, 'SEARCHING');

    const numResultsPerQuery =
      claimRecords.length > 0
        ? Math.max(1, Math.floor(env.MAX_SEARCH_REQUESTS / claimRecords.length))
        : 1;

    // Generate search queries sequentially to avoid bursting LLM TPM limits
    const claimSearchResults: Array<{
      claim: (typeof claimRecords)[number];
      results: Awaited<ReturnType<typeof multiSearch>>;
    }> = [];
    for (let idx = 0; idx < claimRecords.length; idx++) {
      const claim = claimRecords[idx]!;
      const rawClaim = extractResult.claims[idx]!;
      const claimText = claim.normalizedText ?? claim.originalText;
      let queries: string[];
      try {
        queries = await generateSearchQueries(
          claimText,
          rawClaim.entities,
          rawClaim.dates_mentioned,
          env.QUERIES_PER_CLAIM,
        );
      } catch (err) {
        logger.warn({ err, claimId: claim.id }, 'Search query generation failed; falling back to claim text');
        queries = [claimText.slice(0, 120)];
      }
      const results = await multiSearch(queries, numResultsPerQuery);
      claimSearchResults.push({ claim, results: results.slice(0, env.MAX_SOURCES_PER_CLAIM * 2) });
    }

    await checkCancelled();

    // ── Stage 4: RETRIEVING_EVIDENCE ──────────────────────────────────────────
    await advanceStage(jobId, 'RETRIEVING_EVIDENCE');

    // Fetch all unique URLs across claims
    const allUrls = [...new Set(claimSearchResults.flatMap((c) => c.results.map((r) => r.url)))];
    const fetchedPages = await fetchPages(allUrls.slice(0, 30), 4);
    const pageByUrl = new Map(fetchedPages.map((p) => [p.url, p]));

    await checkCancelled();

    // ── Stage 5: ASSESSING ────────────────────────────────────────────────────
    await advanceStage(jobId, 'ASSESSING');
    const citationCandidates: CitationCandidate[] = [];

    for (const { claim, results } of claimSearchResults) {
      // Build evidence inputs for this claim
      const evidenceInputs = results
        .map((r) => {
          const page = pageByUrl.get(r.url);
          const excerpt = page?.excerpt ?? r.snippet ?? '';
          if (excerpt.length < 50) return null;

          const quality = scoreSource(r.publisherDomain, r.position);
          const recency = recencyScore(page?.publishedAt ?? null);
          const relevance = quality.finalScore * 0.6 + recency * 0.4;

          return {
            url: r.url,
            publisher_domain: r.publisherDomain,
            source_type: quality.type,
            published_at: page?.publishedAt ?? null,
            excerpt: excerpt.slice(0, env.EVIDENCE_CHARS),
            snippet: r.snippet,
            _relevance: relevance,
            _quality: quality,
            _recency: recency,
            _page: page,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => b._relevance - a._relevance)
        .slice(0, env.MAX_SOURCES_PER_CLAIM);

      const claimText = claim.normalizedText ?? claim.originalText;

      // Call AI assessment
      const assessment = await assessClaim(
        claim.id,
        claimText,
        evidenceInputs.map((e) => ({
          url: e.url,
          publisher_domain: e.publisher_domain,
          source_type: e.source_type,
          published_at: e.published_at,
          excerpt: e.excerpt,
        })),
        investigation.reportLanguage,
      );

      // Persist claim assessment
      const label = toAssessmentLabel(assessment.label);
      const evidenceStrength = toEvidenceStrength(assessment.computed_strength_label);

      const claimAssessment = await prisma.claimAssessment.create({
        data: {
          claimId: claim.id,
          version: 1,
          label,
          evidenceStrength,
          strengthComponents: {
            source_quality: assessment.strength_components.source_quality,
            corroboration: assessment.strength_components.corroboration,
            recency: assessment.strength_components.recency,
            directness: assessment.strength_components.directness,
          },
          summary: assessment.summary,
          reasoning: assessment.reasoning,
          limitations: assessment.limitations,
          modelReportedConfidence: assessment.model_reported_confidence,
          language: investigation.reportLanguage,
          jobId,
        },
      });

      await prisma.claim.update({
        where: { id: claim.id },
        data: { status: 'ASSESSED' },
      });

      // Index AI-assessed per-evidence relationship & directness by URL
      const perEvidence = new Map(
        (assessment.evidence_assessments ?? []).map((item) => [item.url, item]),
      );

      // Persist evidence records
      for (const ev of evidenceInputs) {
        try {
          const fetchStatus =
            ev._page && ev._page.excerpt.length >= 50 ? 'RETRIEVED' : 'SNIPPET_ONLY';
          const source = await evidenceRepo.upsertEvidenceSource(investigationId, {
            url: ev.url,
            publisherDomain: ev.publisher_domain,
            sourceType: ev._quality.type,
            contentExcerpt: ev.excerpt,
            fetchStatus,
            title: ev._page?.title ?? null,
            publishedAt: parsePublishedDate(ev.published_at),
            ...(ev._page?.fetchedAt ? { lastFetchedAt: ev._page.fetchedAt } : {}),
            ...(ev.snippet ? { snippet: ev.snippet } : {}),
          });

          const assessedEv = perEvidence.get(ev.url);
          const relationship = toEvidenceRelationship(assessedEv?.relationship);
          const directness = toDirectness(assessedEv?.directness);
          const relevanceNote =
            assessedEv?.relevance_note?.trim() ||
            `Retrieved from ${ev.publisher_domain} (quality ${ev._quality.finalScore.toFixed(2)}, recency ${ev._recency.toFixed(2)})`;

          await evidenceRepo.createClaimEvidence({
            claimId: claim.id,
            assessmentId: claimAssessment.id,
            evidenceSourceId: source.id,
            relationship,
            directness,
            relevanceScore: ev._relevance,
            excerpt: ev.excerpt,
            relevanceNote,
          });

          citationCandidates.push({ url: ev.url, excerpt: ev.excerpt, fetchStatus });
        } catch (err) {
          logger.warn({ err, url: ev.url }, 'Failed to persist evidence');
        }
      }

      logger.info(
        { claimId: claim.id, label, evidenceCount: evidenceInputs.length },
        'Claim assessed',
      );
    }

    await checkCancelled();

    // ── Stage 6: VALIDATING_CITATIONS ─────────────────────────────────────────
    await advanceStage(jobId, 'VALIDATING_CITATIONS');
    const citationResult = await validateCitations(citationCandidates, {
      checkReachability: false,
    });
    logger.info(
      {
        investigationId,
        citationsTotal: citationResult.total,
        citationsValid: citationResult.valid,
        warningCount: citationResult.warnings.length,
      },
      'Citations validated',
    );
    await prisma.investigationJob.update({
      where: { id: jobId },
      data: {
        stageLog: [
          {
            stage: 'VALIDATING_CITATIONS',
            at: new Date().toISOString(),
            ...citationResult,
          },
        ],
      },
    });

    await checkCancelled();

    // ── Stage 7: FINALIZING ───────────────────────────────────────────────────
    await advanceStage(jobId, 'FINALIZING');

    // Compute overall investigation verdict (most severe claim label)
    const labelPriority: Record<string, number> = {
      CONTRADICTED: 6,
      DISPUTED: 5,
      PARTIALLY_SUPPORTED: 4,
      INSUFFICIENT_EVIDENCE: 3,
      NOT_VERIFIABLE: 2,
      SUPPORTED: 1,
    };

    const assessments = await prisma.claimAssessment.findMany({
      where: { claim: { investigationId } },
      orderBy: { createdAt: 'asc' },
    });

    const dominantLabel = assessments.reduce(
      (worst, a) => {
        const p = labelPriority[a.label] ?? 0;
        return p > (labelPriority[worst] ?? 0) ? a.label : worst;
      },
      'INSUFFICIENT_EVIDENCE' as string,
    );

    await prisma.investigation.update({
      where: { id: investigationId },
      data: { currentVersion: 1 },
    });

    const completedAt = new Date();
    await repo.updateJobStatus(jobId, {
      status: 'SUCCEEDED',
      stage: 'DONE',
      completedAt,
      heartbeatAt: completedAt,
    });
    await repo.updateInvestigationStatus(investigationId, 'COMPLETED', completedAt);

    logger.info(
      {
        investigationId,
        jobId,
        verdict: dominantLabel,
        claimCount: claimRecords.length,
        durationMs: Date.now() - startedAt.getTime(),
      },
      'Investigation completed',
    );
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
    throw err;
  }
}

// ── Worker startup ─────────────────────────────────────────────────────────────

async function start() {
  logger.info('Worker starting...');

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
    logger.info({ jobId: job.id, investigationId: job.data.investigationId }, 'Job completed');
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Job failed');
  });

  worker.on('error', (err) => {
    logger.error({ err }, 'Worker error');
  });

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
