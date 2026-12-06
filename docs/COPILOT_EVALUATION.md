# MUXARO Copilot Evaluation Report (`COPILOT_EVALUATION.md`)

## 1. Automated Verification Suites Executed

1. **Web AI & Copilot System Suite (`npm --prefix apps/web run test:ai`):**
   - Total: **36 tests, 36 passed, 0 failed** (duration ~1.28s).
   - Includes all 15 Part-17 multi-turn memory, reference resolution, compaction, authorization isolation, prompt injection, idempotency, stale revision conflict, cancellation, and disabled-memory scenarios, plus Test 16 (live LLM-driven tool loop) and the Part 21 end-to-end acceptance + failure injection scenario.
2. **Frozen AI Eval Suite (`npm --prefix apps/web run test:ai-evals`):**
   - Total: **8/8 passed (100%)** (`suiteVersion: 3.0.0`).
3. **Copilot Benchmark Eval (`node apps/web/lib/ai/evals/run-copilot-eval.mjs`):**
   - `referenceResolutionAccuracy`: `1/1`
   - `artifactSelectionAccuracy`: `1/1`
   - `memoryPersistenceAndCorrection`: `1/1`
   - `falseCompletionClaimRate`: `0`
   - `unauthorizedAccessRejected`: `1/1`
   - `duplicateExecutionPrevented`: `1/1`
   - `verifiedPdfExports`: `1/1`
   - `staleRevisionConflictRejected`: `true`
   - `avgTurnLatencyMs`: `60 ms` (deterministic harness baseline without external LLM network RTT)
4. **Web Typecheck & Lint (`npm --prefix apps/web run lint`):**
   - `tsc --noEmit` + lint checks **passed**.

## 2. Scope & Limitations

- Deterministic unit/integration suites test the harness, context compiler, memory service, Document IR + `pdf-lib` renderer/verifier, and Fastify SQLite APIs directly; live external LLM provider calls (Gemini, OpenAI, Anthropic, OpenRouter, Groq, Ollama) depend on user-supplied API keys or local model servers at runtime and were tested via protocol-compliant `modelTurn` stubs in automated CI runs.
- Live browser E2E Playwright runs against Vercel production and live Postgres migration application on a provisioned PostgreSQL instance remain unexecuted in this offline local session.
