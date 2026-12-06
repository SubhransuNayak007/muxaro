# MUXARO — Product Inventory (Baseline Audit)

> **Audit Date:** 2026-12-04  
> **Repository Root:** `d:\yt doenlord`  
> **Baseline Scope:** Existing pre-expansion MUXARO monorepo (`apps/web`, `apps/api`, `apps/desktop`, `apps/mobile`, `apps/media-worker`, `packages/*`, `security/`).

---

## 1. Platform Surfaces & Packaging Targets

| Target | Entry / Root | Stack & Runtime | Status |
| :--- | :--- | :--- | :--- |
| **Web Application & Static Export** | `apps/web` (`@muxaro/web` v1.0.0) | Next.js `16.4.6` (`--webpack`), React `18.3.1`, TypeScript `5.6.3`, Tailwind CSS `3.4.14`, static export `107` pages + `103` RSC aliases | **Working** |
| **Desktop Application (Windows x64)** | `apps/desktop` (`@muxaro/desktop` v1.0.0) | Electron `35.2.0`, `electron-builder` `26.0.12`, bundled `ffmpeg.exe`, `ffprobe.exe`, `yt-dlp.exe`, `whisper-cli`, `piper` + embedded local HTTP server | **Working** |
| **Mobile Application (Android)** | `apps/mobile` (`@muxaro/mobile` v1.0.0) | Capacitor `7.4.4`, Android Gradle project, `MuxaroMediaPlugin.java` / `MuxaroAi` native bridges, signed keystore | **Working** |
| **REST & SSE API Server** | `apps/api` (`@muxaro/api` v1.0.0) | Fastify `5.12.8`, Node built-in `node:sqlite` (`DatabaseSync`), optional BullMQ + Redis + PostgreSQL, Cloudflare R2 / local disk storage | **Partial (Split DB & missing Studio handlers)** |
| **Dedicated Media Worker** | `apps/media-worker` (`@muxaro/media-worker` v1.0.0) | Fastify `5.2.1`, `archiver`, `zod` | **Partial** |
| **Chrome Extension Bridge** | `packages/chrome-extension` | Manifest V3 (`declarativeNetRequest`, `content.js`, `youtube.js`, `background.js`) | **Working (Local bridge)** |

---

## 2. Core Capabilities Baseline (`ALL_STUDIO_TOOLS` = 52 Tools)

- **PDF Studio (`PDF_TOOLS_CATALOG` = 38 catalog tools + recent viewer route):**
  - **Create (3):** `Invoice Maker`, `Receipt Maker`, `Quote Maker` (`BusinessDocWorkspace.tsx`, `lib/pdf/business-docs.ts`).
  - **Edit (14):** `Read PDF`, `Merge PDF`, `Split PDF`, `Edit PDF`, `Make Fillable`, `Sign PDF`, `Add Watermark`, `Delete Pages`, `Page Numbers`, `Reorder Pages`, `Rotate Pages`, `Extract Pages`, `Crop PDF`, `Header & Footer`.
  - **Optimize (6):** `Compress PDF`, `Flatten PDF`, `Repair PDF`, `Compare PDFs`, `Remove Blanks`, `Batch PDF Tool`.
  - **Convert (8):** `Scan Document` (`make-pdf`), `Photos to PDF`, `PDF to Images`, `PDF to Word`, `Word to PDF`, `Slides to PDF`, `Make Searchable` (`ocr`), `Extract Images`.
  - **Secure (7):** `Verify Signatures`, `Lock PDF`, `Unlock PDF`, `Edit Doc Info`, `Strip Doc Info`, `Clear Comments`, `Deep Sanitize`.
- **Video & Audio Studio (`CREATOR_TOOLS_CATALOG` = 14 catalog tools + 1 uncatalogued route):**
  - `Compress Video`, `Trim & Split`, `Convert Format`, `Extract Audio`, `Video to GIF`, `Fix Volume` (`audio-normalizer`), `Resize for Reels` (`aspect-ratio-pad`), `Burn Subtitles`, `Privacy Scrub` (`metadata-scrubber`), `Merge Video & Audio`, `Join Clips` (`video-merger`), `Batch Download` (`playlist-batch`), `Extract Frames` (`thumbnail-extractor`), `Get Transcript` (`transcript-extractor`), plus uncatalogued `/tools/direct-helper`.
  - Plus **4 unimplemented Audio roadmap cards** (`UPCOMING_AUDIO_MODULES`: `stem-splitter`, `voice-denoise`, `waveform-trimmer`, `podcast-master`).
- **AI Studio & Copilot (`/ai`, docked in `PdfCanvasViewer.tsx`, `/m`, `/app`):**
  - 5 runtime paths: `tier0-offline`, `webgpu-local` (`@mlc-ai/web-llm`, `@huggingface/transformers`), `desktop-ollama`, `lan-mesh`, `byok-cloud` (`gemini`, `openai`, `anthropic`, `openrouter`, `groq`).
  - ReAct agent loop (`lib/ai/v3/agent-loop.ts`), Pyodide sandbox, local hybrid BM25 + RRF RAG (`lib/ai/local-rag.ts`), regex PII masking, SSRF-hardened web search/fetch (`apps/api/src/routes/ai.ts`, Next App Router `/api/v1/ai/*`), recipe planner (`13` PDF actions), voice STT/TTS.

---

## 3. Baseline Category Coverage Summary

| Domain | Catalog Count (Baseline) | Actual Engine Readiness | Key Strategic Gaps |
| :--- | :---: | :--- | :--- |
| **PDF & Documents** | 38 | High (`pdf-lib`, `pdfjs-dist`, `qpdf-run`, `tesseract.js`) | Non-destructive `Edit PDF` redaction bug; missing PDF/A converter, standalone Table/Excel/Markdown/Quiz/Translate tools, Excel->PDF, HTML->PDF |
| **Video** | 14 (shared w/ Audio) | Mixed (Desktop `ffmpeg` works; Browser WASM partial; API `queue.service` missing 6 studio ops + `CONCAT_VIDEO`) | Broken `CONCAT_VIDEO`, missing `split_60s` backend/local ZIP, no crop/rotate/speed/reverse/silence-cut/AI-clips/screen-recorder/EDL timeline editor |
| **Audio** | 5 shared audio-capable | Basic (extract & loudnorm only) | No EQ, compressor, denoise/de-echo, stem split, silence/filler cutter, joiner, pitch/speed, or waveform DAW editor |
| **Images** | 0 standalone | Missing (only PDF image convert & video frame grab) | Entire Image Studio missing (compress, convert, crop, resize, filters, BG removal, EXIF strip, palette, SVG trace, batch) |
| **Everyday Utilities** | 0 standalone | Missing (internal QR/zip/checksum helpers only) | Text, Developer (JSON/JWT/Base64/Regex/SQL), File/Archive (ZIP bomb-safe/hash/diff), Productivity (QR/Barcode/Unit/Date/Timezone) utilities missing |
| **Universal Workspace & Workflows** | Partial (`opened-artifact.tsx` + `pdf/workspace.ts` + `PdfBatchTool`) | Partial (IndexedDB active files + PDF batch only) | No cross-domain Project/Version DAG model, no visual Workflow Builder, no multi-domain local Batch Centre |
