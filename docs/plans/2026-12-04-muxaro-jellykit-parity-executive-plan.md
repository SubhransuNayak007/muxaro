# MUXARO vs JellyKit Competitive Gap & Executive Expansion Plan

> **For Autonomous / Subagent Execution:** Implement using `@subagent-driven-development` (in-session) or `@executing-plans` (batch checkpoints). Every wave preserves Hallmark Floor craft (`sloplint --scope app --tier floor`), `STATIC_EXPORT=1` compatibility (`151+` static pages -> Capacitor APK + Electron EXE), and 100% browser-local execution defaults.

**Goal:** Close every capability, discovery, localization, and micro-tool gap observed between `https://jellykit.site` (**547 unique tools** across **12 core categories**) and MUXARO (**96 cataloged entries** across **5 suites**), while compounding MUXARO's unmatched AI Agent, RAG, Whisper STT, Offline OCR, Video NLE, and Native APK/Desktop advantages.

**Architecture:** Retain a **modular client-engine + data-driven micro-tool registry** (`apps/web/lib/*` Web Worker / Canvas / WebAudio / WebCrypto / WASM engines paired with `StudioToolMeta` entries and dynamic Next.js static params routes `[tool]`) rather than duplicating React boilerplate across 450+ pages. Layer **Universal Smart File Routing** (`detectFileSignature` + structure sniffing), **17-Language i18n Dictionaries**, and an **Offline App-Shell Service Worker** directly onto `AppShell`, `/`, `/m`, and `/app`.

**Tech Stack:** Next.js 16 Static Export, TypeScript, Tailwind CSS + Paper/Obsidian `styles/tokens.css`, Web Workers / `OffscreenCanvas`, Web Crypto API (`AES-256-GCM`, `Ed25519`/`ECDSA`/`RSA`), Web Audio API (`AudioContext` + `AnalyserNode`), `pdf-lib` + `qpdf` + `tesseract.js`, `ffmpeg.wasm`, PWA Workbox-lite Service Worker, Capacitor Android, Electron Portable.

---

## 1. Strategic Reality Check (Verified Baseline)

*Note on competitor baseline:* Live inspection of `https://jellykit.site` shows an active homepage counter of `3,000,000+ users`, `547 tools`, `12 categories`, `0 uploads` (with `695` cross-listed category cards plus `1` sponsored Career link). Regardless of social/token viral headlines claiming 55M users, JellyKit's explosive organic adoption comes from five concrete product mechanics verified directly on-site:

1. **Zero-Friction Universal Drop (`"Drop anything — we'll figure out what it is"`)**: Above-the-fold dropzone identifies file types client-side and opens compatible local workflows in one click.
2. **17-Language UI Selector (`EN v`)**: Native menus & discovery in `en, zh, ja, es, fr, de, hi, pt, ru, te, ta, pl, nl, kn, vi, id, ar`. MUXARO currently supports English only.
3. **Radical Long-Tail 1-Tool = 1-URL Architecture**: Every specific task (`png-to-webp`, `jwt-generator`, `emi-calculator`, `screenshot-studio`, `thread-splitter`) has a standalone URL, crisp filter tags (`Works with Image / CSV / PDF`), Star favorites, Recent history, and zero account wall.
4. **Broad Everyday + Creator + Dev Suites**: 134 Developer, 99 Image, 91 Utility/Calculator, 68 Text, 45 Design/Mockup, 38 Data (`CSV Studio` / `JSON Studio`), 36 Security, 33 Social, and 32 Business tools—many missing or buried inside monolithic tabs in MUXARO.
5. **True Browser Offline App-Shell Caching**: First load caches scripts & CSS so reloads work offline without requiring an app install.

