# MUXARO World-Class Product PRD and Execution Plan

**Status:** Draft for decision  
**Date:** 2026-12-12  
**Product:** MUXARO — local-first PDF, media, image, data, developer, career, and AI workspace  
**Primary live surface:** https://muxaro.vercel.app/  
**Planning horizon:** 12 months, with a 12-week stabilization and category-leadership tranche first

## 1. Executive decision

MUXARO should stop optimizing for the biggest tool count and optimize for the highest percentage of users who complete a real job successfully on the first attempt.

The product should be positioned as:

> **The private workbench for files and media: drop something in, get the right workflow, finish the job locally, and keep a verifiable record of what happened.**

The first 12 weeks should focus on six hero workflows:

1. Compress, convert, and share a video.
2. Edit, redact, sign, and export a PDF.
3. Clean, caption, and export a spoken video or podcast.
4. Compress, resize, remove a background, and export an image.
5. Inspect, clean, transform, and export CSV/JSON data.
6. Ask Copilot to plan a multi-step file workflow, then review and approve it.

Everything else must support discovery, retention, or a clear niche. A tool that is listed but not tested, understandable, accessible, and export-correct is not a product win.

## 2. Research boundary and confidence

### Directly verified

- The live homepage describes local-first PDF, media, and AI studios, shows a universal drop area, and exposes Copilot and the tool directory.
- The live directory currently advertises **636 browser-local tools**.
- The live directory exposes these visible suite counts: Video 21, PDF 87, Audio 30, Images 93, Data 38, Dev 110, Design 66, Social 20, Text 69, Calculators 82, Utilities 20.
- The live PDF hub presents 87 tools and labels most as browser-local/offline; several items are explicitly marked Beta.
- The live Video Studio entry exposes a file-first workflow for MP4/WebM/MOV/MKV with quick links to trim, compress, subtitles, silence removal, and screen recording.
- The live Copilot surface exposes local processing, sample workflows, web-research toggle, plan/verify toggle, voice controls, and runtime/settings access.
- The public homepage and tool directory are visually clean, calm, and privacy-led, but the above-the-fold experience can be obstructed by privacy UI and the catalog is denser than a job-oriented user needs.

### Repo-reported, not independently certified in this plan

The repository contains useful engineering and QA reports, but they are self-authored claims. They are not treated as proof until reproduced in a clean build and recorded in CI. The repo also contains a dated matrix that calls out partial or broken paths, including multi-clip video merging, split-to-60-second output, destructive PDF redaction, and the absence of a full audio editor. The live count and the older repo baseline do not match. That discrepancy is a P0 product-truth problem.

### Research limitations

- No authenticated competitor workflows were tested.
- No paid plan, sign-in, upload, or account creation was used.
- No user interviews, analytics export, or support-ticket dataset was available.
- Competitor feature lists were checked against public official pages, not private implementation details.

Confidence is **high** for public-surface and information-architecture findings, **moderate** for competitor workflow comparisons, and **low** for current end-to-end readiness of every MUXARO tool until the clean-build test matrix is rerun.

## 3. Brutally honest scorecard

Scores are strategic judgments on the user outcome, not claims of scientific measurement. Re-score after task-based testing.

| Dimension | MUXARO now | JellyKit | iLovePDF | Adobe Acrobat | CapCut / VEED |
|---|---:|---:|---:|---:|---:|
| Privacy and local-first story | 9 | 9 | 4 | 5 | 4 |
| Breadth of utility coverage | 9 | 9 | 6 | 7 | 6 |
| Tool discovery for a first-time user | 6 | 9 | 9 | 8 | 8 |
| PDF core workflow depth | 6 | 5 | 9 | 10 | 1 |
| Video editing depth | 4 | 3 | 1 | 3 | 9 |
| Audio editing depth | 4 | 2 | 1 | 5 | 8 |
| Image workflow depth | 6 | 8 | 4 | 5 | 8 |
| Cross-tool chaining | 5 | 6 | 8 | 9 | 8 |
| Mobile ergonomics | 6 | 8 | 8 | 8 | 10 |
| Trust, proof, and maturity signals | 5 | 7 | 9 | 10 | 8 |
| Accessibility confidence | 6 | 7 | 7 | 8 | 7 |
| **Overall first-job success confidence** | **5.5** | **8** | **8.5** | **9** | **8.5** |

