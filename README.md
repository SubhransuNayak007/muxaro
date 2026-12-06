<div align="center">

<p>
  <a href="https://muxaro.vercel.app">
    <img src="assets/branding/muxaro-hero-v3.svg" alt="MUXARO v3.0 — 634 Local-First Studio Tools, ReAct Copilot & Multi-ATS Career Engine" width="880" />
  </a>
</p>

<p>
  <strong>Private, zero-upload workspace for files, media, career documents, and local AI.</strong>
  <br />
  Run <strong>634 client-side tools</strong>, audit resumes across <strong>6 ATS engines</strong>, execute <strong>Pyodide Python</strong> &amp; multi-turn Copilot workflows, or process 12K video/audio locally on <strong>Web</strong>, <strong>Windows (.exe)</strong>, and <strong>Android (.apk)</strong>.
</p>

<p>
  <a href="https://muxaro.vercel.app">
    <img src="https://img.shields.io/badge/Live_App-muxaro.vercel.app-1A1612?style=for-the-badge&logo=vercel&logoColor=FCF9F2" alt="Live Production Web App" />
  </a>
  <a href="https://github.com/SubhransuNayak007/muxaro/releases/tag/v3.0.0">
    <img src="https://img.shields.io/badge/Release-v3.0.0-1E4ED0?style=for-the-badge" alt="MUXARO v3.0.0 Release" />
  </a>
  <a href="https://muxaro.vercel.app/tools">
    <img src="https://img.shields.io/badge/Local_Tools-634_Utilities-047857?style=for-the-badge" alt="634 Local Tools" />
  </a>
  <a href="https://github.com/SubhransuNayak007/muxaro/actions/workflows/ci.yml">
    <img src="https://github.com/SubhransuNayak007/muxaro/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <a href="https://github.com/SubhransuNayak007/muxaro/actions/workflows/security.yml">
    <img src="https://github.com/SubhransuNayak007/muxaro/actions/workflows/security.yml/badge.svg" alt="Security Scan" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-Apache_2.0-254EDB?style=flat-square" alt="Apache 2.0 License" />
  </a>
</p>

<p>
  <a href="https://muxaro.vercel.app"><strong>🚀 Launch Web Studio</strong></a> ·
  <a href="#-v30-product-film--walkthrough"><strong>🎬 Watch v3.0 Film</strong></a> ·
  <a href="#-release-apps--downloads-v300"><strong>📦 Download Apps (.exe / .apk)</strong></a> ·
  <a href="#-whats-new-in-v30"><strong>✨ What's New</strong></a> ·
  <a href="#-interface-gallery"><strong>📸 Screenshots</strong></a> ·
  <a href="#-634-tool-studio-matrix"><strong>🛠️ Tool Matrix</strong></a> ·
  <a href="#-architecture"><strong>🏛️ Architecture</strong></a> ·
  <a href="docs/README.md"><strong>📚 Docs Index</strong></a> ·
  <a href="#-repository-visitors-clones--growth-history"><strong>📊 Traffic &amp; Clones</strong></a>
</p>

</div>

---

## 🎬 v3.0 Product Film &amp; Walkthrough

<div align="center">

<p align="center">
  <a href="https://raw.githubusercontent.com/SubhransuNayak007/muxaro/main/assets/animations/muxaro-v3-film.mp4" title="Watch full 1920x1080 60fps MUXARO v3.0 SaaS Product Film">
    <img src="assets/animations/muxaro-v3-demo.gif" alt="MUXARO v3.0 Workbench, 634 Tools, Multi-ATS Resume Engine, ReAct Copilot & Adaptive Glass Demo" width="880" />
  </a>
</p>

