# MUXARO AI Workspace Architecture

MUXARO operates a privacy-first hybrid AI stack that stays functional offline while optionally scaling to local SLMs, LAN PC AI Mesh, or BYOK cloud APIs.

## 1. Four-Mode Execution Router (`apps/web/lib/ai/model-router.ts`)

- `tier0-offline`: Deterministic extractive RAG (`buildTier0ExtractiveAnswer`), layout IR parsing (`extractDocumentLayoutIR`), table extraction (`extractTablesFromPdf`), PII regex/Luhn scanning (`scanPdfForPii`), and heuristic clause diff summaries. Requires zero network or model weights.
- `local-slm`: Local Ollama (`ollamaAvailable`), LM Studio (`lmStudioAvailable`), `llama.cpp` server (`llamaServerAvailable`), or in-browser WebGPU SLM (`webgpuSupported`).
- `lan-mesh`: Direct HTTP bridge from Android APK / LAN clients to a desktop workstation running Ollama/LM Studio (`lanMeshUrl`, `lanMeshReachable`).
- `byok-cloud`: User-supplied keys for OpenAI, Gemini, Anthropic, OpenRouter, or Groq (`byokConfigured`). When `maskPii` is active, detected PII entities are redacted prior to outbound model prompts.

## 2. Document Intelligence Pipelines

- **Structured Layout & Contextual RAG (`lib/ai/layout-ir.ts`, `lib/ai/local-rag.ts`)**: Extracts positioned spans (`getPageTextSpans`), builds heading/block structure (`DocumentLayoutIR`), prepends contextual `[Doc | Section | Page of N]` headers, tokenizes chunks, and scores via hybrid lexical BM25 + semantic embeddings + Reciprocal Rank Fusion (`queryRagSpaceHybrid`).
- **AI Clause Diff (`components/pdf/PdfCompareWorkspace.tsx`)**: Extracts per-page word additions/removals and formatting deltas between two PDF/DOCX documents, feeds compact page-tagged digests into `executeUnifiedModelTurn`, and falls back honestly to a deterministic diff digest (`Local Deterministic Diff Digest`) if no LLM engine is reachable.
- **PDF Translator & Study Quiz (`components/pdf/PdfAdvancedTools.tsx`)**: Grounds translation (`translate`) and MCQ/short-answer generation (`quiz`) strictly in page-labeled excerpts (`[Page N]`), preserving provenance even offline via extractive outlines.
- **Tool Registry (`lib/ai/tool-registry.ts`)**: Indexes all 5 product suites (`pdf`, `video`, `audio`, `image`, `utilities`) inside `UNIFIED_52_TOOL_REGISTRY` with risk classification (`low`, `moderate`, `high` confirmation gates on destructive ops like `redact`, `sanitize`, `delete-pages`).

## 3. Offline & Hybrid Speech Stack (`apps/web/lib/ai/speech-engine.ts` + `SpeechStudioWorkspace.tsx`)

- **Transcription (STT)**: Uses `getBrowserOfflineWhisper()` (`@huggingface/transformers` running `Xenova/whisper-tiny` via WebGPU or WASM) on resampled 16 kHz mono PCM from any audio or video track, alongside native Android/Desktop Whisper engines when installed and Web Speech dictation fallback.
- **Captions, Fillers & TTS**: Generates timestamped `.SRT`, `.VTT`, and `.TXT` exports, flags spoken filler tokens (`um`, `uh`, `like`, `you know`, etc.), summarizes transcripts with `executeUnifiedModelTurn`, and reads scripts via `speakAssistantConfirmation` (Android native TTS, Desktop Piper/Windows SAPI `.wav` export, or Web `speechSynthesis`).
