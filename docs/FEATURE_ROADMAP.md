# MUXARO — Prioritised Feature Roadmap (Scored by Impact / Cost / Feasibility)

> **Audit Date:** 2026-12-04  
> **Scoring Rubric (Section 20):** Frequency (`20`) + Practical Value (`20`) + Competitive Parity (`15`) + Differentiation (`15`) + Feasibility (`10`) + Affordability (`10`) + Reliability/Legal (`10`) = `100`.  
> **Complexity:** `XS` / `S` / `M` / `L` / `XL`.

---

## Phase 0 — Stability & Core Bug Fixes (Priority 95–100)

| Feature / Fix | Score | Complexity | Engine / Dependencies | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| Destructive PDF Redaction in `Edit PDF` + `/tools/pdf/redact` | 98 | M | `pdf-document.ts`, `ocr-engine`, `pii-detector.ts` | Redacted text produces 0 extractable chars via `pdfjs-dist` `getTextContent()` |
| Fix `CONCAT_VIDEO` (`Video Merger`), `split_60s` (`Video Trimmer`), API Schema & Tool Handlers | 97 | M | `tier1-local.ts`, `apps/desktop/src/main.ts`, `apps/api/src/services/queue.service.ts`, `packages/contracts` | Multi-clip merge, 60s ZIP split, thumbnail download, metadata inspect work end-to-end |
| Desktop `/api/v1/probe` HTTP 400 classification & Rate-limit `/playlists/jobs` alignment | 92 | XS | `apps/desktop/src/main.ts`, `apps/api/src/app.ts` | Bad user URL returns clean 400 instead of 500 |

---

## Phase 1 — Core Everyday, Image & Media Utilities (Priority 80–94)

| Feature | Score | Complexity | Engine | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| Image Studio (`14` tools incl. Squoosh Split Compressor, Convert, Resize, Crop, Filters, Watermark, EXIF Strip, Palette, Image->SVG, Compare, Collage, Social/Passport, BG Remove, Batch) | 93 | L | Canvas, ImageBitmap, Convolution, JPEG APP1 parser, `jszip`, `pdf-lib` | Real binary/SVG/PDF/ZIP outputs, live split view on Compress/Compare, zero server dependency |
| Everyday Utilities Suite (`Text`, `Developer`, `File/Archive w/ ZIP-slip & bomb protection`, `Productivity QR/Barcode/Unit/Date/Password`) | 90 | M | Pure TS, `Crypto.subtle`, `jszip`, `CompressionStream`, `qrcode`, `jsqr`, `Code128` SVG | Every utility tested w/ edge cases; no network leakage of pasted tokens |
| Video Core Utilities (`video-crop-resize`, `video-speed-reverse`, `gif-to-video`) | 85 | M | `tier1-local.ts` (FFmpeg.wasm) + Desktop FFmpeg + API | Real cropped/rotated/sped/reversed MP4 outputs + session handoff |

---

## Phase 2 — Advanced PDF & Document Intelligence (Priority 82–92)

| Feature | Score | Complexity | Engine | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| PDF Table Extractor + `PDF -> Excel (.xlsx)` + `Excel/CSV -> PDF` | 91 | M | `extractTablesFromPdf`, pure-JS OOXML ZIP builder/parser | Valid `.xlsx`, `.csv`, `.json`, and structured PDF tables |
| `PDF/A Archival Converter & Validator` (`/tools/pdf/pdfa`) | 87 | M | `pdf-lib`, XMP packet + sRGB OutputIntent + JS/Action strip | Validates XMP PDF/A metadata & outputs compliant archival PDF |
| `PDF -> Markdown` + `PDF -> PowerPoint (.pptx)` + `HTML/MD/TXT -> PDF` | 86 | M | `pdfjs-dist`, pure-JS OOXML `.pptx` zip builder, Markdown/HTML parser | Page-cited Markdown, slide `.pptx`, styled PDF |
| `PDF Translator`, `PDF Quiz Generator`, & AI Clause Diff in `Compare PDFs` | 84 | M | `model-router.ts` (`tier0` / `webgpu` / `ollama` / `byok`) + `compare-engine` | Grounded page citations + graceful offline/local model support |

---

## Phase 3 — Professional Audio Ecosystem (Priority 82–90)

| Feature | Score | Complexity | Engine | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| Audio Effects Studio & DSP Engine (EQ, Dynamic Compressor, Noise/Echo Reduce, Normalize, Pitch/Speed, Reverse, Fade, Joiner, Metadata/Waveform) | 89 | L | `OfflineAudioContext`, Biquad/Compressor DSP, IEEE WAV + FFmpeg.wasm MP3/FLAC | Real processed audio playback + downloadable MP3/WAV/FLAC |
| Interactive Audio Waveform Editor (`/tools/audio-editor`) w/ Live Preview & Undo/Redo | 88 | L | HTML5 Canvas stereo waveform, Web Audio auditioning, dB meter, state history | Interactive range trim/cut/FX + undo/redo + selection/whole export |
| Vocal/Instrumental Separator (`/tools/stem-splitter`), Silence/Filler Remover (`/tools/silence-remover`), & Speech/Podcast Studio (`/tools/speech-studio`) | 84 | M | M/S Stereo matrix & bandpass DSP, RMS frame energy detector, Whisper STT + TTS + SRT/VTT/DOCX | Converts all 4 `UPCOMING_AUDIO_MODULES` into real working routes |

---

## Phase 4 — Advanced Video Workflows & Editor (Priority 78–89)

| Feature | Score | Complexity | Engine | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| Screen & Webcam Recorder (`/tools/screen-recorder`) | 88 | M | `getDisplayMedia` + `getUserMedia` + Canvas PiP + `MediaRecorder` | Captures screen/cam/mic w/ pause/resume & saves straight to active workspace |
| Smart Silence Remover, Scene Detector & Auto-Chapter/Clip Generator (`/tools/video-silence-remover`) | 84 | M | Web Audio energy framing + scene diff canvas + FFmpeg trim/concat EDL | Previews detected cuts/clips before user confirms export |
| Lightweight Video Timeline & Transcript-Driven EDL Editor (`/tools/video-editor`) | 82 | XL | HTML5 Video preview + Multi-track EDL + Whisper transcript + single-pass FFmpeg export | Non-destructive cut/reorder/text overlay/speed/mute w/ undo & autosave |

---

## Phase 5 & 6 — Universal Workspace, Batch Centre, Visual Workflow Builder & Release QA (Priority 90–98)

| Feature | Score | Complexity | Engine | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| `UnifiedWorkspaceEngine` (IndexedDB + OPFS Project/File Graph & Version Lineage) + AI Tool Registry Sync | 95 | L | IndexedDB, OPFS, SHA-256, `opened-artifact.tsx`, `ai/tool-registry.ts` | Assets keep stable IDs, hashes, lineage & auto-hydrate compatible tools |
| Central Multi-Domain Batch Processing Centre (`/tools/batch-centre`) | 92 | M | Unified `job-orchestrator.ts` + per-file isolation + `jszip` | Concurrent batch runs with per-item retry/cancel & partial success ZIP |
| Visual Typed DAG Workflow Builder (`/tools/workflows`) | 90 | L | Typed I/O compatibility validator, preset templates, sequential executor | Validates node compatibility, runs PDF/Image/Audio/Video chains, exports outputs |
| Mobile-First Shell/Nav Refinement, Security/Perf QA & Android APK + Windows EXE Build | 96 | M | Hallmark Floor, Playwright multi-viewport (`320–1280px`), Gradle Release, Electron Builder | `0` console/page errors, `0` overflows, verified `app-release.apk` & portable `.exe` |
