/**
 * Serper.dev search client for the Node.js server pipeline.
 * Falls back to mock results when SERPER_API_KEY is not set.
 */
import { env } from '../../config/env';
import { logger } from '../../common/logging/logger';

const SERPER_URL = 'https://google.serper.dev/search';

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  position: number;
  publisherDomain: string;
}

function extractDomain(url: string): string {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

async function searchOne(query: string, numResults = 10): Promise<SearchResult[]> {
  const apiKey = env.SERPER_API_KEY;

  if (!apiKey || env.SEARCH_PROVIDER === 'mock' || env.E2E_FAKE_PROVIDERS) {
    return mockResults(query);
  }

  try {
    const res = await fetch(SERPER_URL, {
      method: 'POST',
      headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query, num: numResults, gl: 'us', hl: 'en' }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      logger.warn({ status: res.status, query }, 'Serper search returned non-200');
      return [];
    }

    const data = (await res.json()) as { organic?: { link?: string; title?: string; snippet?: string }[] };
    return (data.organic ?? [])
      .filter((item) => !!item.link)
      .map((item, i) => ({
        title: item.title ?? '',
        url: item.link!,
        snippet: item.snippet ?? '',
        position: i + 1,
        publisherDomain: extractDomain(item.link!),
      }));
  } catch (err) {
    logger.error({ err, query }, 'Serper search failed');
    return [];
  }
}

/** Search multiple queries concurrently and deduplicate by URL. */
export async function multiSearch(
  queries: string[],
  numResults = 10,
): Promise<SearchResult[]> {
  const results = await Promise.all(queries.map((q) => searchOne(q, numResults)));
  const seenUrls = new Set<string>();
  const combined: SearchResult[] = [];
  for (const batch of results) {
    for (const r of batch) {
      if (!seenUrls.has(r.url)) {
        seenUrls.add(r.url);
        combined.push(r);
      }
    }
  }
  return combined;
}

function mockResults(query: string): SearchResult[] {
  return [
    {
      title: `Mock result: ${query.slice(0, 50)}`,
      url: 'https://en.wikipedia.org/wiki/Fact_checking',
      snippet: 'Mock search result. Configure SERPER_API_KEY for real search.',
      position: 1,
      publisherDomain: 'en.wikipedia.org',
    },
    {
      title: `Mock result 2: ${query.slice(0, 40)}`,
      url: 'https://www.reuters.com/fact-check/',
      snippet: 'Mock second result.',
      position: 2,
      publisherDomain: 'reuters.com',
    },
  ];
}
