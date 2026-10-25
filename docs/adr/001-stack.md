# ADR 001 — Technology Stack Selection

**Date:** 2026-10-25  
**Status:** Accepted  
**Author:** Antigravity (autonomous build agent)

---

## Context

Verity AI requires a full-stack TypeScript/Python monorepo with real-time job processing, AI orchestration, and strict security guarantees.

## Decision

Adopt the stack as specified in the Build Brief v1 (Section 2):

| Layer | Choice | Rationale |
|---|---|---|
| Package manager | pnpm workspaces | Efficient disk use, strict resolution, workspace protocol for shared packages |
| Frontend | React 18 + Vite + Tailwind + shadcn/ui | Fast iteration, accessible components, strong TypeScript support |
| API | Node 22 LTS + Express + Prisma + PostgreSQL 16 | Proven, LTS, strong Prisma ecosystem for type-safe DB access |
| Auth | Argon2id + JWT + rotating refresh tokens | Current OWASP recommendations for password hashing and session management |
| Jobs | Redis 7 + BullMQ | Reliable queue with retries, priorities, and heartbeat; Redis is disposable |
| AI service | Python 3.12 + FastAPI + Google Gen AI SDK | Official SDK; Python ecosystem for ML utilities (language detection, BM25) |
| Search | Serper.dev | Google Search API with JSON response; provider interface allows swapping |
| Tests | Vitest + Supertest + pytest + Playwright | Best-in-class for each layer; fast parallel test execution |

## Consequences

- Two language runtimes (Node + Python) increase operational complexity but allow the best tooling for each concern.
- pnpm strict hoisting prevents phantom dependency bugs.
- Provider interfaces (SearchProvider, LLMProvider) allow test doubles without mocking internals.

## Alternatives considered

- Next.js instead of Vite+React Router: rejected because SSR adds complexity for a SPA-first workbench without SEO value on protected routes.
- Prisma db push: rejected; migrations are mandatory per brief for auditability.
- OpenAI SDK: rejected; brief mandates Google Gen AI SDK with Gemini.