The harsh conclusion: MUXARO is already unusually broad, but breadth currently outruns proof. It is closer to a powerful toolkit than a best-in-class product. Do not market “world’s best” until the product can publish task-level success rates, error rates, export verification, and honest platform support.

## 4. Competitor lessons to adopt without copying code

### JellyKit: discovery and zero-friction intake

JellyKit publicly emphasizes “drop anything,” browser-local processing, no sign-up, no install, recents, favorites, a command-search pattern, and hundreds of small single-purpose URLs. Its visible navigation is organized by categories such as Images, PDF, Data, Developer, Text, Design, Files, Utilities, Business, Social, Security, and Media. Adopt the information architecture: universal drop, direct tool URLs, favorites, recent items, intent-first quick actions, and strong category facets. Do not copy branding, text, visual assets, or implementation.

### iLovePDF: workflow packaging

iLovePDF groups work by jobs such as organize, optimize, convert, edit, secure, and intelligence, and makes high-frequency actions obvious. It also exposes workflow concepts and clear next steps. Adopt “what do you want to finish?” entry points, chained next-step suggestions, and mobile bottom-sheet configuration.

### Adobe Acrobat: depth, trust, and document correctness

Adobe’s public online surface spans conversion, editing, forms, signatures, sharing, and generative document features. MUXARO should match Adobe’s correctness bar in a smaller privacy-first scope: real text edits, verifiable redactions, reliable forms, signatures, PDF/A validation, page-level citations, and robust export. Do not try to reproduce the entire Adobe business suite in the first year.

### CapCut and VEED: editor workflow, not a bag of effects

CapCut presents a browser workflow for trimming, reordering, captions, and finishing a video; its wider product surface includes video studio, AI-assisted editing, templates, background removal, enhancement, captions, voice, and publishing-oriented formats. VEED packages editing, captions, transcription, recording, translation, dubbing, AI clip generation, and team workflows. Adopt the workflow model: media bin → preview → timeline/transcript → preview render → export presets → repurpose. MUXARO’s advantage should be local processing, honest codecs, and no forced upload rather than imitation of their templates or models.

## 5. Product goals and non-goals

### Goals

- Increase first-job completion and reduce uncertainty.
- Make the right tool discoverable in under 10 seconds.
- Make every flagship workflow explain its privacy boundary, expected time, output format, and failure path.
- Build category-leading depth in privacy-first PDF and practical media workflows.
- Make the product excellent at 320px, 390px, 768px, 1024px, 1440px, and 1920px widths.
- Prove quality with repeatable fixtures, output verification, accessibility checks, and real-user task testing.
- Preserve local-first defaults while making opt-in cloud/API/native acceleration explicit.

### Non-goals for the first 12 weeks

- Rebuilding all of Adobe Acrobat, Premiere, Canva, CapCut, or VEED.
- Adding hundreds of new catalog entries before existing flagship tools pass readiness gates.
- Building a social feed, template marketplace, or collaboration suite before core jobs are reliable.
- Claiming AI can understand, redact, translate, or edit a file without showing confidence, provenance, and an undo path.
- Supporting every browser feature equally. Unsupported features must degrade clearly.

## 6. North-star metrics

Instrument these before major feature work. Baselines are currently unknown and must be measured in Week 1.