### Where MUXARO Already Beats JellyKit (Protected Moats)
Do **not** dilute these strengths during expansion—bind all new tools into them:
- **AI Copilot, Agent ReAct Loop, Local RAG, & Voice Mode**: JellyKit has **0 AI tools**.
- **Offline Scanned PDF OCR (`tesseract.js`) & PDF/A Compliance & Office Exports (`.docx`/`.xlsx`/`.pptx`/`.md`)**: JellyKit explicitly states scanned OCR is unavailable.
- **Full `ffmpeg.wasm` + Native Desktop `ffmpeg`/`yt-dlp` Video Timeline NLE & Stem Splitter**: JellyKit's media conversions rely on real-time browser `MediaRecorder` (`WebM/MP4` fallback).
- **Standalone Signed Android APK (`app-release.apk`) & Portable Windows `.exe` (`MUXARO-Studio-Windows-x64.exe`) + Visual DAG Workflows (`/tools/workflows`)**.

---

## 2. Complete Missing Features & Tools Inventory (`JellyKit` Has → `MUXARO` Lacks)

| Domain | JellyKit Count | MUXARO Current Coverage | Verified Missing Tools & Features in MUXARO |
| --- | --- | --- | --- |
| **Platform, UX & Discovery** | 12 cats, 17 langs | 5 suites, 96 entries (`tools-catalog.ts`), EN only | **17-language UI i18n switcher**; **Hero/Studio Universal File Drop router**; **PWA offline App-Shell `sw.js`**; **`Works with [FileType]` input filter pills**; catalog sort (`Recommended / Popular / A-Z`); **standalone SEO URLs** for sub-tools inside `dev-suite`/`text-suite`; **opt-in recent-file copy cache toggle (25 MB cap) + full "Erase all local data"**; stale `"52 tools / Audio Roadmap"` copy cleanup on `app/tools/page.tsx` |
| **Data & Analytics (`CSV` / `JSON` Studios)** | 38 | `formatJsonSafe`, `csvToJsonSafe`, `jsonToCsvSafe` in `dev-suite` tab | **CSV Studio** (Web Worker auto-profiler, column stats/outliers, **CSV Cleaner**, **CSV Charts** bar/line/histogram/scatter/pie, **Duplicate Row Finder**, **Missing Value Analyzer**, **Split/Merge Columns**, **Sort & Filter grid**, **CSV Validator**, **Delimiter & TSV Converter**); **JSON Studio** (6-tab **Raw / Tree / Interactive Table / Schema / YAML / CSV**, **JSON Diff** ignoring key order, **JSONPath Tester**, **JSON → TypeScript**, **JSON Flatten/Unflatten**, **Sort Keys**, **Escape/Unescape**); **YAML ⇄ JSON**; **XML Formatter/Validator**; **CSV/JSON → SQL `INSERT` + `CREATE TABLE`**; **Mock Data / Schema Generator** (`JSON/CSV/SQL/TS`); **Stats/StdDev/Percentile/IQR calculators** |
| **Design, Mockups & Screenshot Studio** | 45 | `ImageStudioWorkspace` basic pixel ops & SVG trace | **Screenshot Studio** (backgrounds, padding, shadows, rounded corners, annotations); **Device Mockups** (**Browser**, **macOS Window**, **Windows Frame**, **Phone**, **Laptop**); **Code-to-Image** (syntax-highlighted share card); **Vertical & Horizontal Screenshot Stitchers**; **Favicon Bundle + Letter/Emoji Favicon + Multi-size `.ico` + iOS/Android App Icon Packager**; **Sprite Sheet Generator** (`PNG + CSS + JSON`); **Placeholder Image Generator**; **Mesh / Radial / Conic Gradient, Wallpaper, Noise & CSS Pattern Generators**; **CSS Box-Shadow, Text-Shadow, Glassmorphism, Neumorphism, Neo-Brutalism, Button & Blob Generators**; **Font Pairing + Local Font Specimen Preview (`.ttf/.woff2`)**; **CSS `clamp()`, Modular Type Scale, Golden Ratio, 8px Grid, `px⇄rem/em`, `vw/vh`, DPI Print Size**; **WCAG Contrast Checker & 4-Mode Color Blindness Simulator**; **SVG Security & Element Inspector** |
| **Image Expansion** | 99 | 15 (`compress`, `convert`, `resize`, `crop`, `background-remove`, `filters`, `watermark`, `exif`, `palette`, `image-to-svg`, `compare`, `collage`, `social-passport`, `batch`) | **Interactive Layered Photo Editor**; **Before/After Compare Slider UI**; **Regional Blur/Redact & Pixelate Mask Brushes**; **Signature Extractor** (paper ink → transparent PNG); **Green/Blue Screen Chroma-Key w/ Spill Suppression**; **21 Artistic Effects** (Duotone, Halftone, Pencil Sketch, Emboss, Sobel Edges, Posterize, B&W Threshold, Sepia, Invert, Vignette, Film Grain, Solarize, Hue Shift, Gamma, Colorize, **Image → ASCII / Unicode Art**); **Image Grid Splitter**; **Captioned Contact Sheet**; **Circle Avatar Crop & Rounded Corners PNG**; **Meme & Caption Bar Makers**; **Images → Animated GIF Maker & GIF Frame Extractor**; **SVG → PNG Batch Rasterizer**; **Image → Base64 Data URI**; **Webcam Countdown Photo** |
| **Developer, HTTP, Crypto & Network** | 134 | 5 (`JSON/SQL`, `Base64/URL/UUID`, `JWT decode` w/o verify, `Regex`, `Cron`) | **In-Browser HTTP Client** (methods, header/body editor, **Import cURL**, CORS info, **Code Gen**: cURL/`fetch()`/Axios/HTTPie/Python/Go/PHP); **Sandboxed HTML/CSS/JS Live Playground**; **JWT Generator / Signer (`HS256/RS256/PS256/ES256/EdDSA`) + HMAC Verifier**; **2FA / TOTP Live Code & `otpauth://` QR**; **SSH (`ed25519`/`rsa`) & PEM/JWK Key Pair Generator**; **AES-256-GCM File & Text Encrypt/Decrypt (`.enc`)**; **Random Hex, Base64, PIN, NanoID, UUIDv7, Diceware Passphrase, Secret Key**; **IPv4 Subnet/CIDR Calc, Splitter, Range→CIDR & IPv6 Calc**; **`chmod` Octal/Symbolic/Umask Calc**; **Hex Byte Viewer + Search**; **HTML/CSS Formatters & Minifiers**; **Base32, Hex, Binary, Octal, ASCII, ROT13, Morse, Unicode `\u` & Code-Point Inspector**; **Number Base Converter (Base 2–36)**; **URL Tracking Stripper (`utm_*`/`fbclid`/`gclid`), UTM Builder, Query Parser**; **SQL Multi-Dialect `INSERT` & `IN (...)` Generator**; **`.gitignore`, Conventional Commit, Branch Name, GitHub URL & SemVer Tools**; **Regex Escape / Splitter / Match Extractor** |
| **PDF Additions** | 61 | 48 (already beats JellyKit on OCR, PDF/A, Word/Excel/PPTX/MD, AI Translate/Quiz) | **Bates Legal Numbering**; **N-up Pages per Sheet (`2/4/6/9/16`) & Duplex Booklet Maker**; **Interleave Front & Back Scans**; **Extract Odd/Even Pages**; **Duplicate Pages**; **Add Margins** & **Resize PDF Pages (`A4/Letter/A3/A5/Legal`)**; **Add Date Stamp**; **PDF Size Analyzer**, **Font Inspector**, **Color Space Inspector**, **Page Boxes/Dimensions Inspector**; **PDF Presentation Full-Screen Mode**; **Change Password & Restrict Permissions (No Open Password)**; **PDF → Semantic HTML**; **PDF Marquee Screenshot → PNG** |
| **Text, Markdown & Files** | 68 Text + 17 Files | Basic `text-suite` + `archive-suite` (ZIP create/extract, magic sig, hashes, SHA dedupe) | **Split-Pane Live Sanitized Markdown Editor & Full Preview**; **Markdown ⇄ HTML**, **Markdown TOC, Link Extractor, Formatter & Diff**; **Text Find & Replace (Regex)**; **Duplicate Word (`"the the"`) & Repeated Phrase Finder**; **Strip HTML Tags, Collapse Spaces, Smart Quotes, Line Numbers, Shuffle/Reverse Lines**; **Extract Phone Numbers & Numbers**; **Plain-Text PII Redactor**; **30-Style Unicode Fancy Text Generators** (`bold/italic/script/small-caps/bubble/upside-down` + Normalizer); **Archive Peek Browser (no extract)**; **Batch Pattern File Renamer → ZIP**; **Byte-for-Byte File Compare**; **Dropped Folder Size & Type Analyzer** |
| **Social Creator Kit** | 33 | `social-passport` crop + `9:16` video pad | **Social Image Composer & Open Graph (`1200×630`) Card Builder**; **Platform Safe-Area Overlays** (X Header `1500×500`, YT Banner `2560×1440`, IG Story/Reels `1080×1920`, LinkedIn Banner `1584×396`, Circle Profile Avatar); **Live Multi-Platform Character Counter** (`X, IG, LinkedIn, TikTok, YT, SEO, SMS`); **IG/LinkedIn Blank-Line Caption Formatter**; **CamelCase `#Hashtag` Builder**; **Thread Splitter (`1/N`) for X/Threads/Bluesky** |
| **Business PDFs & Calculators** | 32 Biz + 91 Util | 3 Biz PDFs (`Invoice, Receipt, Quote`) + 4 basic units + Date diff | **7 Missing Business PDFs**: **Expense Report**, **Packing Slip**, **Purchase Order**, **Proforma Invoice**, **Credit Note**, **Timesheet → Invoice**, **Simple Bill**; **Marketing/Biz Math**: Margin, Markup, Break-Even, Revenue Growth, Commission, **ROAS/CTR/CPM/CPC/Conversion**, Freelance Rate, Cheque `Amount in Words`; **Finance & Personal Calc**: Compound Interest, CAGR, SIP, EMI/Loan/Mortgage Amortization, Inflation, Rule of 72, VAT/GST, Unit Price Compare, Salary Converter, Split Bill/Tip; **Full Scientific Calc + Quadratic/Fraction/Prime/GCD/Log/Modulo**; **Time/Productivity**: Working Business Days, Timezone Matrix, World Clock, Countdown, **Pomodoro & Lap Stopwatch**, Dice/Random Picker, **BMI/TDEE/Pace**, Fuel & Electricity Cost |
| **Media & WebAudio Generators** | 41 Media | 20 Video + 6 Audio (beats JellyKit on FFmpeg NLE, Whisper STT, Stem Split, Denoise) | **Pure WebAudio Signal Generators** (**Tone Generator**, **White/Pink/Brown Focus Noise**, **Speaker Frequency Sweep**, **Binaural Beats**, **DTMF Keypad**, **Metronome 30–260 BPM**); **Real-Time FFT Audio Spectrogram Viewer**; **Semitone Pitch Shift & Keep-Pitch Tempo Presets**; **Stereo ↔ Mono Channel Tool**; **Video Contact-Sheet Thumbnail Grid**; **Lightweight `MediaRecorder` Fast Fallback**; **Quick Mic Voice Recorder** |

