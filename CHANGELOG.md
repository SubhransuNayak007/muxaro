# Changelog

All notable changes to **MUXARO** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **Non-Linear Multi-Track Video Studio (`apps/web/components/video-v2`, `apps/web/lib/video`):**
  - Premiere Pro 4-quadrant workstation layout on desktop and CapCut-inspired slide-up docked workspace on mobile (`412x915`).
  - Magnetic timeline engine (`timeline-math.ts`) with snap, drag-move, edge trim, razor split, and ripple gap removal; multi-source FFmpeg filter graph builder (`video-studio-engine.ts`) with chroma key, zoom/pan, `afftdn` noise suppression, 5-band EQ, AI Magic Cut silence removal, viral highlight scoring, text-based transcript editing, teleprompter &amp; Speaker Coach (`speaker-coach.ts`), SRT/VTT/TXT subtitle export, and procedural audio synthesis.
- **Neural + Smart-Matte Background Remover (`apps/web/lib/image/image-worker-ops.ts`, `ImageStudioWorkspace.tsx`):**
  - Upgraded to `briaai/RMBG-1.4` (`wasm`, `q8`) with `Xenova/modnet` fallback inside Web Workers, direct `RawImage` pixel pass, bilinear matte upsampling, soft S-curve edge refinement, local fringe decontamination, Sobel-barrier smart-matte fallback, transparent checkerboard preview, and PNG/WebP output selector.
- **Browser Worker RPC &amp; Honest Feedback Pipeline (`apps/web/lib/processing`, `HonestProgressCard.tsx`):**
  - Offloaded PDF (`pdf-worker-ops.ts`) and Image (`image-worker-ops.ts`) workloads to dedicated Web Workers with monotonic progress, real ETA tracking, and zero-copy ISOBMFF `moov` box metadata scrubbing (`isom-scrub.ts`).

### Changed &amp; Fixed
- **Home Workbench &amp; Studio Preview (`HeroOmnibox.tsx`, `HeroInteractiveStage.tsx`, `app/page.tsx`, `globals.css`):**
  - Replaced fullscreen drag overlay on `/` with a focused pill-only highlight inside the Omnibox with zero text overlap.
  - Upgraded Studio Preview to 6 interactive tabs (`Video Studio`, `Remove Background`, `Compress PDF`, `Compress Video`, `Audio &amp; Whisper`, `PDF to Excel`) with deterministic `[data-studio-appearance]` tokens so both Light and Dark views render with high contrast independent of host theme.
  - Removed redundant bottom padding above `<Footer>` on `/` to eliminate the white horizontal gap in mobile dark mode.
- **Security &amp; Dependency Lockfile Remediation:**
  - Updated `zod` (`^4.6.7`), `drizzle-orm` (`^0.45.4`), `electron` (`^45.7.0`), and added `pnpm-workspace.yaml` / npm `overrides` (`cross-spawn`, `tar`, `minimatch`, `glob`, `esbuild`, `css-what`) so `npm audit` and `pnpm audit` pass with `0` vulnerabilities across all workspace apps and packages.
  - Switched `Cross-Origin-Embedder-Policy` to `credentialless` (`next.config.mjs`, `public/_headers`) so `SharedArrayBuffer` remains active alongside HuggingFace/jsDelivr WASM model fetches.
  - Hardened `apps/api/src/routes/tunnel.ts` (`ssrfSafeFetch` options), `apps/api/src/routes/uploads.ts` (`validateSafePath`, `MAX_MULTIPART_PARTS = 10_000`), and Next.js `/api/v1/*` rate-limit headers (`resetAfterSec`).
- **GitHub Home Alignment, Security Remediation &amp; 4K Product Film:**
  - Updated `assets/branding/muxaro-hero-v3.svg` and refreshed `assets/screenshots/*` (`homepage.png`, `bento-workbench.png`, `media-studio.png`, `mobile-studio.png`) to match the Apple Editorial Workbench UI, showcasing the single flagship 4K English product film (`assets/animations/muxaro-product-film-4k-en.mp4`).
  - Eliminated remaining CodeQL SSRF and URL/entity-decoding findings via IP-pinned `ssrfSafeNodeRequest` / `sendDesktopPinnedRequest` (`apps/web/lib/ai/server/ssrf-guard.ts`, `apps/web/app/api/v1/media/{download,mux}/route.ts`, `apps/web/lib/platform-extractors.ts`, `apps/web/lib/social/post-fetch.ts`, `apps/api/src/routes/analyse.ts`, `apps/desktop/src/main.ts`), aligned `apps/media-worker/src/__tests__/server.test.ts` scratch directory isolation, and removed synthetic secret false positives for Trivy (`apps/web/lib/ai/suggestions.ts`, `SecuritySchemaDevPanel.tsx`, `.github/gitleaks.toml`, `.trivyignore.yaml`).

