# Verity AI — Evidence-Strength Methodology

> Version: 1.0 | Last updated: 2026-10-25

This page describes exactly how the evidence-strength indicator is computed. It is deterministic, code-only logic in Node — the AI model does not influence this value.

---

## 1. What the Indicator Means

The `EvidenceStrength` indicator (`LOW | MODERATE | HIGH`) answers: **"How much independent, relevant, consistent evidence was actually retrieved for this claim?"**

It is **not**:
- A probability that the claim is true or false.
- A verdict on the quality, credibility, or political stance of any source.
- Influenced by the AI model's stated confidence.

---

## 2. Inputs (computed from persisted DB records)

All inputs are derived from `ClaimEvidence` and `EvidenceSource` records linked to a given `Claim`, filtering to evidence with `fetchStatus IN (RETRIEVED, SNIPPET_ONLY)`.

| Input | Definition |
|---|---|
| `independentOrigins` | Count of distinct `originGroupId` values among relevant, retrieved sources |
| `directRelevanceShare` | Fraction of linked evidence with `directness = DIRECT` |
| `primaryShare` | Fraction of sources with `evidenceType = PRIMARY` |
| `agreement` | For non-CONTEXT evidence: `max(supports, contradicts) / (supports + contradicts)`; 1.0 if none |

---

## 3. Computation Rules

```
Step 1: Hard cap
  if independentOrigins < 2:
    return LOW

Step 2: Score
  score = 0.35 * min(independentOrigins / 4, 1.0)
        + 0.30 * directRelevanceShare
        + 0.15 * primaryShare
        + 0.20 * agreement

Step 3: Grade
  if score >= 0.70 AND independentOrigins >= 3:
    strength = HIGH
  else if score >= 0.45:
    strength = MODERATE
  else:
    strength = LOW

Step 4: DISPUTED cap
  if label == DISPUTED:
    strength = min(strength, MODERATE)
```

---

## 4. What is Stored

The `ClaimAssessment` record stores a `strengthComponents` JSON field with:

```json
{
  "independentOrigins": 3,
  "directRelevanceShare": 0.75,
  "primaryShare": 0.33,
  "agreement": 0.85,
  "score": 0.672,
  "strength": "MODERATE",
  "disputedCap": false,
  "modelReportedConfidence": 0.82,
  "modelConfidenceUsed": false
}
```

`modelReportedConfidence` is stored for debugging transparency but **never raises** the strength value.

---

## 5. Origin Grouping

Sources sharing a `originGroupId` are judged to derive from the same origin — e.g., multiple articles all reprinting the same wire agency story.

The assignment is best-effort (based on near-identical text or explicit attribution). The UI displays "appears to rely on the same origin as..." and does not claim it is definitive.

---

## 6. Limitations of this Indicator

- Only counts sources that were actually retrieved. A blocked or unavailable source is NOT counted.
- Snippet-only sources (where the full page was not retrieved) are counted but may over-represent agreement if the snippet was pre-selected by the search engine.
- Origin grouping is approximate. The system may fail to detect that two differently-worded articles ultimately come from the same press release.
- This indicator does not assess source credibility, editorial standards, or methodological quality.
- The indicator is a proxy for evidence quantity and consistency, not for ground truth.
