# MUXARO From-Scratch UI/UX & Frontend Architecture Redesign Plan

> **Scope:** Complete clean-slate redesign of MUXARO's four core product pillars — **Chat UI**, **PDF UI**, **Video UI**, and **Studio Shell** (`/m`, `/app`, `/tools`, `/ai`, and tool workstations) — replacing fragmented, patch-grown monoliths with a unified, native-feeling, anti-slop Obsidian/Paper instrument architecture across Mobile APK, Desktop EXE, and Web.

**Goal:** Rebuild MUXARO's user interface from scratch around four cohesive flagship experiences (Gemini-grade Chat, Adobe/PDFgear-grade Document Studio, CapCut/Descript-grade Video Studio, and Raycast/Linear-grade Unified Workspace) while preserving 100% of existing local processing engines (`lib/ai/*`, `lib/pdf/*`, `lib/audio/*`, `lib/image/*`, `lib/utilities/*`, `lib/ffmpeg/*`, `lib/workspace/*`).

**Architecture:** Extract domain state & workers out of 600–3,974 line UI monoliths into pure TypeScript hooks (`hooks/`), introduce a strict tokenized UI design system (`components/ds/`), and build four focused visual workspaces that adapt cleanly across Material 3 Expressive breakpoints (`< 600dp` bottom navigation bar, `600–839dp` expanded bar, `>= 840dp` collapsible navigation rail) with proper Android edge-to-edge `WindowInsets` (`adjustMarginsForEdgeToEdge` + CSS `safe-area-inset-*`).

---

## 1. Honest Diagnosis: Why Existing Code Must Be Replaced From Scratch

Codebase inspection reveals why incremental patching cannot produce flagship quality:

| Pillar | Current Monolith(s) & Measured Size | Root Structural & UX Failure |
| :--- | :--- | :--- |
| **Chat UI** | `MuxaroCopilotPanel.tsx` (3,974 lines), `WebAiWorkspace.tsx` (240 lines), `TraceInspectorDrawer.tsx` (187 lines), `VoiceOrbOverlay.tsx` (270 lines) | Business logic (ReAct loops, Pyodide, OCR, IndexedDB, Ollama/WebGPU routing) is interleaved inside inline Tailwind JSX. On mobile (`/m`), users face **three stacked top strips** (app header, `+ New chat` chip rail, `Engine mode` selector row), a sparse center gap, clipped chips, and no true generative canvas/artifact separation. |
| **PDF UI** | `PdfEditorWorkspace.tsx` (1,671 lines), `PdfCompareWorkspace.tsx` (831 lines), `PdfCanvasViewer.tsx` (801 lines), `PdfToolShell.tsx` (542 lines), `PdfSignWorkspace.tsx` (537 lines) | Users land on a flat 48-card directory (`mobile-pdf.png`), pick one file, and get bounced across separate Next.js pages per action. Reader controls fight top-of-screen reach on phones, thumbnails/annotations aren't backed by a swipeable contextual bottom sheet, and editor state doesn't fluidly share one active canvas stage. |
| **Video UI** | `VideoTimelineEditor.tsx` (656 lines), `StudioToolShell.tsx` (945 lines), `/tools/video-*` routes | Renders a scrollable blog-style form: marketing header -> dashed upload box -> static `<video controls>` -> numeric range boxes -> transcript block at bottom. Lacks mobile preview/timeline split (`42% / 58%`), lacks a **stationary playhead under pannable timeline**, and lacks a thumb-zone two-tier contextual tool bar. |
| **Studio Shell** | `DesktopAppShell.tsx` (1,423 lines), `MobileStudioShell.tsx` (1,389 lines), `ToolsCatalogGrid.tsx` (767 lines), `HomeWorkspace.tsx` (649 lines), `UnifiedToolWorkspace.tsx` (545 lines) | Five separate shells maintain redundant copies of search, recents, pinning, Drive import, and file shelves. The `Files` tab renders mostly blank void when empty (`mobile-files.png`), `/` SEO metadata still cites outdated tool counts (`38` / `52`), and visual hierarchy relies on repetitive bordered cards instead of command-first discovery. |

---

## 2. Research Benchmark Synthesis

Our UX architecture synthesizes verified patterns from top-performing apps and official guidelines:

