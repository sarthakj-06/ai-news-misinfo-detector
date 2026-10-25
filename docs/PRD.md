# Verity AI — Product Requirements Document

> **Tagline:** "Understand the claim. Examine the evidence. Make an informed decision."
> **Version:** 1.0 (aligned with Build Brief v1)
> **Last updated:** 2026-10-25

---

## 1. Product Purpose

Verity AI is an AI-assisted news intelligence and claim-verification workbench. A user submits an article URL, pasted text, a single claim, or a batch of claims. The system:

1. Extracts checkable claims from the input.
2. Finds real external evidence via live web search.
3. Maps each piece of evidence as **supporting**, **contradicting**, or **contextual**.
4. Computes a deterministic, code-driven **evidence-strength indicator**.
5. Produces a versioned, citation-validated report the user can save, organize, export, and share.

**Core stance:** Verity AI examines evidence. It is **not** an infallible truth detector. An unfamiliar source, a political viewpoint, an emotional tone, or an AI score is never equated with misinformation.

---

## 2. Target Users

- Students and researchers who need to verify claims in academic or journalistic work.
- Journalists fact-checking before publishing.
- Educators teaching information literacy.
- General readers who want to understand complex or contested claims.

---

## 3. Input Types

| InputType | Description |
|---|---|
| URL | Public article URL; system fetches and extracts |
| TEXT | Pasted article or paragraph |
| CLAIM | Single natural-language claim |
| CLAIM_BATCH | Multiple claims, one per line |

---

## 4. Assessment Taxonomy (AssessmentLabel)

| Label | Meaning |
|---|---|
| SUPPORTED | Evidence consistently supports the claim |
| CONTRADICTED | Evidence clearly contradicts the claim |
| PARTIALLY_SUPPORTED | Evidence partially supports, or claim is misleading |
| DISPUTED | Credible evidence conflicts on both sides |
| INSUFFICIENT_EVIDENCE | Not enough relevant, retrieved evidence to assess |
| NOT_VERIFIABLE | Opinion, prediction, satire, or subjective statement |

RETRIEVAL_FAILED (a job stage error) is **never** presented as a label. A retrieval failure is never a finding about the claim.

---

## 5. Claim Processing Status (ClaimStatus)

PENDING to RETRIEVING to ASSESSING to ASSESSED
Failure paths: RETRIEVAL_FAILED, ANALYSIS_FAILED

---

## 6. Evidence-Strength Indicator (EvidenceStrength)

Values: LOW | MODERATE | HIGH

**Deterministic, code-computed in Node** (never by the AI model). Measures how much independent, relevant, consistent evidence was actually retrieved — not a probability that the claim is true.

See docs/methodology.md for the exact formula.

---

## 7. Features by Release

### MVP (Milestones 1-7)
- Full investigation pipeline (fetch, extract claims, search, retrieve evidence, assess, validate citations)
- Report detail page (the signature page)
- Auth (register, verify email, login, sessions)
- Safe fetcher with SSRF protection
- Evidence explorer
- Claim detail
- Basic dashboard

### Release 2 (Milestone 8-11)
- Research library (collections, bookmarks, tags)
- Private full-text search
- Refresh investigations with version diffs
- EN + HI full i18n
- Admin area
- PDF/Markdown export
- Share links
- Notification center

### Release 3 (Milestone 12)
- Source profiles (provenance-only facts)
- Analytics (with limitation copy)
- Scoped assistant (cites record IDs, refuses out-of-scope)

---

## 8. Non-Goals

- We do not claim to certify truth or falsity.
- We do not track visitors of shared links beyond access count.
- We do not store full prompts containing private article content by default.
- We do not claim any compliance certification.
- No browser extension before M14 is complete and deployed.

---

## 9. Privacy Summary

| External Service | What is sent |
|---|---|
| Gemini API | Extracted claims, article/evidence excerpts (trimmed), generated queries |
| Serper.dev | Generated search queries |

No compliance certification is claimed. Full privacy statement: /privacy page and docs/privacy.md.

---

## 10. Quality Bar

- Polished, working SaaS suitable for software-engineering placement interview demonstration.
- Depth and reliability over breadth.
- Not a CRUD demo, not a chatbot, not a thin Gemini wrapper.

---

## 11. Limits (all env-configurable)

| Parameter | Default |
|---|---|
| MAX_ARTICLE_CHARS | 30,000 |
| MAX_CLAIMS | 8 |
| QUERIES_PER_CLAIM | 3 |
| MAX_SEARCH_REQUESTS | 20 |
| MAX_SOURCES_PER_CLAIM | 6 |
| MAX_SOURCE_BYTES | 2 MB |
| CONCURRENT_INVESTIGATIONS_PER_USER | 2 |
| DAILY_INVESTIGATIONS | 10 |
| MONTHLY_INVESTIGATIONS | 100 |
| DAILY_AI_TOKENS | 500,000 |

Over-limit returns 429 with { code: "QUOTA_EXCEEDED", resetAt }.
