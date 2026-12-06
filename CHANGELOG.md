# Changelog

All notable changes to **MUXARO** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