| Metric | Definition | 12-week target | Guardrail |
|---|---|---:|---|
| First-job success | User downloads/exports a valid intended artifact within 15 minutes of first entry | ≥70% of tested hero workflows | No increase in fatal errors |
| Time to correct tool | From landing to opening the correct workflow | p50 <10 seconds | No misleading routing |
| Export validity | Output opens and passes format-specific verification | ≥99% in CI fixtures; ≥98% sampled production outputs | Any data-loss P0 blocks release |
| Recoverable failure rate | Failed jobs that can be retried or corrected without reload | ≥90% | No silent data loss |
| Tool quality coverage | Catalog tools with owner, fixture, status, accessibility, and output contract | 100% of promoted tools | Unverified tools are labeled or hidden |
| Mobile task completion | Hero task success at 390×844 | ≥90% of desktop success | No horizontal overflow |
| Privacy comprehension | Users can answer where files are processed after task | ≥90% in usability test | No vague “secure” copy |
| Core Web Vitals | p75 real-user LCP, INP, CLS | ≤2.5s, ≤200ms, ≤0.1 | Measure by route, device, and mode |

## 7. Canonical product architecture

### 7.1 One workspace, many studios

The product shell should have five stable concepts:

1. **Inbox:** Drop, paste, choose, scan, or record.
2. **Project:** A local graph of source files, derived artifacts, versions, and operations.
3. **Studio:** PDF, Video, Audio, Image, Data, Developer, Career, Social, or Copilot.
4. **Run:** A reproducible operation with inputs, settings, progress, logs, and output verification.
5. **Vault:** Recent files, favorites, local project state, and explicit erase controls.

Use IndexedDB for metadata and OPFS for large local artifacts. OPFS is designed for origin-private file and directory handles; use it as a local cache with quotas, eviction rules, and a visible “erase all local data” control. Never imply that browser-local storage is a backup.

### 7.2 Tool registry as the source of truth

Replace scattered counts and stale docs with one generated registry. Every tool record must include:

- slug, title, plain-language intent, category, input types, output types;
- engine and execution boundary: browser, native, API, or hybrid;
- readiness: `draft`, `beta`, `verified`, `deprecated`;
- max tested file size and expected time;
- fixture IDs and output validators;
- privacy statement and known limitations;
- accessibility status, mobile status, localization keys, and owner;
- related tools and next-step transitions.

The site count must be derived from the registry, and only `verified` tools should be included in the headline count. Add a CI check that fails if live copy, catalog count, docs, sitemap, and generated routes disagree.

## 8. Information architecture and UX requirements

### 8.1 Homepage: job-first, not catalog-first

Above the fold should contain:

- one sentence that states the advantage: private, local-first file and media workbench;
- a large universal drop/choose/paste/scan/record entry point;
- six job cards: Compress Video, Edit PDF, Clean Audio, Optimize Image, Inspect Data, Ask Copilot;
- a compact “where is this processed?” label that changes by selected workflow;
- recent/favorite actions only after the primary task entry;
- a privacy panel that does not cover the primary input on first load.

The current dense tool-directory pattern is useful after intent is known, but it should not be the main first-time route.

### 8.2 Universal drop router

Detect by file signature first, extension second, and content heuristics third. Return:

- detected type and confidence;
- one recommended action;
- two alternatives;
- “why this tool” in one line;
- expected output and estimated processing boundary;
- an escape hatch to the directory.

Examples:

- PDF → Read, Compress, Smart Redact.
- Video → Quick Trim, Compress to target size, Video Studio.
- CSV → CSV Studio, clean duplicates, chart.
- JSON → JSON Studio, schema, diff.
- ZIP → safe archive browser, extract, hash.
- Unknown binary → inspect metadata; never upload automatically.

### 8.3 Directory redesign

Keep the current search, suite tabs, file-type filters, density toggle, favorites, and recents. Add:

- “Popular jobs” and “Recommended for this file” above the long tail;
- sort by Recommended, A–Z, Recent, and Verified;
- filter by processing boundary, output type, and platform support;
- show `Verified`, `Beta`, or `Experimental` with concrete limitations;
- show one-line examples, not just abstract tool names;
- make every card keyboard navigable and touch-safe;
- let users hide categories and pin a personal workspace.

### 8.4 Tool page contract

Every tool page must answer before the user picks a file:

1. What does this do?
2. What files are accepted?
3. Where is processing performed?
4. What will I get?
5. How long might it take?
6. What can go wrong?

Then show a single primary input and a progressive-advanced settings drawer. After output, show Verify, Download, Open in next tool, Save to project, and Start over.