---

## 3. Executive Execution Roadmap (Phased Delivery Plan)

To avoid bloating bundle size or creating 400 fragmented spaghetti files, organize execution into **5 Waves**. Each task builds reusable engines + data-driven route registries (`generateStaticParams()`) so static builds (`export-static.mjs`), Capacitor APK, and Electron `.exe` stay fast and maintainable.

---

### Wave 1 — Viral Growth Infrastructure: Universal Smart Drop, 17-Language i18n & Offline PWA (`Week 1–2`)

#### Task 1.1: Universal Smart File Router (`"Drop Anything"`)
**Files:**
- Create: `apps/web/lib/smart-drop-router.ts`
- Create: `apps/web/components/ds/UniversalDropzone.tsx`
- Modify: `apps/web/lib/tools-catalog.ts` (add optional `acceptedInputs?: FileKind[]` metadata on `StudioToolMeta`)
- Modify: `apps/web/components/studio-v2/StudioSuiteBrowser.tsx`, `apps/web/app/page.tsx`
- Test: `apps/web/lib/__tests__/smart-drop-router.test.mjs`

**Implementation Spec:**
1. Extend `detectFileSignature` (`apps/web/lib/utilities/utility-engine.ts`) with lightweight UTF-8 heuristic sniffing (JSON, CSV/TSV delimiter frequency, YAML, Markdown, SVG `<svg`, SQL, JWT `eyJ...`, `.ttf/.otf/.woff2`, HTML).
2. Return ordered recommended workflows `{ primaryHref, primaryLabel, secondaryActions: StudioToolMeta[], detectedKind, summary }` and hydrate `useOpenedArtifact()` (`setArtifactFromFile`) so clicking any suggested action opens that tool with the dropped file already loaded.
3. Add `"Drop anything · Zero uploads"` card onto Home (`/`) and Studio (`/m`, `/app`) top panels.
4. **TDD Test:** Assert routing for PNG -> Image Compress/Remove BG/Screenshot Studio, CSV -> CSV Studio, JSON -> JSON Studio, PDF -> Reader/Compress/Smart Redact, `.zip` -> Safe Archive Browser, and malformed `.bin` fallback.

