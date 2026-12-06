# MUXARO — Existing Tool Matrix (Baseline 52 Catalog Tools + Extra Routes)

> **Audit Date:** 2026-12-04  
> **Statuses:** `Working` (verified end-to-end), `Partial` (works on some platforms/modes, broken/missing in others), `Broken` (fails execution on core path), `Missing` (placeholder only).

## 1. Video, Audio & Media Tools (`CREATOR_TOOLS_CATALOG` = 14 + Extra)

| Tool Name | Category | Route | Status | Frontend Component | Backend / Worker | Underlying Engine | Input | Output | Known Errors / Gaps |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Convert Format | Core | `/tools/media-converter` | **Working** | `ConvertTool` | `POST /api/v1/jobs` / `FFmpegWorkerClient` / Desktop | FFmpeg.wasm / Native FFmpeg | Video/Audio/URL | MP4, MKV, WebM, MOV, MP3, etc. | `/api/v1/jobs` disabled on static web without API URL |
| Trim & Split | Compress & Trim | `/tools/video-trimmer` | **Partial** | `VideoTrimmerPage` + `StudioToolShell` | `runLocalLosslessTrim` / `TRIM_SPLIT` | FFmpeg.wasm / Desktop FFmpeg | Video file / URL | Trimmed clip / (ZIP) | `split_60s` unimplemented; `TRIM_SPLIT` missing in `apps/api` |
| Compress Video | Compress & Trim | `/tools/video-compressor` | **Partial** | `VideoCompressorPage` + `StudioToolShell` | Desktop `main.ts` / WASM `tier1-local` | Native FFmpeg / FFmpeg.wasm | Video file / URL | Target-MB MP4/MKV | Rejected by `apps/api` `createJobRequestSchema`; `tier1-local` assumes 30s dur |
| Extract Audio | Creator & Audio | `/tools/audio-extractor` | **Working** | `ExtractAudioTool` | `FFmpegWorkerClient.extractAudio` / `EXTRACT_AUDIO` | FFmpeg.wasm / Native FFmpeg | Video/Audio/URL | MP3, WAV, FLAC, M4A, AAC | WASM path ignores mono/fade/trim/loudnorm UI toggles |
| Video to GIF | Creator & Audio | `/tools/video-to-gif` | **Partial** | `VideoToGifPage` + `StudioToolShell` | Desktop `main.ts` / WASM `tier1-local` | Native FFmpeg / FFmpeg.wasm | Video file / URL | GIF / Animated WebP | Missing in `apps/api`; WASM skips `palettegen` & trim flags |
| Fix Volume | Creator & Audio | `/tools/audio-normalizer` | **Partial** | `AudioNormalizerPage` + `StudioToolShell` | Desktop `main.ts` / WASM `tier1-local` | FFmpeg `loudnorm` | Audio/Video/URL | Normalized MP3/WAV/M4A | Missing in `apps/api` `createJobRequestSchema` & `queue.service` |
| Resize for Reels | Creator & Audio | `/tools/aspect-ratio-pad` | **Partial** | `AspectRatioPadPage` + `StudioToolShell` | Desktop `main.ts` / WASM `tier1-local` | FFmpeg scale/crop/boxblur | Video file / URL | 9:16/1:1/4:5 MP4 | Missing in `apps/api`; WASM ignores blur & crop modes |
| Burn Subtitles | Creator & Audio | `/tools/subtitle-burner` | **Partial** | `SubtitleBurnerPage` + `StudioToolShell` | Pure JS `shiftSubtitlesLocal` / Desktop `main.ts` | Native FFmpeg / JS SRT parser | Video + SRT/VTT | Hardsub MP4 / shifted SRT | `burn` mode unsupported in `apps/api` and APK WASM fallback |
| Privacy Scrub | Inspect & Batch | `/tools/metadata-scrubber` | **Partial** | `MetadataScrubberPage` + `StudioToolShell` | `runLocalScrubMetadata` / Desktop `main.ts` | FFmpeg `-map_metadata -1` | Video/Audio/URL | Clean MP4/MP3/MKV | `/tools/metadata/inspect` missing in `apps/api` & `main.ts` |
| Merge Video & Audio | Core | `/tools/audio-video-merger` | **Working** | `MergeTool` | `FFmpegWorkerClient.merge` / `/api/v1/tools/merge` | FFmpeg.wasm / Native FFmpeg | Video + Audio | Muxed MP4/MKV/WebM/MOV | Desktop lacks `/api/v1/tools/merge` (relies on fallback to `/jobs`) |
| Join Clips | Core | `/tools/video-merger` | **Broken** | `VideoMergerPage` | `CONCAT_VIDEO` route | None implemented | Multiple clip URLs | Intended merged MP4 | `CONCAT_VIDEO` unimplemented in `queue.service`, `main.ts`, `tier1-local` |
| Batch Download | Inspect & Batch | `/tools/playlist-batch` | **Partial** | `BatchTool` (`/batch-processing`, `/playlist-processing`) | `apps/api` `batches.ts` + `playlists.ts` | `yt-dlp` + STORE ZIP | Playlist/Multi-URL | `.zip` of media | Requires `apps/api`; no Desktop/local file multi-batch |
| Extract Frames | Inspect & Batch | `/tools/thumbnail-extractor` | **Partial** | `ThumbnailExtractorPage` | Local Canvas / `api.probeUrl` | HTML5 Canvas / yt-dlp probe | Video file / URL | PNG / JPG frame | `/tools/thumbnails/download` Download link returns 404 |
| Get Transcript | Inspect & Batch | `/tools/transcript-extractor` | **Partial** | `TranscriptExtractorPage` | Desktop `/tools/transcripts/{inspect,extract}` | `yt-dlp` VTT/SRT | Video URL | SRT, VTT, TXT | Desktop EXE only; missing in `apps/api` |
| MUXARO Direct | Uncatalogued | `/tools/direct-helper` | **Partial** | `DirectHelperPage` | Chrome MV3 Ext + `stream-engine` | WebCodecs / `media-splicer` / OPFS | Media URL | Streamed MP4/WebM | Depends on Chromium WebCodecs / CORS extension |
| Audio Roadmap Cards | Placeholder | Non-linked cards | **Missing** | `AudioRoadmapBand.tsx` / `ToolsCatalogGrid.tsx` | None | None | Audio | Stems/Denoise/Trim/Master | Teaser cards only (`UPCOMING_AUDIO_MODULES`) |

