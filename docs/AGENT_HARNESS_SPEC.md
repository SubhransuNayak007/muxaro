# MUXARO Copilot Agent Harness Specification (`AGENT_HARNESS_SPEC.md`)

Implemented in `apps/web/lib/ai/copilot/harness-engine.ts` (`CopilotHarnessEngine`), `apps/web/lib/ai/copilot/tool-contracts.ts` (`COPILOT_TOOL_REGISTRY`), and `apps/web/lib/ai/copilot/document-ir.ts`.

## 1. Task State Machine & Enforced Transitions

Valid states: `received`, `resolving_context`, `planning`, `awaiting_approval`, `ready`, `executing`, `verifying`, `completed`, `partially_completed`, `blocked`, `failed`, `cancelled`.

`assertValidTaskTransition` (and server `PATCH /api/v1/copilot/tasks/:id`) rejects invalid transitions such as `executing -> completed` directly. Tasks must transition through `verifying` where deterministic completion predicates run.

## 2. Registered Tool Contracts

All tools in `COPILOT_TOOL_REGISTRY` (`doc.create`, `doc.edit`, `doc.render_pdf`, `doc.summarize_or_flashcards`, `memory.save`, `memory.correct`, `history.query`, `studio.execute`) enforce:
- Runtime Zod `inputSchema` validation before execution and `outputSchema` validation after execution.
- Trusted `AuthorizedExecutionContext` (`userId`, `conversationId`, `taskId`, `permissions`) constructed strictly by application code.
- Side-effect classification (`read_only`, `workspace_write`, `destructive_local`, `external_network`, `external_side_effect`).
- Optimistic concurrency control on document edits (`expectedBaseRevision` checked against `currentRevision`, raising `CopilotConflictError` / HTTP `409 REVISION_CONFLICT` on stale edits).

## 3. Execution, Idempotency, Cancellation & Verification

- **Idempotency:** Duplicate submissions with the same `idempotencyKey` return the persisted task and verified outputs without re-executing steps; task resumption skips already-verified `completed` steps.
- **Cancellation:** Checked via persisted `cancelRequested` and `AbortSignal` before each step; halted steps are marked `cancelled` and never falsely reported as completed.
- **Artifact Verification:** `doc.render_pdf` runs `verifyPdfBinary` using `pdf-lib` (`PDFDocument.load` + `decodePDFRawStream` + hex string decoding) to verify `%PDF-` magic header, non-zero byte length, page count `>= 1`, and expected title/section text inside the rendered PDF.
- **Completion Gate:** If some required steps pass and others fail, the task transitions to `partially_completed` and `buildGroundedResponse` reports the exact failed tool, error code, and missing output.
