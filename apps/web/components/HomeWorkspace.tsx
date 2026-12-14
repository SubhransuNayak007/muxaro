'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  HardDrive,
  Loader2,
  AlertCircle,
  RotateCcw,
  X,
  FileText,
  Music,
  Film,
  Image as ImageIcon,
  FileCode2,
  Archive,
  ArrowUpRight,
  FolderOpen,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import HeroOmnibox, { type DownloadIntentMode, type SmartPreset } from '@/components/HeroOmnibox';
import { useLocale } from '@/components/LocaleContext';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { recordRecentTool } from '@/lib/recent-tools';
import type { SmartDropClassification } from '@/lib/smart-drop-router';
import { formatBytes } from '@/lib/formatters';
import type { MediaManifest, ProcessingJob } from '@/lib/types';

const AdaptiveMediaCard = dynamic(() => import('@/components/AdaptiveMediaCard'), {
  ssr: false,
  loading: () => (
    <div className="p-6 text-center flex items-center justify-center gap-2 text-sm text-content-secondary">
      <Loader2 className="w-4 h-4 text-brand motion-safe:animate-spin" aria-hidden="true" />
      <span>Loading stream controls…</span>
    </div>
  ),
});

const JobProgress = dynamic(() => import('@/components/JobProgress'), {
  ssr: false,
  loading: () => (
    <div className="p-8 text-center flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-6 h-6 text-brand motion-safe:animate-spin" aria-hidden="true" />
      <span className="text-sm font-medium text-content-secondary">
        Opening progress monitor…
      </span>
    </div>
  ),
});

type FailedAction =
  | { type: 'url'; url: string }
  | { type: 'file'; file: File };

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

const PRESET_BY_MODE: Record<DownloadIntentMode, SmartPreset> = {
  video: '8k',
  dropbox: 'best',
  ai: 'best',
  tools: 'best',
};