#### Task 1.2: 17-Language Localization Engine (`i18n`) + Catalog Facet Filters
**Files:**
- Create: `apps/web/lib/i18n/locales.ts` (17 language codes matching JellyKit: `en, zh, ja, es, fr, de, hi, pt, ru, te, ta, pl, nl, kn, vi, id, ar` with RTL `dir="rtl"` handling for `ar`)
- Create: `apps/web/lib/i18n/dictionaries/` (`en.json` + compact JSON bundles loaded dynamically)
- Create: `apps/web/hooks/useLocale.ts`
- Modify: `apps/web/components/studio-v2/StudioWorkspaceApp.tsx` (navbar compact `EN v` selector), `apps/web/components/ToolsCatalogGrid.tsx` (`Works with [Type]` pills + sort selector `Recommended / A-Z / Recent`), `apps/web/app/tools/page.tsx` (remove stale `"52"` / `"Audio Roadmap"` copy)
- Test: `apps/web/lib/__tests__/i18n-completeness.test.mjs` (verifies all keys exist across all 17 locale dictionaries)

#### Task 1.3: Offline App-Shell PWA & Local Storage Privacy Controls
**Files:**
- Create: `apps/web/public/sw.js` (versioned cache-first shell for `/out` static JS/CSS/fonts/routes, ignoring `/api/*` and streaming downloads handled by `sw-stream.js`)
- Create: `apps/web/public/manifest.webmanifest`
- Modify: `apps/web/app/layout.tsx`, `apps/web/components/studio-v2/VaultView.tsx`, `apps/web/app/settings/page.tsx` (add opt-in `"Keep copies of recent files"` 25 MB toggle + one-click `"Erase all local data"` wiping `localStorage` + IndexedDB Vault + Thumbnails + Chat sessions)

