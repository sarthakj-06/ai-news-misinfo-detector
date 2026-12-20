import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { scoreSource, recencyScore } from './sourceQuality';
import { fetchPage } from './fetcher';
import { multiSearch } from './serper';

describe('sourceQuality', () => {
  describe('scoreSource', () => {
    it('returns canonical Prisma SourceType for known domains', () => {
      expect(scoreSource('nature.com').type).toBe('ACADEMIC');
      expect(scoreSource('who.int').type).toBe('GOVERNMENT');
      expect(scoreSource('reuters.com').type).toBe('NEWS');
      expect(scoreSource('factcheck.org').type).toBe('FACT_CHECK');
      expect(scoreSource('en.wikipedia.org').type).toBe('REFERENCE');
      expect(scoreSource('twitter.com').type).toBe('SOCIAL');
    });

    it('applies TLD heuristics for unknown domains', () => {
      expect(scoreSource('example.gov')).toMatchObject({ type: 'GOVERNMENT', baseScore: 0.85 });
      expect(scoreSource('mit.edu')).toMatchObject({ type: 'ACADEMIC', baseScore: 0.80 });
      expect(scoreSource('some-ngo.org')).toMatchObject({ type: 'ORGANIZATION', baseScore: 0.60 });
      expect(scoreSource('unknown-blog.example')).toMatchObject({ type: 'OTHER', baseScore: 0.35 });
    });

    it('applies diminishing position bonus and caps score at 1.0', () => {
      const top = scoreSource('pubmed.ncbi.nlm.nih.gov', 1);
      const lower = scoreSource('reuters.com', 10);
      const first = scoreSource('reuters.com', 1);

      expect(top.finalScore).toBe(1.0);
      expect(first.finalScore).toBeGreaterThan(lower.finalScore);
    });
  });

  describe('recencyScore', () => {
    it('returns neutral score for missing or invalid dates', () => {
      expect(recencyScore(null)).toBe(0.4);
      expect(recencyScore('not-a-date')).toBe(0.4);
    });

    it('scores freshness relative to reference date', () => {
      expect(recencyScore('2026-12-15', '2026-12-20')).toBe(1.0);
      expect(recencyScore('2026-10-15', '2026-12-20')).toBe(0.85);
      expect(recencyScore('2026-06-01', '2026-12-20')).toBe(0.70);
      expect(recencyScore('2024-06-01', '2026-12-20')).toBe(0.50);
      expect(recencyScore('2022-06-01', '2026-12-20')).toBe(0.35);
      expect(recencyScore('2018-06-01', '2026-12-20')).toBe(0.20);
      expect(recencyScore('2027-01-01', '2026-12-20')).toBe(0.5);
    });
  });
});

describe('fetcher', () => {
  it('returns null for non-http URLs and skipped media extensions', async () => {
    expect(await fetchPage('ftp://example.com/file')).toBeNull();
    expect(await fetchPage('file:///etc/passwd')).toBeNull();
    expect(await fetchPage('https://example.com/report.pdf')).toBeNull();
    expect(await fetchPage('https://example.com/photo.png?size=large')).toBeNull();
  });
});

describe('serper (mock fallback)', () => {
  const originalKey = process.env['SERPER_API_KEY'];

  beforeEach(() => {
    delete process.env['SERPER_API_KEY'];
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env['SERPER_API_KEY'] = originalKey;
    vi.restoreAllMocks();
  });

  it('returns deduplicated mock results when SERPER_API_KEY is unset', async () => {
    const results = await multiSearch(['claim A', 'claim B']);
    const urls = results.map((r) => r.url);
    expect(results.length).toBeGreaterThan(0);
    expect(new Set(urls).size).toBe(urls.length);
    expect(results[0]?.publisherDomain).toBeTruthy();
  });
});
