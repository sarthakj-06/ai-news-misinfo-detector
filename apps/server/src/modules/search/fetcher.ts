/**
 * Evidence fetcher: retrieves and extracts readable content from URLs.
 * Uses @mozilla/readability + JSDOM to parse article text.
 */
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import { env } from '../../config/env';
import { logger } from '../../common/logging/logger';
import { assertSafeUrl } from './ssrf';

export interface FetchedPage {
  url: string;
  title: string;
  excerpt: string;      // First N chars of clean article text
  publishedAt: string | null;
  byline: string | null;
  siteName: string | null;
  domain: string;
  fetchedAt: Date;
  httpStatus: number;
  isPaywalled: boolean;
}

const FETCH_TIMEOUT_MS = 12_000;
const MIN_CONTENT_LENGTH = 200;
const MAX_REDIRECTS = 3;

async function safeFetchWithRedirects(url: string): Promise<Response> {
  let currentUrl = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeUrl(currentUrl);
    const response = await fetch(currentUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': 'Verity-Bot/1.0 (fact-checking; +https://verity-ai.local)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('Too many redirects or missing Location header');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return response;
  }
  throw new Error('Exceeded max redirects');
}

/** Heuristic paywalled-content detection */
function detectPaywall(html: string, textLength: number): boolean {
  if (textLength < MIN_CONTENT_LENGTH) return false;
  const signals = [
    /subscribe\s+to\s+(read|access|continue)/i,
    /this\s+content\s+is\s+(only\s+)?available\s+to\s+(subscribers|members)/i,
    /paywall/i,
  ];
  return signals.some((re) => re.test(html.slice(0, 5000)));
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function extractPublishedDate(doc: Document): string | null {
  const selectors = [
    'meta[property="article:published_time"]',
    'meta[name="publish-date"]',
    'meta[name="date"]',
    'time[datetime]',
    'meta[property="og:updated_time"]',
  ];
  for (const sel of selectors) {
    const el = doc.querySelector(sel);
    if (!el) continue;
    const val = el.getAttribute('content') ?? el.getAttribute('datetime');
    if (val) return val.slice(0, 10); // YYYY-MM-DD
  }
  return null;
}

export async function fetchPage(url: string): Promise<FetchedPage | null> {
  const domain = extractDomain(url);

  // Skip non-HTTP URLs
  if (!url.startsWith('http')) return null;

  // Skip large media files
  const skipExts = /\.(pdf|docx|xlsx|zip|mp4|mp3|jpg|png|gif|svg)(\?|$)/i;
  if (skipExts.test(url)) return null;

  try {
    const response = await safeFetchWithRedirects(url);

    const httpStatus = response.status;

    if (!response.ok) {
      logger.debug({ url, httpStatus }, 'fetchPage: non-200 response');
      return {
        url,
        title: '',
        excerpt: '',
        publishedAt: null,
        byline: null,
        siteName: null,
        domain,
        fetchedAt: new Date(),
        httpStatus,
        isPaywalled: false,
      };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('html')) return null;

    const html = await response.text();

    // Parse with JSDOM
    const dom = new JSDOM(html, { url });
    const publishedAt = extractPublishedDate(dom.window.document);

    // Extract readable content
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    const fullText = article?.textContent ?? '';
    const excerpt = fullText.slice(0, env.EVIDENCE_CHARS).trim();
    const isPaywalled = detectPaywall(html, fullText.length);

    return {
      url,
      title: article?.title ?? dom.window.document.title ?? '',
      excerpt,
      publishedAt,
      byline: article?.byline ?? null,
      siteName: article?.siteName ?? null,
      domain,
      fetchedAt: new Date(),
      httpStatus,
      isPaywalled,
    };
  } catch (err) {
    // Timeout, network error, etc. — log and return null
    if (err instanceof Error && err.name === 'TimeoutError') {
      logger.debug({ url }, 'fetchPage: timeout');
    } else {
      logger.debug({ url, err }, 'fetchPage: fetch error');
    }
    return null;
  }
}

/** Fetch multiple pages concurrently with concurrency limit. */
export async function fetchPages(urls: string[], concurrency = 4): Promise<FetchedPage[]> {
  const results: FetchedPage[] = [];
  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const settled = await Promise.allSettled(batch.map(fetchPage));
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) {
        results.push(r.value);
      }
    }
  }
  return results;
}