---

### Wave 2 — Data Workbenches (`CSV Studio` & `JSON Studio`) + Developer, Crypto & Network Suite (`Week 2–4`)

#### Task 2.1: Worker-Backed Data Engine + Interactive `CSV Studio` & `JSON Studio`
**Files:**
- Create: `apps/web/lib/data/csv-profiler.ts` & `apps/web/lib/data/data-worker.ts` (streaming parse, column type inference, mean/median/quartiles/IQR/outliers, dedupe, column split/merge, delimiter switch, mock schema synthesis, CSV/JSON -> SQL `INSERT`/`CREATE TABLE`)
- Create: `apps/web/lib/data/json-transforms.ts` (structural `diffJsonObjects` ignoring key order, `evalJsonPath`, `jsonToTypeScript`, `flattenJson`/`unflattenJson`, YAML ⇄ JSON pure TS parser/serializer, XML formatter/validator)
- Create: `apps/web/components/data-v2/CsvStudioWorkspace.tsx` (grid + Canvas/SVG Bar/Line/Histogram/Scatter/Pie charts) & `apps/web/components/data-v2/JsonStudioWorkspace.tsx` (6 tabs: `Raw | Tree | Table | Schema | YAML | CSV`)
- Create: `apps/web/app/tools/data/[tool]/page.tsx` (`generateStaticParams` exposing standalone routes for all ~38 Data tools)
- Test: `apps/web/lib/__tests__/data-studio.test.mjs`

