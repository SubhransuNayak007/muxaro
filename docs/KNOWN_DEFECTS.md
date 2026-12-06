# MUXARO — Known Defects & Verification Log (Phase 0 Triage)

> **Audit Date:** 2026-12-04  
> **Rule:** Every defect below was directly observed in source code or runtime output.

---

## Critical & High-Severity Open Defects (Must Resolve in Phase 0–2)

1. **`[CRITICAL]` Non-Destructive PDF Redaction in `Edit PDF` (`apps/web/lib/pdf/pdf-document.ts:2910-2918`)**
   - **Evidence:** `applyEditsAndSignaturesToPdf()` handles `el.kind === 'redact' || el.kind === 'whiteout'` purely via `page.drawRectangle(...)`. Underlying text operators in the page content stream remain intact and extractable by `pdfjs-dist` `getTextContent()`, `strings`, or copy-paste.
   - **Fix Plan:** Rasterize/burn pages containing `redact` overlays into clean RGB bitmap pages with solid black boxes burned into pixels (or purge overlapping text spans + burn rasterized stream + scrub doc metadata/incremental orphans) and add automated extraction-verification tests.

2. **`[CRITICAL]` `Video Merger` (`CONCAT_VIDEO`) Has No Execution Backend (`apps/web/app/tools/video-merger/page.tsx`, `apps/api/src/services/queue.service.ts`, `apps/desktop/src/main.ts`)**
   - **Evidence:** Both `/tools/merge` (`routes/tools.ts:113`) and `/tools/jobs` accept `CONCAT_VIDEO` + `clipUrls`, but `queue.service.ts` falls through to downloading `clipUrls[0]` only, and neither `main.ts` nor `tier1-local.ts` handles `CONCAT_VIDEO`.
   - **Fix Plan:** Implement real multi-clip FFmpeg concat/filter pipelines in `tier1-local.ts` (FFmpeg.wasm), `apps/desktop/src/main.ts`, and `apps/api/src/services/queue.service.ts`, and allow local `File[]` clip selection + session continuity in `video-merger/page.tsx`.

3. **`[HIGH]` API Schema & Worker Reject 6 Catalog Studio Tools (`packages/contracts/src/contracts.ts:79`, `apps/api/src/services/queue.service.ts`)**
   - **Evidence:** `createJobRequestSchema` restricts `tool` to `'convert_video' | 'extract_audio' | 'merge_av' | 'batch_playlist'`. Requests from `/tools/video-compressor`, `/tools/video-trimmer` (`split_60s` / `TRIM_SPLIT`), `/tools/aspect-ratio-pad`, `/tools/video-to-gif`, `/tools/audio-normalizer`, `/tools/subtitle-burner`, and `/tools/metadata-scrubber` fail validation against `apps/api`.
   - **Fix Plan:** Expand `contracts.ts` schemas + implement handlers across `queue.service.ts`, `apps/desktop/src/main.ts`, and `tier1-local.ts` (including `split_60s` segment ZIP generation!).

4. **`[HIGH]` Missing `/tools/metadata/inspect`, `/tools/thumbnails/download`, and `tier1-local.ts` Option Gaps**
   - **Evidence:**
     - `apps/web/app/tools/metadata-scrubber/page.tsx` calls `/tools/metadata/inspect` which is absent in `apps/api` and `apps/desktop/src/main.ts`.
     - `apps/web/app/tools/thumbnail-extractor/page.tsx` renders Download `<a>` pointing to `/tools/thumbnails/download` (not implemented in `apps/api` or `main.ts`).
     - `tier1-local.ts` `video_compressor` hardcodes a 30-second duration assumption (`(targetMb * 7400) / 30`); `aspect_ratio_pad` ignores `blur`/`crop`; `video_to_gif` ignores `palettegen`/time-window; `extract-audio-tool.tsx` local WASM skips normalization/mono/fade/trim options.
   - **Fix Plan:** Wire real FFmpeg/Canvas implementations and clean local metadata/frame download handlers so zero UI buttons hit 404 or silently ignore selected options.

5. **`[MEDIUM]` Desktop `/api/v1/probe` Returns HTTP 500 on Unreachable/Invalid User URLs (`apps/desktop/src/main.ts:1612-1670`)**
   - **Evidence:** Observed via live Electron CDP check (`task-3724`): `https://invalid.example.invalid/not-a-video` caused `500 ERR_LOCAL_SERVER`, emitting `"Failed to load resource: 500"` in Chromium DevTools.
   - **Fix Plan:** Classify DNS/network/unsupported URL validation failures to HTTP 400/422 with clear structured JSON `{ ok: false, error: { code, message } }`.

6. **`[MEDIUM]` Backend DB Split-Brain & Minor Rate-Limit Path Mismatch (`apps/api/src/routes/jobs.ts`, `apps/api/src/app.ts:70`)**
   - **Evidence:** `routes/jobs.ts` touches `@muxaro/db` (in-memory mock if `DATABASE_URL` unset) before falling back to SQLite `queueService`, and `app.ts:70` rate-limits `/api/v1/playlists/process` whereas `playlists.ts` mounts `/playlists/jobs`.
   - **Fix Plan:** Fix `/playlists/jobs` rate-limit path match and unify job state reads cleanly on SQLite fallback when PG isn't active.

7. **`[MEDIUM]` Non-Linked Audio Roadmap Placeholders (`apps/web/lib/tools-catalog.ts:40-69`, `AudioRoadmapBand.tsx`)**
   - **Evidence:** `stem-splitter`, `voice-denoise`, `waveform-trimmer`, `podcast-master` render as teaser cards with no execution backing.
   - **Fix Plan:** Build real Web Audio DSP + FFmpeg.wasm/native backed audio tools and route all 4 modules to working pages!

---

## Recently Resolved Defects (Verified Before Current Expansion Cycle)

- **YouTube HTTP 403 Extraction Failures:** Resolved across `turboflow.service.ts`, `po-token-cookie.service.ts`, `main.ts` (`yt-dlp.exe --js-runtimes`), and `MuxaroMediaPlugin.java` (`verified via live Electron CDP on Big Buck Bunny 60fps 4K -> 61 formats, HTTP 200`).
- **Video Trimmer 50% FFmpeg.wasm Stall:** Resolved in `ffmpeg-engine.ts`, `ffmpeg-worker.js`, and `video-trimmer/page.tsx` (`verified: real Chromium trim completed`).
- **React `#418` Hydration Mismatch after `/app` or `/m` navigation:** Fixed in `UnifiedToolWorkspace.tsx` (`useState(null)` deferring `getNativeRuntimeModeSync()` to effect) — verified 0 errors across all 10 tested routes and 6 viewports (`320–1280px`).
- **AI Conversation Persistence & RAG Relevance:** Dual-written `muxaro_chat_db_v1` IndexedDB + `localStorage` compaction, rich message hydration, tight recipe planner triggers (`18/18 test:ai`, `8/8 test:ai-evals`).