## 9. Flagship studio PRDs

### 9.1 PDF Studio — target: privacy-first everyday PDF suite

#### P0 correctness

- Implement destructive redaction that removes or rasterizes the underlying text, not merely draws a black rectangle.
- After export, run text extraction against redacted terms and show the verification result.
- Make signature invalidation explicit when a PDF is modified.
- Handle encrypted, malformed, scanned, and mixed-content PDFs with clear outcomes.

#### P1 workflows

- Merge, split, reorder, rotate, delete, extract, crop, page-number, watermark, flatten.
- OCR and searchable PDF with language selection and confidence display.
- PDF to Word, Excel, Markdown, HTML, and PowerPoint with page references and “layout may change” disclosure.
- Table extraction with preview, cell corrections, CSV/JSON/XLSX export, and source-page links.
- PDF/A conversion and conformance report.
- Forms: create, fill, validate, and export AcroForm fields.
- Compare: visual diff, text diff, and AI clause diff with citations.
- Batch Centre integration.

#### UI requirements

- Desktop: thumbnail rail, document canvas, contextual toolbar, properties drawer, keyboard shortcuts.
- Mobile: page drawer, sticky bottom action, bottom-sheet settings, large page navigation, no desktop toolbar shrinkage.
- Never hide the current page number or save/export state.

#### Engineering

- PDF.js for rendering and text extraction.
- pdf-lib for structured creation and edits where safe.
- qpdf for structural transforms, linearization, encryption, and metadata/security operations.
- Raster fallback for irreversible redaction and scan workflows, followed by verification.
- OOXML builders/parsers for XLSX/DOCX/PPTX, with fixture-based round-trip tests.

#### Acceptance

- 100 public redaction fixtures: 0 target strings extractable after export.
- 50 table fixtures: cell accuracy, row/column alignment, and valid XLSX open in LibreOffice/Excel-compatible validators.
- 20 PDF/A fixtures: validator report, XMP, output intent, and embedded font checks.
- All mutations expose undo or version restore.

### 9.2 Video Studio — target: best local-first practical editor, not a full Premiere clone

#### P0 correctness

- Fix multi-clip merge and 60-second split paths across browser, desktop, and API where supported.
- Ensure every advertised option maps to the actual command: trim, crop, resize, speed, reverse, mute, audio gain, subtitles, metadata, codec, bitrate, and aspect ratio.
- Never present “instant” when a full transcode is required.

#### P1 editing workflow

- Media bin with source metadata and proxies.
- Preview stage with frame-accurate seek and safe-area overlays.
- Non-destructive timeline/EDL with split, trim, reorder, delete, mute, gain, speed, overlays, and markers.
- Transcript panel with word-level selection, filler-word removal, and non-destructive EDL generation.
- Scene detection, silence detection, auto chapters, suggested clips, and 9:16/1:1/4:5 reframes.
- Captions: import SRT/VTT, Whisper transcription where available, style presets, translation opt-in, burn-in vs sidecar.
- Export presets: source-preserving, social, target-size, archive, and custom.

#### Engineering

- WebCodecs in dedicated workers for low-latency preview and frame-level work where supported; it offers browser-native encode/decode primitives and hardware acceleration opportunities.
- FFmpeg.wasm for format coverage and deterministic export in the browser; native FFmpeg for desktop heavy files.
- `MediaRecorder` fallback for camera/screen capture where codec support is limited.
- Use proxy media, chunked decoding, and bounded memory. Do not load a 4K hour-long file into a single main-thread buffer.

#### Acceptance

- 20 fixture projects: cuts line up at frame boundaries, audio stays synchronized, no dropped first/last frame.
- Round-trip metadata and codec report for each export.
- At least 90% of tested mobile flows finish without a desktop-only control.
- Export failure preserves the project and offers retry with a narrower preset.

### 9.3 Audio Studio — target: trustworthy speech and sound cleanup

#### P0

- Replace roadmap cards with working routes or remove the cards.
- Ship waveform trim/join, normalize, fade, gain, reverse, speed/pitch, mono/stereo, and export.