#### Task 2.2: Developer, Cryptography, HTTP Client & Network Toolkit
**Files:**
- Create: `apps/web/lib/dev/crypto-tools.ts` (SubtleCrypto `AES-256-GCM` `.enc` file/text encrypt/decrypt via PBKDF2, JWK/PEM `Ed25519`/`ECDSA`/`RSA` key pair generator + OpenSSH public formatter, JWT Signer & HMAC verifier, RFC 6238 TOTP `otpauth://`, UUIDv7/NanoID/Diceware passphrase)
- Create: `apps/web/lib/dev/network-math.ts` (IPv4 CIDR subnet math/splitter/range→CIDR, IPv6 expand/compress, `chmod` octal/symbolic, BigInt base 2–36 converter, Hex byte inspector)
- Create: `apps/web/lib/dev/code-generators.ts` (cURL parser + converter to `fetch`/Axios/HTTPie/Python/Go/PHP, UTM/tracking parameter stripper, HTML/CSS formatter/minifier, `.gitignore` + Conventional Commit builders, UTF-8 text/hex/binary/Morse/Unicode inspector)
- Create: `apps/web/components/dev-v2/` (`HttpClientWorkspace.tsx` with explicit CORS disclosure, `CodeSandboxWorkspace.tsx` locked iframe, `MicroDevToolRenderer.tsx` data-driven single-purpose UI)
- Create: `apps/web/app/tools/dev/[tool]/page.tsx` (`generateStaticParams` exposing direct-link URLs for every developer/security tool)
- Test: `apps/web/lib/__tests__/dev-crypto-network.test.mjs` (AES-GCM roundtrip, JWT HMAC sign+verify, IPv4 CIDR overlap, ZIP-free SSRF safety checks)

---

### Wave 3 — Viral Creator Magnet: Design, Screenshot Mockups, Social Kit & Image Effects (`Week 4–6`)

#### Task 3.1: Screenshot Studio, Device Mockups, Code-to-Image & Icon Packs
**Files:**
- Create: `apps/web/lib/design/mockup-renderer.ts` (Canvas/SVG compositing for Browser, macOS, Windows, Phone, Laptop frames, vertical/horizontal screenshot stitching, custom mesh/noise/pattern wallpapers)
- Create: `apps/web/lib/design/asset-packagers.ts` (multi-size `.ico` binary encoder + Apple/Android/PWA zip packager, Sprite Sheet packer outputting `sprites.png + sprites.json + sprites.css`)
- Create: `apps/web/lib/design/css-math.ts` (WCAG contrast ratio, OKLCH/HSL/RGB/HEX conversions, CSS `clamp()`, modular type scale, Glassmorphism/Neumorphism/Neo-Brutalism/Shadow CSS generators, 4-type Color Blindness LMS matrices)
- Create: `apps/web/components/design-v2/` (`ScreenshotStudioWorkspace.tsx`, `CodeToImageWorkspace.tsx`, `DesignToolRenderer.tsx`)
- Create: `apps/web/app/tools/design/[tool]/page.tsx`
- Test: `apps/web/lib/__tests__/design-css-ico.test.mjs` (valid `.ico` header magic bytes, WCAG AA/AAA ratios, `clamp()` math)