1. **Google Gemini / Perplexity / Claude Mobile AI Patterns:**
   - **Ambient Bezel Luminescence:** Replace rigid spinners with a hairline top/edge glow tied directly to composer focus, voice capture, and active execution state.
   - **Progressive Disclosure Step Pipeline:** Stream execution states (*"Analyzing file -> Running local FFmpeg -> Verifying output"*) inside a scannable live status capsule that automatically collapses into an expandable audit pill once the final answer/artifact arrives.
   - **Structured Artifacts & Citation Sheets:** Isolate generated Markdown/code/PDF tables/downloads into tap-to-expand Artifact cards and Perplexity-style numbered superscript citation badges opening a clean bottom sheet.
2. **Adobe Acrobat Mobile / PDFgear / UPDF / Smallpdf Patterns:**
   - **Document Hub vs. Tool Grid:** Put **Recent Documents (with real rendered first-page thumbnails)**, **Scan / Open / Cloud**, and **5 curated workflow intents** upfront instead of an undifferentiated grid of 48 tiles.
   - **Immersive 95% Reader + Bottom Thumb Pill:** Tap anywhere on the PDF page to toggle chrome; keep a compact floating bottom action capsule (*Chat | Annotate | Sign | Tools | Search*) inside natural thumb reach.
   - **Swipeable Contextual Bottom Sheet:** Selecting a PDF tool (Compress, Rotate, Redact, OCR, Protect) or highlighting text swaps or opens a snapped bottom sheet directly *over the loaded document stage* — preserving zoom and scroll context.
3. **CapCut Mobile / Instagram Edits / Descript / VEED Video Patterns:**
   - **Hard Viewport Partition:** Lock mobile NLE screens (`100dvh`) into Top **Live Preview Stage** (showing active aspect ratio `9:16` / `16:9` / `1:1`) + Middle **Transport & Pannable Timeline / Transcript Track** + Bottom **2-Tier Contextual Action Bar**.
   - **Stationary Center Playhead:** Keep the playhead fixed horizontally centered while the clip/waveform/thumbnail strip scrolls smoothly underneath (`touch-action: pan-x`), eliminating finger occlusion on frame-accurate cuts.
   - **Text-Based Script Mode (Descript-style):** Toggle cleanly between *Visual Timeline Track* and *Spoken Transcript View* where tapping a word seeks immediately and toggling keep/cut slices the video range.
   - **Two-Tier Thumb Toolbar:** *Tier 1* global categories (`Trim/Split`, `Speed`, `Audio/Denoise`, `Captions`, `Crop/Ratio`, `Export`); *Tier 2* slides inline directly above Tier 1 when a clip or tool is active.
4. **Raycast / Linear / Material 3 Expressive / Android Edge-to-Edge Standards:**
   - **Obsidian & Hairline Instrument System:** Deep obsidian canvas (`#0B0C0F`), elevated carbon (`#12141A`), crisp hairline containment borders (`rgba(255,255,255,0.08)`), single cobalt anchor accent (`#3B82F6`), semantic local status (`#10B981`), strict 4px/8px grid, **zero** purple-to-blue gradients, **zero** middot chains, **zero** uppercase eyebrow slop (`hallmark` Floor compliant).
   - **Material 3 Expressive Breakpoints & Android Edge-to-Edge:** `< 600dp` uses a 4-destination flexible bottom bar (`Chat`, `PDF`, `Studio`, `Vault`); `>= 840dp` desktop/tablet switches to a collapsible rail; all bottom sheets and full-screen studios cleanly obscure/replace the bottom nav rather than colliding behind it (`safe-area-inset-*` + Android `WindowInsets` verified without double padding).

---

## 3. Clean-Slate Target Architecture

