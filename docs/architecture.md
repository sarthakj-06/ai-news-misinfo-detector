# Verity AI — Architecture

> Last updated: 2026-10-25 | Aligned with Build Brief v1

---

## 1. System Overview

```mermaid
flowchart LR
  WEB[React SPA] -->|REST /api/v1 + cookies| API[Express API]
  API --> PG[(PostgreSQL)]
  API -->|enqueue| RD[(Redis)]
  RD --> WRK[BullMQ Worker]
  WRK --> PG
  WRK -->|internal service token| AI[FastAPI AI Service]
  AI --> GEM[Gemini API]
  WRK --> SRCH[Search Provider]
  WRK --> FET[Safe Fetcher] --> WEBX[(Public web)]
  API --> MAIL[Email]
```

---

## 2. Component Ownership

| Component | Owns |
|---|---|
| PostgreSQL | Only persistent store of product data |
| Redis | Queues, rate-limit counters, search cache only (rebuildable) |
| Express API/Worker | Auth, authorization, persistence, job state, quotas, citation validation, strength computation, SSRF-safe fetching, search calls, reports |
| FastAPI AI Service | Language detection, normalization, claim extraction, categorization, query generation, evidence preprocessing, structured assessment generation |

- API and Worker are the **same codebase**, two entrypoints: `server.ts`, `worker.ts`
- FastAPI is **stateless** and never touches the DB
- AI service auth: shared secret in `Authorization: Bearer <AI_SERVICE_TOKEN>`; compose network only; never publicly exposed

---

## 3. Request Flow — New Investigation

```mermaid
sequenceDiagram
  participant U as User/SPA
  participant A as Express API
  participant Q as Redis/BullMQ
  participant W as Worker
  participant AI as FastAPI AI
  participant S as Search Provider
  participant F as Safe Fetcher

  U->>A: POST /api/v1/investigations
  A->>A: Zod validate, auth, quota check, idempotency
  A->>A: Create Investigation + InvestigationJob (transaction)
  A->>Q: Enqueue job
  A-->>U: 202 { investigationId, jobId }

  loop Poll every 2s
    U->>A: GET /api/v1/investigations/:id/job
    A-->>U: { stage, claimStatuses }
  end

  W->>A: (internal) pick job from queue
  W->>F: FETCHING - fetch URL safely
  W->>AI: /v1/analyze-input (language detect + normalize)
  W->>AI: /v1/extract-claims
  W->>AI: /v1/plan-queries
  W->>S: search queries
  W->>F: RETRIEVING_EVIDENCE - fetch sources
  W->>AI: /v1/map-evidence
  W->>W: Strength computation (deterministic, Node)
  W->>AI: /v1/assess
  W->>W: VALIDATING_CITATIONS
  W->>A: FINALIZING - persist ClaimAssessment, notify user
```

---

## 4. Pipeline State Machine

```mermaid
stateDiagram-v2
  [*] --> QUEUED
  QUEUED --> FETCHING
  FETCHING --> EXTRACTING_CLAIMS
  EXTRACTING_CLAIMS --> SEARCHING
  SEARCHING --> RETRIEVING_EVIDENCE
  RETRIEVING_EVIDENCE --> ASSESSING
  ASSESSING --> VALIDATING_CITATIONS
  VALIDATING_CITATIONS --> FINALIZING
  FINALIZING --> DONE

  FETCHING --> FAILED: fetch error
  EXTRACTING_CLAIMS --> FAILED: AI error
  ASSESSING --> PARTIAL: some claims failed
  DONE --> [*]
  FAILED --> [*]
  PARTIAL --> [*]
```

---

## 5. ER Diagram (generated from Prisma schema)

> This diagram is updated automatically once the schema is finalized in M2.

