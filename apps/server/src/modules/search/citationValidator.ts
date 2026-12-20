/**
 * Stage 6 citation validator.
 * Verifies evidence URLs are safe, canonical, non-empty, and (optionally) reachable.
 */
import { assertSafeUrl } from './ssrf';

export interface CitationCandidate {
  url: string;
  excerpt: string;
  fetchStatus?: string;
}

export interface CitationValidationResult {
  total: number;
  valid: number;
  warnings: string[];
  invalidUrls: string[];
}

export async function validateCitations(
  candidates: CitationCandidate[],
  opts: { checkReachability?: boolean; timeoutMs?: number } = {},
): Promise<CitationValidationResult> {
  const warnings: string[] = [];
  const invalidUrls: string[] = [];
  const seen = new Set<string>();
  let valid = 0;

  for (const c of candidates) {
    try {
      const parsed = await assertSafeUrl(c.url, { resolveDns: false });
      const key = `${parsed.origin}${parsed.pathname}${parsed.search}`;
      if (seen.has(key)) {
        warnings.push(`Duplicate citation URL skipped: ${parsed.hostname}`);
        continue;
      }
      seen.add(key);

      if (!c.excerpt || c.excerpt.trim().length < 20) {
        warnings.push(`Very short excerpt for ${parsed.hostname}`);
      }
      if (c.fetchStatus === 'SNIPPET_ONLY') {
        warnings.push(`Snippet-only source: ${parsed.hostname}`);
      }

      if (opts.checkReachability) {
        const ok = await probeUrl(parsed.toString(), opts.timeoutMs ?? 4_000);
        if (!ok) {
          warnings.push(`Citation unreachable during validation: ${parsed.hostname}`);
        }
      }

      valid += 1;
    } catch (err) {
      invalidUrls.push(c.url);
      warnings.push(
        `Invalid citation URL (${c.url}): ${err instanceof Error ? err.message : 'blocked'}`,
      );
    }
  }

  return { total: candidates.length, valid, warnings, invalidUrls };
}

async function probeUrl(url: string, timeoutMs: number): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'User-Agent': 'Verity-Bot/1.0 (citation-check)' },
    });
    return res.status >= 200 && res.status < 400;
  } catch {
    return false;
  }
}
