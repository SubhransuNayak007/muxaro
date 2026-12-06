# MUXARO Copilot Context Engine (`CONTEXT_ENGINE.md`)

Implemented in `apps/web/lib/ai/copilot/context-compiler.ts` (`CopilotContextCompiler.buildContext`).

## 1. Deterministic Context Compilation Pipeline

For every turn, `buildContext()` executes:
1. Authorize conversation access (`store.getConversation(userId, conversationId)`).
2. Load ordered Layer A canonical messages (`listMessages`), Layer B `WorkingContextState`, project instructions, and conversation + project artifacts (`listConversationArtifacts`, `listProjectArtifacts`).
3. Resolve references (`"it"`, `"that"`, `"the report"`, `"the introduction"`, `"the conclusion"`, `"the table"`, or explicit title/ID mentions) to the active artifact and revision.
4. Compact conversations reaching `compactionThreshold` (default 12 messages) into a versioned `StructuredConversationSummary` recording `coveredFromSequence`, `coveredToSequence`, and `sourceMessageIds`.
5. Retrieve older supporting messages beyond `recentWindowCount` (default 8) when `isHistoricalRecallQuestion` matches or lexical terms/artifact IDs match older turns.
6. Retrieve authorized Layer D scoped memories via `CopilotMemoryService.retrieveRelevantMemories`.
7. Pack prioritized `TaggedContextItem` blocks into `maxBudgetChars` (default 24,000 chars), recording every omitted item and unresolved reference.

## 2. Epistemic Tagging & Priority Order

Every compiled block carries an explicit `<context_item tag="..." ref="...">` tag (`recorded_message`, `task_state`, `derived_summary`, `persistent_memory`, `verified_tool_result`, `external_source`, `superseded`).

Packing priority:
1. `WorkingContextState` & active task state (`priority: 95`)
2. Active artifact ID, revision, and Document IR digest (`priority: 92`)
3. Retrieved older messages during historical recall (`priority: 90`) and recent canonical turns (`priority: 88`)
4. Project instructions (`priority: 85`), matched older turns (`priority: 78`), derived summary (`priority: 72`), and scoped memories (`priority: 68`).

## 3. Diagnostics

`ContextDebugDiagnostics` is emitted on every turn and surfaced in `TraceInspectorDrawer.tsx` (`selectedMessageIds`, `retrievedOlderMessageIds`, `summaryVersion`, `retrievedMemoryIds`, `activeArtifactId`, `activeArtifactRevision`, `omittedItems`, `unresolvedReferences`, and character budget utilization).
