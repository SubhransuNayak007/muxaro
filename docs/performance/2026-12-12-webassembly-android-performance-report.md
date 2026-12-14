# MUXARO WebAssembly + Android processing-speed report

**Date:** 2026-12-12  
**Scope:** browser media processing, Android APK, desktop shell, media worker, and the first 100-user acquisition cohort  
**Status:** Phase 1 implementation plan with verified repository findings; field speed numbers are not yet claimed

## Executive conclusion

MUXARO should not try to make one engine do every job. The fastest honest architecture is a capability-based dispatcher:

1. Use Android native `MediaExtractor` + `MediaMuxer` for direct stream downloads and track pairing. The current APK already has this path.
2. Use a desktop-local FFmpeg binary when the `.exe` is available. The current desktop shell already probes for FFmpeg and hardware encoders.
3. Use WebCodecs for frame decode/encode where the browser exposes it, but keep a real container muxer in the pipeline. WebCodecs is not a complete MP4/WebM editor by itself.
4. Use FFmpeg WASM in a dedicated worker for browser-compatible remuxing, light transforms, and privacy-first local work.
5. Use a remote media worker for heavy transcodes, unsupported codecs, large files, and devices that fail the local capability checks.

This is a routing problem, not a branding problem. “WebAssembly” alone does not mean fast. The published `ffmpeg.wasm` benchmark reports 5.2 seconds for native FFmpeg, 128.8 seconds for single-thread WASM, and 60.4 seconds for multithread WASM on its sample machine. Those numbers are not MUXARO measurements, but they are a useful warning against promising native-equivalent speed from browser WASM.

## Newly confirmed website failure mode

The APK was not merely “faster”; it was using a different execution path. The Android plugin can download and mux tracks natively, while the website previously had no App Router `/api/v1/jobs` implementation. When the website could not reach a remote API, it fell through to browser-side adaptive merging and then stopped at a hardcoded 450 MB memory guard. That explains the symptoms: slower downloads, a visible memory limit, missing job options/status, and a media URL that worked in the APK but not in the website.

Phase 1 now adds the missing website job surface (`POST/GET /jobs`, status, SSE events, cancel, retry, range-capable download), removes the premature serverless direct bypass, and allows a configured self-hosted Cobalt instance to handle server-side proxy/remux delivery. This remains conditional on deployment configuration; code alone cannot create an FFmpeg/Cobalt worker on a serverless host.

## What is already real in this repository

- `apps/web/lib/ffmpeg/ffmpeg-client.ts` runs browser FFmpeg in a dedicated worker and has a clean timeout/termination fallback.
- The FFmpeg engine uses `WORKERFS` where available, which avoids eagerly copying a `Blob` into a second JavaScript buffer.
- `apps/mobile/android/.../MuxaroMediaPlugin.java` downloads tracks and muxes them with Android `MediaExtractor`/`MediaMuxer`, then saves through `MediaStore`.
- `apps/desktop/src/main.ts` resolves a bundled or system FFmpeg and probes available hardware encoders.
- `apps/media-worker` executes real FFmpeg/FFprobe subprocesses out of process with bounded job handling.
- The browser has COOP/COEP headers on `/tools/*`, workers, and FFmpeg assets. This is necessary groundwork for SharedArrayBuffer, but a deployed response-header check is still required before enabling a threaded core.
- Phase 1 now records only local processing facts: operation, engine, input/output byte counts, elapsed time, success, and timestamp. It does not record filenames, URLs, media bytes, or content.

## WebAssembly theory that matters in practice

### 1. Worker isolation is mandatory

FFmpeg WASM is CPU-heavy. Running it on the main thread makes input, progress UI, scrolling, and accessibility interactions compete with the encoder. MUXARO should keep the worker boundary and terminate stalled work rather than leaving a hot WASM instance burning CPU.

### 2. Threads require more than a package switch

Threaded WASM typically needs `SharedArrayBuffer`, which requires cross-origin isolation (`COOP` + `COEP`) and compatible subresources. The capability detector therefore checks all three signals instead of assuming that a multithread package will work on Android WebView.

### 3. SIMD is a separate capability

SIMD can accelerate kernels without requiring SharedArrayBuffer. It is a good single-thread fallback, but it is not a substitute for native hardware codecs and should be benchmarked per workload.

### 4. Memory movement is often the real bottleneck

Avoid `arrayBuffer()` for large input files when a `Blob` can be mounted by `WORKERFS`. Avoid cloning output more than once. Keep large output in the worker until the final `ArrayBuffer` handoff, and cap local work based on free memory and file size rather than using a universal size claim.

