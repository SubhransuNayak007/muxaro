# MUXARO Copilot Architecture (`COPILOT_ARCHITECTURE.md`)

## 1. System Overview

MUXARO Copilot is engineered as a stateful, context-compiled, harness-governed execution system spanning:
- **Client AI Core (`apps/web/lib/ai/copilot/`):** Pure TypeScript modules running identically in Next.js/browser, Electron Desktop, Android Capacitor, and Node.js test runners.
- **Authenticated Persistence Backend (`apps/api/src/routes/copilot.ts`, `apps/api/src/db/database.ts`):** Fastify 5 REST API backed by SQLite WAL (`node:sqlite`) with matching PostgreSQL Drizzle schema (`packages/db/src/schema.ts`) and migration (`packages/db/migrations/003_copilot_persistence.sql`).
- **UI & Live Integration (`apps/web/hooks/useChatEngine.ts`, `apps/web/components/ai/TraceInspectorDrawer.tsx`, `apps/web/app/settings/page.tsx`):** Connects `/ai` and `/app` to canonical persistence, Context Compiler diagnostics, and scoped memory management.

## 2. Four Distinct State Layers

1. **Layer A — Canonical Conversation History (`CanonicalConversation`, `CanonicalMessage`):** Ordered by atomic monotonic `sequence_number` with `idempotency_key` deduplication, `content_parts`, `attachment_ids`, `artifact_ids`, and `message_status`. Stored in SQLite/Postgres (`copilot_conversations`, `copilot_messages`) and browser IndexedDB (`muxaro_copilot_canonical_v1`).
2. **Layer B — Active Working Context (`WorkingContextState`):** Tracks `goal`, `activeTaskId`, `activeArtifactId`, `activeArtifactRevision`, `requiredOutputs`, `constraints`, `completedSteps`, `pendingSteps`, `blockers`, and `status`. Updated strictly by verified harness state transitions.
3. **Layer C — Derived Conversation Summaries (`StructuredConversationSummary`):** Automatically compacts older turns once history exceeds the compaction threshold, recording `coveredFromSequence`, `coveredToSequence`, `sourceMessageIds`, `explicitRequirements`, `importantCorrections`, and `artifactRefs` while keeping raw canonical messages retrievable.
4. **Layer D — Persistent Scoped Memory (`ScopedMemoryRecord`):** Scoped by `user`, `project`, `conversation`, or `workspace` with category (`semantic`, `episodic`, `procedural`, `project`, `user`), `evidenceType`, `supersedesMemoryId`, sensitivity classification, and expiration.

## 3. Data & Execution Flow

```text
User Input
  │
  ▼
Canonical Message Persistence (Layer A + idempotencyKey)
  │
  ▼
CopilotContextCompiler.buildContext() (Layers A–D + Reference Resolution + Budget Packing)
  │
  ▼
Model Planner Loop (executeUnifiedModelTurn -> Gemini/OpenAI/Anthropic/Ollama/WebGPU)
  │   or Deterministic Offline Planner
  ▼
CopilotHarnessEngine (Plan Validation -> Permission/Approval Gate -> Zod Input Check)
  │
  ▼
Registered Tool Adapters (doc.create, doc.edit, doc.render_pdf, memory.*, history.query, studio.execute)
  │
  ▼
Binary & Output Verifiers (verifyPdfBinary via pdf-lib, verifyXlsxBinary via JSZip)
  │
  ▼
Grounded Response + Working Context Update + Execution Trace
```

## 4. Model & Provider Boundaries

- Provider adapters (`apps/web/lib/ai/server/provider-adapters.ts`, `apps/web/lib/ai/model-router.ts`, `apps/web/app/api/v1/ai/chat/route.ts`) remain isolated behind `modelTurn` callbacks.
- Provider-side conversation state never replaces MUXARO's canonical database (`copilot_conversations`, `copilot_messages`, `copilot_artifacts`, `copilot_tasks`).