#### Task 3.2: Social Creator Suite & Advanced Image Effects
**Files:**
- Modify: `apps/web/lib/image/image-engine.ts` (add 21 filter kernels: Sobel edges/sketch, halftone dot raster, duotone LUT, emboss, posterize, film grain, chroma-key YUV spill suppression, paper signature alpha extraction, animated GIF encoder/frame decoder, SVG→PNG target rasterizer, Image→ASCII)
- Create: `apps/web/lib/social/social-formatters.ts` (platform safe-zone coordinates, live multi-network character tracker, IG blank-line `\u2800` preservations, `#CamelCase` tagger, numbered `1/N` Thread Splitter)
- Create: `apps/web/components/image/LayeredPhotoEditor.tsx` & `BeforeAfterCompareSlider.tsx` & `RegionRedactBrush.tsx`
- Create: `apps/web/app/tools/social/[tool]/page.tsx` + update `IMAGE_TOOLS_CATALOG`
- Test: `apps/web/lib/__tests__/image-effects-social.test.mjs`

---

### Wave 4 — PDF Completeness, Business Suite, Writing/Markdown & Calculators (`Week 6–8`)

#### Task 4.1: Close Remaining 14 PDF Features + 7 Business PDF Templates
**Files:**
- Modify: `apps/web/lib/pdf/pdf-document.ts` & `apps/web/lib/pdf/advanced-pdf.ts` (add `applyBatesNumbering`, `imposeNUpPdf`, `imposeBookletPdf`, `interleaveFrontBackPdfs`, `duplicatePdfPages`, `resizePdfPages`, `addPdfMargins`, `inspectPdfFontsAndColorSpaces`, `analyzePdfByteWeights`, `restrictPdfPermissions` via `qpdf` WASM)
- Modify: `apps/web/lib/pdf/business-docs.ts` (add 7 document layouts: `expense-report`, `packing-slip`, `purchase-order`, `proforma-invoice`, `credit-note`, `timesheet-invoice`, `simple-bill`)
- Modify: `apps/web/components/pdf-v2/PdfReaderStage.tsx` (add Full-Screen Presentation Mode & Marquee Region Screenshot → PNG)
- Update: `PDF_TOOLS_CATALOG` & `PdfToolRenderer.tsx`
- Test: `apps/web/lib/__tests__/pdf-imposition-business.test.mjs`

#### Task 4.2: Standalone Markdown/Text Tools, Archive Browser & Business/Finance Calculator Matrix
**Files:**
- Create: `apps/web/lib/text/markdown-tools.ts` (XSS-sanitized Markdown ⇄ HTML, GitHub TOC extractor, duplicate-word & repeated-phrase detector, smart quotes, phone/number extract, plain-text PII redactor, 30 Unicode fancy text styles + reverse normalizer)
- Create: `apps/web/lib/calculators/calculator-engines.ts` (formula registry for Finance: Compound Interest, CAGR, SIP, EMI/Loan/Mortgage amortization, Inflation, Rule of 72, VAT/GST; Marketing: Margin/Markup/Break-Even/ROAS/CTR/CPM/CPC; Time: Working Business Days excluding weekends/holidays, Timezone/ISO/Week; Scientific expression parser + Quadratic/Prime/GCD/Log/Fraction + Health BMI/TDEE/Pace + Amount-in-Words cheque writer)
- Create: `apps/web/components/text-v2/MarkdownEditorWorkspace.tsx` & `apps/web/components/calculators/CalculatorToolWorkspace.tsx`
- Create: `apps/web/app/tools/text/[tool]/page.tsx` & `apps/web/app/tools/calculators/[tool]/page.tsx`
- Test: `apps/web/lib/__tests__/calculators-text.test.mjs`

