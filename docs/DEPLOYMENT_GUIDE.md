# MUXARO Build & Deployment Guide

This repository builds three deployment targets from the shared Next.js frontend (`apps/web`): Static Web / PWA, Windows Desktop Portable `.exe` (`apps/desktop`), and Android Capacitor `.apk` (`apps/mobile`), plus an optional Node Express backend (`apps/api`).

## 1. Prerequisites

- Node.js 20+ and npm
- Java JDK 17/21 (`JAVA_HOME`, Android Studio JBR at `C:\Program Files\Android\Android Studio\jbr` on Windows) + Android SDK Build-Tools for APK release signing
- Keystore configured in `apps/mobile/android` for `assembleRelease` signing

## 2. Verification Before Packaging

Run from repository root `d:\yt doenlord`:

```powershell
npm --prefix apps/web run lint
npm --prefix apps/web run test:ai
npm --prefix apps/web run test:ai-evals
```

Run Hallmark UI craft linting across `apps/web` and export the static bundle:

```powershell
node apps/web/scripts/export-static.mjs
```

## 3. Windows Portable Desktop Executable (`apps/desktop`)

1. Ensure `apps/web` static export finishes cleanly (`apps/web/out`).
2. Compile Electron TypeScript, sync web assets to `apps/desktop/web-dist`, and package portable binary:

```powershell
npm --prefix apps/desktop run build
```

Output executable: `apps/desktop/release/MUXARO-Studio-Windows-x64.exe` (bundles `dist/`, `web-dist/`, and `bin/` with `yt-dlp.exe` and `ffmpeg`).

## 4. Signed Android Release APK (`apps/mobile`)

1. Point `JAVA_HOME` to a valid JDK 17+ / Android Studio JBR:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
```

2. Sync exported web bundle and Capacitor native configuration:

```powershell
npm --prefix apps/mobile run prepare:www
npx --prefix apps/mobile cap sync android
```

3. Build and verify the release APK:

```powershell
apps\mobile\android\gradlew.bat -p apps\mobile\android assembleRelease
apksigner verify --print-certs apps\mobile\android\app\build\outputs\apk\release\app-release.apk
```

Output APK: `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

## 5. Optional Express Media Worker (`apps/api`)

When deploying web cloud fallback features (`CONCAT_VIDEO`, server FFmpeg jobs, playlist downloads):

```powershell
npm --prefix apps/api run build
npm --prefix apps/api run start
```

Ensure `ffmpeg` and `ffprobe` are installed on the host `PATH` and Turnstile/origin settings are configured cleanly.