#### P1

- Parametric and graphic EQ, compressor, limiter, de-noise, de-echo, hum removal, silence/filler removal, loudness meter, spectrum/spectrogram, and presets.
- Speech Studio: record, transcribe, edit by transcript, export SRT/VTT/TXT/DOCX, voice cleanup, and optional TTS.
- Stem separation only when the model is local, licensed, downloaded explicitly, and accompanied by memory/time disclosures. Otherwise keep it an opt-in native/API path.

#### Engineering

- Web Audio `AudioWorklet` for real-time processing; `OfflineAudioContext` for deterministic render/export.
- Canvas waveform virtualization and multi-resolution peak caches.
- Never claim “studio quality” without a defined input/output test set and measured loudness/aliasing behavior.

### 9.4 Image Studio — target: Squoosh-like clarity plus creator utility

#### P0

- Make compress, convert, resize, crop, compare, EXIF scrub, background removal, and batch export production-grade.

#### P1

- Squoosh-style split comparison with real byte count, percent reduction, zoom, checkerboard transparency, and format-specific knobs.
- Background cutout with edge refinement, hair/soft edge preview, and transparent PNG/WebP output.
- Regional blur/redact/pixelate brushes, signature extraction, chroma key, palette, SVG inspection, and social safe areas.
- Screenshot Studio, mockups, captions, contact sheets, GIF creation, and SVG→PNG.

#### Engineering

- `createImageBitmap`, Canvas, OffscreenCanvas, Web Workers, WebGL/WebGPU only where measurable benefit exists.
- Avoid GPU marketing copy when a path is CPU-only.
- Large images should stream or tile; cap memory and show the cap.

### 9.5 Data, Developer, Text, Files, and Utilities

Treat these as a local utility suite, not filler catalog entries.

- CSV Studio: streaming parse, schema inference, column stats, dedupe, missing-value audit, filters, charts, split/merge, SQL export.
- JSON Studio: raw/tree/table/schema/YAML/CSV views, structural diff, JSONPath, TypeScript/Zod, flatten/unflatten, mock data.
- Developer: cURL import, HTTP client with explicit CORS disclosure, JWT decode plus safe verify/sign modes, TOTP, crypto, CIDR/IPv6, regex, cron, Base64, hashes, UUID, timestamp, XML/SQL/HTML/CSS tools.
- Files: archive peek, safe extraction, ZIP-slip and bomb limits, checksum, duplicate finder, byte compare, batch rename.
- Text: diff, cleanup, PII redaction, Markdown editor/preview, TOC, link extraction, line tools, character counters.
- Calculators: finance, business, health, time, unit, scientific, and marketing calculators with formulas visible.

Every utility must be independently linkable, exportable, keyboard usable, and tested against adversarial inputs.

### 9.6 Copilot — target: transparent workflow agent, not a generic chatbot

Copilot should behave like a planner attached to the workspace:

1. Inspect inputs and explain what it detected.
2. Propose a typed plan with tools, inputs, outputs, and privacy boundary.
3. Ask for confirmation before network access, irreversible redaction, sending data to a provider, or large compute.
4. Run steps with progress and per-step logs.
5. Show diffs/previews before destructive steps.
6. Verify outputs and cite source pages, rows, timestamps, or media ranges.
7. Make the entire run reproducible and editable.

AI UI requirements:

- No “magic” button that silently uploads.
- Model/provider badges, cost and latency estimates where relevant.
- Local model readiness state and fallback explanation.
- Prompt injection and untrusted document boundaries.
- User-editable plan before execution.
- Undo, versioning, and export of the plan as JSON.

## 10. Responsive and accessibility specification

### Breakpoint test matrix

| Viewport | Required behavior |
|---|---|
| 320×568 | One-column, no horizontal scroll, bottom actions reachable, text wraps, no clipped dialogs |
| 375/390×844 | Thumb-zone primary CTA, bottom sheets, page drawer, safe-area padding |
| 430×932 | Two-column only when content remains legible; no tiny controls |
| 768×1024 | Tablet split view where useful; persistent navigation allowed |
| 1024×768 | Desktop/tablet hybrid; tool controls stay reachable without excessive scrolling |
| 1280×800 | Main task above the fold; no decorative panel over primary input |
| 1440/1920 | Capped content width, readable line lengths, no stretched tool canvas |

