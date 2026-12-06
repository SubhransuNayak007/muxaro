# MUXARO — Competitive Intelligence Research Report

> **Research Date:** 2026-12-04  
> **Verification Method:** Live unauthenticated Chromium browser inspection (`squoosh.app`, `audiomass.co`, `ilovepdf.com`, `sejda.com`, `kapwing.com/tools`) + verified official feature documentation lookup (`search_web`) + MCP tool availability check.

---

## 1. MCP & Inspection Environment Findings

- **Playwright Live Chromium Inspection (`browser` subagent):** All 5 unblocked public competitor tool directories loaded cleanly (`HTTP 200`, zero CAPTCHA/Turnstile bypass):
  - `https://squoosh.app/` & `https://squoosh.app/editor`
  - `https://audiomass.co/`
  - `https://www.ilovepdf.com/`
  - `https://www.sejda.com/`
  - `https://www.kapwing.com/tools`
- **Postman MCP (`postman_postman`):** Authenticated and verified active (`username: subhransu-nayak-418`) for API workspace & contract verification.
- **Mobbin MCP (`mobbin_mobbin`):** Blocked on paid-plan limit (previously recorded limitation; worked around via live Chromium competitor inspection instead).
- **SonarQube / Cloudflare / Vercel / Zapier MCPs:** Require external sign-in/instance credentials; local TypeScript, lint, Vitest/Node tests, Hallmark `sloplint.mjs`, and Playwright Chromium E2E cover local verification.

---

## 2. Platform-by-Platform Verified Findings

### A. PDF Platforms (Smallpdf, iLovePDF, PDFgear, Adobe Acrobat, Sejda)
- **Navigation & Discovery (`ilovepdf.com`, `sejda.com` verified live):**
  - `iLovePDF` pairs high-frequency top links (`Merge`, `Split`, `Compress`) with a categorized mega-menu + horizontal filter tabs (`Workflows`, `Organize`, `Optimize`, `Convert`, `Edit`, `Security`, `PDF Intelligence`), plus a dedicated `Create a workflow` builder (`/user/workflows`) and mobile drawer + 1-column card stack at `375px`.
  - `Sejda` elevates intent-specific micro-utilities as distinct tools (`Alternate & Mix`, `Split by bookmarks`, `Split in half`, `Split by size`, `Bates Numbering`, `N-up`, `Deskew`, `Flatten`, `Remove annotations`).
  - `PDFgear` differentiates by offering OCR, Redaction, Extract, and AI PDF Chat free without strict daily limits on desktop; `Smallpdf` & `iLovePDF` gate OCR, Redaction, PDF/A, AI Summarize, Translate, and PDF-to-Markdown behind Pro/Intelligence tiers.
- **Mobile PDF UX Benchmarks:**
  - Thumb-zone primary CTAs (`Select PDF` + Drive/Dropbox secondary actions), explicit size/privacy expectations upfront, sticky bottom convert/save CTA, bottom-sheet configuration instead of cramped desktop dropdowns, and inline **Next Step** cross-tool chaining after export (`Compress -> Sign -> Word`).

### B. Image Platforms (`squoosh.app` verified live, plus Photopea / Remove.bg / Clipdrop)
- **Live Inspected `squoosh.app` Pattern:**
  - Full-bleed checkered transparency canvas with vertical draggable split-screen comparison divider (left = Original/Side A, right = Re-encoded/Side B).
  - Floating bottom-center zoom/rotate/smoothing utility bar + per-side compact inspector cards exposing real encoder knobs (`MozJPEG` quality/chroma/progressive/quantization, `AVIF` quality/subsample/effort, `WebP` lossless/effort/alpha quality, `Resize` method/preset/aspect-lock, `Reduce palette` colors/dithering).
  - Real-time byte-size & `%` reduction readout (`2.79 MB / 0%` vs `862 kB / -69%`) tied directly to instant client-side `blob:` download FABs.
- **Competitor Breadth (`Photopea`, `Remove.bg`, `Clipdrop`):** Background removal with soft edge refinement, image resize/crop/collage presets (Passport, Social media), vector SVG tracing, EXIF inspection/stripping, palette extraction, before/after comparison, and bulk image optimization.

### C. Audio Platforms (`audiomass.co` verified live, plus Adobe Podcast / Auphonic / Descript / Moises / LALAL.AI)
- **Live Inspected `audiomass.co` Pattern:**
  - Single-window dark DAW workstation: top menu (`File`, `Edit`, `Effects`, `View`) + secondary transport strip (`00:00:000` playhead, copy/paste/cut/silence, `Start / End / Duration` exact range boxes).
  - Full-width interactive stereo (`L` / `R`) waveform timeline + horizontal/vertical zoom controls + live real-time dB peak meter (`-Inf` to `0 dB`).
  - **19 DSP Effects** (`Gain`, `Fade In/Out`, `Noise Reduction`, `Parametric EQ`, `Graphic EQ (20-band)`, `Compressor`, `Normalize`, `Hard Limiter`, `Delay`, `Distortion`, `Reverb`, `Speed/Pitch`, `Playback Rate`, `Reverse`, `Invert`, `Remove Silence`), each opening with a **live `Preview` toggle**, `Presets` dropdown, and `Undo/Redo` stack before committing to `Export` (`MP3 bitrate`, `WAV`, `FLAC`, Mono/Stereo, whole vs selection).
- **AI Audio Leaders (`Adobe Podcast`, `Auphonic`, `Moises`, `LALAL.AI`):** One-click speech enhancement & de-echo, EBU R128 loudness normalization, silence/hum cleanup, stem separation (Vocals / Drums / Bass / Other), and transcript-driven editing + filler removal (`um`, `uh`).

### D. Video Platforms (`kapwing.com/tools` verified live, plus VEED / Descript / Clipchamp / Clideo)
- **Live Inspected `kapwing.com/tools` Pattern:**
  - Separates featured high-signal workflow cards (`Video Editor`, `Add Subtitles`, `Translate`, `Resize Video`, `Convert`, `Add Audio`) and categorized sidebar navigation (`Video Editing`, `Subtitle/Translate/Transcribe`, `AI Generators`, `Audio Tools`, `Convert & Compress`, `Image & GIF`) from long-tail A-Z entries — avoiding directory clutter.
  - Strategic AI/workflow capabilities across `Kapwing` / `VEED` / `Descript`: `AI Clip Maker` (long-form -> portrait/square/landscape social clips), `Trim with Transcript` (non-destructive EDL cutting from words/sentences), `Remove Silences` (`Smart Cut` with adjustable dB threshold & padding), `Screen & Webcam Recorder`, `Auto-Subtitles` & translation, `Scene Detection`, `Dubbing`.

### E. Everyday Utility Platforms (`TinyWow`, `123APPS`, `CloudConvert`)
- High-frequency, zero-friction daily utilities: Text cleanup/diff/counters, Developer formatters (JSON/CSV/XML/SQL/Base64/JWT/UUID/Regex/Timestamp/Cron/Hash), Archive ZIP/GZIP create & safe extract, Checksum/Duplicate finders, QR/Barcode generators & readers, Unit/Date/Timezone/Password tools — all best executed locally without ads, CAPTCHAs, or uploading sensitive credentials.