### 5. Remuxing and transcoding are different jobs

`-c copy` remuxing can be dramatically faster because it does not decode and encode every frame. A UI must label it as remuxing/stream copy. A resolution, codec, filter, caption burn-in, or audio re-encode is a transcode and needs a separate performance expectation.

### 6. WebCodecs is the hardware-aware browser primitive

WebCodecs exposes low-level audio/video encode/decode and may use hardware acceleration. It works well in Dedicated Workers. MUXARO should use it for frame pipelines after adding a tested container/mux layer; it must not be presented as a drop-in replacement for FFmpeg or as an automatic win for every codec/device.

## Competitor workflow findings

These are public facts and bounded engineering inferences, not private reverse engineering.

| Product/workflow | Publicly observable technology or behavior | What MUXARO should learn | What not to copy blindly |
|---|---|---|---|
| CapCut Web | A web.dev case study describes WebAssembly plus WebCodecs, with critical native C/C++ ports through Emscripten. | Split frame work from container work; keep heavy work off the UI thread; ship specialized kernels for the product’s common effects. | Do not assume the same codec/effect matrix or cloud capacity is available to MUXARO without benchmarks. |
| iLovePDF | Their security page describes a server-side document engine, regional processing, and deletion after a short retention window; their FAQ says speed varies with connection, file size, and server load. | Use specialized server operations for PDFs, route jobs by region/queue, show honest progress, and make deletion/retention explicit. | Do not claim instant processing when a file is queued or uploading. |
| Adobe Express | Their browser requirements include WebAssembly support and a broad browser/device compatibility matrix. | Treat browser capability as a first-class product concern and provide a graceful fallback. | Do not infer that WebAssembly means every Adobe workflow runs locally. |
| VEED | Their public editor workflow accepts many media formats/codecs and uses browser/app workflows. | Normalize inputs early, show supported formats before upload, and keep a single predictable export flow. | Avoid promising the same format coverage until MUXARO’s own compatibility tests pass. |
| Cobalt-style workflow | The current self-hosted API contract supports `videoQuality` through 4320, codec/container preferences, `tunnel` or `redirect` delivery, and explicit `localProcessing` behavior. | Use a self-hosted instance as an optional server-side adapter; request proxy/tunnel mode so the browser never buffers a 4K/8K file. | Do not call public hosted instances without permission; do not copy AGPL source into an Apache-licensed codebase without meeting its license obligations. |

The common pattern is not one magical algorithm. It is a hybrid pipeline: fast-path common operations, capability detection, specialized native/browser primitives, and a reliable remote fallback.

## Android recommendation

### Phase 1: ship now

- Keep the existing native Android direct-download/mux path for URL-based workflows.
- Add capability reporting from the WebView: WebCodecs, SIMD, SharedArrayBuffer, cross-origin isolation, OPFS, hardware concurrency, and the presence of `MuxaroMedia`.
- Do not run large local browser transcodes merely because the device is Android. On low-memory WebViews, route to the media worker.
- Keep native progress events and make the UI state explicit: downloading, muxing, verifying, saving.
- Benchmark real APK builds on at least one low-end, one mid-range, and one flagship Android device before setting a speed SLA.

### Phase 2: native codec acceleration

Add a separate Android native transcode operation only after a device matrix proves the needed codec profiles. Prefer Android `MediaCodec`/`MediaMuxer` for supported H.264/H.265/AAC/VP9/AV1 combinations, and retain FFmpeg/native server fallback for unsupported filters, subtitles, containers, and unusual streams. This should be a separate feature flag because codec support varies by vendor and Android API level.

### Phase 3: WebCodecs in the WebView

Use WebCodecs for preview thumbnails, trim previews, frame extraction, and selected export paths. Keep the existing FFmpeg/remote fallback for final muxing and unsupported codecs. A WebCodecs export must pass golden-file tests for timestamps, audio sync, color range, rotation metadata, subtitles, and container compatibility.

## Seven-day Phase 1 for the first 100 users

The goal is a measurable cohort, not a guaranteed acquisition number. A real 100-user experiment requires distribution, analytics consent, and a production URL; localhost cannot prove acquisition.

### Day 1 — instrumentation and baseline

- Record local processing metrics with no media content or filenames.
- Add an event contract for: `processing_started`, `processing_completed`, `processing_failed`, `fallback_selected`.
- Capture operation, engine, input bytes, output bytes, elapsed time, success, device class signals, and network type only when consent permits.
- Establish p50/p75/p95 time-to-first-progress, total processing time, failure rate, fallback rate, and Core Web Vitals.