### Accessibility gates

- WCAG 2.2 AA target; AAA for critical text where practical.
- Keyboard-only completion of every hero workflow.
- Visible focus on every interactive element.
- Screen-reader labels for file inputs, processing status, progress, errors, output verification, and canvas alternatives.
- Reduced-motion mode.
- High contrast and dark mode tested independently.
- Do not encode status by color alone.
- Touch targets ≥44px; 48px for primary mobile actions.
- Captions/transcripts for instructional media.
- Avoid `transition: all`, fake progress, decorative shimmer, and hidden scroll traps.

## 11. Privacy, security, and trust requirements

- Display processing boundary at the exact moment a user chooses a workflow.
- Keep local-first as the default. Any cloud/API/native path is opt-in and named.
- Add a visible local-data inventory: files, thumbnails, recent metadata, chat history, model cache.
- Add “Erase all local data” with a scope preview and recovery warning.
- Add export provenance: input hash, tool version, settings, output hash, and verification result.
- Keep SSRF, private-IP blocking, path traversal, ZIP bomb limits, MIME sniffing, and worker sandboxing as release gates.
- Never store API keys in localStorage without explicit warning; prefer platform secure storage in native apps.
- Sign desktop/mobile binaries and publish checksums/SBOMs.
- For media downloading, maintain rights-aware UX, DMCA process, and clear user responsibility.

## 12. Quality operating model

### The promotion ladder

- `Draft`: internal only; no headline count.
- `Beta`: publicly accessible but labeled with limitations and fixture coverage.
- `Verified`: output validators, mobile/desktop checks, keyboard flow, performance budget, and owner present.
- `Hero`: verified plus task success data, docs, recovery behavior, and a real fixture corpus.

### Required test layers

1. Pure engine tests for parsing, transforms, and security guards.
2. Worker tests for cancellation, memory caps, progress, and restart behavior.
3. Binary validators: file signatures, parsers, `ffprobe`, PDF text extraction, XLSX open, image decode.
4. Route tests: every promoted tool loads with no console error.
5. Playwright viewport matrix.
6. Accessibility scan plus keyboard journeys.
7. Golden fixture tests for export drift.
8. Real-user task tests with five participants per hero workflow before GA.
9. Production RUM and error reporting by tool slug and engine.

### Release gates

- No P0 data loss, privacy, security, or silent failure defects.
- 0 horizontal overflow in the viewport matrix.
- 0 missing promoted routes.
- 100% of hero outputs verified.
- Any failed tool is removed from promoted counts or clearly labeled.
- A rollback or feature-flag path exists for every new engine.

## 13. 12-week delivery plan

### Weeks 1–2: truth and stability

- Freeze catalog count; generate count from one registry.
- Reproduce the dated repo-reported bugs on a clean branch.
- Build a 30-fixture smoke corpus across PDF, video, audio, image, data, and archives.
- Add route health, console error, export validator, and mobile overflow CI.
- Fix privacy overlay placement, loading states, error recovery, and tool status labels.
- Add analytics for task start, tool selection, processing start, success, failure, retry, and export.

**Exit:** no advertised hero workflow is unverified; every discrepancy between docs, catalog, and live copy is resolved.

### Weeks 3–4: universal workspace and discovery

- Ship smart drop router and recommended next actions.
- Introduce project/artifact/run model backed by IndexedDB + OPFS.
- Redesign homepage around six hero jobs.
- Add verified/beta/experimental filters and better search facets.
- Add erase-local-data controls and privacy boundary labels.

**Exit:** five users can find the right tool and explain local/cloud processing without help.

### Weeks 5–6: PDF correctness and workflow chaining

- Fix destructive redaction and verification.
- Ship table extraction/Excel workflow or explicitly remove the claim.
- Add PDF next-step chaining, batch actions, and mobile page drawer.
- Add PDF/A validator/converter spike.

