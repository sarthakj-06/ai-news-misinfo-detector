/**
 * Verity AI Worker — Full Pipeline
 * Stage machine: QUEUED → FETCHING → EXTRACTING_CLAIMS → SEARCHING →
 *                RETRIEVING_EVIDENCE → ASSESSING → VALIDATING_CITATIONS →
 *                FINALIZING → DONE
 */
import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import type { JobStage } from '@prisma/client';
import { INVESTIGATION_QUEUE } from './modules/investigation/investigation.queue';
import * as repo from './modules/investigation/investigation.repository';
import * as evidenceRepo from './modules/search/evidence.repository';
import { multiSearch } from './modules/search/serper';
import { fetchPages } from './modules/search/fetcher';
import { scoreSource, recencyScore } from './modules/search/sourceQuality';
import { extractClaims, assessClaim, generateSearchQueries } from './modules/ai/aiClient';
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
    // ── Stage 1: FETCHING ─────────────────────────────────────────────────────
    // If inputType=URL, fetch the article. Otherwise rawInput is already the text.
    let articleText = investigation.rawInput;

    if (investigation.inputType === 'URL' && investigation.inputUrl) {
      await advanceStage(jobId, 'FETCHING');
      const pages = await fetchPages([investigation.inputUrl], 1);
      if (pages.length > 0 && pages[0] && pages[0].excerpt.length > 100) {
        articleText = pages[0].excerpt;
        await prisma.investigation.update({
          where: { id: investigationId },
          data: { title: pages[0].title?.slice(0, 500) || null },
        });
      }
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

    // Update investigation title and language from extraction
    if (!investigation.title) {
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
            ...(c.category
              ? { category: c.category as Parameters<typeof prisma.claim.create>[0]['data']['category'] }
              : {}),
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

    // Generate search queries for each claim and search
    const claimSearchResults = await Promise.all(
      claimRecords.map(async (claim, idx) => {
        const rawClaim = extractResult.claims[idx]!;
        const queries = await generateSearchQueries(
          claim.normalizedText,
          rawClaim.entities,
          rawClaim.dates_mentioned,
          env.QUERIES_PER_CLAIM,
        );
        const results = await multiSearch(queries, env.MAX_SEARCH_REQUESTS / claimRecords.length);
        return { claim, results: results.slice(0, env.MAX_SOURCES_PER_CLAIM * 2) };
      }),
    );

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
            _relevance: relevance,
            _quality: quality,
            _recency: recency,
            _page: page,
          };
        })
        .filter(Boolean)
        .sort((a, b) => (b!._relevance - a!._relevance))
        .slice(0, env.MAX_SOURCES_PER_CLAIM);

      // Call AI assessment
      const assessment = await assessClaim(
        claim.id,
        claim.normalizedText,
        evidenceInputs.map((e) => ({
          url: e!.url,
          publisher_domain: e!.publisher_domain,
          source_type: e!.source_type,
          published_at: e!.published_at,
          excerpt: e!.excerpt,
        })),
        investigation.reportLanguage,
      );

      // Persist claim assessment
      const claimAssessment = await prisma.claimAssessment.create({
        data: {
          claimId: claim.id,
          version: 1,
          label: assessment.label as Parameters<typeof prisma.claimAssessment.create>[0]['data']['label'],
          evidenceStrength: assessment.computed_strength_label as Parameters<typeof prisma.claimAssessment.create>[0]['data']['evidenceStrength'],
          sourceQualityScore: assessment.strength_components.source_quality,
          corroborationScore: assessment.strength_components.corroboration,
          recencyScore: assessment.strength_components.recency,
          directnessScore: assessment.strength_components.directness,
          summary: assessment.summary,
          reasoning: assessment.reasoning,
          limitations: assessment.limitations,
          modelConfidence: assessment.model_reported_confidence,
        },
      });

      // Persist evidence records
      for (const ev of evidenceInputs) {
        if (!ev) continue;
        try {
          const source = await evidenceRepo.upsertEvidenceSource({
            url: ev.url,
            publisherDomain: ev.publisher_domain,
            sourceType: ev.source_type,
            qualityScore: ev._quality.finalScore,
            title: ev._page?.title,
            lastFetchedAt: ev._page?.fetchedAt,
          });

          await evidenceRepo.createEvidence({
            claimAssessmentId: claimAssessment.id,
            evidenceSourceId: source.id,
            excerpt: ev.excerpt,
            relevanceScore: ev._relevance,
            supportDirection: 'NEUTRAL', // AI service determines this in ASSESSING
            publishedAt: ev.published_at,
          });
        } catch (err) {
          logger.warn({ err, url: ev.url }, 'Failed to persist evidence');
        }
      }

      logger.info(
        { claimId: claim.id, label: assessment.label, evidenceCount: evidenceInputs.length },
        'Claim assessed',
      );
    }

    await checkCancelled();

    // ── Stage 6: VALIDATING_CITATIONS ─────────────────────────────────────────
    await advanceStage(jobId, 'VALIDATING_CITATIONS');
    // Citation validation: ensure top evidence URLs are still reachable (best-effort)
    // Full validation implemented in M7; stub here marks stage complete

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
      data: { overallVerdict: dominantLabel },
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
