# MUXARO — Feature Dependency Map

> **Audit Date:** 2026-12-04  

---

## 1. Shared Runtime & Engine Dependency Graph

```
UI Tool Workspaces (apps/web/components/*)
 ├── Universal Workspace & File Continuity
 │    ├── OpenedArtifactProvider (lib/opened-artifact.tsx, IndexedDB muxaro_session_store)
 │    ├── Local Output History (lib/pdf/workspace.ts, IndexedDB muxaro-local-workspace)
 │    └── Streaming Write Sink (lib/opfs/*, public/sw-stream.js, native-bridge.ts)
 ├── PDF & Document Engine (lib/pdf/*)
 │    ├── pdf-lib + @pdf-lib/fontkit + @fontsource/{inter,plus-jakarta-sans,jetbrains-mono,merriweather}
 │    ├── pdfjs-dist (/vendor/pdfjs/) — layout extraction, canvas rendering, operator list fonts
 │    ├── qpdf-run WASM (/vendor/qpdf/) — AES-128/256 encrypt/decrypt, lossless compress, repair
 │    ├── tesseract.js + @tesseract.js-data/eng (/vendor/tesseract/) — OCR & searchable PDF layers
 │    ├── jspdf + html2canvas + @aiden0z/pptx-renderer — PPTX/ODP & HTML/Markdown PDF exports
 │    ├── jszip + qrcode + jsqr — batch ZIP packaging, QR generation & QR split dividers
 │    └── WebCrypto SubtleCrypto — SHA-256 hashes & CMS/PKCS#7 RSA/ECDSA signature verification
 ├── Video & Audio Processing Engines
 │    ├── tier1-local.ts + lib/ffmpeg/* (/ffmpeg/, /workers/ffmpeg-worker.js) — FFmpeg.wasm client/APK
 │    ├── Browser Web Audio DSP (planned lib/audio/audio-engine.ts) — EQ, Compressor, Denoise, Silence/Stem DSP
 │    ├── Browser MediaRecorder / WebCodecs (stream-engine/, capture screen/webcam)
 │    ├── apps/desktop/src/main.ts — Native ffmpeg.exe, ffprobe.exe, yt-dlp.exe, whisper-cli, piper
 │    └── apps/api/src/services/queue.service.ts + turboflow.service.ts — Server-side yt-dlp + FFmpeg + R2/disk
 ├── Image & Everyday Utility Engines (New Phase 1 Modular Core)
 │    ├── lib/image/image-engine.ts — Canvas/ImageBitmap, Convolution kernels, Exif APP1 parser/stripper, SVG tracer
 │    └── lib/utilities/utility-engine.ts — Text/Dev/Archive (path-traversal/bomb-safe ZIP)/Code128/Crypto/Cron/Regex
 └── AI Copilot & Agent Orchestration (lib/ai/*)
      ├── model-router.ts -> tier0-offline / webgpu-local (@mlc-ai/web-llm) / desktop-ollama / lan-mesh / byok-cloud
      ├── @huggingface/transformers (all-MiniLM-L6-v2 embeddings + whisper-tiny STT)
      ├── local-rag.ts (BM25 + RRF) + pii-detector.ts + table-extractor.ts
      ├── agent-executor.ts + recipe-planner.ts + v3/{agent-loop,tool-dispatcher,unified-executor,code-sandbox,mcp-client}
      └── apps/api/src/routes/ai.ts + apps/web/app/api/v1/ai/* (SSE proxy, SSRF-guarded search/fetch, MCP relay)
```

---

## 2. Critical Cross-Cutting Dependencies

1. **COOP/COEP (`same-origin` / `require-corp`)**: Required on `/tools/:path*` and `/(ffmpeg|workers|vendor)/:path*` for `SharedArrayBuffer` in multi-threaded FFmpeg.wasm. Note: static Capacitor APK (`file://` or `capacitor://localhost`) falls back automatically to single-threaded or native execution where COOP/COEP isn't active (`ffmpeg-engine.ts`).
2. **Next.js Static Export (`apps/web/scripts/export-static.mjs`)**: Produces `apps/web/out` for both **Desktop Electron (`web-dist/`)** and **Android Capacitor (`www/`)**. Every new route (`/tools/image/[tool]`, `/tools/utilities/[tool]`, `/tools/workflows`, `/tools/batch-centre`, etc.) **MUST** be client-rendered statically without server-only Next runtime requirements and dynamically load heavy engines (`{ ssr: false }`).
3. **Sync Hydration Boundary**: Client-only environment detectors (`sessionStorage` via `getNativeRuntimeModeSync()`, `window.muxaroDesktop`, `window.Capacitor`) must only affect UI inside `useEffect` (post-mount), never inside `useState` initializers (preventing React `#418`).
4. **Desktop & API Tool Parity**: Every catalog tool referencing cloud/native execution (`CONCAT_VIDEO`, `COMPRESS_TARGET`, `TRIM_SPLIT`, `ASPECT_RATIO_PAD`, `VIDEO_TO_GIF`, `AUDIO_NORMALIZE`, `BURN_SUBTITLES`, `SCRUB_METADATA`) depends on matching contracts in `packages/contracts`, `apps/api/src/services/queue.service.ts`, `apps/desktop/src/main.ts`, and local browser fallback `tier1-local.ts`.
