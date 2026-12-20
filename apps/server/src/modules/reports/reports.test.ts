import { describe, it, expect } from 'vitest';
import { isPrivateIp, isBlockedHostname, assertSafeUrl } from '../search/ssrf';
import { validateCitations } from '../search/citationValidator';
import { renderMarkdownReport, type InvestigationReport } from '../reports/report.service';

describe('SSRF protection', () => {
  it('detects private/loopback/metadata IPs', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('10.0.0.5')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('172.16.0.1')).toBe(true);
    expect(isPrivateIp('169.254.169.254')).toBe(true);
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('93.184.216.34')).toBe(false);
  });

  it('blocks internal hostnames and unsafe URL schemes', async () => {
    expect(isBlockedHostname('localhost')).toBe(true);
    expect(isBlockedHostname('metadata.google.internal')).toBe(true);
    expect(isBlockedHostname('service.internal')).toBe(true);
    expect(isBlockedHostname('reuters.com')).toBe(false);

    await expect(assertSafeUrl('http://127.0.0.1:8080/admin', { resolveDns: false })).rejects.toThrow();
    await expect(assertSafeUrl('file:///etc/passwd', { resolveDns: false })).rejects.toThrow();
    await expect(assertSafeUrl('https://user:pass@example.com', { resolveDns: false })).rejects.toThrow();
    await expect(assertSafeUrl('https://reuters.com/fact-check', { resolveDns: false })).resolves.toBeInstanceOf(URL);
  });
});

describe('citationValidator', () => {
  it('counts valid citations, flags duplicates and unsafe URLs', async () => {
    const res = await validateCitations([
      { url: 'https://reuters.com/a', excerpt: 'Sufficiently long evidence excerpt from Reuters.' },
      { url: 'https://reuters.com/a', excerpt: 'Duplicate URL entry.' },
      { url: 'http://127.0.0.1/secret', excerpt: 'Blocked internal link.' },
    ]);
    expect(res.total).toBe(3);
    expect(res.valid).toBe(1);
    expect(res.invalidUrls).toEqual(['http://127.0.0.1/secret']);
    expect(res.warnings.length).toBeGreaterThanOrEqual(2);
  });
});

describe('renderMarkdownReport', () => {
  it('renders structured report markdown with disclaimer and citations', () => {
    const report: InvestigationReport = {
      id: 'inv_123',
      title: 'Sample Check',
      inputType: 'CLAIM',
      inputUrl: null,
      reportLanguage: 'en',
      status: 'COMPLETED',
      currentVersion: 1,
      createdAt: '2026-12-20T00:00:00.000Z',
      completedAt: '2026-12-20T00:01:00.000Z',
      methodologyVersion: '1.0',
      disclaimer: 'Verity AI examines retrieved evidence.',
      summary: { claimCount: 1, evidenceCount: 1, labelBreakdown: { SUPPORTED: 1 } },
      claims: [
        {
          id: 'c1',
          ordinal: 1,
          originalText: 'Water boils at 100C at sea level.',
          normalizedText: 'Water boils at 100C at sea level.',
          category: 'SCIENTIFIC',
          status: 'ASSESSED',
          assessment: {
            version: 1,
            label: 'SUPPORTED',
            evidenceStrength: 'HIGH',
            strengthComponents: { source_quality: 0.9, corroboration: 0.9, recency: 0.8, directness: 0.95 },
            summary: 'Confirmed by physics references.',
            reasoning: ['Standard atmospheric pressure definition.'],
            limitations: [],
            modelReportedConfidence: 0.95,
            methodologyVersion: '1.0',
          },
          evidence: [
            {
              url: 'https://britannica.com/science/boiling',
              title: 'Boiling Point',
              publisherDomain: 'britannica.com',
              sourceType: 'REFERENCE',
              fetchStatus: 'RETRIEVED',
              relationship: 'SUPPORTS',
              directness: 'DIRECT',
              relevanceScore: 0.9,
              excerpt: 'At sea level, water boils at 100°C.',
              relevanceNote: 'Direct confirmation.',
              publishedAt: null,
            },
          ],
        },
      ],
    };

    const md = renderMarkdownReport(report);
    expect(md).toContain('# Sample Check');
    expect(md).toContain('## Claim 1: SUPPORTED');
    expect(md).toContain('https://britannica.com/science/boiling');
    expect(md).toContain('Verity AI examines retrieved evidence.');
  });
});