---

## 2. PDF Studio Tools (`PDF_TOOLS_CATALOG` = 38 Tools, all at `/tools/pdf/[tool]`)

| Category | Slugs (`tools-catalog.ts`) | Status | Engine | Known Defects / Limits |
| :--- | :--- | :--- | :--- | :--- |
| **Create (3)** | `invoice`, `receipt`, `quote` | **Working** | `pdf-lib` (`business-docs.ts`) + PDF.js preview | Solid; Thermal-80mm + A4/Letter + Tax math |
| **Edit (14)** | `view`, `merge`, `split`, `make-fillable`, `sign`, `watermark`, `delete-pages`, `page-numbers`, `reorder`, `rotate`, `extract`, `crop`, `header-footer` | **Working** | `pdf-lib` + `pdfjs-dist` + `jsqr` | Tested; `Crop` has vector + raster purge option |
| **Edit (1 Partial)** | `edit` (`PdfEditorWorkspace`) | **Partial** | `pdf-lib` (`applyEditsAndSignaturesToPdf`) | **Critical Defect:** `redact` & `whiteout` only draw opaque rectangles over existing text streams instead of scrubbing underlying text objects |
| **Optimize (6)** | `compress`, `flatten`, `repair`, `compare`, `remove-blank-pages`, `batch` | **Working** | `qpdf-run` + `pdf-lib` + `pdfjs-dist` + `compare-engine.ts` + `jszip` | Solid; `PdfBatchTool` covers 18 PDF ops -> ZIP |
| **Convert (8)** | `make-pdf`, `image-to-pdf`, `pdf-to-jpg`, `pdf-to-word`, `word-to-pdf`, `powerpoint-to-pdf`, `ocr`, `extract-images` | **Working** | Tesseract.js, `@aiden0z/pptx-renderer`, `pdf-lib`, `jszip`, Canvas | Images only accept browser-decodable raster formats (HEIC/TIFF rejected); `.pptx` complex SmartArt flattened to bitmap |
| **Secure (7)** | `verify-signatures`, `protect`, `unlock`, `metadata`, `remove-metadata`, `remove-annotations`, `sanitize` | **Working** | `qpdf-run` AES-128/256 + WebCrypto CMS/PKCS#7 + `pdf-lib` | Clean (`inspectHiddenFingerprints` + deep raster sanitize option) |