---

### Wave 5 — Pure WebAudio Signal Tools, AI-Tool Coupling & Multi-Platform Packaging (`Week 8–9`)

#### Task 5.1: Lightweight WebAudio Synthesizers, Spectrogram & Video Contact Sheet
**Files:**
- Create: `apps/web/lib/audio/signal-synth.ts` (real-time oscillator Tone, White/Pink/Brown Noise, Frequency Sweep, Binaural Beats, DTMF keypad, precision `AudioContext.currentTime` Metronome 30–260 BPM, Stereo ↔ Mono & Channel Swap)
- Modify: `apps/web/components/audio/AudioEditorWorkspace.tsx` (add FFT `AnalyserNode` Color Spectrogram mode + standalone Pitch/Tempo presets)
- Create: `apps/web/lib/ffmpeg/contact-sheet.ts` (video contact-sheet thumbnail grid + optional real-time `MediaRecorder` fast preset fallback for low-RAM mobile WebViews)
- Create: `apps/web/app/tools/audio/signals/[tool]/page.tsx`

#### Task 5.2: Register New Tools into AI Copilot & Visual Workflow DAG + Full Release Gate
**Files:**
- Modify: `apps/web/lib/ai/tool-registry.ts` & `apps/web/lib/ai/recipe-planner.ts` (register CSV cleaner, JSON diff, Screenshot Studio, Bates PDF, Booklet PDF, AES Encrypt, TOTP, Business Docs into Tool RAG & multi-step AI recipes so chat prompts like *"Extract tables from this PDF, clean duplicates in CSV Studio, and give me SQL INSERTs"* run autonomously!)
- Modify: `apps/web/lib/processing/workflow-engine.ts` (add new typed edges across `csv`, `json`, `pdf`, `image`, `zip`)
- **Final Verification Gate (Run Before Declaring Wave Complete):**
  1. `npm --prefix apps/web run lint`
  2. `sloplint.mjs --scope app --tier floor --json` (`0` fails)
  3. `npm --prefix apps/web run test:ai` + `test:ai-evals` + all `__tests__/*.test.mjs`
  4. `node apps/web/scripts/export-static.mjs` (verify static export passes cleanly for all 500+ routes and measure total APK bundle size budget—keep WASM/dictionary assets lazily fetched or pruned so `app-release.apk` stays responsive!)
  5. Playwright multi-viewport (`320px`, `390px`, `1280px`) sweep + `prepare:www` + `cap sync android` + `gradlew assembleRelease` + `electron-builder` desktop package.

---

## 4. Technical Risk Controls & Packaging Guardrails

1. **Bundle Size vs Android APK Limit:** Pre-rendering 500+ static Next.js routes grows HTML count; keep routes lightweight by sharing 8–10 data-driven renderer components (`MicroDevToolRenderer`, `CalculatorToolWorkspace`, `DesignToolRenderer`) + dynamic `next/dynamic` (`{ ssr: false }`) imports per engine so per-route JS chunks stay small and `apps/mobile/www` / APK stays compact.
2. **Mobile RAM & Canvas Limits:** Large CSVs (>100k rows) or multi-megapixel screenshot mockups must execute inside Web Workers / `OffscreenCanvas` with Eco GPU guards (`data-lightweight="true"`).
3. **XSS & Zip-Slip Hygiene:** Sanitize all rendered HTML/Markdown (`DOMPurify` + sandboxed preview iframe with `sandbox="allow-scripts"` without `allow-same-origin`), and preserve `isSafeArchivePath` bomb/traversal checks across new archive/batch renamer tools.
