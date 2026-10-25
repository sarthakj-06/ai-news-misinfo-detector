# Verity AI — Progress Tracker

> Last updated: 2026-10-25

---

## Milestone Status

| # | Name | Status | Completed |
|---|---|---|---|
| M0 | Docs scaffold | IN PROGRESS | - |
| M1 | Foundation (monorepo, infra, CI) | NOT STARTED | - |
| M2 | Database (full schema, migrations, seed) | NOT STARTED | - |
| M3 | Auth + accounts | NOT STARTED | - |
| M4 | Safe fetcher + investigations API + job system | NOT STARTED | - |
| M5 | AI service + claim extraction | NOT STARTED | - |
| M6 | Search + evidence retrieval | NOT STARTED | - |
| M7 | Assessment + citation validation + report | NOT STARTED | - |
| M8 | Dashboard + research UX | NOT STARTED | - |
| M9 | Multilingual (EN + HI) | NOT STARTED | - |
| M10 | Reports and sharing | NOT STARTED | - |
| M11 | Admin and operations | NOT STARTED | - |
| M12 | Analytics, source explorer, assistant | NOT STARTED | - |
| M13 | Hardening | NOT STARTED | - |
| M14 | Deployment | BLOCKED (human gate) | - |
| M15 | Browser extension (optional) | NOT STARTED | - |

---

## M0: Docs scaffold

**Status:** IN PROGRESS  
**Goal:** Create docs/PRD.md, docs/architecture.md, docs/methodology.md, docs/PROGRESS.md, docs/adr/001-stack.md

### Files created
- [x] docs/PRD.md
- [x] docs/architecture.md
- [x] docs/methodology.md
- [x] docs/PROGRESS.md (this file)
- [ ] docs/adr/001-stack.md

### Acceptance criteria
- [x] Files exist and are consistent with the build brief

---

## Environment Requirements

| Variable | Required by | Notes |
|---|---|---|
| DATABASE_URL | Server/Worker | PostgreSQL 16 |
| REDIS_URL | Server/Worker | Redis 7 |
| JWT_ACCESS_SECRET | Server | Min 32 chars |
| COOKIE_SECRET | Server | Min 32 chars |
| AI_SERVICE_TOKEN | Server + AI | Shared secret |
| GEMINI_API_KEY | AI Service | Human gate (M5) |
| GEMINI_MODEL | AI Service | Human gate (M5) |
| SERPER_API_KEY | Worker | Human gate (M6) |

---

## Known Limitations

- None yet (M0)

---

## Test Results

| Milestone | Suite | Tests | Pass | Fail | Skip |
|---|---|---|---|---|---|
| (none yet) | - | - | - | - | - |

---

## Next Steps

1. Complete ADR 001
2. Begin M1: Initialize pnpm monorepo and project structure
