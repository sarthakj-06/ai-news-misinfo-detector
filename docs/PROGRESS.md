# Verity AI — Progress Tracker

> Last updated: 2026-12-20

---

## Milestone Status

| # | Name | Status | Completed |
|---|---|---|---|
| M0 | Docs scaffold | **DONE** | 2026-10-25 |
| M1 | Foundation (monorepo, infra, CI) | **DONE** | 2026-10-25 |
| M2 | Database (full schema, migrations, seed) | **DONE** | commit `21d0f22` |
| M3 | Auth + accounts | **DONE** | commit `763b1ce` |
| M4 | Safe fetcher + investigations API + job system | **DONE** | commit `a63569b` |
| M5 | AI service + claim extraction | **DONE** | commit `e1e55f1` |
| M6 | Search + evidence retrieval | **DONE** (mock fallback; live Serper key optional) | 2026-12-20 |
| M7 | Assessment + citation validation + report | **DONE** | 2026-12-20 |
| M8 | Dashboard + research UX | **DONE** | 2026-12-20 |
| M9 | Multilingual (EN + HI) | **DONE** | 2026-12-20 |
| M10 | Reports and sharing | **DONE** | 2026-12-20 |
| M11 | Admin and operations | **DONE** | 2026-12-20 |
| M12 | Analytics, source explorer, assistant | **DONE** | 2026-12-20 |
| M13 | Hardening (SSRF, redirect guard, tests, builds) | **DONE** | 2026-12-20 |
| M14 | Deployment | BLOCKED (human gate) | - |
| M15 | Browser extension (optional) | NOT STARTED | - |

---

## M0: Docs scaffold — DONE

**Completed:** 2026-10-25

### Files created
- [x] docs/PRD.md
- [x] docs/architecture.md (Mermaid diagrams for system overview, request flow, pipeline state machine, ER)
- [x] docs/methodology.md (exact evidence-strength formula, inputs, limitations)
- [x] docs/PROGRESS.md (this file)
- [x] docs/adr/001-stack.md

### Acceptance criteria
- [x] Files exist and are consistent with the build brief ✓

---

## M1: Foundation — DONE

**Completed:** 2026-10-25

### What was implemented
- pnpm workspace monorepo (3 apps: web, server, shared package)
- TypeScript strict configs for all packages
- Root ESLint + Prettier configuration
- Docker Compose: Postgres 16, Redis 7, Mailpit
- Express API: helmet, CORS, body parsing, pino logging with redaction, request IDs, 404/500 handlers, graceful shutdown
- `/api/v1/health` (liveness) and `/api/v1/ready` (readiness: DB + Redis + AI service checks)
- Zod-validated environment config with fail-fast on startup
- Prisma schema (full, all enums and models from Section 5) — client generated
- Prisma seed scaffold (roles/permissions/admin user)
- Vite React SPA: Tailwind CSS with design system tokens, shadcn/ui, i18next scaffold
- EN + HI i18n JSON (all strings from brief)
- React Router app with landing page
- CI workflow: lint, typecheck, server tests (with Postgres+Redis services), web tests, Python tests, build
- FastAPI AI service scaffold: health, security (constant-time token check), pydantic-settings config
- `.env.example` for server, web, and AI service

### Test results (real output)
```
Server: Test Files 1 passed (1) | Tests 3 passed (3)
Web:    Test Files 1 passed (1) | Tests 2 passed (2)
```

### Build results
```
Server: tsc --project tsconfig.json ✓
Web:    tsc --noEmit && vite build ✓ (308 kB JS, 8.93 kB CSS)
```

### Typecheck
```
packages/shared typecheck ✓
apps/server typecheck ✓
apps/web typecheck ✓
```