**Exit:** PDF hero tasks pass fixtures and user test with no silent data-loss path.

### Weeks 7–8: video/audio foundation

- Fix merge/split and advertise only working options.
- Implement media bin, preview, non-destructive edit model, export presets, and failure recovery.
- Add waveform editor, loudness meter, trim, normalize, and basic effects.
- Move expensive media work off the main thread.

**Exit:** 20 fixture projects and five user tests pass core video/audio tasks.

### Weeks 9–10: image/data utility polish

- Ship Squoosh-like image compare/compress.
- Ship CSV/JSON Studio high-value paths.
- Harden file/archive utilities and output validators.

**Exit:** image/data users complete jobs without needing to understand the engine.

### Weeks 11–12: Copilot and launch proof

- Add typed plan preview, confirmation gates, citations, output verification, and replayable runs.
- Run accessibility and responsive audit.
- Publish honest capability matrix and limitations.
- Launch a 10% cohort, measure, fix, then expand.

**Exit:** all launch gates pass; the homepage count only includes verified tools.

## 14. Months 4–12 roadmap

### Now

- Truth layer, hero workflows, smart drop, project model, PDF redaction, video correctness, audio basics, mobile shell, observability.

### Next

- PDF/A, table/Excel, forms, compare, transcript-driven video editing, silence/filler removal, image background refinement, batch centre, workflow builder, localization for the top two search locales.

### Later

- Native desktop acceleration, Android camera/scanner polish, team projects, review links, enterprise policy controls, model marketplace, template ecosystem, advanced stem separation, and broader internationalization.

## 15. Explicitly defer or reject

- Do not add 100 more thin calculators until existing tools have test fixtures and meaningful search demand.
- Do not build social/community features before first-job completion is strong.
- Do not offer “AI-generated” transformations without a visible model/provider and a deterministic fallback.
- Do not imitate competitor UI, copy, icons, proprietary models, or private workflows. Use public behavior as a requirements signal and implement clean-room equivalents.
- Do not advertise local processing for a path that sends data to a server, native helper, or model provider.
- Do not use fake user counts, testimonials, logos, awards, or performance numbers.

## 16. Decision log and open questions

Resolve before committing the next build:

- Which six hero workflows are the company’s actual growth wedge?
- Is MUXARO web-only local-first, or is opt-in cloud processing a strategic revenue product?
- Which file size and duration limits are supportable on low-memory phones?
- Which AI models and binary codecs are licensed for redistribution in web, desktop, and Android builds?
- Which routes are genuinely verified today versus cataloged or partially wired?
- What analytics are acceptable under the privacy promise?
- What are the first two non-English locales based on real traffic, not assumptions?

## 17. Proof plan for “best in class”

The award-worthy claim is earned through evidence:

- Publish a live capability matrix with tool status and limitations.
- Publish benchmark fixtures and methodology.
- Show real before/after output metrics: file size, quality, processing time, and verification.
- Publish accessibility and responsive test coverage.
- Publish privacy boundaries and local-data deletion behavior.
- Collect independent task-test results and anonymized failure themes.
- Compare MUXARO against one representative workflow from each competitor, not just feature counts.

## 18. Source notes

- [MUXARO live site](https://muxaro.vercel.app/)
- [JellyKit live site](https://jellykit.site/)
- [Adobe Acrobat online tools](https://www.adobe.com/acrobat/online.html)
- [iLovePDF tools](https://www.ilovepdf.com/)
- [CapCut editor](https://www.capcut.com/features/capcut-editor)
- [VEED video editor and tools](https://www.veed.io/tools/video-editor?locale=en)
- [ffmpeg.wasm overview](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/main/apps/website/docs/overview.md)
- [WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API)
- [PDF.js getting started](https://mozilla.github.io/pdf.js/getting_started/)
- [qpdf CLI documentation](https://github.com/qpdf/qpdf/blob/main/manual/cli.rst)
- [OPFS documentation](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)
- [AudioWorklet documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Using_AudioWorklet)

