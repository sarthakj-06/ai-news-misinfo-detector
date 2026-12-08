/**
 * Source quality scoring per methodology.md:
 * Source type × tier × position bonus → quality score [0, 1]
 *
 * Source types: ACADEMIC | NEWS_MAINSTREAM | NEWS_LOCAL |
 *               GOV_OFFICIAL | NGO | THINK_TANK | WIKI | SOCIAL | OTHER
 *
 * Tier 1 (0.85-1.0): Peer-reviewed, primary gov sources, major wire services
 * Tier 2 (0.60-0.84): Mainstream news, established NGOs
 * Tier 3 (0.30-0.59): Local news, blogs with editorial standards
 * Tier 4 (0.00-0.29): Social media, UGC, unknown
 */

export type SourceType =
  | 'ACADEMIC'
  | 'NEWS_MAINSTREAM'
  | 'NEWS_LOCAL'
  | 'GOV_OFFICIAL'
  | 'NGO'
  | 'THINK_TANK'
  | 'WIKI'
  | 'SOCIAL'
  | 'BLOG'
  | 'OTHER';

interface DomainEntry {
  type: SourceType;
  score: number; // base quality [0,1]
}

// High-credibility domain registry (partial — runtime heuristics handle the rest)
const DOMAIN_REGISTRY: Record<string, DomainEntry> = {
  // Academic / preprint
  'pubmed.ncbi.nlm.nih.gov': { type: 'ACADEMIC', score: 0.98 },
  'scholar.google.com': { type: 'ACADEMIC', score: 0.95 },
  'arxiv.org': { type: 'ACADEMIC', score: 0.90 },
  'nature.com': { type: 'ACADEMIC', score: 0.97 },
  'thelancet.com': { type: 'ACADEMIC', score: 0.97 },
  'nejm.org': { type: 'ACADEMIC', score: 0.98 },
  'bmj.com': { type: 'ACADEMIC', score: 0.97 },
  'science.org': { type: 'ACADEMIC', score: 0.97 },
  'cell.com': { type: 'ACADEMIC', score: 0.96 },
  'jamanetwork.com': { type: 'ACADEMIC', score: 0.97 },
  'jstor.org': { type: 'ACADEMIC', score: 0.93 },
  'ssrn.com': { type: 'ACADEMIC', score: 0.82 },
  'researchgate.net': { type: 'ACADEMIC', score: 0.78 },

  // Government / official
  'who.int': { type: 'GOV_OFFICIAL', score: 0.95 },
  'cdc.gov': { type: 'GOV_OFFICIAL', score: 0.95 },
  'nih.gov': { type: 'GOV_OFFICIAL', score: 0.96 },
  'fda.gov': { type: 'GOV_OFFICIAL', score: 0.95 },
  'gov.uk': { type: 'GOV_OFFICIAL', score: 0.93 },
  'europa.eu': { type: 'GOV_OFFICIAL', score: 0.92 },
  'ecdc.europa.eu': { type: 'GOV_OFFICIAL', score: 0.94 },
  'mohfw.gov.in': { type: 'GOV_OFFICIAL', score: 0.88 },
  'icmr.gov.in': { type: 'GOV_OFFICIAL', score: 0.88 },
  'pib.gov.in': { type: 'GOV_OFFICIAL', score: 0.85 },
  'data.gov': { type: 'GOV_OFFICIAL', score: 0.90 },

  // Wire / mainstream news
  'reuters.com': { type: 'NEWS_MAINSTREAM', score: 0.92 },
  'apnews.com': { type: 'NEWS_MAINSTREAM', score: 0.92 },
  'bbc.com': { type: 'NEWS_MAINSTREAM', score: 0.88 },
  'bbc.co.uk': { type: 'NEWS_MAINSTREAM', score: 0.88 },
  'theguardian.com': { type: 'NEWS_MAINSTREAM', score: 0.85 },
  'nytimes.com': { type: 'NEWS_MAINSTREAM', score: 0.85 },
  'washingtonpost.com': { type: 'NEWS_MAINSTREAM', score: 0.84 },
  'wsj.com': { type: 'NEWS_MAINSTREAM', score: 0.85 },
  'economist.com': { type: 'NEWS_MAINSTREAM', score: 0.87 },
  'ft.com': { type: 'NEWS_MAINSTREAM', score: 0.86 },
  'bloomberg.com': { type: 'NEWS_MAINSTREAM', score: 0.86 },
  'thehindu.com': { type: 'NEWS_MAINSTREAM', score: 0.82 },
  'hindustantimes.com': { type: 'NEWS_MAINSTREAM', score: 0.78 },
  'indianexpress.com': { type: 'NEWS_MAINSTREAM', score: 0.80 },
  'ndtv.com': { type: 'NEWS_MAINSTREAM', score: 0.78 },
  'scroll.in': { type: 'NEWS_MAINSTREAM', score: 0.79 },
  'thewire.in': { type: 'NEWS_MAINSTREAM', score: 0.76 },
  'aljazeera.com': { type: 'NEWS_MAINSTREAM', score: 0.80 },

  // Fact-checkers
  'factcheck.org': { type: 'NGO', score: 0.94 },
  'politifact.com': { type: 'NGO', score: 0.91 },
  'snopes.com': { type: 'NGO', score: 0.88 },
  'fullfact.org': { type: 'NGO', score: 0.90 },
  'altnews.in': { type: 'NGO', score: 0.88 },
  'boomlive.in': { type: 'NGO', score: 0.87 },
  'vishvasnews.com': { type: 'NGO', score: 0.83 },

  // Reference
  'en.wikipedia.org': { type: 'WIKI', score: 0.70 },
  'hi.wikipedia.org': { type: 'WIKI', score: 0.68 },
  'britannica.com': { type: 'OTHER', score: 0.82 },

  // Social (low)
  'twitter.com': { type: 'SOCIAL', score: 0.20 },
  'x.com': { type: 'SOCIAL', score: 0.20 },
  'facebook.com': { type: 'SOCIAL', score: 0.15 },
  'instagram.com': { type: 'SOCIAL', score: 0.12 },
  'reddit.com': { type: 'SOCIAL', score: 0.25 },
  'youtube.com': { type: 'SOCIAL', score: 0.22 },
  'tiktok.com': { type: 'SOCIAL', score: 0.10 },
  'whatsapp.com': { type: 'SOCIAL', score: 0.05 },
  'telegram.org': { type: 'SOCIAL', score: 0.08 },
};

