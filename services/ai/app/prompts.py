"""
Prompt templates for Verity AI pipeline.
All prompts follow the methodology in docs/methodology.md.
"""
from __future__ import annotations

from .config import settings


# ── Claim extraction ──────────────────────────────────────────────────────────

CLAIM_EXTRACTION_SCHEMA = """
{
  "claims": [
    {
      "ordinal": 1,
      "original_text": "exact quote from article",
      "normalized_text": "normalized / simplified version",
      "category": "STATISTICAL|EVENT|QUOTE|SCIENTIFIC|POLITICAL|HEALTH|ECONOMIC|LEGAL|OTHER",
      "language": "en",
      "span_start": 0,
      "span_end": 100,
      "context_snippet": "surrounding sentence for context",
      "entities": ["entity1", "entity2"],
      "dates_mentioned": ["2024-01-15"]
    }
  ],
  "article_language": "en",
  "article_summary": "1-2 sentence summary of the article"
}
"""


def build_claim_extraction_prompt(
    article_text: str,
    report_language: str = "en",
    context_note: str | None = None,
) -> str:
    truncated = article_text[: settings.max_article_chars]
    context_section = f"\nContext provided by user: {context_note}\n" if context_note else ""

    return f"""You are a professional fact-checker. Extract the top {settings.max_claims} most important, \
verifiable factual claims from the article below. Focus on specific, checkable assertions — \
not opinions, predictions, or rhetorical statements.

Rules:
- Extract claims that can be verified against external sources
- Preserve exact wording in original_text (copy verbatim from article)
- Normalize in normalized_text (fix minor grammar, remove qualifiers like "allegedly")
- Assign the most specific category that fits
- Record character positions (span_start, span_end) in the original text
- Extract named entities (people, organizations, locations, statistics)
- Extract any dates or time references mentioned
- Detect language (usually "en" or "hi")
- Extract at most {settings.max_claims} claims, ordered by factual significance
- If the article has fewer verifiable claims, return fewer
{context_section}
Report language requested: {report_language}

ARTICLE:
\"\"\"
{truncated}
\"\"\"
"""


# ── Evidence assessment ───────────────────────────────────────────────────────

ASSESSMENT_SCHEMA = """
{
  "label": "SUPPORTED|CONTRADICTED|PARTIALLY_SUPPORTED|DISPUTED|INSUFFICIENT_EVIDENCE|NOT_VERIFIABLE",
  "evidence_strength": "LOW|MODERATE|HIGH",
  "strength_components": {
    "source_quality": 0.0,
    "corroboration": 0.0,
    "recency": 0.0,
    "directness": 0.0
  },
  "summary": "2-3 sentence plain language verdict (in requested language)",
  "reasoning": ["reason 1", "reason 2"],
  "limitations": ["limitation 1"],
  "evidence_assessments": [
    {
      "url": "exact URL from evidence list",
      "relationship": "SUPPORTS|CONTRADICTS|CONTEXT",
      "directness": "DIRECT|INDIRECT",
      "relevance_note": "brief explanation of how this source relates to the claim"
    }
  ],
  "model_reported_confidence": 0.75
}
"""

LABEL_DEFINITIONS = """
Labels:
- SUPPORTED: Multiple reliable sources directly confirm the claim
- CONTRADICTED: Multiple reliable sources directly refute the claim
- PARTIALLY_SUPPORTED: Evidence confirms part of the claim but not all
- DISPUTED: Sources disagree; credible evidence on both sides
- INSUFFICIENT_EVIDENCE: Not enough evidence found to assess
- NOT_VERIFIABLE: Claim is an opinion, prediction, or inherently unverifiable

Evidence strength components (each 0.0-1.0):
- source_quality: Credibility and authority of sources (peer-reviewed=1.0, social media=0.1)
- corroboration: Number of independent sources confirming the same finding
- recency: How current the evidence is relative to the claim's time context
- directness: How directly evidence addresses the specific claim (direct=1.0, tangential=0.1)

Overall evidence_strength:
- HIGH: weighted average ≥ 0.70
- MODERATE: weighted average ≥ 0.40
- LOW: weighted average < 0.40
"""


def build_assessment_prompt(
    claim_text: str,
    evidence_excerpts: list[dict],
    report_language: str = "en",
    methodology_version: str = "1.0",
) -> str:
    source_limit = min(settings.max_sources_per_claim, 4) if settings.groq_available else settings.max_sources_per_claim
    excerpt_limit = min(settings.evidence_chars, 450) if settings.groq_available else settings.evidence_chars
    evidence_block = ""
    for i, ev in enumerate(evidence_excerpts[:source_limit], 1):
        evidence_block += f"""
Evidence {i}:
  URL: {ev.get('url', 'unknown')}
  Publisher: {ev.get('publisher_domain', 'unknown')}
  Source type: {ev.get('source_type', 'OTHER')}
  Published: {ev.get('published_at', 'unknown')}
  Excerpt: {ev.get('excerpt', '')[:excerpt_limit]}
"""

    return f"""You are a rigorous fact-checker using methodology v{methodology_version}. \
Assess the following claim against the provided evidence.

{LABEL_DEFINITIONS}

CLAIM TO ASSESS:
"{claim_text}"

EVIDENCE SOURCES ({len(evidence_excerpts)} found):
{evidence_block}

Rules:
- Be conservative: prefer INSUFFICIENT_EVIDENCE over SUPPORTED when evidence is weak
- Never fabricate sources or quote sources not provided
- Acknowledge conflicting evidence in limitations
- Write summary in {report_language} language
- model_reported_confidence: your confidence in the label (0.0-1.0)
- If no evidence was provided, label must be INSUFFICIENT_EVIDENCE
"""


# ── Search query generation ────────────────────────────────────────────────────

SEARCH_QUERY_SCHEMA = """
{
  "queries": ["query 1", "query 2", "query 3"]
}
"""


def build_search_query_prompt(
    claim_text: str,
    entities: list[str],
    dates: list[str],
    num_queries: int = 3,
) -> str:
    entity_hint = f"Key entities: {', '.join(entities)}" if entities else ""
    date_hint = f"Dates mentioned: {', '.join(dates)}" if dates else ""

    return f"""Generate {num_queries} diverse search engine queries to find evidence for or against this claim.

CLAIM: "{claim_text}"
{entity_hint}
{date_hint}

Rules:
- Queries should be specific and targeted at fact-checking this claim
- Vary query angles: direct confirmation, refutation, source documents, statistics
- Use natural search engine syntax (no boolean operators)
- Keep queries under 10 words each
- Include relevant dates/years if applicable
"""