| Release Media Asset | Resolution &amp; Frame Rate | Duration | Action |
| :--- | :---: | :---: | :--- |
| **MUXARO v3.0 Flagship SaaS Film** | `1920 × 1080` · `60 fps` | `20.0s` | [**▶ Watch / Download `muxaro-v3-film.mp4` (`5.51 MB`)**](https://github.com/SubhransuNayak007/muxaro/releases/download/v3.0.0/muxaro-v3-film.mp4) · [Raw Git](assets/animations/muxaro-v3-film.mp4) |
| **MUXARO v3.0 Studio Promo Cut** | `1920 × 1080` · `60 fps` | `20.0s` | [**▶ Watch / Download `muxaro-v3-promo.mp4` (`4.58 MB`)**](https://github.com/SubhransuNayak007/muxaro/releases/download/v3.0.0/muxaro-v3-promo.mp4) · [Raw Git](assets/animations/muxaro-v3-promo.mp4) |

<sub>Click the preview above or use the links to stream the uncompressed 1080p60 H.264 release films.</sub>

</div>

---

## ✨ What's New in v3.0

- **634 Unified Local-First Tools (`/tools`, `/all-tools`):** Expanded from 52 to **634 interactive utilities** running directly in browser WebAssembly &amp; WebGPU memory across PDF engineering, FFmpeg media processing, audio DAW mastering, image cutouts &amp; effects, JSON/CSV analytics, cryptography, Dev/Security scanners, 3D STL/G-code tools, calculators, and social formatters.
- **Multi-ATS Resume Checker &amp; Studio (`/tools/ats-checker`, `/tools/resume-builder`):**
  - Reverse-engineered parsing &amp; diagnostics inspired by modern ATS scoring workflows: **7 weighted rubrics**, bullet-impact auditing, and **6 live enterprise ATS simulators** (`Workday`, `Greenhouse`, `Lever`, `Oracle Taleo`, `iCIMS`, `SAP SuccessFactors`).
  - Client-only PDF, DOCX, LaTeX, RenderCV YAML, JSON Resume, and Reactive Resume importers + selectable-text vector **PDF**, **DOCX**, **Markdown**, **YAML**, and **JSON** exporters.
- **Multi-Turn ReAct Copilot v4 (`/ai`):** Plan/Verify/Reflexion agent harness (`agent-harness.ts`), structured PDF/DOCX/CSV ingestion (`document-ingestion.ts`), in-browser **Pyodide Python** chart &amp; data sandboxing, PII-masked BYOK/Ollama SSE streaming, and offline **Voice Orb** (`<20 ms` speech barge-in).
- **3-Mode Adaptive Glass Engine (`/settings`):** Switch seamlessly between **Eco** (zero-blur maximum battery efficiency), **Frost** (hardware backdrop blur), and **Liquid Glass** (WebGL2 lens refraction physics) with independent intensity sliders.
- **Interactive Bento Workbench (`/`):** Target-size Discord/WhatsApp/Email bitrate calculator, container stream-copy remuxing, Universal File Quick-Route dropzone, and real-time image payload savings preview.
- **Updated Cross-Platform Native Apps:** Bundled with the full `v3.0` Next.js static export across **Windows Portable `.exe`** (`Electron 35`), **Android `.apk`** (`Capacitor 7` + dark Material styling), and **Chrome Extension** (`Manifest V3`).

---

## 📦 Release Apps &amp; Downloads (`v3.0.0`)

Every release binary and checksum is published cleanly on [**GitHub Releases (`v3.0.0`)**](https://github.com/SubhransuNayak007/muxaro/releases/tag/v3.0.0):

| Platform / Package | Runtime Stack | Highlight Capabilities | Download Asset |
| :--- | :--- | :--- | :--- |
| **Web Workspace** | Next.js `16.4` · WASM · WebGPU | Instant zero-install access to all 634 tools &amp; ATS Studio | [**Open Live App (`muxaro.vercel.app`)**](https://muxaro.vercel.app) |
| **Windows Desktop** | Electron `35` · Portable `x64` | Out-of-process `FFmpeg` + `yt-dlp`, `whisper.cpp`, Piper TTS, LAN Mesh | [**`MUXARO-Studio-Windows-x64.exe`**](https://github.com/SubhransuNayak007/muxaro/releases/download/v3.0.0/MUXARO-Studio-Windows-x64.exe) |
| **Android Mobile** | Capacitor `7.4` · Java SDK | Native `MuxaroAi` &amp; `MuxaroMedia` plugins, camera scan, offline speech | [**`MUXARO-Studio.apk`**](https://github.com/SubhransuNayak007/muxaro/releases/download/v3.0.0/MUXARO-Studio.apk) |
| **Chrome Extension** | Manifest V3 · JS Bridge | Residential direct-bridge helper &amp; media handoff | [**`muxaro-chrome-extension-v3.0.0.zip`**](https://github.com/SubhransuNayak007/muxaro/releases/download/v3.0.0/muxaro-chrome-extension-v3.0.0.zip) |
| **Self-Hosted Web &amp; API** | Next.js + Fastify `5` Tarballs | Production `.next` bundle, `media-worker`, SPDX SBOM &amp; `SHA256SUMS.txt` | [**Browse Release Assets**](https://github.com/SubhransuNayak007/muxaro/releases/tag/v3.0.0) |

---

## 📸 Interface Gallery

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Unified Local Workbench (<code>/</code>)</strong><br />
      <img src="assets/screenshots/homepage.png" alt="MUXARO Unified Local Workbench Homepage" width="100%" /><br />
      <sub>Instant URL/file router, zero-upload local dropzone, and clean Adaptive Glass navigation.</sub>
    </td>
    <td width="50%" align="center">
      <strong>Interactive Studios Bento (<code>/</code>)</strong><br />
      <img src="assets/screenshots/bento-workbench.png" alt="MUXARO Interactive Studios Bento Workbench" width="100%" /><br />
      <sub>Live Discord/WhatsApp bitrate calculator, PDF pipeline, Quick-Route, and image compression preview.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>634-Tool Directory (<code>/tools</code>)</strong><br />
      <img src="assets/screenshots/tools-suite.png" alt="MUXARO 634 Local Studio Tools Directory" width="100%" /><br />
      <sub>Keyboard-first <code>⌘K</code> palette and instant category filtering across all 11 suites.</sub>
    </td>
    <td width="50%" align="center">
      <strong>ReAct AI Copilot Workspace (<code>/ai</code>)</strong><br />
      <img src="assets/screenshots/ai-copilot.png" alt="MUXARO Copilot Multi-Turn ReAct Workspace" width="100%" /><br />
      <sub>Offline Harness + WebGPU local inference for PDF-to-Excel, Python charts, Zod schemas, and secret scans.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>ATS Resume Studio &amp; Live Sheet (<code>/tools/resume-builder</code>)</strong><br />
      <img src="assets/screenshots/resume-builder.png" alt="MUXARO ATS Resume Studio Live Editable Paper" width="100%" /><br />
      <sub>Live A4/Letter inline paper editing, ATS score pill, and clean vector PDF/DOCX/LaTeX export.</sub>
    </td>
    <td width="50%" align="center">
      <strong>Multi-ATS Checker &amp; 6 Simulators (<code>/tools/ats-checker</code>)</strong><br />
      <img src="assets/screenshots/ats-checker.png" alt="MUXARO Multi-ATS Resume Checker Scoreboard" width="100%" /><br />
      <sub>Composite ATS score, 6 parser simulations, keyword gap list, bullet coach, and linear text extraction.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/screenshots/about-page.png" alt="About MUXARO Architecture Pillars" width="520" />
  <img src="assets/screenshots/mobile-studio.png" alt="MUXARO Android Mobile Studio" width="260" />
  <br />
  <sub><em>Engineering Philosophy (<code>/about</code>) and Android Mobile Studio (<code>/m</code> inside <code>MUXARO-Studio.apk</code>).</em></sub>
</p>

---

## 🛠️ 634-Tool Studio Matrix

Every tool slug in `ALL_STUDIO_TOOLS` is deduplicated, indexed in the sitemap, and runnable locally without mandatory server uploads:

| Suite | Count | Flagship Capabilities | Entry Route |
| :--- | :---: | :--- | :--- |
| **Dev &amp; Security** | `110` | JWT sign/verify, AES-256-GCM crypto, API secret scanner, CIDR/IPv6 subnetting, SemVer, cURL snippets, Regex | [`/tools/dev`](https://muxaro.vercel.app/tools) |
| **Images &amp; Cutout** | `93` | Background removal cutout, signature extraction, chroma key, 26+ GPU effects, SVG sanitizer, ASCII/GIF89a | [`/tools/image`](https://muxaro.vercel.app/tools/image) |
| **PDF Engineering** | `87` | QPDF optimization, Tesseract OCR, permanent PII burn-in redaction, digital e-sign, table-to-Excel, bookmarks, ATS Resume Studio | [`/tools/pdf`](https://muxaro.vercel.app/tools/pdf) |
| **Calculators** | `82` | Scientific parser, quadratic complex, loan/finance math, working-days, cheque-words, unit &amp; BMI converters | [`/tools/calculators`](https://muxaro.vercel.app/tools) |
| **Text &amp; Markdown** | `69` | Diff viewer, LaTeX-to-HTML, Bionic reading, HTML sanitizer, TOC builder, duplicate &amp; PII scrubbers | [`/tools/text`](https://muxaro.vercel.app/tools) |
| **Design &amp; 3D** | `66` | Binary 3D STL lithophane builder, G-code inspector, WCAG AA/AAA contrast, color-blindness simulator, Flexbox/Bento grid builder | [`/tools/design`](https://muxaro.vercel.app/tools) |
| **Data &amp; Schemas** | `38` | RFC 4180 CSV SQL query engine, JSONPath, YAML ⇄ JSON ⇄ TypeScript, schema diffing, mock data &amp; visual graph | [`/tools/data`](https://muxaro.vercel.app/tools) |
| **Audio DAW &amp; Voice** | `30` | Multi-track audio editor, EBU R128 loudness normalization, DSP pitch/tempo/reverse, tone synth, Speech Studio | [`/tools/audio-editor`](https://muxaro.vercel.app/tools/audio-editor) |
| **Video &amp; Transcode** | `21` | Target-MB compressor, `-c copy` stream-copy trimmer, screen recorder, silence remover, crop/reframer, 3D Shotreel | [`/tools/video-editor`](https://muxaro.vercel.app/tools/video-editor) |
| **Social &amp; Creators** | `19` | One-Link Bio builder (`/tools/one-link`), character-budget counters, OG cards, IG/X formatters, UTM builder | [`/tools/one-link`](https://muxaro.vercel.app/tools/one-link) |
| **Workflows &amp; Career** | `19` | Typed DAG workflows, Batch Centre, Resume Builder (`/tools/resume-builder`), Multi-ATS Checker (`/tools/ats-checker`) | [`/tools/ats-checker`](https://muxaro.vercel.app/tools/ats-checker) |

---

## 🏛️ Architecture

<p align="center">
  <img src="assets/diagrams/architecture.svg" alt="MUXARO v3.0 Multi-Platform System Architecture" width="960" />
</p>

```mermaid
flowchart TD
    INPUT(["Drop File, Paste Link, Type, or Speak"]) --> ROUTE{"Smart-Drop & ReAct Router"}

    ROUTE -->|"Natural Prompt / File"| COPILOT["Copilot v4 (/ai) · Plan + Reflexion + Pyodide"]
    ROUTE -->|"Resume PDF / DOCX / JD"| ATS["Multi-ATS Studio · 6 Simulators & Vector Export"]
    ROUTE -->|"Document / Image / Data"| WASM["Browser WASM Core · pdf-lib · QPDF · Tesseract"]
    ROUTE -->|"Video / Audio / URL"| MEDIA["FFmpeg.wasm or Native Out-of-Process Pipeline"]

    COPILOT --> OUTPUT(["Downloadable File · Vector Sheet · Cited Answer"])
    ATS --> OUTPUT
    WASM --> OUTPUT
    MEDIA --> OUTPUT
```

---

## ⚡ Tech Stack

| Layer | Technologies | Implementation Notes |
| :--- | :--- | :--- |
| **Web Studio (`apps/web`)** | Next.js `16.4`, React `19`, TypeScript `5.6`, Tailwind CSS `3.4` | Static-export compatible (`apps/web/out`), deployed on [Vercel](https://muxaro.vercel.app) with CSP &amp; COOP headers |
| **AI &amp; Rag Harness** | `@huggingface/transformers`, `all-MiniLM-L6-v2`, Ollama / llama-server | Hybrid BM25 + vector RAG, ReAct tool dispatcher, context compaction, prompt-injection HITL gates |
| **Career &amp; ATS Engine** | `pdf-lib`, `pdfjs-dist`, `jszip`, custom NLP rubrics | Zero-upload PDF/DOCX/YAML parser, 6 ATS simulators, vector PDF &amp; Word `.docx` exporters |
| **Offline Speech** | Web Audio `16 kHz` PCM + VAD, `whisper.cpp`, `Piper` ONNX, Android Speech | `<20 ms` barge-in cancellation, hardware RMS amplitude telemetry |
| **Desktop (`apps/desktop`)** | Electron `35`, Node.js `24`, `ffmpeg-static`, `yt-dlp` | Portable Windows x64 `.exe`, local IPC server, encrypted LAN Wi-Fi mesh sharing |
| **Mobile (`apps/mobile`)** | Capacitor `7.4`, Android SDK (`MuxaroAiPlugin`, `MuxaroMediaPlugin`) | Native Android speech, TTS queueing, hardware camera document scanner, Night theme support |
| **Backend (`apps/api`, `apps/media-worker`)** | Fastify `5`, Zod `4`, `drizzle-orm` (SQLite / Postgres), BullMQ | Optional self-hosted REST/SSE gateway, Copilot thread persistence, SSRF host guard, stateless tunnel |

---

## 🚀 Quick Start &amp; Local Verification

### 1. Run the Web Workbench (`apps/web`)

```bash
git clone https://github.com/SubhransuNayak007/muxaro.git
cd muxaro

npm --prefix apps/web ci
npm --prefix apps/web run dev
```

Visit `http://localhost:3000` (or `/ai` for Copilot, `/tools` for all 634 utilities, `/tools/ats-checker` for Multi-ATS audits).

### 2. Build Native Release Binaries

<details>
<summary>Expand Windows Portable (.exe) &amp; Android (.apk) build commands</summary>

```bash
# 1. Build shared Next.js static export
cd apps/web
STATIC_EXPORT=1 npm run build
cd ../..

# 2. Windows Portable .exe (outputs apps/desktop/release/MUXARO-Studio-Windows-x64.exe)
npm --prefix apps/desktop ci
npm --prefix apps/desktop run build

# 3. Signed Android Release .apk (requires JDK 21 & Android SDK)
npm --prefix apps/mobile ci
npm --prefix apps/mobile run build:apk
```

</details>

### 3. Run Verification &amp; Test Suites

```bash
# Web TypeScript check & static UI/portability lint
npm --prefix apps/web run lint

# AI Harness, Document Ingestion, Intent & Evals
npm --prefix apps/web run test:ai
npm --prefix apps/web run test:ai-evals

# Tool Engines, Resume/ATS Suite, Data, Dev, Design & SEO tests
node --test apps/web/lib/__tests__/*.test.mjs

# API Gateway, Security Guards & Chrome Extension specs
npm --prefix apps/api run typecheck && npm --prefix apps/api test
node --experimental-strip-types security/tests/ssrf.test.ts
node packages/chrome-extension/test-manifest.js
```

---

## 📁 Repository Layout

<details>
<summary>Expand organized monorepo structure</summary>

```text
muxaro/
├── apps/
│   ├── web/                # Next.js 16 studio, 634 local tools, Resume/ATS suite, ReAct Copilot
│   ├── desktop/            # Electron 35 Windows x64 portable workstation & local AI bridge
│   ├── mobile/             # Capacitor 7 Android APK + MuxaroAiPlugin / MuxaroMediaPlugin
│   ├── api/                # Optional Fastify 5 REST/SSE API + Postgres/SQLite persistence
│   └── media-worker/       # Standalone FFmpeg / FFprobe microservice
├── packages/
│   ├── chrome-extension/   # Manifest V3 Chrome direct-bridge extension
│   ├── config/             # Shared brand & tier configuration
│   ├── contracts/          # Shared TypeScript API/job contracts
│   ├── db/                 # Drizzle ORM schema & SQL migrations (including 003_copilot_persistence.sql)
│   ├── entitlements/       # Quota & credit ledger engine
│   ├── network/            # Hardened outbound networking helpers
│   ├── shared/             # Common types & utilities
│   └── source-adapters/    # Compliant URL inspection adapters
├── assets/
│   ├── animations/         # muxaro-v3-film.mp4 (1080p60), muxaro-v3-promo.mp4, muxaro-v3-demo.gif
│   ├── branding/           # muxaro-hero-v3.svg, muxaro-logo.svg, mark SVGs
│   ├── diagrams/           # architecture.svg, database.svg, media-pipeline.svg
│   └── screenshots/        # Fresh 1280x800 Studio UI captures across core tools & mobile
├── docs/                   # Curated specs, architecture dossiers & redesign plans (see docs/README.md)
├── security/               # SSRF guard, FFmpeg sanitizer, rate limiter & security tests
├── scripts/                # IndexNow & monorepo automation scripts
├── CHANGELOG.md            # Versioned release notes (v3.0.0 / v2.0.0 / v0.1.0)
├── LICENSE                 # Apache License 2.0
├── NOTICE                  # Copyright & out-of-process boundary notices
├── SECURITY.md             # Vulnerability disclosure policy & 48h triage SLA
└── THIRD_PARTY_NOTICES.md  # Verified dependency & external binary attributions
```

</details>

---

## 🔐 Security &amp; License

- **Client-Isolated WASM Execution:** PDF manipulation, OCR, ATS resume parsing, image optimization, CSV/JSON transforms, and Python execution run strictly in local browser memory with zero mandatory server uploads.
- **Hardened Native Pipelines:** Out-of-process binaries (`ffmpeg`, `ffprobe`, `yt-dlp`) execute via validated argument vectors (`shell: false`), strict path containment, and RFC-1918 / metadata SSRF IP filters. See [`SECURITY.md`](SECURITY.md).
- **Clean-Room Apache License 2.0:** First-party source code across `apps/`, `packages/`, and `security/` is licensed under **[Apache License 2.0](LICENSE)**. External codecs and CLI tools are executed cleanly out-of-process or in isolated WASM workers with full attributions in [`NOTICE`](NOTICE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

---

## 📊 Repository Visitors, Clones &amp; Growth History

<div align="center">

<p align="center">
  <img src="assets/diagrams/traffic-history.svg" alt="MUXARO GitHub Repository Visitors and Clones 14-Day History Graph" width="920" />
</p>

| Metric | 14-Day Total (`Nov 22 – Dec 05`) | Unique Reach | Source |
| :--- | :---: | :---: | :--- |
| **Git Clones** | **`2,512`** | **`303` unique cloners** | GitHub Traffic Clones API |
| **Repository Views** | **`45`** | **`6` unique visitors** | GitHub Traffic Views API |

<p align="center">
  <a href="https://star-history.com/#SubhransuNayak007/muxaro&Date">
    <img src="https://api.star-history.com/svg?repos=SubhransuNayak007/muxaro&type=Date" alt="MUXARO Star History Chart" width="680" />
  </a>
</p>

<sub>Refresh telemetry anytime locally with <code>node scripts/update-traffic-svg.mjs</code>.</sub>

</div>
