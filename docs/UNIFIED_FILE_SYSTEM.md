# MUXARO Unified Workspace & File System

MUXARO connects all 96 cataloged tools across Video, Audio, PDF, Images, Utilities, Batch Queues, and Workflows without forcing redundant downloads or re-uploads between steps.

## 1. Three-Layer Storage Architecture

| Store | Location | Responsibility | Limits & Persistence |
| --- | --- | --- | --- |
| **Active Session Handoff Store** | `apps/web/lib/opened-artifact.tsx` (`muxaro_session_store` / `active_files`) | Instant cross-route active file transfer (`?handoff=1`) between Dropzone, AI Chat, PDF Studio, Image Studio, Audio DAW, and Video Editor | Up to `MAX_SESSION_FILES = 8`, `MAX_PERSIST_BYTES = 28 MB` in IndexedDB |
| **Tool Output History Ledger** | `apps/web/lib/pdf/workspace.ts` (`muxaro-local-workspace`) | Records every tool output produced by `pdf`, `video`, `audio`, `image`, or `utility` domains with `contentHash` (`computeBlobSha256`) and `WORKSPACE_UPDATED_EVENT` | Persisted locally in IndexedDB; surfaced in mobile Saved tab and recent workspace drawers |
| **Universal Project & Asset Graph** | `apps/web/lib/workspace/project-store.ts` (`muxaro_universal_workspace_v1`) | Relational project container (`projects` + `assets` stores) tracking provenance (`parentAssetId`, `derivedOutputIds`, `aiSessionIds`, `version`, `sha256Hash`) | Stores blobs `< 20 MB` in IndexedDB (`storageKind: 'idb'`) and spills blobs `> 20 MB` cleanly to Origin Private File System (`opfs://muxaro-assets/<fileId>`) when supported by the runtime |

## 2. Cross-App File Continuity Flow

1. **Ingress (`HomeWorkspace.tsx`, `MobileStudioShell.tsx`, `DesktopAppShell.tsx`)**: Dropping a file classifies its extension/MIME type cleanly:
   - `.pdf`, `.docx`, `.pptx` -> PDF Studio / Word-to-PDF / PowerPoint-to-PDF
   - `.png`, `.jpg`, `.jpeg`, `.webp`, `.avif`, `.bmp`, `.svg` -> Image Studio Hub, Compress, BG Remove, EXIF Strip, Resize, or Image-to-PDF
   - `.mp3`, `.wav`, `.flac`, `.aac`, `.m4a`, `.ogg`, `.opus` -> Audio Studio Waveform DAW, Speech Studio Whisper STT, Voice De-Noise, Loudness Normalizer
   - `.mp4`, `.mov`, `.webm`, `.mkv`, `.avi` -> Video Timeline Editor, Silence Remover, Compressor, Trimmer, Crop/Resize, or Audio Extractor
2. **Handoff & Chaining (`WorkspaceResultCard.tsx`)**: Every studio processor renders inline rename controls, Download, Web Share API (`saveOrShareArtifact` on Capacitor Android / Web), and one-click `chainTargets` that stage the processed blob directly in `OpenedArtifact` before routing to the next tool.
3. **Batch & Workflow Sink**: Both `BatchCentreWorkspace.tsx` (`/tools/batch-centre`) and `WorkflowBuilderWorkspace.tsx` (`/tools/workflows`) register completed artifacts automatically into `saveWorkspaceOutput` and `registerWorkspaceAsset`, preserving SHA-256 digests across multi-step transforms.