### Day 2 — capability matrix

- Test Chrome Android WebView, Chrome Android, Chrome desktop, Safari iOS, and the APK.
- Test 480p/1080p/4K, 10-second and 2-minute files, stream copy and transcode.
- Record whether each path is native, WebCodecs, worker WASM, or remote.

### Day 3 — fast-path UX

- Show “Local remux”, “Native Android”, “Browser worker”, or “Cloud worker” before work begins.
- Make the fallback visible and actionable when a capability check fails.
- Keep cancel and retry reliable; never leave a stalled worker running.

### Day 4 — Android and low-memory tuning

- Verify no unnecessary `ArrayBuffer` copies in the APK/WebView path.
- Test background/foreground transitions, screen rotation, thermal throttling, and low storage.
- Add a file-size/duration guard that routes heavy jobs to the remote worker.

### Day 5 — SEO and landing funnel

- Keep one canonical page per job intent: convert, compress, edit, PDF, image, audio, and AI.
- Add unique, useful examples and FAQs only where the visible page answers the query.
- Submit the sitemap and inspect indexing in Search Console. Do not change titles/H1s at scale until query/cannibalization data is available.

### Day 6 — staged release

- Release to a small cohort, watch p75/p95 latency and error logs, and keep the old route available behind a flag.
- Stop rollout if failure rate or memory crashes regress against the baseline.

### Day 7 — decision

- Promote only the engine/route that wins on measured success-adjusted latency.
- Publish a short internal scorecard with sample size, device mix, p50/p95, failure rate, and known gaps.

## Targets for the first cohort

These are acceptance targets, not current claims:

- Core Web Vitals: LCP under 2.5s, INP under 200ms, CLS under 0.1 for the main landing and discovery pages.
- No main-thread FFmpeg execution for supported browser workflows.
- At least 95% successful completion for the tested file matrix; unsupported cases must route to a real fallback with a user-visible explanation.
- p75 time-to-first-progress under 1.5s after a local job begins.
- Every completed local job has an engine and measured elapsed time.
- No fabricated “instant”, “sub-3s”, or “hardware accelerated” claim without a dated, reproducible benchmark.

## Scaling toward 30,000 users

The 30,000-user objective requires capacity planning, not only frontend optimization:

- Put media jobs behind a durable queue with idempotency keys and bounded concurrency.
- Use separate pools for probe, remux, transcode, AI inference, and PDF workloads so a 4K transcode cannot starve small jobs.
- Use object storage with multipart upload, regional workers, TTL cleanup, and range downloads.
- Add per-job resource limits, cancellation, retry budgets, and a dead-letter queue.
- Autoscale on queue age, CPU, memory, and job duration—not only request count.
- Load-test with representative media and report cost per successful job.
- Track SEO growth through Search Console impressions, indexed pages, query CTR, and retained users; “top search” is an outcome to earn, not a promise to code.

## SEO plan with an honest gate

The project already has canonical metadata, structured data, a sitemap, and a sizeable tool catalog. The next improvement is information quality and measurement:

1. Run a Search Console query/page export and identify duplicate intent, low-CTR pages, and pages with impressions but no clicks.
2. Group pages by one search intent and choose one canonical target per group.
3. Improve the target page with original workflow instructions, tested limits, screenshots/examples, and visible FAQs.
4. Link from the homepage and tools directory using descriptive, stable anchor text.
5. Keep structured data aligned with visible content and remove claims that cannot be reproduced.
6. Re-measure after 28 days; do not mass-produce thin pages.

Search Console access and production RUM are still prerequisites for proving ranking or real-user performance. Until then, local build checks and the new processing metrics are engineering evidence, not market evidence.

## References

- [MDN WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API)
- [MDN WebCodecs video processing concepts](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Video_processing_concepts)
- [Chrome WebCodecs best practices](https://developer.chrome.com/docs/web-platform/best-practices/webcodecs)
- [ffmpeg.wasm performance notes](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/main/apps/website/docs/performance.md)
- [CapCut WebAssembly/WebCodecs case study](https://web.dev/case-studies/capcut)
- [iLovePDF security and deletion workflow](https://www.ilovepdf.com/help/security)
- [iLovePDF processing-speed FAQ](https://www.ilovepdf.com/help/faq)
- [Adobe Express technical requirements](https://helpx.adobe.com/express/web/get-started/web-technical-requirements.html)
- [VEED AI editor workflow](https://www.veed.io/learn/how-to-edit-a-video-with-veed-ai)

