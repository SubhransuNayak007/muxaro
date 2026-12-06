---
name: muxaro-app-division
description: MUXARO App Division engineering workflow and verification guide for Electron Desktop (apps/desktop), Capacitor Android (apps/mobile), and shared studio UI shells (apps/web/app/app, apps/web/app/m).
---

# MUXARO App Division Workflow

Use this project-local skill when working strictly inside MUXARO's client app division (`apps/desktop`, `apps/mobile`, `apps/web/app/app`, `apps/web/app/m`, and shared offline native bridges/PDF assets). Combine it with installed global skills (`electron-development`, `android-cli`, `android-dev`, `android_ui_verification`, `hallmark`, `webapp-testing`).

## Scope & Ownership Boundaries
- **Desktop Workstation (`apps/desktop`)**:
  - Main process & local IPC/HTTP bridge: `apps/desktop/src/main.ts`, `apps/desktop/src/preload.ts`
  - Packaged binaries (`apps/desktop/bin`): `ffmpeg.exe`, `ffprobe.exe`, `yt-dlp.exe`
  - Web bundle copy script: `apps/desktop/scripts/copy-web.mjs` copies `apps/web/out` -> `apps/desktop/web-dist` and verifies `ffmpeg-static` in `apps/desktop/bin`.
  - Electron loads `http://127.0.0.1:<localPort>/app/` (`DesktopAppShell` via `apps/web/app/app/page.tsx`).
- **Android Mobile App (`apps/mobile`)**:
  - Capacitor config: `apps/mobile/capacitor.config.json` (`appId: app.muxaro.studio`, `webDir: www`, `androidScheme: https`).
  - Android native project: `apps/mobile/android` (`minSdkVersion = 23`, `compileSdkVersion = 35`, `targetSdkVersion = 35`, AGP `8.7.2`).
  - Sync script: `apps/mobile/scripts/sync-www.mjs` copies `apps/web/out` -> `apps/mobile/www` and injects `window.history.replaceState(null, '', '/m/')` into root `index.html` (`desktop-home.html` backup) to avoid Capacitor `html5mode` redirect loops.
- **Offline Assets Required Before Static Bundle**:
  - `apps/web`: `npm run prepare:pdf` copies PDF.js (`public/vendor/pdfjs`), QPDF (`public/vendor/qpdf`), Tesseract OCR + `eng.traineddata` (`public/vendor/tesseract`), and local fonts (`public/vendor/fonts`).

## Mandatory Guardrails
1. **Desktop Electron Security**: Keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, and validate `http://`/`https://` URLs before passing to `yt-dlp`/`ffmpeg`.
2. **Static Export Isolation**: Static exports for Desktop/Mobile must run with `STATIC_EXPORT=1` cleanly without leaving broken `.next` server state if local web dev/start runs concurrently (`apps/web/scripts/export-static.mjs`).
3. **4K / High-Res Extraction**: Ensure Desktop & Web extractors detect available JS runtimes (`deno`, `node`), avoid legacy `player_client` overrides that downgrade YouTube streams to 360p format 18, and pass `--concurrent-fragments 16` + `--http-chunk-size 10M` + explicit `videoFormatId`/`targetResolution`.
4. **Desktop AI / Voice Pack Resilience**: Separate voice pack install errors (`packError`) from microphone permission errors (`voiceError`), stringify structured `{ code, message }` error objects before rendering, and pass explicit `provider` + `apiKey` on BYOK requests without forwarding Ollama model IDs to cloud providers.
5. **UI / Hallmark Compliance**: Preserve `:focus-visible`, `prefers-reduced-motion` (`motion-safe:`/`motion-reduce:`), touch-safe `@media (hover: hover)` micro-interactions, zero `transition: all`, and crisp dark/light token contrast.

## Verification Commands
```powershell
# 1. Refresh offline PDF WASM/font assets
Set-Location "d:\yt doenlord\apps\web"
npm run prepare:pdf
npm run lint

# 2. Typecheck Desktop main/preload
Set-Location "d:\yt doenlord\apps\desktop"
npm run build:ts

# 3. Export static bundle & sync Desktop / Mobile shells
Set-Location "d:\yt doenlord\apps\web"
node scripts/export-static.mjs
Set-Location "d:\yt doenlord\apps\desktop"
npm run prepare:web
Set-Location "d:\yt doenlord\apps\mobile"
npm run prepare:www
npx cap ls
```
