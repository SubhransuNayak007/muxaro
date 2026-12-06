# MUXARO Performance & Build Telemetry Report

All build times, bundle outputs, and verification runs below were observed directly against the final clean-slate v2 source state (`2026-12-04`).

## 1. Web Compilation & Static Bundle Metrics

| Stage / Command | Observed Duration / Count | Result |
| --- | --- | --- |
| `npm --prefix apps/web run lint` (`tsc --noEmit` + style/path guard) | Clean pass | Passed (`0` errors) |
| `node apps/web/scripts/export-static.mjs` (`STATIC_EXPORT=1` webpack production build) | Compile: `22.8s`; TypeScript check: `14.5s`; Static pages (`151/151`): `5.3s`; RSC aliases: `147` | Passed |
| `node --test apps/web/lib/__tests__/expansion-engines.test.mjs` | `5/5` tests passed | Passed |
| `npm --prefix apps/web run test:ai` | `18/18` tests passed | Passed |
| `npm --prefix apps/web run test:ai-evals` | `8/8` evals (`100%`) | Passed |

## 2. Deliverable Package Sizes

| Target | Artifact Path | Exact File Size | Notes |
| --- | --- | --- | --- |
| **Android Signed APK** | `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` | `47,463,815` bytes (~45.27 MB) | `gradlew.bat assembleRelease` finished in `32s`; bundles offline static `out/` + 8 Capacitor plugins; verified with `apksigner verify` |
| **Windows Portable Desktop EXE** | `apps/desktop/release/MUXARO-Studio-Windows-x64.exe` | `208,970,879` bytes (~199.29 MB) | Bundled Electron 35 + v2 static bundle + native `ffmpeg.exe`, `ffprobe.exe`, `yt-dlp.exe` |

## 3. UI & Viewport Verification Timing

- `verify_expansion_e2e.mjs`: Swept 25 core and expansion routes across 3 viewports (`320x640`, `375x812`, `1280x800`) + executed 4 functional E2E workflows (`imageCompress` -> `.webp`, `pdfSmartRedact` verified 0 text hits, `workflowPipeline` DAG validation + `.md` execution, `/tools` catalog section switching) with `0` horizontal overflows and `0` page/console errors.
- `e2e_verify.mjs`: Swept `/`, `/m`, `/app`, `/tools`, `/tools/pdf` across 6 viewports (`320px` to `1280px`) and `18/18` regression & v2 UI flows (`0` overflows, `0` console/page errors).

## 4. Known Runtime Notes

- First-run `ffmpeg.wasm` or `Xenova/whisper-tiny` WASM initialization caches worker binaries and model weights locally; subsequent runs reuse cached assets.
- `apps/api` Node queue endpoints (`CONCAT_VIDEO`, `TRIM_SPLIT`, `COMPRESS_TARGET`, etc.) were extended in TypeScript but have not been runtime-executed inside a deployed server container in this Windows workstation session (`apps/api` lacks local `node_modules/.bin/tsc`).