```text
apps/web/
  styles/
    tokens.css                  <-- Canonical light (Paper) + dark (Obsidian) LCH/hex tokens, type scale, spacing
    motion.css                  <-- GPU-only compositor keyframes, reduced-motion overrides, Gemini beam sweep
  components/ds/                <-- Primitive UI kit (zero business logic, 100% Hallmark Floor clean)
    AppShell.tsx                <-- Adaptive M3 shell (BottomBar < 600px, NavRail >= 840px, safe-area aware)
    TopBar.tsx                  <-- Single-row 52px chrome header (no stacked multi-bars)
    BottomSheet.tsx             <-- Snap-point swipeable drawer (Peek / Half / Full + backdrop blur)
    CommandPalette.tsx          <-- Global `/` & `Cmd+K` instant launcher across all 96 tools & files
    SegmentedSwitch.tsx         <-- Spring pill tab switcher (ARIA tabs, 44px min touch target)
    ExecutionTimeline.tsx       <-- Generic step-by-step live status capsule ("step -> step -> done")
    ArtifactResultCard.tsx      <-- Unified export/preview/rename/share/chain-to-tool card
  hooks/
    useChatEngine.ts            <-- Extracted from MuxaroCopilotPanel (ReAct, RAG, recipes, IDB persistence)
    useVoiceSession.ts          <-- Extracted voice orb/mic lifecycle & speech playback
    useActiveDocument.ts        <-- Unified wrapper around OpenedArtifact + IndexedDB Workspace Vault
  components/chat-v2/           <-- PILLAR 1: Gemini-grade Chat UI
    ChatWorkspace.tsx           <-- Single unified component supporting mobile full-screen, desktop 3-pane, & reader split/sheet
    GeminiBezelGlow.tsx         <-- Edge luminescence bar + wash synchronized to focus/thinking/streaming
    ChatHeaderBar.tsx           <-- Single row: History Drawer trigger + Model Pill + New Chat (no duplicates)
    ChatHistoryDrawer.tsx       <-- Slide-out session list grouped by date + search/export/delete
    ChatMessageStream.tsx       <-- Clean typography turns + collapsible Thinking/Running step timeline + Artifact cards
    CitationBottomSheet.tsx     <-- Perplexity-style page/source snippet inspector on tap
    ComposerDock.tsx            <-- Ergonomic bottom input with glow ring, Attachment Sheet (`+`), & Voice Orb trigger
  components/pdf-v2/            <-- PILLAR 2: Adobe + PDFgear-grade Document Studio
    PdfHubView.tsx              <-- Recent files with live thumbnails, pinned presets, Scan/Open/Drive hero
    PdfReaderStage.tsx          <-- 95%-viewport high-DPI canvas + tap-to-toggle chrome + floating bottom pill
    PdfAnnotateLayer.tsx        <-- Selection context bar + freehand/highlight/text/signature overlays
    PdfToolBottomSheet.tsx      <-- Contextual in-place tool drawer (Compress, Merge, Split, Redact, OCR, Protect, Compare, Forms)
    PdfWorkspaceShell.tsx       <-- Hosts Hub + Stage + Page Organizer grid seamlessly without hard route loss
  components/video-v2/          <-- PILLAR 3: CapCut + Descript-grade Pocket & Desktop Video NLE
    VideoStudioShell.tsx        <-- Locked mobile `100dvh` 42%/32%/26% split + Desktop 3-pane NLE
    VideoPreviewStage.tsx       <-- Aspect-framed preview canvas, safe-zone overlay guides, transport controls
    MagneticTimeline.tsx        <-- Stationary centered playhead, pannable filmstrip/waveform, split/trim handles
    TranscriptEditPane.tsx      <-- Descript-style clickable word/paragraph sync + segment keep/drop toggles
    VideoBottomToolbar.tsx      <-- Tier 1 suites (Trim, Compress, Captions, Audio, Crop/9:16, AI Silence, Export) + Tier 2 inline sliders
    RenderTelemetrySheet.tsx    <-- Deterministic FFmpeg WASM / Native progress, ETA, abort, and retry panel
  components/studio-v2/         <-- PILLAR 4: Raycast + Linear Unified Super-App Shell (`/m`, `/app`, `/tools`)
    StudioHomeView.tsx          <-- Mobile/Desktop entry: Continue Editing banner, Quick Drop/Scan/Link omnibox, Pinned Workflows
    StudioSuiteBrowser.tsx      <-- Filterable 5-suite directory (Video, Audio DAW, PDF, Images, Dev/Archive Utilities) + Workflows DAG launcher
    VaultView.tsx               <-- Rich IndexedDB project & asset vault (thumbnails, storage bar, batch selection, Send-To sheet)
```

---

## 4. Detailed From-Scratch Blueprint per Pillar

