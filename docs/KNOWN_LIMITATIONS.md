# MUXARO Known Engineering Limitations & Platform Boundaries

This document explicitly lists architectural constraints and feature limitations observed in the current build so expectations remain grounded in reality.

## 1. Browser WASM Memory & Single-Thread Limits

- **32-Bit WASM Address Space**: In-browser `ffmpeg.wasm` and `qpdf-run` operate inside a ~2 GB WebAssembly linear memory ceiling. Multi-hundred-megabyte 4K videos processed purely inside mobile or browser WebViews can fail with OOM; large videos should use Tier 2 (MUXARO Desktop `.exe` native FFmpeg) or Tier 3 (`apps/api` Node worker).
- **Audio & Video Codec Coverage in Web Audio / WASM**: While `decodeAudioFile` automatically invokes `FFmpegWorkerClient` when `AudioContext.decodeAudioData` rejects exotic containers, ultra-long multi-hour tracks decoded into raw 32-bit float PCM inside Web Audio consume ~10 MB/minute (stereo 44.1 kHz).

## 2. Audio Stem Separation Method

- `/tools/audio/stem-splitter` performs real stereo Mid/Side channel cancellation (`(L+R)*0.5` center mix vs `L-R` stereo sides) and Biquad crossover filtering (`<260 Hz` low bed, `>2.6 kHz` high air). Because it uses deterministic Web Audio DSP rather than a 150 MB+ neural Demucs checkpoint in the browser, center-panned bass/kick frequencies remain partially audible inside center stems and heavily stereo-reverberated vocals carry residual side energy.

## 3. Document Conversions & PDF/A Compliance

- **PDF/A Archival (`convertPdfToPdfA`)**: Injects valid ISO XMP PDF/A-1b / PDF/A-2b conformance metadata streams cleanly with `pdf-lib`, and surfaces explicit audit checks via `validatePdfACompliance`. Deep archival re-embedding of missing legacy Type1/non-embedded system fonts or ICC CMYK color profile conversion requires server-side Ghostscript/veraPDF validation if strict legal archive certification is mandated.
- **PDF to PowerPoint (`pdfToPptxDeck`) & Excel (`buildXlsxFromTables`)**: Builds standards-compliant OOXML `.pptx` and `.xlsx` packages directly in browser memory. Highly complex multi-column scanned forms rely on prior OCR text alignment before table detection yields clean column grids.

## 4. Platform-Specific Capture & AI Availability

- **Screen Recording (`getDisplayMedia`)**: Supported natively on Chromium/Edge/Firefox desktop browsers and Electron desktop hosts; Android WebView (`Capacitor`) does not expose browser tab screen sharing via `getDisplayMedia` without native `MediaProjection` extensions.
- **Offline Whisper STT**: `Xenova/whisper-tiny` via `@huggingface/transformers` downloads quantized weights on first use (cached thereafter in browser Cache Storage / IndexedDB), so one initial online session (or Desktop `whisper-cli.exe` model pack installation) is required before fully air-gapped transcription.
