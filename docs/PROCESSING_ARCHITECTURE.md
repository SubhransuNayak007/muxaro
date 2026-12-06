# MUXARO Processing Architecture

MUXARO executes document, image, audio, video, and utility pipelines across four isolation tiers, keeping sensitive media local whenever browser APIs or native desktop binaries can handle the task without server round-trips.

## 1. Execution Tiers

| Tier | Runtime Surface | Primary Engines | Used For |
| --- | --- | --- | --- |
| **Tier 0 (Pure Browser JS / DOM / Web Audio)** | `apps/web/lib/pdf/*`, `lib/image/image-engine.ts`, `lib/audio/audio-engine.ts`, `lib/utilities/utility-engine.ts` | `pdf-lib`, `pdfjs-dist`, Canvas / OffscreenCanvas, Web Audio `OfflineAudioContext`, `jszip`, `qrcode`, `jsqr` | PDF merge/split/sign/annotate/compare/PDF-A/XLSX/PPTX/Markdown, image resize/crop/WebP/EXIF strip/background removal/collage, WAV encoding, 10-band EQ, silence detection, text/dev utilities |
| **Tier 1 (In-Browser WebAssembly Workers)** | `apps/web/lib/ffmpeg/ffmpeg-client.ts`, `public/workers/ffmpeg-worker.js`, `qpdf-run`, `tesseract.js` | `FFmpegWorkerClient` (`ffmpeg.wasm`), `qpdf-run`, Tesseract OCR, Transformers.js (`Xenova/whisper-tiny`) | Video crop/rotate/speed/reverse/GIF-to-MP4/trim/silence jump-cuts, MP3/FLAC/AAC/OGG encoding, QPDF orphan stream purge & PDF optimization, offline Whisper STT, OCR |
| **Tier 2 (Desktop Electron Native Engine)** | `apps/desktop/src/main.ts` | Native `ffmpeg-static`, `yt-dlp.exe`, `ffprobe`, Whisper.cpp / Piper / Windows SAPI | High-bitrate multi-clip video merges (`CONCAT_VIDEO`), 60s split ZIP (`writeStoreZipFile`), format probing (`/api/v1/probe`), large-file transcoding bypassing 32-bit browser WASM memory ceilings |
| **Tier 3 (Optional Express + Queue API)** | `apps/api/src/*` (`services/queue.service.ts`, `routes/tools.ts`, `routes/jobs.ts`) | Node Express server, `QueueService`, `STUDIO_TOOL_ALIASES` | Remote fallback processing, URL media probing, playlist ZIP jobs, and SSE job state updates when running in web-hosted mode |

## 2. Audio DSP & Speech Chain (`apps/web/lib/audio/audio-engine.ts`)

1. `decodeAudioFile` uses browser `AudioContext.decodeAudioData` with automatic `FFmpegWorkerClient` fallback (decoding `.mkv`, `.avi`, `.opus`, or uncommon containers to `pcm_s16le` `.wav` first).
2. `processAudioBufferOffline` chains non-blocking `OfflineAudioContext` nodes:
   - Stereo Mid/Side (`vocals-center` `(L+R)*0.5`, `instrumental-sides` `L-R`) and Biquad crossover bands (`drums-bass-low` `<260Hz`, `high-air` `>2.6kHz`)
   - Voice cleanup chain (`85 Hz` high-pass filter + selectable `50/60 Hz` hum notch + `-2 dB` low shelf + `3.2 kHz` clarity presence boost)
   - 10-band graphic EQ (`EQ_BANDS_HZ`: 31 Hz to 16 kHz)
   - `DynamicsCompressorNode`, fade-in/out linear envelopes, sample reversal, and peak normalization (`-1 dB` / `-3 dB`)
3. `encodeAudioBufferToWavBlob` emits a clean PCM16 RIFF WAV buffer; `exportAudioBuffer` either returns WAV directly or invokes `FFmpegWorkerClient` for MP3 (`libmp3lame`), FLAC, AAC, or OGG with ID3 tags.

## 3. Video & Image Pipelines

- **Images (`apps/web/lib/image/image-engine.ts`)**: `compressOrConvertImage`, `resizeAndCropImage`, `applyImageFiltersAndWatermark`, `removeImageBackground` (floodfill color-key delta tolerance + edge feathering), `stripImageExifClean` (canvas re-encode purge), `extractImagePalette`, `traceImageToSvg`, `compareImagesDiff`, `createImageCollage`, and `convertImagesToSinglePdf`.
- **Video (`apps/web/lib/tier1-local.ts` + `VideoTimelineEditor.tsx`)**: Local trim/60s split, concat demuxer/filter fallback, crop/rotate/flip/scale, speed/reverse (`setpts` + chained `atempo`), GIF-to-MP4, `MediaRecorder` screen/cam/mic capture (`app/tools/screen-recorder/page.tsx`), Web Audio silence scan + FFmpeg concat jump-cuts (`app/tools/video-silence-remover/page.tsx`), and canvas-rendered PNG text overlays overlaid cleanly without fontconfig dependencies in WASM.

## 4. COOP/COEP & Static Export Discipline

- `apps/web/next.config.mjs` attaches `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers on `/tools/:path*` and `/(ffmpeg|workers|vendor)/:path*` for WebAssembly worker execution while alias-stubbing Node-only modules (`sharp$: false`, `onnxruntime-node$: false`).
- Static builds (`STATIC_EXPORT=1`) compile every `[tool]` route cleanly via `generateStaticParams()` across PDF (`/tools/pdf/[tool]`), Image (`/tools/image/[tool]`), Audio (`/tools/audio/[tool]`), and Utilities (`/tools/utilities/[tool]`).
