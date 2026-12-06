# MUXARO Security Assessment & Guardrails

This document records concrete threat boundaries, defenses implemented in the repository, and operational assumptions as verified against current source code.

## 1. Document Destruction & Privacy Verification

- **Irreversible PDF Redaction (`apps/web/lib/pdf/pdf-document.ts` + `lib/ai/pii-detector.ts`)**: Drawing black rectangles over PDF vector streams leaks underlying selectable text. MUXARO renders redacted pages (`overlays.some(el => el.kind === 'redact')` or PII matches) via `renderPdfPageToCanvas` at `2.0x` scale, overlays solid black masks onto the pixel bitmap, replaces those pages with flat raster embeds while preserving untouched pages as vectors, and runs `purgeOrphanObjectsWithQpdf`. `verifyRedactedPdfHasNoText` extracts `pg.getTextContent()` post-export to verify redacted strings produce zero matches.
- **Metadata & Telemetry Scrubbing**:
  - Images (`stripImageExifClean`): Re-renders pixel buffers onto clean HTML5 canvases (`toBlob`), stripping EXIF camera make, serial numbers, thumbnails, and GPS coordinates.
  - Media (`inspectLocalMediaTags`, Metadata Scrubber): Inspects container atoms/metadata tags locally before FFmpeg stream-copy scrub.
  - Cloud AI PII Shield: In `byok-cloud` mode, callers set `maskPii: true` on `executeUnifiedModelTurn` so detected sensitive patterns are scrubbed before leaving the device.

## 2. Parser, Archive, and Rendering Defenses

- **Zip-Slip & Archive Bomb Protection (`apps/web/lib/utilities/utility-engine.ts`)**: `safeExtractZipEntries` rejects archives exceeding `MAX_ZIP_ENTRIES`, normalizes slashes, blocks `..` parent traversal segments, null bytes, Windows drive letters, leading slashes, and halts extraction if cumulative uncompressed bytes exceed the 150 MB decompression budget.
- **XSS-Safe SVG / Barcode Rendering**: Generated QR codes (`qrcode.toString(..., { type: 'svg' })`) and Code128 vector strips (`<rect>` XML with `& < > "` escaping) are rendered strictly via encoded `<img src="data:image/svg+xml;charset=utf-8,..." />` elements rather than `dangerouslySetInnerHTML`, preventing inline `<script>` execution inside any uploaded/generated markup.
- **API SSRF & Path Validation**: Existing SSRF guards (`apps/web/lib/ai/__tests__/*.test.mjs`) block loopback (`127.0.0.1`, `::1`), private CIDRs, cloud link-local metadata endpoints (`169.254.169.254`), and unsafe schemes. Desktop and Express probe endpoints (`/api/v1/probe`, `/api/v1/analyse`) return structured `HTTP 400` on invalid URLs and `HTTP 502` on upstream failures rather than raw `HTTP 500` stack dumps.

## 3. Native & Web Runtime Headers

- `apps/web/next.config.mjs` scopes COOP/COEP cross-origin isolation headers onto `/tools/:path*` and `/ffmpeg|/workers|/vendor` to support WASM workers cleanly.
- Portable Windows desktop builds (`apps/desktop/package.json`) declare `requestedExecutionLevel: "asInvoker"` and serve static assets exclusively from the loopback HTTP bridge started inside `apps/desktop/src/main.ts`.
