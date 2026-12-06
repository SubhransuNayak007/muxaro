# MUXARO — Current Architecture (`d:\yt doenlord`)

> **Audit Date:** 2026-12-04  
> **Source of Truth:** Direct codebase inspection across `apps/*`, `packages/*`, `security/*`.

---

## 1. Monorepo Layout

- `apps/web` (`@muxaro/web`): Next.js `16.4.6` App Router frontend + static export builder (`scripts/export-static.mjs`) + Next App Router AI endpoints (`/api/v1/ai/*`) + Cloudflare Pages Functions (`/functions/api/v1/*`, health/credits/jobs proxy).
- `apps/api` (`@muxaro/api`): Fastify `5.12.8` API server exposing `/api/v1/{health,status,analyse,probe,download,downloads,jobs,batches,playlists,tools,uploads,tunnel,auth,account,me,usage,entitlements,rewards,admin,ai}`.
- `apps/desktop` (`@muxaro/desktop`): Electron `35.2.0` shell (`src/main.ts`, `src/preload.ts`) starting an embedded `127.0.0.1` HTTP server over static `web-dist/` and executing local native binaries (`bin/ffmpeg.exe`, `ffprobe.exe`, `yt-dlp.exe`, `whisper-cli`, `piper`) + local Ollama/LM Studio/llama.cpp bridging.
- `apps/mobile` (`@muxaro/mobile`): Capacitor `7.4.4` Android wrapper syncing static `apps/web/out` via `scripts/sync-www.mjs` to `/m/` entry with custom native Java plugins (`MuxaroMediaPlugin.java`, etc.).
- `apps/media-worker` (`@muxaro/media-worker`): Fastify `5.2.1` + `archiver` worker skeleton for out-of-process jobs.
- `packages/config`, `packages/contracts`, `packages/db`, `packages/entitlements`, `packages/network`, `packages/shared`, `packages/source-adapters`, `packages/chrome-extension`, `security/`: shared schemas (`zod`), SSRF/token/FFmpeg sanitizers (`@vyro/security`), DB adapters, Chrome MV3 CORS bridge.

---

## 2. Frontend Execution & Routing Stack

- **Shell Routes**:
  - `/` (`HomeWorkspace.tsx`): Web landing + media URL omnibox + quick directory.
  - `/m` (`MobileStudioShell.tsx`): Mobile/APK shell with bottom floating dock (`FloatingMobileDock.tsx`) across `Studio`, `Tools`, `AI`, `Files`.
  - `/app` (`DesktopAppShell.tsx`): Desktop workstation shell inside Electron.
  - `/ai` (`WebAiWorkspace.tsx`): Dedicated AI workspace with `MuxaroCopilotPanel.tsx`, `VoiceOrbOverlay.tsx`, `TraceInspectorDrawer.tsx`.
  - `/tools` (`ToolsCatalogGrid.tsx`): Unified catalog grid with search + section filters.
  - `/tools/pdf/[tool]` (`PdfToolRenderer.tsx` + `PdfToolShell.tsx`): Dynamic-imported 38 client-side PDF tools (`ssr: false`).
  - `/tools/<video-audio-slug>` (`StudioToolShell.tsx` / specialized pages + `UnifiedToolWorkspace.tsx`): Video/Audio/Playlist/Direct tools.
  - `/settings`: Engine, AI provider keys (device AES-GCM / sessionStorage), LAN host, and runtime diagnostics.

---

## 3. State, Continuity & Storage Layers

| Layer | Technology | Keys / DB Names | Role & Current Constraint |
| :--- | :--- | :--- | :--- |
| **Cross-Tool File Handoff** | IndexedDB + React Context (`lib/opened-artifact.tsx`) | `muxaro_session_store` -> `active_files` | Holds up to 8 session files in memory, persists up to 4 files `<= 28 MB` across navigations/reloads; currently lacks project/lineage/version graph |
| **Output History** | IndexedDB (`lib/pdf/workspace.ts`) | `muxaro-local-workspace` -> `outputs` | Stores up to 50 derived outputs with SHA-256 deduplication and filename versioning `(2)`, `(3)` |
| **Streaming Large Writes** | OPFS + File System Access API + Service Worker (`lib/opfs/*`, `public/sw-stream.js`) | `/sw-stream-download/`, `/muxaro-stream/` | Streams large downloads without exhausting JS heap; `sw-stream.js` does not cache offline app shells |
| **AI Chat & Memory** | `localStorage` + IndexedDB (`lib/ai/chat-history.ts`, `lib/ai/v3/memory-dreamer.ts`) | `muxaro_chat_db_v1`, `muxaro_ai_settings_v3` | Dual-written session history, per-session drafts, rich card metadata, encrypted/session BYOK keys |
| **Backend Database** | `node:sqlite` (`apps/api/src/db/database.ts`) + legacy Drizzle (`packages/db`) | `.muxaro-data/muxaro.db` (23 tables) | Split-brain when `routes/jobs.ts` touches `@muxaro/db` mock/PG while `batches.ts` & `queue.service.ts` use `node:sqlite` |

---

## 4. Security Architecture

- **Web Headers (`apps/web/next.config.mjs`)**: Strict COOP (`same-origin`) + COEP (`require-corp`) on `/tools/:path*` and `/(ffmpeg|workers|vendor)/:path*` for `SharedArrayBuffer` / FFmpeg.wasm; `X-Frame-Options: DENY`, `nosniff`, strict HSTS.
- **API & AI Security**: `@vyro/security` (`ssrf-guard.ts`, `ffmpeg-sanitizer.ts`, `rate-limiter.ts`, `token-signer.ts`); backend `/api/v1/ai/{search,fetch,mcp}` resolves DNS (`dns.lookup(..., { all: true })`) and blocks loopback/RFC1918/ULA/link-local `169.254.169.254` and manual-redirect bypasses; Pyodide executes AI Python snippets inside an isolated Web Worker sandbox (`public/workers/pyodide-worker.js`).
- **Known Architectural Gap**: PDF `Edit PDF` blackout boxes render visually on top of page streams without stripping underlying text objects (`pdf-document.ts:2910-2918`), unlike the AI Copilot's rasterizing redactor (`lib/ai/pii-detector.ts`).