### Pillar 1: Chat UI (Gemini-Inspired Execution Canvas)
**What Changes Visually & Architecturally:**
- **Single-Row Header (`48-52px`):** Left: **History Drawer** icon button (`w-10 h-10`) + **Active Mode Pill** (*Private On-Device* vs *Smart Cloud* + active Ollama/WebGPU status dot). Right: **+ New Chat** icon button (`w-10 h-10`). *Eliminates the existing triple-stacked bars on mobile.*
- **Gemini Edge Luminescence (`GeminiBezelGlow.tsx`):**
  - When idle/focused: subtle `1.5px` crisp cobalt highlight anchored along the composer border.
  - When user sends prompt (`busy` / `indexing` / `streaming`): the **top viewport bezel lights up smoothly** with a GPU-accelerated `transform`/`opacity` cobalt-cyan sweep bar (`2px`) + soft top edge wash (`max 16% opacity`, `prefers-reduced-motion: reduce` turns into a steady high-contrast indicator).
- **Live Transparent Execution Flow (*Doing this -> Doing this -> Result*):**
  1. **Phase 1 (Immediate):** Render a compact glowing status capsule above the pending assistant turn showing live discrete step transitions from `useChatEngine` (e.g., `Reading contract.pdf (p.1–12)` -> `Extracting clauses via Local RAG` -> `Drafting summary` OR `Running FFmpeg 10 MB compression: 44%`).
  2. **Phase 2 (Settling):** As soon as the response begins streaming or local job completes, the step capsule collapses cleanly to a crisp single-line summary toggle (`Completed 3 steps in 1.8s ▾`) above the answer — zero clutter, full auditability when tapped.
  3. **Phase 3 (Generative Output):** Results containing files (compressed MP4, redacted PDF, CSV table, Markdown notes) render as tactile **ArtifactResultCards** with inline Preview, One-Tap Download/Share, and *"Open in PDF/Video Studio"* handoff buttons.
- **Voice & Attachments:** Compact **VoiceOrbOverlay** + swipe-up **Attach Sheet** (Camera Scan, Files, Photo Library, Google Drive) anchored inside the `+` button; starter prompts adapt automatically when a file is active (`2-line` crisp pills, zero truncation).

### Pillar 2: PDF UI (Adobe Acrobat Mobile + PDFgear Inspired Document Studio)
**What Changes Visually & Architecturally:**
- **Unified Entry — Document Hub (`PdfHubView`):**
  - **Top:** Compact single-row search bar + filter (`Recents | Starred | All 48 Tools`).
  - **Continue Strip:** Horizontal scroll strip of recent PDFs showing **real canvas-rendered page-1 preview thumbnails** cached in IndexedDB (`fileName`, `pages`, `size`, last opened timestamp) + empty-state Scan/Open CTA.
  - **Curated Quick Workflows (5 Primary Suites instead of 48 Equal Boxes):** *Reader & AI Chat*, *Edit, Sign & Fill*, *Organize & Merge*, *Compress & Convert*, *Redact, OCR & Protect*. Expanding "All 48 PDF Tools" opens the clean categorized directory or Command Palette.
- **Immersive Document Stage (`PdfReaderStage` + `PdfWorkspaceShell`):**
  - Opening or dropping *any* PDF launches the **95%-viewport Reader Canvas** directly (no toolbar overlap; tap center page to toggle chrome).
  - **Bottom Floating Action Pill (`48dp` targets, above safe-area):** `[ AI Chat | Markup | Sign | Tools | More ]` with spring focus transitions.
  - **In-Place Tool Bottom Sheet (`PdfToolBottomSheet`):** Tapping *Tools* or selecting *Compress / Rotate / Split / Watermark / Redact / Protect / Export Images* opens a swipeable sheet directly **over the live document**, runs the exact `lib/pdf/*` engine cleanly with determinate progress + cancel, updates the active buffer in place, and lets the user keep reading or chain immediately without losing context.
  - **Route Continuity:** Every existing SEO/tool URL (`/tools/pdf/compress`, `/tools/pdf/edit`, `/tools/pdf/sign`, `/tools/pdf/compare`, `/tools/pdf/[tool]`) mounts `PdfWorkspaceShell` pre-configured to that tool's sheet/mode so external links, search results, and desktop power users keep direct deep linking!

