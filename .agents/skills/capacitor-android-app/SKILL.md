---
name: capacitor-android-app
description: Capacitor 7 Android hybrid WebView app engineering workflow for MUXARO Mobile (`apps/mobile`), covering static export sync, Android 15 (API 35) edge-to-edge, WebView security, permissions, and APK builds.
---

# Capacitor Android App (MUXARO Mobile)

Use this project-local skill alongside the global `android-cli`, `edge-to-edge`, `android-intent-security`, `android-permissions-security`, `anr-audit-and-fix`, `android-profiler`, `r8-analyzer`, and `play-policy-insights` skills when building or auditing `apps/mobile`.

## Stack & Project Configuration
- **App ID & Shell**: `app.muxaro.studio` (`apps/mobile/capacitor.config.json`), `webDir: "www"`, `androidScheme: "https"`.
- **Android SDK Targets**: `minSdkVersion = 23`, `compileSdkVersion = 35`, `targetSdkVersion = 35`, AGP `8.7.2` (`apps/mobile/android/variables.gradle`, `apps/mobile/android/build.gradle`).
- **Capacitor Plugins**: `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/haptics`, `@capacitor/share`, `@capacitor/splash-screen`, `@capacitor/status-bar`.
- **Manifest Permissions & Providers** (`apps/mobile/android/app/src/main/AndroidManifest.xml`):
  - `INTERNET`, `CAMERA` (`required="false"`), `RECORD_AUDIO`, `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="28"`).
  - `FileProvider` exported=`false`, `grantUriPermissions="true"`.
  - Single-task `.MainActivity` (`launchMode="singleTask"`, `exported="true"`).

## Build & Sync Workflow
1. Prepare offline PDF/OCR/font vendor assets in `apps/web` (`npm run prepare:pdf`).
2. Run isolated static export (`STATIC_EXPORT=1`) so `/m/` routes generate into `apps/web/out`.
3. Sync web bundle into Capacitor (`apps/mobile`):
   - `npm run prepare:www` (`scripts/sync-www.mjs` copies `apps/web/out` -> `apps/mobile/www` and injects the `/m/` history guard on root `index.html`).
   - `npx cap sync android`
   - Verify plugins with `npx cap ls`.
4. Compile debug APK (`apps/mobile/android`):
   - Ensure `ANDROID_HOME` or `apps/mobile/android/local.properties` (already in `.gitignore`) points to an SDK containing `platforms/android-35`, `build-tools/35.0.1`, and `platform-tools`.
   - Run `gradlew.bat assembleDebug` (or `npm run build:apk` from `apps/mobile`).

## Engineering Guardrails
- **Android 15 Edge-to-Edge (`targetSdkVersion = 35`)**: Always handle system bar / safe-area insets (`env(safe-area-inset-*)` and StatusBar styling) so bottom docks and headers never overlap navigation or cutout areas.
- **Permission Hygiene**: Prompt for `CAMERA` / `RECORD_AUDIO` / media access just-in-time on user action and surface explicit error states if denied; avoid broad legacy storage permissions beyond `maxSdkVersion="28"`.
- **WebView & Intent Safety**: Keep external links and `FileProvider` URIs strictly scoped, validate `http://`/`https://` targets before opening external intents, and keep main-thread work off the WebView UI thread to avoid ANRs during PDF/OCR/WASM tasks.
- **Anti-AI-Slop UI Gate**: Validate `apps/web/app/m` and mobile studio UI components with `@media (hover: hover)`, instant `:focus-visible`, `prefers-reduced-motion`, and Hallmark `sloplint.mjs`.
