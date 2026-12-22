/**
 * Client for the Verity AI FastAPI service.
 * Called from the worker pipeline.
 */
import { env } from '../../config/env';
import { logger } from '../../common/logging/logger';
import { AppError } from '../../middleware/errorHandler';

const BASE_URL = env.AI_SERVICE_URL;
const TOKEN = env.AI_SERVICE_TOKEN;

async function aiPost<T>(path: string, body: unknown, timeoutMs = 120_000): Promise<T> {
  const url = `${BASE_URL}${path}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AppError(502, 'AI_SERVICE_ERROR', `AI service returned ${res.status}: ${errText}`);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.error({ err, url }, 'AI service call failed');
    throw new AppError(502, 'AI_SERVICE_ERROR', `AI service unreachable: ${String(err)}`);
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ExtractedClaim {
  ordinal: number;
  original_text: string;
  normalized_text: string | null;
  category: string;
  language: string;
  span_start: number | null;
  span_end: number | null;
  context_snippet: string | null;
  entities: string[];
  dates_mentioned: string[];
}

export interface ExtractClaimsResult {
  claims: ExtractedClaim[];
  article_language: string;
  article_summary: string;
  mock_mode: boolean;
}

export interface EvidenceInput {
  url: string;
  publisher_domain: string;
  source_type: string;
  published_at: string | null;
  excerpt: string;
}

export interface StrengthComponents {
  source_quality: number;
  corroboration: number;
  recency: number;
  directness: number;
}

export interface EvidenceAssessmentItem {
  url: string;
  relationship: 'SUPPORTS' | 'CONTRADICTS' | 'CONTEXT';
  directness: 'DIRECT' | 'INDIRECT';
  relevance_note?: string;
}

export interface AssessClaimResult {
  claim_id: string;
  label: string;
  evidence_strength: string;
  strength_components: StrengthComponents;
  computed_strength_label: string;
  summary: string;
  reasoning: string[];
  limitations: string[];
  evidence_assessments?: EvidenceAssessmentItem[];
  model_reported_confidence: number | null;
  mock_mode: boolean;
}

export interface SearchQueriesResult {
  queries: string[];
  mock_mode: boolean;
}

// ── API calls ─────────────────────────────────────────────────────────────────

export async function extractClaims(
  articleText: string,
  reportLanguage = 'en',
  investigationId?: string,
  contextNote?: string,
): Promise<ExtractClaimsResult> {
  return aiPost<ExtractClaimsResult>('/api/v1/ai/extract-claims', {
    article_text: articleText,
    report_language: reportLanguage,
    investigation_id: investigationId,
    context_note: contextNote,
  });
}

export async function assessClaim(
  claimId: string,
  claimText: string,
  evidence: EvidenceInput[],
  reportLanguage = 'en',
): Promise<AssessClaimResult> {
  return aiPost<AssessClaimResult>('/api/v1/ai/assess-claim', {
    claim_id: claimId,
    claim_text: claimText,
    evidence,
    report_language: reportLanguage,
  });
}

export async function generateSearchQueries(
  claimText: string,
  entities: string[],
  dates: string[],
  numQueries = 3,
): Promise<string[]> {
  const result = await aiPost<SearchQueriesResult>('/api/v1/ai/search-queries', {
    claim_text: claimText,
    entities,
    dates_mentioned: dates,
    num_queries: numQueries,
  });
  return result.queries;
}

export interface AskAssistantResult {
  answer: string;
  citations: string[];
  mock_mode: boolean;
}

export async function askAssistant(
  question: string,
  context: string,
  language = 'en',
): Promise<AskAssistantResult> {
  try {
    return await aiPost<AskAssistantResult>('/api/v1/ai/ask', {
      question,
      context,
      language,
    }, 30_000);
  } catch {
    return {
      answer:
        language === 'hi'
          ? 'सहायक सेवा अभी उपलब्ध नहीं है। कृपया प्राप्त साक्ष्यों की सीधे समीक्षा करें।'
          : 'The AI assistant endpoint is unavailable right now. Please review the retrieved evidence excerpts directly.',
      citations: [],
      mock_mode: true,
    };
  }
}

export interface ChatAssistantResult {
  reply: string;
  intent: 'HELP' | 'FIND_REPORT' | 'FACT_CHECK';
  claim_to_check: string | null;
  mock_mode: boolean;
}

export async function chatAssistant(payload: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  user_reports_summary: string;
  language: 'en' | 'hi';
}): Promise<ChatAssistantResult> {
  return aiPost<ChatAssistantResult>('/api/v1/ai/chat', payload, 45_000);
}

export interface ExtractMediaResult {
  text: string;
  method: string;
  mock_mode: boolean;
}

export async function extractMediaText(payload: {
  mime_type: string;
  base64_data: string;
  language_hint: 'en' | 'hi';
}): Promise<ExtractMediaResult> {
  return aiPost<ExtractMediaResult>('/api/v1/ai/extract-media', payload, 90_000);
}
