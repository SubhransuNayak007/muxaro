# MUXARO Tool QA & Verification Report

This report records only directly observed verification outcomes across the clean-slate v2 MUXARO redesign build (`96` cataloged entries in `apps/web/lib/tools-catalog.ts`, `151` statically built Next.js pages).

## 1. Automated Unit, Security, and AI Verification

| Suite | Coverage | Result |
| --- | --- | --- |
| `apps/web/lib/__tests__/expansion-engines.test.mjs` | Text stats/case/line diff/URL extraction, JSON/CSV/SQL/JWT/Cron/SHA-256/Code128 SVG/Unit math, adversarial ZIP-slip path traversal block (`..\\..\\e\\evil.sh`), typed DAG `validateWorkflowChain` + built-in templates, 96-route catalog uniqueness & zero roadmap check | `5/5` Passed (`0` fail, `0` skipped) |
| `apps/web/lib/ai/__tests__/*.test.mjs` (`test:ai`) | SSRF private CIDR/loopback block, SSE provider scrubbing, ReAct loop + HITL confirmation, RAG & intent normalization | `18/18` Passed (`0` fail, `0` skipped) |
| `apps/web/lib/ai/evals/run-eval.mjs` (`test:ai-evals`) | AI workflow planning evaluation suite | `8/8` Passed (`100%`) |
| Hallmark Floor (`sloplint.mjs --scope app --tier floor`) | Scanned v2 design-system, Chat, PDF, Video NLE, Studio shell, hooks, and navigation components | `0` FAIL, `0` WARN |

## 2. Playwright End-to-End Browser Verification

### A. `verify_expansion_e2e.mjs` (`127.0.0.1` Static Export + COOP/COEP)
- **25-Route Responsive & Runtime Sweep (`320px`, `375px`, `1280px`)**:
  `/`, `/m`, `/app`, `/tools`, `/tools/pdf`, `/tools/pdf/redact`, `/tools/pdf/pdfa`, `/tools/pdf/table-extract`, `/tools/pdf/compare`, `/tools/image`, `/tools/image/compress`, `/tools/image/background-remove`, `/tools/image/exif`, `/tools/utilities`, `/tools/utilities/dev-suite`, `/tools/utilities/archive-suite`, `/tools/audio-editor`, `/tools/audio/stem-splitter`, `/tools/speech-studio`, `/tools/video-editor`, `/tools/screen-recorder`, `/tools/video-silence-remover`, `/tools/video-crop-resize`, `/tools/batch-centre`, `/tools/workflows` -> **`25/25` OK (`0` JS/hydration errors, `0` horizontal overflows)**.
- **Functional Flows Verified End-to-End in Chromium**:
  - `imageCompress`: PNG input processed cleanly to downloadable `sample-e2e.webp`.
  - `pdfSmartRedact`: Custom keyword marked, permanently burned via `2.0x` raster redaction + QPDF purge, and post-verified: `"Post-redaction verification passed: 0 target terms extractable from exported PDF text layer."`
  - `workflowPipeline`: Validated compatibility matrix, caught intentional `pdf -> audio` wiring mismatch (`"Incompatible Workflow Wiring"`), and executed 2-step `PDF Compress + Export Markdown` producing downloadable `sample-e2e.md`.
  - `catalogDiscovery`: Confirmed zero roadmap/upcoming placeholders on `/tools` (`hasRoadmapText: 0`) and live `Images` / `Utilities & Workflows` section filtering.

### B. `e2e_verify.mjs` v2 UI Redesign & Regression Suite
- **6 Viewports (`320px`, `360px`, `375px`, `390px`, `430px`, `1280px`)**: `0` horizontal overflows, `0` console/page errors.
- **18 Regression & v2 UI Flows** (`mobileHeaderTruthful`, `mobileChatDockGapOk`, `mobileSetTabListener`, `mobilePdfRedesignOk`, `mobileStudioSuiteFiltersOk`, `mobileVaultOk`, `geminiGlowAndStepsTriggered`, `chatPersistedAcrossReload`, `mobile320pxClean`, `videoTrimmerCompleted`, `subtitleBurnerAutoHydrated`, `pdfFloatingPillUnclipped`, `mobilePdfPagesDrawerWorks`, `pdfEditAutoHydrated`, `mobileVideoStudioV2Ok`, `toolsSectionUrlSynced`, `toolsTokenizedSearchHit`, `desktopAppV2Ok`): **18/18 `true`**.

## 3. Native Target Verification

- **Signed Android APK (`app-release.apk`)**: `npm --prefix apps/mobile run prepare:www` + `npx cap sync android` synced the final v2 offline static bundle and all 8 Capacitor plugins; `gradlew.bat assembleRelease` compiled cleanly (`47,463,815` bytes); `apksigner verify --print-certs` verified v1 and v2 signatures (`CN=MUXARO Studio`, SHA-256 `1fe540d6...6456`).
- **Windows Portable Desktop EXE (`MUXARO-Studio-Windows-x64.exe`)**: Rebuilt cleanly via `electron-builder --win portable --x64` (`208,970,879` bytes) bundling the final v2 `out/` assets and native binaries (`ffmpeg.exe`, `ffprobe.exe`, `yt-dlp.exe`).
- **Verification Scope Note**: All Playwright browser flows executed against the exported static production bundle (`apps/web/out`) over local `127.0.0.1` HTTP with COOP/COEP headers; live on-device Android APK launch via ADB and launching the rebuilt `.exe` process via CDP were not re-run in this session.
