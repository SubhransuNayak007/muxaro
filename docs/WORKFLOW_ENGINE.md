# MUXARO Workflow & Batch Orchestration Engine

MUXARO unifies multi-file processing and chained cross-domain automation through typed job state machines and DAG compatibility validation.

## 1. Typed Job Lifecycle (`apps/web/lib/processing/job-orchestrator.ts`)

Every batch queue entry transitions strictly through:

`created -> validating -> queued -> preparing -> running -> finalising -> completed | failed | cancelled`

- **Per-Item Failure Isolation**: A validation failure (e.g., mismatched extension for a chosen preset) or runtime codec error marks only the affected `BatchJobItem` as `failed` with its explicit error reason while healthy items finish normally.
- **Concurrency & Cancellation**: `runBatchOrchestration` enforces bounded worker concurrency (default `2`, clamped `1..3`) with shared `AbortSignal` support and post-run re-queueing (`retryFailed`) for failed or cancelled items.
- **Collision-Safe ZIP Packaging**: `packageBatchOutputsAsZip` deduplicates identical output names (`name-2.ext`, `name-3.ext`) and bundles completed results into a single `.zip`.

## 2. Typed Workflow DAG Validator (`apps/web/lib/processing/workflow-engine.ts`)

Pipelines compose nodes from `WORKFLOW_NODE_CATALOG` across typed MIME/domain edges:

`WorkflowMediaType = 'pdf' | 'image' | 'audio' | 'video' | 'markdown' | 'xlsx' | 'zip'`

Before executing, `validateWorkflowChain(initialInput, stepNodeIds)` verifies that every node accepts the previous step's `outputType`:
- Image Optimization Pack: `image -> img_resize_1600 -> img_strip_exif_webp -> bundle_zip (zip)`
- Video/Podcast Clean Master: `video -> vid_extract_audio -> aud_denoise_normalize -> aud_export_mp3 (audio)`
- Audio Master & Archive: `audio -> aud_denoise_normalize -> aud_export_mp3 -> bundle_zip (zip)`
- PDF Shrink & Markdown Export: `pdf -> pdf_compress_qpdf -> pdf_to_markdown (markdown)`
- Spreadsheets & Archival: `pdf -> pdf_extract_excel (xlsx)` or `pdf -> pdf_to_pdfa (pdf)`

Incompatible pipelines (for example piping `pdf` directly into an audio node) are blocked inline inside `WorkflowBuilderWorkspace.tsx` (`/tools/workflows`) with exact step mismatch diagnostics.

## 3. Built-In Execution Runner (`apps/web/lib/processing/workflow-runner.ts`)

`executeWorkflowPipeline` executes multi-step pipelines cleanly in browser memory, capturing per-step timing (`elapsedMs`), byte sizes, and intermediate artifacts before automatically saving final files into IndexedDB workspace history and project assets.