### Pillar 3: Video UI (CapCut Mobile + Descript Pocket & Desktop NLE)
**What Changes Visually & Architecturally:**
- **Mobile-First Locked NLE Layout (`< 840px`, `100dvh` zero page scroll):**
  1. **Stage (Top ~42%):** Dark obsidian cinema frame (`#07080A`), live HTML5/Canvas preview showing target crop guide (`16:9`, `9:16`, `1:1`, `4:5`), resolution/duration HUD (`1080p · 00:04.2 / 00:18.0`), and tight transport bar (`Play/Pause`, `Step Frame`, `Undo/Redo`, `Export` CTA).
  2. **Pannable Track Deck (Middle ~32%):**
     - **Timeline Mode:** Fixed dead-center crisp hairline playhead marker; horizontally pannable filmstrip & audio amplitude waveform underneath (`Split`, `Trim Start/End`, visual kept/cut segments).
     - **Script Mode (Descript toggle):** Spoken Whisper transcript paragraphs wired directly to playhead seek and clip keep/cut checkboxes.
  3. **Contextual Thumb Toolbar (Bottom ~26%):**
     - **Tier 2 Inline Controls (above Tier 1 when active):** Target preset pills (`Discord 10 MB`, `WhatsApp 16 MB`), speed (`0.5x–2x`), gain slider, caption text/position, or subtitle burn styling — all inside thumb reach cleanly above Android safe-area insets.
     - **Tier 1 Tool Strip:** Scrollable 48dp icon+label rail (`Trim`, `Compress`, `Crop/9:16`, `Captions`, `Audio/SFX`, `Silence`, `Transcript`, `Merge/Speed`).
- **Desktop Layout (`>= 840px`):** True 3-pane editor (`Left: Media Bin & Transcript | Center: Preview + Multi-Track Timeline | Right: Parameter Inspector & Export`).
- **Route Consolidation:** All dedicated video tools (`/tools/video-trimmer`, `/tools/video-compressor`, `/tools/subtitle-burner`, `/tools/video-crop-resize`, `/tools/video-silence-remover`, `/tools/video-speed-reverse`, `/tools/video-editor`) adopt this cohesive Preview-First Stage + Inspector layout (or open pre-configured in `VideoStudioShell`), eliminating dead-end vertical form pages and stalled spinner ambiguity (live % + stage text + AbortController cancel + retry).

### Pillar 4: Studio Shell (`/m`, `/app`, `/tools`, Vault, Home `/`)
**What Changes Visually & Architecturally:**
- **Unified Adaptive Shell (`AdaptiveStudioShell`):** Replaces separate diverged layouts in `MobileStudioShell.tsx`, `DesktopAppShell.tsx`, and `UnifiedToolWorkspace.tsx`!
  - **Mobile (`< 600dp`):** 4 clean destinations in a compact M3 Expressive bottom nav bar (`44–48dp` targets, `56px` height + `safe-area-inset-bottom`, automatically hidden when full-screen NLE or modal sheet covers the viewport):
    1. **`Chat`** -> Full-bleed Gemini Chat Workspace
    2. **`PDF`** -> Adobe/PDFgear Document Hub & Reader
    3. **`Studio`** -> Curated Workstation Hub (*Video NLE, Audio DAW, Image Studio, Utility Suites, Multi-Step Workflows, Link/Stream Resolver*) + instant search trigger
    4. **`Vault`** -> Unified Project & File Vault (replaces blank `Files` screen!) showing: active workspace file with quick preview, local IndexedDB exported files list with size/time/thumbnail, device storage usage strip, and **Send-To Action Sheet** to chain any asset anywhere (`Audio -> Video`, `Image -> PDF`, `PDF -> AI Chat`, `MP4 -> Compressor`) plus compact Preferences modal trigger.
  - **Desktop (`>= 840dp`):** Persistent collapsible left navigation rail (`Chat`, `PDF Studio`, `Video & Audio`, `Image & Utilities`, `Workflows`, `Vault`, `Settings`) + `Cmd+K` / `/` Command Palette across all **96 tools**.
  - **Android Edge-to-Edge Hygiene:** Audit `apps/mobile/android/.../MainActivity.java` & styles alongside `capacitor.config.json` (`adjustMarginsForEdgeToEdge: "auto"`) to verify zero double bottom padding and crisp dark/light status bar contrast.
  - **Landing Page Accuracy (`apps/web/app/page.tsx`):** Update SEO metadata & schema copy from legacy `38 PDF / 52 tools` to actual `48 PDF / 96 total studio tools`.

---

## 5. Phased Execution Plan & Dependency Order