---

## [3.0.0] - 2026-12-06

### Added
- **Unified 634-Tool Local-First Studio Workbench (`apps/web`):**
  - Expanded from 52 to **634 live utilities** across **11 specialized suites**: Video & Audio (`51`), PDF Engineering (`87`), Image & Cutout (`93`), Data & JSON/YAML/CSV (`38`), Dev & Security (`110`), Design & 3D STL (`66`), Social (`19`), Text & Markdown (`69`), Calculators (`82`), and Workflows & Core (`19`).
  - Added Interactive Studios 6-card Bento Workbench (`HomeInteractiveBento.tsx`) featuring live target-size bitrate calculation, container stream-copy remuxing, image payload savings estimation, and zero-upload Quick-Route detection.
  - Added dedicated **Resume Builder (`/tools/resume-builder`)** and **Multi-ATS Resume Checker (`/tools/ats-checker`)** (`apps/web/lib/resume/`): 7 weighted scoring rubrics, 6 Enterprise ATS parser simulators (`Workday`, `Greenhouse`, `Lever`, `Oracle Taleo`, `iCIMS`, `SAP SuccessFactors`), bullet impact coach, PDF/DOCX/LaTeX/RenderCV YAML/JSON Resume/Reactive Resume importers & vector exporters.
  - Added **One-Link Bio & Linktree Builder (`/tools/one-link`)**, **Screen Recorder (`/tools/screen-recorder`)**, **Audio & Video DAW Editors (`/tools/audio-editor`, `/tools/video-editor`)**, **Speech Studio (`/tools/speech-studio`)**, and **`/about`** engineering overview page.
- **3-Mode Adaptive Glass Engine (`apps/web/lib/glass-mode.ts` & `components/glass/`):**
  - User-selectable **Eco** (zero-blur maximum battery performance, default), **Frost** (hardware backdrop blur), and **Liquid Glass** (WebGL2 lens refraction physics) with smooth custom pill sliders (`AdaptiveRangeSlider`) and independent intensity controls in `/settings`.
- **ReAct Agent Harness v4 & Persistent Copilot (`apps/web/lib/ai/` & `apps/api/src/routes/copilot.ts`):**
  - Added multi-turn ReAct agent harness (`agent-harness.ts`), Verbal Reflexion duplicate-call recovery, Pyodide Python WASM sandbox, `.docx`/PDF/CSV structural ingestion (`document-ingestion.ts`), prompt-injection approval gates, and optional Postgres/SQLite Copilot persistence (`003_copilot_persistence.sql`).
- **GitHub Showcase & Media Assets:**
  - Added 20-second 1080p60 showcase films (`assets/animations/muxaro-v3-film.mp4`, `muxaro-v3-promo.mp4`), lightweight README preview animation (`assets/animations/muxaro-v3-demo.gif`), `muxaro-hero-v3.svg` banner, refreshed `architecture.svg`, live interface screenshots, and `docs/README.md`.

### Changed
- Rebuilt static web bundle (`apps/web/out`) powering the updated **Windows Portable `.exe`** (`apps/desktop`) and **Android `.apk`** (`apps/mobile`).
- Fixed `AdaptiveRangeSlider` native input chrome overflow, `HomeInteractiveBento` chip alignment and preview density, and Footer navigation links across desktop and mobile viewports.
- Upgraded `apps/mobile` with dark-mode Material styling (`values-night/styles.xml`), hardened network security config, and Capacitor 7 sync.

---

## [2.0.0] - 2026-11-27

### Added
- **Smart Intent, Entity Memory & Semantic Routing (`apps/web/lib/ai/`):**
  - `intent-normalizer.ts`, `workspace-memory.ts`, `intent-router.ts`, `semantic-router.ts`, and `local-rag.ts` (`Xenova/all-MiniLM-L6-v2` `q8` WebGPU/WASM).
- **100% Offline Cross-Platform Voice Stack:**
  - `speech-engine.ts` & `VoiceOrbOverlay.tsx` with `<20 ms` barge-in, Windows `whisper.cpp`/`Piper` bridge (`apps/desktop`), and Android `MuxaroAiPlugin` / `MuxaroMediaPlugin` (`apps/mobile`).
- **Unified Studio & Governance:**
  - 52 core PDF & Media utilities, Next.js 16 static export, Apache-2.0 clean-room notices.

---

## [0.1.0] - 2026-11-18

- Initial Fastify 5 API, media worker, SSRF/security package, TurboFlow priority queue, and Next.js Web workspace release.
