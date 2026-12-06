---
name: fastify-backend
description: Fastify 5, Zod, Drizzle ORM, PostgreSQL, BullMQ, and Redis backend engineering patterns for MUXARO API (`apps/api`) and media worker services (`apps/media-worker`).
---

# Fastify 5 Backend & Queue Architecture

Use this project-local skill alongside global `backend-architect`, `nodejs-backend-patterns`, `api-design-principles`, `drizzle-orm-expert`, `postgres-best-practices`, `bullmq-specialist`, and `security-auditor` skills when auditing or extending backend services (only when requested outside App Division boundaries).

## Stack (`apps/api/package.json`)
- **HTTP Framework**: `fastify` v5, `fastify-plugin`, `@fastify/cors`, `@fastify/helmet`, `@fastify/sensible`, `@fastify/swagger`, `@fastify/swagger-ui`.
- **Validation & Parsing**: `zod` v4, `@mozilla/readability`, `linkedom`, `turndown`.
- **Data & Queues**: `drizzle-orm`, `postgres`, `ioredis`, `bullmq`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`.
- **Execution & Tests**: `tsx src/server.ts`, `npm run typecheck` (`tsc --noEmit`), `npm test` (Node test runner via `tsx --test --test-force-exit`).

## Engineering Guardrails
- **Fastify Plugin Encapsulation**: Wrap shared decorators/hooks in `fastify-plugin` when intended to cross scope boundaries; keep route plugins isolated by default.
- **Schema-First Validation**: Validate params, query, headers, and bodies explicitly with Zod before touching DB, Redis/BullMQ, S3, or subprocesses; never pass raw user strings into shell commands or filesystem paths.
- **Security Headers & CORS**: Keep `@fastify/helmet` enabled, restrict CORS origins explicitly, and sanitize error payloads so internal paths, host IPs, credentials, or stack traces never leak to clients.
- **SSE & Queue Resilience**: Close SSE streams cleanly on `request.raw` `close` / abort signals, use bounded retries/backoff in BullMQ workers, and verify route contracts + regression tests (`npm --prefix apps/api run typecheck && npm --prefix apps/api test`) after changes.