### Phase 1: Design System Foundation & Headless Hooks (Week 1 / Iteration 1)
1. **Token & Motion Layer:** Create crisp `tokens.css` & `motion.css` strictly adhering to Hallmark Floor (`sloplint --tier floor` 0 FAILs), single cobalt brand hue, dark obsidian surface depth, and `prefers-reduced-motion` safety.
2. **Primitive UI Kit (`components/ds/`):** Build & verify `AppShell`, `TopBar`, `BottomSheet`, `CommandPalette`, `SegmentedSwitch`, `ExecutionTimeline`, `ArtifactResultCard`.
3. **Hook Extraction (`hooks/`):** Extract pure logic from `MuxaroCopilotPanel.tsx` into `useChatEngine.ts`, `useVoiceSession.ts`, and `useActiveDocument.ts` without breaking any existing unit test in `lib/ai/__tests__/*.test.mjs`.

### Phase 2: Pillar 1 — Gemini Chat UI From Scratch
1. Build `ChatWorkspace`, `GeminiBezelGlow`, `ChatHeaderBar`, `ChatHistoryDrawer`, `ChatMessageStream`, `CitationBottomSheet`, `ComposerDock`.
2. Wire into `/m` (Tab 1), `/ai` (`WebAiWorkspace`), and PDF/Video Assistant sheets (`split` + `sheet` modes), retiring legacy 3,974-line `MuxaroCopilotPanel.tsx`.
3. Verify Gemini prompt glow, live multi-step execution progression, IDB persistence, RAG citations, voice orb, and Pyodide/tool recipes.

### Phase 3: Pillar 2 — Adobe/PDFgear PDF Studio From Scratch
1. Build `PdfHubView`, `PdfReaderStage`, `PdfAnnotateLayer`, `PdfToolBottomSheet`, `PdfWorkspaceShell` backed cleanly by `lib/pdf/*` engines (preserving 100% of redaction verification, PDF/A, table extraction, signing, comparing, OCR, and form filling).
2. Wire `/m` (Tab 2) and `/tools/pdf*` routes to `PdfWorkspaceShell` with deep-link tool sheet auto-opening and page thumbnail cache in IndexedDB.

### Phase 4: Pillar 3 — CapCut/Descript Video Studio From Scratch
1. Build `VideoStudioShell`, `VideoPreviewStage`, `MagneticTimeline`, `TranscriptEditPane`, `VideoBottomToolbar`, `RenderTelemetrySheet` backed cleanly by `FFmpegWorkerClient` and `lib/ai/speech-engine.ts`.
2. Wire `/tools/video-editor` and upgrade `/tools/video-*` single-purpose routes to mount focused preview-first Video Stage containers with determinate progress/cancel/retry and automatic `OpenedArtifact` file continuity.

### Phase 5: Pillar 4 — Unified Adaptive Studio & Native Builds (`/m`, `/app`, `/tools`, `/`)
1. Build `StudioHomeView`, `StudioSuiteBrowser`, `VaultView`, update `/` counts to `96` / `48`, retire fragmented legacy shells (`MobileStudioShell`, `DesktopAppShell`), and align Android edge-to-edge `WindowInsets`.
2. Rebuild Web static export (`151+` routes), signed Android Release APK (`assembleRelease` + `apksigner verify`), and Windows Desktop EXE (`MUXARO-Studio-Windows-x64.exe`).

---

## 6. Verification & Acceptance Criteria

Every phase MUST pass objective automated & visual verification before completion:
1. **Static & Hallmark Gate:** `npm --prefix apps/web run lint` exits `0`; `sloplint.mjs --scope app --tier floor --render` reports **0 FAILs**.
2. **Engine & AI Tests:** `test:ai` (18/18), `test:ai-evals` (8/8), and `expansion-engines.test.mjs` (5/5) pass unchanged.
3. **E2E Multi-Viewport & Overlap Audit:** Playwright verified across `320px`, `360px`, `375px`, `390px`, `430px`, and `1280px` with `0` horizontal overflow, `0` console/page errors, mathematical bounding-box checks proving bottom navigation/sheets never overlap interactive targets, Gemini glow + live step transition verification, PDF reader -> in-sheet compress/redact continuity, and Video timeline split + trim completion + Subtitle Burner continuity.
4. **Visual Inspection & Native Verification:** Real Playwright screenshots reviewed directly via `read_file`, plus standalone signed `app-release.apk` (`apksigner verify`) and updated desktop installer.