```mermaid
erDiagram
  User ||--o{ Investigation : owns
  User ||--o{ Session : has
  User ||--o{ UserRole : has
  User ||--o{ UserPreference : has
  User ||--o{ Notification : receives
  User ||--o{ Bookmark : has
  User ||--o{ Tag : owns
  User ||--o{ ResearchCollection : owns

  Investigation ||--o{ Claim : contains
  Investigation ||--o{ InvestigationJob : has
  Investigation ||--o{ Article : has
  Investigation ||--o{ EvidenceSource : has
  Investigation ||--o{ AiModelRun : logs
  Investigation ||--o{ SearchProviderRun : logs
  Investigation ||--o{ ExportJob : has
  Investigation ||--o{ ShareLink : has

  Claim ||--o{ ClaimAssessment : versioned-by
  Claim ||--o{ ClaimEvidence : has

  ClaimAssessment ||--o{ ClaimEvidence : references
  EvidenceSource ||--o{ ClaimEvidence : linked-by
  EvidenceSource }o--|| SourceProfile : profiled-by

  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : granted-by
  Role ||--o{ UserRole : assigned-to

  ResearchCollection ||--o{ CollectionItem : contains
  CollectionItem }o--|| Investigation : references
```

---

## 6. Repository Structure

```
verity-ai/
├─ apps/
│  ├─ web/                          # React SPA
│  │  └─ src/
│  │     ├─ app/
│  │     ├─ components/{ui,layout,report,evidence,common}
│  │     ├─ features/<module>/
│  │     ├─ hooks/
│  │     ├─ lib/
│  │     ├─ i18n/{en,hi}/
│  │     ├─ routes/
│  │     └─ styles/
│  └─ server/
│     ├─ prisma/{schema.prisma,migrations/,seed.ts}
│     └─ src/
│        ├─ app.ts  server.ts  worker.ts
│        ├─ config/env.ts
│        ├─ common/{errors,logging,pagination,security,validation}
│        ├─ middleware/{requestId,authenticate,authorize,rateLimit,validate,errorHandler,csrf}
│        ├─ policies/
│        ├─ database/prisma.ts
│        ├─ integrations/{ai-client,web-search,email,storage}
│        ├─ pipeline/
│        ├─ queues/
│        └─ modules/<name>/{routes,controller,service,repository,schema,policy,*.test}.ts
├─ services/ai/
│  ├─ app/{main.py,api,schemas,services,providers,security}
│  ├─ tests/
│  ├─ requirements.txt
│  └─ Dockerfile
├─ packages/shared/                 # zod schemas, enums, API types
├─ docs/{PROGRESS.md,PRD.md,architecture.md,openapi.yaml,adr/,runbook.md,methodology.md}
├─ docker-compose.yml
├─ pnpm-workspace.yaml
├─ .github/workflows/ci.yml
└─ README.md
```

---

## 7. Server Layer Architecture

Routes (wiring + validate + authz middleware)
  → Controller (HTTP in/out only)
  → Service (business logic, transactions)
  → Repository (Prisma calls only)

**Rules:**
- No Prisma calls in controllers
- No business logic in routes
- All cross-service communication goes through defined interfaces

---

## 8. Security Architecture

- Passwords: Argon2id
- Access tokens: JWT 15min, memory only in SPA
- Refresh tokens: 32 random bytes, SHA-256 hash in DB, HttpOnly cookie
- Token rotation: every refresh; reuse revokes entire session family
- CSRF: custom header X-Requested-With on cookie-auth routes
- Rate limiting: Redis store per IP/user
- SSRF: Safe fetcher with DNS validation and IP allowlisting

---

## 9. Technology Stack

| Layer | Technology |
|---|---|
| Package manager | pnpm workspaces |
| Frontend | React 18+, TypeScript strict, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, shadcn/ui, Recharts, Lucide, sonner, i18next, Framer Motion |
| API | Node 22 LTS, Express, TypeScript strict, Prisma, PostgreSQL 16, Zod |
| Auth | Argon2id, JWT, rotating refresh tokens |
| Jobs | Redis 7 + BullMQ |
| AI service | Python 3.12, FastAPI, Pydantic v2, Google Gen AI SDK |
| Search | Serper.dev (MVP); provider interface for swappability |
| Article extraction | @mozilla/readability + jsdom |
| PDF | Playwright/Chromium server-side |
| Email | Nodemailer (dev: Mailpit; prod: Resend/Brevo) |
| Tests | Vitest + Supertest, pytest, Playwright |
| Infra | Docker Compose |