export default function HomeWorkspace() {
  const router = useRouter();
  const { t } = useLocale();
  const { setArtifactFromFile } = useOpenedArtifact();

  const [url, setUrl] = useState<string>('');
  const [downloadMode, setDownloadMode] = useState<DownloadIntentMode>('dropbox');
  const [inspecting, setInspecting] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [manifest, setManifest] = useState<MediaManifest | null>(null);
  const [droppedStudio, setDroppedStudio] = useState<SmartDropClassification | null>(null);
  const [activeJob, setActiveJob] = useState<ProcessingJob | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<FailedAction | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const consumedQueryUrlRef = useRef(false);
  const probeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      probeAbortRef.current?.abort();
    };
  }, []);

  const inspectTargetUrl = useCallback(async (targetUrl: string) => {
    let trimmed = targetUrl.trim();
    const embeddedUrlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
    if (embeddedUrlMatch && (/\s/.test(trimmed) || !/^https?:\/\//i.test(trimmed))) {
      trimmed = embeddedUrlMatch[0];
    }
    if (!trimmed) {
      setErrorMessage('Please paste a valid media link to continue.');
      setLastFailedAction(null);
      return;
    }

    if (!/^https?:\/\//i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    }
    probeAbortRef.current?.abort();
    const probeController = new AbortController();
    probeAbortRef.current = probeController;

    setUrl(trimmed);
    setInspecting(true);
    setErrorMessage(null);
    setUploadNotice(null);
    setDroppedStudio(null);
    setLastFailedAction(null);
    setActiveJob(null);

    try {
      const { api } = await import('@/lib/api-client');
      const data = await api.probeUrl(trimmed, probeController.signal);
      if (probeController.signal.aborted) return;
      setManifest(data);
    } catch (err: unknown) {
      if (probeController.signal.aborted || (err instanceof Error && /cancel|abort/i.test(err.message))) {
        return;
      }
      let message = err instanceof Error ? err.message : '';
      const errCode = String((err as { code?: string })?.code || '').toUpperCase();
      const errStatus = (err as { status?: number | string })?.status;
      if (errCode === 'ERR_BACKEND_NOT_CONFIGURED' || errStatus === 503) {
        message =
          'This link could not be opened directly in the browser. Try our free Desktop or Android app.';
      } else if (errCode === 'HOST_BLOCKED' || errStatus === 'host_restricted') {
        const isMobileUa =
          typeof navigator !== 'undefined' &&
          /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
        message = isMobileUa
          ? 'This website blocked browser access. Try our free Android or Desktop app instead.'
          : 'This website blocked browser access. Try again shortly or use our free Desktop app.';
      } else if (
        errStatus === 404 ||
        errStatus === 405 ||
        /\b(404|405)\b|method not allowed|not found/i.test(message)
      ) {
        message =
          'This link could not be opened in the browser. Try our free Desktop or Android app.';
      } else if (!message || message.includes('[object Object]')) {
        message = 'Could not open that link. Please check the web address and try again.';
      }
      setErrorMessage(message);
      setLastFailedAction({ type: 'url', url: trimmed });
    } finally {
      setInspecting(false);
    }
  }, []);

  const runLocalFileInspect = useCallback(async (file: File) => {
    const maxSizeBytes = 2 * 1024 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setErrorMessage('This file is over 2 GB. Please choose a smaller file or use our free desktop app.');
      setLastFailedAction(null);
      return;
    }

    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    setUploading(true);
    setUploadProgress(null);
    setSelectedFileName(file.name);
    setErrorMessage(null);
    setUploadNotice(null);
    setDroppedStudio(null);
    setLastFailedAction(null);
    setManifest(null);
    setActiveJob(null);

    try {
      const { api } = await import('@/lib/api-client');
      const data = await api.uploadLocalFile(file, {
        onProgress: (pct) => setUploadProgress(pct),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setManifest(data);
      if (data.id && data.id.startsWith('local_')) {
        setUploadNotice('Loaded locally in your browser with zero server upload.');
      }
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) {
        setUploadNotice('Upload cancelled.');
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not load that file. Please try again.';
      setErrorMessage(message);
      setLastFailedAction({ type: 'file', file });
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, []);

  const handleFileUpload = useCallback(
    async (file: File) => {
      const { inspectAndClassifyFile } = await import('@/lib/smart-drop-router');
      const studioMatch = await inspectAndClassifyFile(file);
      if (studioMatch) {
        setErrorMessage(null);
        setUploadNotice(null);
        setManifest(null);
        setActiveJob(null);
        setArtifactFromFile(file, studioMatch.artifactDomain, '/');
        setDroppedStudio(studioMatch);
        return;
      }

      await runLocalFileInspect(file);
    },
    [runLocalFileInspect, setArtifactFromFile]
  );

  useEffect(() => {
    if (consumedQueryUrlRef.current || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const paramUrl = (sp.get('url') || '').trim();
    if (paramUrl) {
      consumedQueryUrlRef.current = true;
      void inspectTargetUrl(paramUrl);
    }
  }, [inspectTargetUrl]);

  const handleCancelUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const handleRetryLastAction = () => {
    if (lastFailedAction) {
      if (lastFailedAction.type === 'url') {
        void inspectTargetUrl(lastFailedAction.url);
      } else {
        void handleFileUpload(lastFailedAction.file);
      }
    } else if (url.trim()) {
      void inspectTargetUrl(url.trim());
    } else {
      setErrorMessage(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!uploading && e.dataTransfer.files?.[0]) {
      void handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  // Route drags anywhere on Home directly into the Omnibox without blanking the page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let dragDepth = 0;
    const onWinDragEnter = (e: DragEvent) => {
      if (uploading || !e.dataTransfer?.types?.includes('Files')) return;
      dragDepth += 1;
      setIsDragging(true);
    };
    const onWinDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
      }
    };
    const onWinDragLeave = () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setIsDragging(false);
    };
    const onWinDrop = (e: DragEvent) => {
      dragDepth = 0;
      setIsDragging(false);
      const target = e.target as HTMLElement | null;
      if (target && target.closest('[data-dropzone]')) return;
      const f = e.dataTransfer?.files?.[0];
      if (f && !uploading) {
        e.preventDefault();
        void handleFileUpload(f);
      }
    };
    window.addEventListener('dragenter', onWinDragEnter);
    window.addEventListener('dragover', onWinDragOver);
    window.addEventListener('dragleave', onWinDragLeave);
    window.addEventListener('drop', onWinDrop);
    return () => {
      window.removeEventListener('dragenter', onWinDragEnter);
      window.removeEventListener('dragover', onWinDragOver);
      window.removeEventListener('dragleave', onWinDragLeave);
      window.removeEventListener('drop', onWinDrop);
    };
  }, [uploading, handleFileUpload]);

  const handleQuickDemoDrop = useCallback(
    async (kind: 'pdf' | 'json') => {
      if (uploading) return;
      if (kind === 'json') {
        const sampleJson = new File(
          [
            JSON.stringify(
              {
                workspace: 'muxaro-local',
                engines: ['pdf-wasm', 'ffmpeg-wasm', 'pyodide'],
                privacy: 'browser-tab-memory',
              },
              null,
              2
            ),
          ],
          'workspace-manifest.json',
          { type: 'application/json' }
        );
        await handleFileUpload(sampleJson);
        return;
      }

      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      const page = doc.addPage([612, 792]);
      page.drawText('Muxaro — Sample Document', {
        x: 48,
        y: 720,
        size: 16,
        font: bold,
        color: rgb(0.1, 0.14, 0.22),
      });
      page.drawText('Opened privately on your device with nothing uploaded.', {
        x: 48,
        y: 690,
        size: 11,
        font: regular,
        color: rgb(0.28, 0.32, 0.4),
      });
      const bytes = await doc.save();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const samplePdf = new File([copy], 'muxaro-sample-brief.pdf', {
        type: 'application/pdf',
      });
      await handleFileUpload(samplePdf);
    },
    [handleFileUpload, uploading]
  );

  const uploadScale = uploadProgress !== null ? uploadProgress / 100 : 0;

  return (
    <div id="main-workspace" className="w-full max-w-[780px] mx-auto">
      {activeJob ? (
        <div
          key="stage-job"
          className="muxaro-stage-enter rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-lg"
        >
          <JobProgress
            initialJob={activeJob}
            onJobUpdate={setActiveJob}
            sourceUrl={activeJob.sourceUrl || url || manifest?.sourceUrl}
            manifest={manifest}
            onDismiss={() => {
              setActiveJob(null);
              setManifest(null);
              setUrl('');
              setErrorMessage(null);
              setLastFailedAction(null);
            }}
          />
        </div>
      ) : manifest ? (
        <div
          key="stage-result"
          className="muxaro-stage-enter rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-lg"
        >
          <AdaptiveMediaCard
            manifest={manifest}
            initialPreset={PRESET_BY_MODE[downloadMode]}
            onReset={() => {
              setManifest(null);
              setUrl('');
              setErrorMessage(null);
              setLastFailedAction(null);
            }}
            onJobStarted={(job) => {
              setActiveJob(job);
            }}
          />
        </div>
      ) : droppedStudio ? (
        <div
          key="stage-studio-route"
          className="muxaro-stage-enter rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-lg space-y-4 text-left"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg border border-line bg-surface-elevated flex items-center justify-center text-brand shrink-0">
                {droppedStudio.domain === 'pdf' ? (
                  <FileText className="w-4 h-4" aria-hidden="true" />
                ) : droppedStudio.domain === 'audio' ? (
                  <Music className="w-4 h-4" aria-hidden="true" />
                ) : droppedStudio.domain === 'image' ? (
                  <ImageIcon className="w-4 h-4" aria-hidden="true" />
                ) : droppedStudio.domain === 'data' || droppedStudio.domain === 'text' ? (
                  <FileCode2 className="w-4 h-4" aria-hidden="true" />
                ) : droppedStudio.domain === 'archive' ? (
                  <Archive className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Film className="w-4 h-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-content truncate">
                  {droppedStudio.file.name}
                </p>
                <p className="text-xs text-content-secondary font-mono tabular-nums">
                  {droppedStudio.detectedLabel} / {formatBytes(droppedStudio.file.size)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-success">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.zeroUploadPill}</span>
              </span>
              <button
                type="button"
                onClick={() => setDroppedStudio(null)}
                className="p-1.5 rounded-full border border-line text-content-secondary hover:text-content"
                aria-label="Choose another file"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {droppedStudio.routes[0] && (
            <div className="rounded-xl border border-brand/25 bg-brand/[0.06] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-brand">Recommended next step</p>
                <p className="text-sm font-semibold text-content mt-0.5">
                  {droppedStudio.routes[0].label}
                </p>
                <p className="text-xs text-content-secondary">
                  {droppedStudio.routes[0].note}
                </p>
              </div>
              <Link
                href={droppedStudio.routes[0].href}
                onClick={() => recordRecentTool(droppedStudio.routes[0].href.split('?')[0])}
                className="h-10 px-4 rounded-full bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>Open {droppedStudio.routes[0].label}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}

          <div className="divide-y divide-line border-y border-line">
            {droppedStudio.routes.slice(1).map((route) => (
              <Link
                key={route.href}
                href={route.href}
                onClick={() => recordRecentTool(route.href.split('?')[0])}
                className="py-2.5 px-1 hover:bg-surface-elevated/60 transition-colors flex items-center justify-between gap-4 group"
              >
                <div className="min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:gap-3">
                  <span className="text-[13px] font-semibold text-content group-hover:text-brand">
                    {route.label}
                  </span>
                  <span className="text-xs text-content-secondary truncate">
                    {route.note}
                  </span>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-content-tertiary group-hover:text-brand shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>

          {droppedStudio.file.size > 350 * 1024 * 1024 && (
            <div className="rounded-xl border border-brand/30 bg-brand/8 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5 text-content">
                <HardDrive className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-semibold">
                    Large file ({formatBytes(droppedStudio.file.size)}):
                  </span>{' '}
                  <span className="text-content-secondary">
                    our free desktop app handles very large files much faster than a browser tab.
                  </span>
                </div>
              </div>
              <Link
                href="/downloads"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand text-brand-fg font-semibold shrink-0 hover:bg-brand-hover transition-colors"
              >
                <span>Get Desktop App</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/ai?prompt=${encodeURIComponent(`Help me work on ${droppedStudio.file.name}`)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand text-brand-fg font-semibold hover:bg-brand-hover transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ask AI about this file</span>
              </Link>
              <Link
                href={droppedStudio.browseHref}
                className="font-semibold text-brand hover:underline inline-flex items-center gap-1"
              >
                <span>{droppedStudio.browseLabel}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            {(droppedStudio.domain === 'video' || droppedStudio.domain === 'audio') && (
              <button
                type="button"
                onClick={() => void runLocalFileInspect(droppedStudio.file)}
                className="font-medium text-content-secondary hover:text-content underline whitespace-nowrap"
              >
                Inspect file details
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          key="stage-omnibox"
          data-dropzone="true"
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDragging(false);
            }
          }}
          onDrop={handleDrop}
          className="muxaro-stage-enter relative rounded-3xl"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,audio/*,image/*,.mp4,.mkv,.webm,.mov,.avi,.mp3,.flac,.wav,.m4a,.opus,.ogg,.pdf,.docx,.pptx,.xlsx,.csv,.tsv,.json,.yaml,.yml,.xml,.sql,.md,.txt,.zip,.svg,.avif,.webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFileUpload(file);
            }}
          />

          {uploading ? (
            <div className="rounded-2xl border border-line bg-surface p-6">
              <div className="space-y-3 max-w-md mx-auto">
                <div className="flex items-center justify-center gap-2 text-sm font-medium text-content">
                  <Loader2 className="w-4 h-4 text-brand motion-safe:animate-spin shrink-0" aria-hidden="true" />
                  <span className="truncate">{selectedFileName || 'Loading file…'}</span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-surface-elevated border border-line overflow-hidden">
                  {uploadProgress !== null ? (
                    <div
                      className="h-full w-full bg-brand origin-left transition-transform duration-150"
                      style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, uploadScale))})` }}
                    />
                  ) : (
                    <div className="h-full w-1/3 rounded-full bg-brand animate-indeterminate-shimmer" />
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-content-secondary tabular-nums">
                  <span>
                    {uploadProgress !== null ? `${uploadProgress}% loaded` : 'Inspecting streams…'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="inline-flex items-center gap-1 font-medium text-content hover:text-error"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <HeroOmnibox
              url={url}
              mode={downloadMode}
              isDragging={isDragging}
              onModeChange={setDownloadMode}
              onUrlChange={(next) => {
                setUrl(next);
                setErrorMessage(null);
              }}
              onPickFile={() => fileInputRef.current?.click()}
              onDemoFile={(kind) => void handleQuickDemoDrop(kind)}
              onSubmit={(targetUrl) => {
                const cleaned = targetUrl.trim();
                if (downloadMode === 'tools') {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(
                      new CustomEvent('muxaro:open-command', { detail: { query: cleaned } })
                    );
                  }
                  return;
                }
                const looksLikeUrl =
                  /^https?:\/\//i.test(cleaned) ||
                  (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/:?#].*)?$/i.test(cleaned) && !/\s/.test(cleaned));
                if (downloadMode === 'ai' || (!looksLikeUrl && cleaned.length > 0)) {
                  router.push(cleaned ? `/ai?prompt=${encodeURIComponent(cleaned)}` : '/ai');
                  return;
                }
                void inspectTargetUrl(targetUrl);
              }}
              probing={inspecting}
            />
          )}

          {inspecting && !uploading && (
            <div
              role="status"
              aria-live="polite"
              className="mt-3 px-4 py-2 rounded-full border border-brand/25 bg-surface flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 text-content min-w-0">
                <Loader2 className="w-3.5 h-3.5 text-brand motion-safe:animate-spin shrink-0" aria-hidden="true" />
                <span className="font-medium truncate">
                  Checking available video &amp; audio quality…
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  probeAbortRef.current?.abort();
                  setInspecting(false);
                }}
                className="text-content-secondary hover:text-content font-medium shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {uploadNotice && !errorMessage && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-content-secondary flex items-center justify-between gap-3"
        >
          <span>{uploadNotice}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-content-muted hover:text-content p-1"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-error/25 bg-error-bg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5 text-sm text-error min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetryLastAction}
              className="h-8 px-3 rounded-full border border-line bg-surface inline-flex items-center gap-1.5 text-xs font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Try again</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setLastFailedAction(null);
              }}
              aria-label="Dismiss error"
              className="p-1.5 rounded-full text-error/80 hover:text-error"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
