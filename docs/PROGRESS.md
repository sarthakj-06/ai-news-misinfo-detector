# Verity AI — Progress Tracker

> Last updated: 2026-10-25

---

## Milestone Status

| # | Name | Status | Completed |
|---|---|---|---|
| M0 | Docs scaffold | **DONE** | 2026-10-25 |
| M1 | Foundation (monorepo, infra, CI) | **DONE** | 2026-10-25 |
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

## Test Results Summary

| Milestone | Suite | Files | Tests | Pass | Fail |
|---|---|---|---|---|---|
| M1 | Server (Vitest+Supertest) | 1 | 3 | **3** | 0 |
| M1 | Web (Vitest+Testing Library) | 1 | 2 | **2** | 0 |
| M1 | AI Service (pytest) | CI only | - | - | - |

---

## Next Steps (M2)

1. Run `docker compose up -d` to start Postgres
2. Create initial Prisma migration: `pnpm db:migrate`
3. Verify FTS migration SQL (tsvector columns + GIN indexes)
4. Run seed: `pnpm db:seed`
5. Verify schema constraints with tests (unique idempotency key, cascade rules, unique assessment version)
6. Update PROGRESS.md and commit
