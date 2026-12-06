# MUXARO Copilot Memory Specification (`MEMORY_SPECIFICATION.md`)

Implemented in `apps/web/lib/ai/copilot/memory-service.ts` (`CopilotMemoryService`), `apps/web/lib/ai/copilot/persistence-store.ts`, `apps/api/src/routes/copilot.ts`, and `apps/web/app/settings/page.tsx`.

## 1. Memory Categories & Scopes

- **Categories:** `semantic`, `episodic`, `procedural`, `project`, `user`.
- **Scopes:** `user`, `project`, `conversation`, `workspace`. Project-scoped memories are filtered strictly by `projectId` (`scopeId === query.projectId`) and never leak across unrelated projects.

## 2. Provenance & Evidence Classification

Every `ScopedMemoryRecord` stores:
- `sourceMessageIds` and `sourceArtifactIds`
- `evidenceType`: `explicitly_stated` | `directly_observed` | `derived_behavior` | `inferred` | `externally_verified` | `unverified`
- `userConfirmed`, `confidence`, `importance`, `version`, and `supersedesMemoryId`.

Model inferences are never labeled `explicitly_stated`.

## 3. Creation, Sensitivity Filtering, and Corrections

- **Explicit Save Requests (`memory.save`):** Persisted to the store and read back (`store.getMemory`) before reporting success.
- **Secret & Sensitivity Guard (`detectSensitiveMemoryContent`):** Blocks AWS keys, OpenAI/Anthropic/Gemini/GitHub tokens, JWTs, private key blocks, literal passwords, SSNs, and Aadhaar numbers (`classification: 'restricted'`). Personal sensitive topics (`personal`) require explicit `userConfirmed`.
- **Conflict Resolution & Superseding (`correctMemory`, `createOrSupersedeMemory`):** Conflicting memories in the same scope or matching `conflictTopicKey` mark the prior record `status: 'superseded'`, increment `version`, and link `supersedesMemoryId` while retaining provenance.

## 4. Retention, Deletion, and Disabled Policy

- Expired entries (`expiresAt <= now`) transition to `expired` and are excluded from active retrieval.
- Users can inspect provenance, correct/supersede, or delete scoped memories in `/settings` (`apps/web/app/settings/page.tsx`). Deletion removes the record from IndexedDB and calls `DELETE /api/v1/copilot/memories/:id`.
- When `memoryEnabled === false` (`dreamingEnabled === false` in Settings), `retrieveRelevantMemories` returns `[]` and `createOrSupersedeMemory` / `memory.save` reject unconfirmed writes (`MEMORY_DISABLED`).