/** TLD-based heuristics for .gov, .edu, .ac domains */
function heuristicScore(domain: string): DomainEntry {
  if (domain.endsWith('.gov') || domain.endsWith('.gov.in') || domain.endsWith('.gc.ca')) {
    return { type: 'GOV_OFFICIAL', score: 0.85 };
  }
  if (domain.endsWith('.edu') || domain.endsWith('.ac.uk') || domain.endsWith('.ac.in')) {
    return { type: 'ACADEMIC', score: 0.80 };
  }
  if (domain.endsWith('.org')) {
    return { type: 'NGO', score: 0.60 };
  }
  return { type: 'OTHER', score: 0.35 };
}

export interface SourceQuality {
  type: SourceType;
  baseScore: number;   // From registry or heuristic [0,1]
  finalScore: number;  // Adjusted for position [0,1]
}

/**
 * Score a source given its domain and search result position.
 * Position bonus: top result gets +0.05, diminishing to 0.
 */
export function scoreSource(domain: string, position = 1): SourceQuality {
  const entry = DOMAIN_REGISTRY[domain] ?? heuristicScore(domain);
  const positionBonus = Math.max(0, 0.05 - (position - 1) * 0.005);
  const finalScore = Math.min(1.0, entry.score + positionBonus);
  return {
    type: entry.type,
    baseScore: entry.score,
    finalScore,
  };
}

/** Compute recency score from publishedAt date string. */
export function recencyScore(publishedAt: string | null, claimDateHint?: string): number {
  if (!publishedAt) return 0.4; // Unknown — neutral

  const pubDate = new Date(publishedAt);
  if (isNaN(pubDate.getTime())) return 0.4;

  const referenceDate = claimDateHint ? new Date(claimDateHint) : new Date();
  const ageMs = referenceDate.getTime() - pubDate.getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);

  if (ageDays < 0) return 0.5;           // Future date — suspicious
  if (ageDays <= 30) return 1.0;         // < 1 month: very fresh
  if (ageDays <= 90) return 0.85;        // < 3 months: fresh
  if (ageDays <= 365) return 0.70;       // < 1 year: reasonably current
  if (ageDays <= 365 * 3) return 0.50;   // 1-3 years: dated
  if (ageDays <= 365 * 5) return 0.35;   // 3-5 years: stale
  return 0.20;                           // > 5 years: very stale
}
