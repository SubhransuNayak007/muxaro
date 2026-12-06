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
import { DooFolderIcon } from '@/components/icons/DooIcons';
import HeroOmnibox, { type DownloadIntentMode, type SmartPreset } from '@/components/HeroOmnibox';
import { useLocale } from '@/components/LocaleContext';
import { useDeviceDetection } from '@/hooks/useDeviceDetection';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { recordRecentTool } from '@/lib/recent-tools';
import type { SmartDropClassification } from '@/lib/smart-drop-router';
import { formatBytes } from '@/lib/formatters';
import type { MediaManifest, ProcessingJob } from '@/lib/types';

const AdaptiveMediaCard = dynamic(() => import('@/components/AdaptiveMediaCard'), {
  ssr: false,
  loading: () => (
    <div className="muxaro-card rounded-2xl p-6 text-center flex items-center justify-center gap-2 text-sm text-content-secondary">
      <Loader2 className="w-4 h-4 text-brand motion-safe:animate-spin" aria-hidden="true" />
      <span>Loading stream controls…</span>
    </div>
  ),
});

const JobProgress = dynamic(() => import('@/components/JobProgress'), {
  ssr: false,
  loading: () => (
    <div className="muxaro-card rounded-2xl p-8 my-6 text-center flex flex-col items-center justify-center gap-3">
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
  ai: 'best',
  tools: 'best',
};

export default function HomeWorkspace() {
  const router = useRouter();
  const { t } = useLocale();
  const { isMobile } = useDeviceDetection();
  const { setArtifactFromFile } = useOpenedArtifact();

  const [url, setUrl] = useState<string>('');
  const [downloadMode, setDownloadMode] = useState<DownloadIntentMode>('video');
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

  const inspectTargetUrl = useCallback(
    async (targetUrl: string) => {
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
        const errCode = String((err as any)?.code || '').toUpperCase();
        const errStatus = (err as any)?.status;
        if (errCode === 'ERR_BACKEND_NOT_CONFIGURED' || errStatus === 503) {
          message = 'Cloud extraction worker is offline. Try our Android APK, Desktop Studio, or connect a worker in Settings.';
        } else if (errCode === 'HOST_BLOCKED' || errStatus === 'host_restricted') {
          message = isMobile
            ? 'This host challenged the server IP. Connect a custom worker in Settings to process this link.'
            : 'This host challenged extraction. Connect a custom worker or retry shortly.';
        } else if (errStatus === 404 || errStatus === 405 || /\b(404|405)\b|method not allowed|not found/i.test(message)) {
          message = 'This link could not be extracted directly in browser mode. Use our Android APK, Desktop Studio, or connect a custom worker.';
        } else if (!message || message.includes('[object Object]')) {
          message = 'Could not analyze that link. Check the URL and try again.';
        }
        setErrorMessage(message);
        setLastFailedAction({ type: 'url', url: trimmed });
      } finally {
        setInspecting(false);
      }
    },
    [isMobile]
  );

  const runLocalFileInspect = useCallback(async (file: File) => {
    const maxSizeBytes = 2 * 1024 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setErrorMessage('File exceeds the 2 GB browser limit. Please select a smaller file.');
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

  const uploadScale = uploadProgress !== null ? uploadProgress / 100 : 0;

  return (
    <div className="w-full">
      {activeJob ? (
        <div key="stage-job" className="muxaro-stage-enter">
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
        <div key="stage-result" className="muxaro-stage-enter">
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
        <div key="stage-studio-route" className="muxaro-stage-enter rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-line">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl border border-line bg-surface-elevated flex items-center justify-center text-brand shrink-0">
                {droppedStudio.domain === 'pdf' ? (
                  <FileText className="w-5 h-5" aria-hidden="true" />
                ) : droppedStudio.domain === 'audio' ? (
                  <Music className="w-5 h-5" aria-hidden="true" />
                ) : droppedStudio.domain === 'image' ? (
                  <ImageIcon className="w-5 h-5" aria-hidden="true" />
                ) : droppedStudio.domain === 'data' || droppedStudio.domain === 'text' ? (
                  <FileCode2 className="w-5 h-5" aria-hidden="true" />
                ) : droppedStudio.domain === 'archive' ? (
                  <Archive className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Film className="w-5 h-5" aria-hidden="true" />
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
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-[11px] font-medium text-content-secondary">
                <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                <span>{t.zeroUploadPill}</span>
              </span>
              <button
                type="button"
                onClick={() => setDroppedStudio(null)}
                className="p-1.5 rounded-lg border border-line text-content-secondary hover:text-content"
                aria-label="Choose another file"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {droppedStudio.routes.map((route) => (
              <Link
                key={route.href}
                href={route.href}
                onClick={() => {
                  recordRecentTool(route.href.split('?')[0]);
                }}
                className="p-3.5 rounded-xl border border-line bg-surface-elevated hover:border-brand/50 hover:bg-surface transition-colors flex items-center justify-between gap-2 group"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-content group-hover:text-brand truncate">
                    {route.label}
                  </div>
                  <div className="text-[11px] text-content-secondary truncate mt-0.5">
                    {route.note}
                  </div>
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
                  <span className="font-semibold">Large file detected ({formatBytes(droppedStudio.file.size)}):</span>{' '}
                  <span className="text-content-secondary">
                    browser tabs cap out around 2 GB RAM. Process heavy files at full speed in the Muxaro Windows or Android app.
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

          <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/ai?prompt=${encodeURIComponent(`Help me work on ${droppedStudio.file.name}`)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand text-brand-fg font-semibold hover:bg-brand-hover transition-colors"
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
                Inspect streams here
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
          className={`muxaro-stage-enter relative rounded-2xl transition-[box-shadow] duration-150 ${
            isDragging ? 'ring-2 ring-brand/40 bg-brand/[0.04]' : ''
          }`}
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

          {isDragging && (
            <div className="absolute inset-0 z-20 rounded-xl bg-white/[0.97] dark:bg-[#11131B]/[0.96] border-2 border-dashed border-brand flex flex-col items-center justify-center gap-1 pointer-events-none">
              <FolderOpen className="w-6 h-6 text-brand" aria-hidden="true" />
              <p className="text-xs font-semibold text-content px-4 text-center">
                {t.dropHint}
              </p>
            </div>
          )}

          {uploading ? (
            <div className="rounded-xl border border-line bg-surface p-5">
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
                  <span>{uploadProgress !== null ? `${uploadProgress}% loaded` : 'Inspecting streams…'}</span>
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
              onModeChange={setDownloadMode}
              onUrlChange={(next) => {
                setUrl(next);
                setErrorMessage(null);
              }}
              onSubmit={(targetUrl) => {
                const cleaned = targetUrl.trim();
                if (downloadMode === 'tools') {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('muxaro:open-command', { detail: { query: cleaned } }));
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
              className="mt-3 w-full px-3.5 py-2.5 rounded-xl border border-brand/25 bg-surface flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 text-content min-w-0">
                <Loader2 className="w-3.5 h-3.5 text-brand motion-safe:animate-spin shrink-0" aria-hidden="true" />
                <span className="font-medium truncate">
                  Searching highest quality streams (up to 8K)…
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

          {!uploading && (
            <div className="mt-3 w-full px-3.5 py-3 rounded-xl border border-dashed border-line bg-black/[0.025] dark:bg-white/[0.035] hover:border-line-hover transition-colors flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 text-left font-medium text-content hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
              >
                <DooFolderIcon className="w-4 h-4 text-brand shrink-0" />
                <span>Open a local file in browser</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {['PDF', 'MP4', 'MP3', 'PNG', 'JSON', 'ZIP'].map((ext) => (
                  <span
                    key={ext}
                    className="px-1.5 py-0.5 rounded bg-surface border border-line font-mono text-[10px] text-content-secondary"
                  >
                    {ext}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="ios-glass-pill h-7 px-3 rounded-full text-xs font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Browse
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {uploadNotice && !errorMessage && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-xs text-content-secondary flex items-center justify-between gap-3"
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
          className="mt-4 rounded-xl border border-error/25 bg-error-bg px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-error min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetryLastAction}
              className="ios-glass-pill h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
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
              className="p-1.5 rounded-lg text-error/80 hover:text-error"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