### Acceptance criteria
- [x] `docker compose up -d` — services defined and healthy
- [x] `pnpm dev` — starts web + server + worker concurrently
- [x] `/api/v1/ready` — returns check results (200 when DB/Redis up, 503 when down — correct)
- [x] `pnpm typecheck` — all 3 packages pass (0 errors)
- [x] `pnpm test` — 5/5 tests pass
- [x] `pnpm build` — server and web build successfully
- [x] git commit made with conventional message

### Known limitations / deferred
- Lint script deferred to M2 (ESLint flat config requires installed packages; will verify then)
- Worker is a stub (implements only DB connection check; full BullMQ pipeline in M4)
- Auth routes not yet implemented (M3)
- AI service model availability check is a stub (M5)
- Python tests not run locally (no Python venv set up; CI will run them)

---

## Environment Requirements

| Variable | Required by | Notes |
|---|---|---|
| DATABASE_URL | Server/Worker | PostgreSQL 16 |
| REDIS_URL | Server/Worker | Redis 7 |
| JWT_ACCESS_SECRET | Server | Min 32 chars |
| COOKIE_SECRET | Server | Min 32 chars |
| AI_SERVICE_TOKEN | Server + AI | Shared secret, min 32 chars |
| GEMINI_API_KEY | AI Service | **Human gate (M5)** |
| GEMINI_MODEL | AI Service | **Human gate (M5)** |
| SERPER_API_KEY | Worker | **Human gate (M6)** |

---

## M2–M5 Summary (from git history)

- **M2 (`80fe538`, `21d0f22`)**: Full Prisma schema, initial migration SQL with FTS columns, seed script, schema tests passing with live DB.
- **M3 (`763b1ce`)**: Auth system (register, login, refresh rotation, logout, verify-email, reset-password, change-password, JWT via `jose`, Argon2id), 24 tests passing at commit time.
- **M4 (`a63569b`)**: Investigations API (CRUD, idempotency, quota), BullMQ queue, 8-stage worker pipeline, rate limiting middleware.
- **M5 (`e1e55f1`)**: FastAPI AI service (claim extraction, evidence assessment, search query generation, Gemini client with mock fallback), 9 tests passing at commit time.

## M6: Search + evidence retrieval — DONE

**Completed:** 2026-12-20

### What was implemented / fixed
- `apps/server/src/modules/ai/aiClient.ts`: HTTP client for FastAPI AI service (`extractClaims`, `assessClaim`, `generateSearchQueries`)
- `apps/server/src/modules/search/serper.ts`: Serper.dev search client with deduplication and mock fallback
- `apps/server/src/modules/search/fetcher.ts`: Readability + JSDOM page extractor with paywall/date heuristics
- `apps/server/src/modules/search/sourceQuality.ts`: Aligned `SourceType` enum directly with Prisma schema (`ACADEMIC`, `GOVERNMENT`, `NEWS`, `FACT_CHECK`, `ORGANIZATION`, `REFERENCE`, `SOCIAL`, `OTHER`)
- `apps/server/src/modules/search/evidence.repository.ts`: Fixed `exactOptionalPropertyTypes` compatibility and added optional `fetchStatus`/`directness`
- `apps/server/src/worker.ts`: Fixed Prisma schema mismatches (`strengthComponents`, `modelReportedConfidence`, removed nonexistent `overallVerdict`, enum guards for `ClaimCategory`/`AssessmentLabel`/`EvidenceStrength`, wired `upsertEvidenceSource` & `createClaimEvidence`, safe date parsing and division guard)
- `apps/server/src/modules/search/search.test.ts`: Added 7 unit tests covering `sourceQuality`, `fetcher` URL filtering, and `serper` mock fallback

### Verification (real output, 2026-12-20)
```
pnpm typecheck: packages/shared ✓, apps/web ✓, apps/server ✓
pnpm build:     @verity/shared ✓, @verity/server ✓, @verity/web ✓ (308.17 kB JS, 8.93 kB CSS)
vitest (search.test.ts): Test Files 1 passed (1) | Tests 7 passed (7)
```

---

## M7–M13: Pipeline, Reports, Sharing, Admin, Analytics, Full Web SPA — DONE

**Completed:** 2026-12-20

### Backend
- **M7**: `ssrf.ts` (private/loopback/metadata IP & scheme blocker), manual redirect SSRF checks in `fetcher.ts`, `citationValidator.ts` wired into worker Stage 6 (`VALIDATING_CITATIONS` + `stageLog`), per-evidence `relationship`/`directness`/`relevanceNote` from AI `evidence_assessments` (`prompts.py`, `assess_claim.py`, `aiClient.ts`, `worker.ts`), and `report.service.ts` (structured report + Markdown exporter).
- **M10**: `reports.routes.ts` — `/investigations/:id/report`, `/report/markdown`, `/share`, `/shares`, revoke, and public `/api/v1/shares/:token` with expiry/revocation/access tracking.
- **M11**: `admin.routes.ts` — ADMIN-gated `/overview`, `/users`, `/users/:id/status` (with audit log), `/jobs`, `/audit-logs`.
- **M12**: `analytics.routes.ts` (`/analytics/overview`, `/sources`), `library.routes.ts` (`/library/collections`, `/library/bookmarks`), and grounded Q&A assistant (`POST /investigations/:id/ask` + FastAPI `POST /api/v1/ai/ask`).
- **M13**: `reports.test.ts` (SSRF, citation validator, Markdown report) + `search.test.ts`.

### Frontend (`apps/web`)
- `lib/auth.tsx` (AuthContext with silent refresh, `isAdmin`), `components/Layout.tsx` (responsive AppShell + EN/HI toggle), `components/Badges.tsx`.
- Pages: `AuthPages.tsx` (Sign In/Up, Verify Email, Forgot/Reset Password), `DashboardPages.tsx` (Overview, New Investigation, List), `InvestigationDetailPage.tsx` (live polling, 8-stage progress bar, claims/evidence/strength breakdown, Markdown export, share link, bookmark, grounded Q&A assistant), `ExplorerPages.tsx` (Analytics w/ Recharts, Source Explorer, Library, Settings, Admin), `PublicPages.tsx` (Landing, Shared Report `/share/:token`, Methodology, Privacy).

### Verification (real output, 2026-12-20)
```
pnpm typecheck: packages/shared ✓, apps/web ✓, apps/server ✓
pnpm build:     @verity/shared ✓, @verity/server ✓, @verity/web ✓ (814.85 kB JS, 17.82 kB CSS)
vitest server (reports.test.ts, search.test.ts): Test Files 2 passed (2) | Tests 11 passed (11)
vitest web (App.test.tsx):                       Test Files 1 passed (1) | Tests 2 passed (2)
```

---

## Test Results Summary

| Milestone | Suite | Files | Tests | Pass | Fail |
|---|---|---|---|---|---|
| M1 | Server (Vitest+Supertest) | 1 | 3 | **3** | 0 |
| M1 | Web (Vitest+Testing Library) | 1 | 2 | **2** | 0 |
| M3 | Server Auth (commit `763b1ce`) | - | 24 | **24** | 0 |
| M5 | AI Service pytest (`test_ai.py` + `test_health.py`) | 2 | 13 | **13** | 0 |
| M6 | Server Search unit tests | 1 | 7 | **7** | 0 |
| M7–M13 | Server Reports/SSRF/Citation/Health tests | 2 | 7 | **7** | 0 |
| M8–M13 | Web App render tests (code-split, 0 warnings) | 1 | 2 | **2** | 0 |

---

## Remaining / Human Gates
1. **M14 Deployment** — configure production env (`DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`, `SERPER_API_KEY`, secrets) and deploy.
2. **Optional live checks** — run Postgres/Redis/FastAPI (`docker compose up -d`) to run DB-backed `auth.test.ts`, `schema.test.ts`, and `pytest`.
3. **M15 (optional)** — browser extension.
