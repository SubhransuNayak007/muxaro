'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FolderOpen,
  AlertCircle,
  Loader2,
  X,
  FileText,
} from 'lucide-react';
import { formatBytes } from '@/lib/formatters';
import { useOpenedArtifact, type OpenedArtifact } from '@/lib/opened-artifact';
import { isNativeAppRuntime, saveOrShareArtifact } from '@/lib/native-bridge';
import GoogleDriveModal from '@/components/native/GoogleDriveModal';
import {
  type PdfProcessResult,
  prewarmPdfWorker,
  sanitizeFilenameStem,
  saveWorkspaceOutput,
} from '@/lib/pdf';
import UnifiedToolWorkspace from '@/components/studio/UnifiedToolWorkspace';
import WorkspaceResultCard from '@/components/studio/WorkspaceResultCard';
import HonestProgressCard from '@/components/studio/HonestProgressCard';
import { DooFolderIcon } from '@/components/icons/DooIcons';

const PDF_CHAIN_TARGETS = [
  { href: '/tools/pdf/compress', label: 'Compress' },
  { href: '/tools/pdf/edit', label: 'Edit / Redact' },
  { href: '/tools/pdf/sign', label: 'Sign' },
  { href: '/tools/pdf/protect', label: 'Protect' },
  { href: '/tools/pdf/watermark', label: 'Watermark' },
  { href: '/tools/pdf/rotate', label: 'Rotate' },
  { href: '/tools/pdf/reorder', label: 'Reorder' },
  { href: '/tools/pdf/view', label: 'Read & Inspect' },
];

export interface PdfToolShellProps {
  title: string;
  description: string;
  currentHref: string;
  accept?: string;
  multiple?: boolean;
  requiresFile?: boolean;
  filePromptLabel?: string;
  fileHelperText?: string;
  submitLabel?: string;
  canSubmit?: boolean;
  hideSubmitBar?: boolean;
  selectedFiles?: File[];
  onFilesSelected?: (files: File[]) => void;
  onRun?: (onProgress: (pct: number, status?: string) => void, signal: AbortSignal) => Promise<PdfProcessResult | null>;
  externalResult?: PdfProcessResult | null;
  onClearExternalResult?: () => void;
  children: React.ReactNode;
}

function doesArtifactMatchPdfAccept(art: OpenedArtifact, acceptAttr: string): boolean {
  const acc = acceptAttr.toLowerCase();
  if (!acc || acc.includes('*/*')) return true;
  if (art.domain === 'pdf' && acc.includes('pdf')) return true;
  if (art.domain === 'image' && (acc.includes('image') || /\.(png|jpe?g|webp|bmp|gif)/i.test(acc))) {
    return true;
  }
  const ext = `.${art.file.name.split('.').pop()?.toLowerCase() || ''}`;
  return ext.length > 1 && acc.includes(ext);
}

/**
 * Unified Browser-Local PDF Studio Shell backed by UnifiedToolWorkspace:
 * - Persistent Session File Shelf + 1-click OpenedArtifact handoff
 * - Keyboard-activatable dropzone (Enter/Space)
 * - Non-blocking progress bar (GPU scaleX transform) + instant AbortSignal cancellation
 * - Shared WorkspaceResultCard with inline rename, download, Web Share, IndexedDB Recent save, and chaining
 */
export default function PdfToolShell({
  title,
  description,
  currentHref,
  accept = 'application/pdf,.pdf',
  multiple = false,
  requiresFile = true,
  filePromptLabel = 'Choose a PDF file or drag and drop here',
  fileHelperText = 'Processed 100% locally in your browser. Zero server uploads.',
  submitLabel = 'Run tool',
  canSubmit = true,
  hideSubmitBar = false,
  selectedFiles = [],
  onFilesSelected,
  onRun,
  externalResult = null,
  onClearExternalResult,
  children,
}: PdfToolShellProps) {
  const router = useRouter();
  const { artifact, setArtifactFromBlob, setArtifactFromFile } = useOpenedArtifact();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const dismissedArtifactIdRef = useRef<string | null>(null);
  const recordedResultUrlRef = useRef<string | null>(null);
  const prevSelectedLenRef = useRef<number>(selectedFiles.length);

  const [dragActive, setDragActive] = useState(false);
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [lastActivityAtMs, setLastActivityAtMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [internalResult, setInternalResult] = useState<PdfProcessResult | null>(null);
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);

  useEffect(() => {
    setIsNativeApp(isNativeAppRuntime());
  }, []);

  const activeResult = externalResult ?? internalResult;

  const recordCompletedOutput = (res: PdfProcessResult) => {
    if (!res?.blob || !res.url || recordedResultUrlRef.current === res.url) return;
    recordedResultUrlRef.current = res.url;
    const outDomain: OpenedArtifact['domain'] | null = res.mimeType?.startsWith('image/')
      ? 'image'
      : res.mimeType === 'application/pdf' || /\.pdf$/i.test(res.fileName)
        ? 'pdf'
        : null;
    if (outDomain) {
      setArtifactFromBlob(res.blob, res.fileName, outDomain, currentHref);
    }
    if (!res.skippedCompression) {
      void saveWorkspaceOutput({
        fileName: res.fileName,
        toolName: title,
        toolHref: currentHref,
        domain: 'pdf',
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
        blob: res.blob,
      });
    }
  };

  useEffect(() => {
    if (externalResult) {
      recordCompletedOutput(externalResult);
    }
  }, [externalResult]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track user-cleared selection per tool and auto-hydrate compatible active session artifacts
  useEffect(() => {
    if (selectedFiles.length > 0) {
      dismissedArtifactIdRef.current = null;
      prevSelectedLenRef.current = selectedFiles.length;
      return;
    }
    if (prevSelectedLenRef.current > 0 && selectedFiles.length === 0 && artifact?.id) {
      dismissedArtifactIdRef.current = artifact.id;
    }
    prevSelectedLenRef.current = 0;

    if (!onFilesSelected || !artifact?.file) return;
    const isHandoff = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('handoff') === '1';
    if (!isHandoff && dismissedArtifactIdRef.current === artifact.id) return;
    if (doesArtifactMatchPdfAccept(artifact, accept)) {
      dismissedArtifactIdRef.current = artifact.id;
      onFilesSelected([artifact.file]);
    }
  }, [artifact, selectedFiles.length, accept, onFilesSelected]);

  const prevInternalUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const nextUrl = internalResult?.url || null;
    if (prevInternalUrlRef.current && prevInternalUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(prevInternalUrlRef.current);
    }
    prevInternalUrlRef.current = nextUrl;
  }, [internalResult?.url]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (prevInternalUrlRef.current) {
        URL.revokeObjectURL(prevInternalUrlRef.current);
        prevInternalUrlRef.current = null;
      }
    };
  }, []);

  const acceptFiles = (list: FileList | null) => {
    if (!list || list.length === 0 || !onFilesSelected) return;
    dismissedArtifactIdRef.current = null;
    setErrorMsg(null);
    setInternalResult(null);
    onClearExternalResult?.();
    const arr = Array.from(list);
    prewarmPdfWorker();
    const first = arr[0];
    if (first) {
      const domain: OpenedArtifact['domain'] = first.type.startsWith('image/') ? 'image' : 'pdf';
      setArtifactFromFile(first, domain, currentHref);
    }
    onFilesSelected(multiple ? arr : [first]);
  };

  const handleUseArtifact = (targetArtifact?: OpenedArtifact) => {
    const item = targetArtifact ?? artifact;
    if (!item?.file || !onFilesSelected) return;
    dismissedArtifactIdRef.current = null;
    setErrorMsg(null);
    setInternalResult(null);
    onClearExternalResult?.();
    if (multiple) {
      const alreadyLoaded = selectedFiles.some(
        (f) => f.name === item.file.name && f.size === item.file.size
      );
      onFilesSelected(alreadyLoaded ? selectedFiles : [...selectedFiles, item.file]);
    } else {
      onFilesSelected([item.file]);
    }
  };

  const handleExecute = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!onRun) return;
    setErrorMsg(null);
    setRunning(true);
    const now = Date.now();
    setStartedAtMs(now);
    setLastActivityAtMs(now);
    setProgressPct(1);
    setProgressText('Reading PDF locally…');
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await onRun((pct, status) => {
        setLastActivityAtMs(Date.now());
        setProgressPct((prev) => Math.max(prev, Math.max(1, Math.min(100, Math.round(pct)))));
        if (status) setProgressText(status);
      }, ctrl.signal);

      if (res) {
        setInternalResult(res);
        recordCompletedOutput(res);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Processing failed.');
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  };

  const resolveOutputName = (requestedName: string) => {
    if (!activeResult) return 'output.pdf';
    const targetName = requestedName.trim() || activeResult.fileName;
    const ext = activeResult.fileName.includes('.')
      ? activeResult.fileName.slice(activeResult.fileName.lastIndexOf('.'))
      : '';
    const safeStem = sanitizeFilenameStem(targetName, 'output');
    return targetName.endsWith(ext) && !/[<>:"/\\|?*\x00-\x1f]/.test(targetName)
      ? targetName
      : `${safeStem}${ext}`;
  };

  const handleLoadSamplePdf = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onFilesSelected) return;
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
      for (let p = 1; p <= 2; p += 1) {
        const page = pdfDoc.addPage([612, 792]);
        page.drawText(`Muxaro Sample PDF (Page ${p} of 2)`, {
          x: 48,
          y: 720,
          size: 16,
          font: bold,
          color: rgb(0.08, 0.1, 0.16),
        });
        page.drawText(
          'Runs privately on your device. Try compressing, rotating, merging, or redacting.',
          { x: 48, y: 684, size: 10.5, font: regular, color: rgb(0.25, 0.3, 0.4) }
        );
      }
      const bytes = await pdfDoc.save();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const sampleFile = new File([copy], 'muxaro-sample-document.pdf', { type: 'application/pdf' });
      setErrorMsg(null);
      setInternalResult(null);
      onClearExternalResult?.();
      setArtifactFromFile(sampleFile, 'pdf', currentHref);
      onFilesSelected(multiple ? [...selectedFiles, sampleFile] : [sampleFile]);
    } catch {}
  };

  const handleDownload = async (requestedName: string) => {
    if (!activeResult) return;
    const finalName = resolveOutputName(requestedName);
    if (isNativeAppRuntime()) {
      await saveOrShareArtifact(activeResult.blob, finalName, finalName);
      return;
    }
    const a = document.createElement('a');
    a.href = activeResult.url;
    a.download = finalName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleShare = async (requestedName: string) => {
    if (!activeResult) return;
    const finalName = resolveOutputName(requestedName);
    if (isNativeAppRuntime()) {
      await saveOrShareArtifact(activeResult.blob, finalName, finalName);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.share) return;
    try {
      const file = new File([activeResult.blob], finalName, {
        type: activeResult.mimeType,
      });
      await navigator.share({ files: [file], title: file.name });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleChainTo = (targetHref: string, requestedName: string) => {
    if (!activeResult) return;
    const finalName = resolveOutputName(requestedName);
    const outDomain: OpenedArtifact['domain'] = activeResult.mimeType?.startsWith('image/')
      ? 'image'
      : activeResult.mimeType === 'application/pdf' || /\.pdf$/i.test(finalName)
        ? 'pdf'
        : 'document';
    setArtifactFromBlob(activeResult.blob, finalName, outDomain, currentHref);
    router.push(`${targetHref}?handoff=1`);
  };

  const handleResetResult = () => {
    setInternalResult(null);
    onClearExternalResult?.();
    setErrorMsg(null);
  };

  const isPdfResult = activeResult?.mimeType === 'application/pdf';
  const showHandoffBanner =
    Boolean(onFilesSelected) &&
    Boolean(artifact) &&
    doesArtifactMatchPdfAccept(artifact!, accept) &&
    selectedFiles.length === 0 &&
    artifact!.sourceToolHref !== currentHref;

  return (
    <UnifiedToolWorkspace
      suite="pdf"
      currentHref={currentHref}
      title={title}
      description={description}
      backHref="/tools?section=pdf"
      backLabel="PDF tools"
      historyHref="/tools/pdf/recent"
      historyLabel="History"
      statusLabel="On your device"
      statusTone="local"
      activeLoadedNames={selectedFiles.map((f) => f.name)}
      onSelectSessionArtifact={
        onFilesSelected ? (item) => handleUseArtifact(item) : undefined
      }
    >
      <GoogleDriveModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        onImported={(file) => {
          if (!onFilesSelected) return;
          setErrorMsg(null);
          setInternalResult(null);
          onClearExternalResult?.();
          const domain: OpenedArtifact['domain'] = file.type.startsWith('image/') ? 'image' : 'pdf';
          setArtifactFromFile(file, domain, currentHref);
          onFilesSelected(multiple ? [...selectedFiles, file] : [file]);
        }}
      />
      <form onSubmit={handleExecute} className="space-y-5 sm:space-y-6">
        {/* Sibling-tool quick switcher strip (instant SPA transition without re-upload) */}
        <nav aria-label="PDF tools quick switch" className="flex flex-wrap items-center gap-1.5">
          {PDF_CHAIN_TARGETS.map((item) => {
            const isActive = currentHref === item.href;
            return (
              <Link
                key={item.href}
                href={selectedFiles.length > 0 || artifact ? `${item.href}?handoff=1` : item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  isActive
                    ? 'bg-brand text-brand-fg border-brand'
                    : 'bg-surface border-line text-content-secondary hover:text-content hover:border-line-hover'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Quick 1-click Handoff from Previous Tool */}
        {showHandoffBanner && artifact && (
          <div className="p-4 rounded-2xl border border-brand/20 bg-brand/5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <div className="text-xs sm:text-sm text-content truncate">
                Ready from previous tool: <strong className="font-semibold">{artifact.file.name}</strong>{' '}
                <span className="text-content-secondary font-mono tabular-nums">
                  ({formatBytes(artifact.file.size)})
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleUseArtifact(artifact)}
              className="px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Use this PDF
            </button>
          </div>
        )}

        {/* Keyboard-Accessible File Input Zone */}
        {onFilesSelected && (
          <div
            data-dropzone="true"
            role="button"
            tabIndex={0}
            aria-label={
              selectedFiles.length > 0
                ? `Loaded ${selectedFiles.length} file(s). Press Enter to replace or add files.`
                : filePromptLabel
            }
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              acceptFiles(e.dataTransfer.files);
            }}
            className={`ios-dropzone rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus shadow-sm ${
              dragActive ? 'ios-dropzone-active' : ''
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              multiple={multiple}
              className="sr-only"
              onChange={(e) => {
                acceptFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="ios-glass-pill w-11 h-11 rounded-[14px] border border-brand/15 bg-brand/5 flex items-center justify-center shrink-0 text-brand group-hover:scale-105 transition-transform">
                  <DooFolderIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-content">
                    {selectedFiles.length > 0
                      ? multiple
                        ? `${selectedFiles.length} file(s) loaded`
                        : selectedFiles[0].name
                      : filePromptLabel}
                  </div>
                  <div className="text-xs text-content-secondary mt-0.5">
                    {selectedFiles.length > 0
                      ? `${formatBytes(selectedFiles.reduce((s, f) => s + f.size, 0))} - On your device`
                      : 'Runs on your device'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {selectedFiles.length === 0 && accept.includes('pdf') && (
                  <button
                    type="button"
                    onClick={(ev) => void handleLoadSamplePdf(ev)}
                  className="ios-glass-pill px-3.5 py-2.5 rounded-full text-xs font-semibold text-brand whitespace-nowrap hover:border-brand/40"
                  >
                    Try sample PDF
                  </button>
                )}
                {isNativeApp && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDriveOpen(true);
                    }}
                  className="px-3.5 py-2.5 rounded-full border border-brand/25 bg-brand/10 text-brand text-xs font-semibold whitespace-nowrap hover:bg-brand/15"
                  >
                    Google Drive
                  </button>
                )}
                <span className="ios-glass-pill px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-content whitespace-nowrap">
                  {selectedFiles.length > 0 ? (multiple ? '+ Add files' : 'Replace file') : 'Choose file'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Tool-specific Workspace Controls */}
        {children}

        {/* Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="p-4 rounded-2xl border border-error/30 bg-error-bg text-error text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Primary Action & Live Progress */}
        {!hideSubmitBar && onRun && (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={running || !canSubmit || (requiresFile && selectedFiles.length === 0)}
                className="min-h-12 px-6 py-3 rounded-2xl bg-brand hover:bg-brand-hover text-brand-fg text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shadow-brand transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {running ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Working on your file…</span>
                  </>
                ) : (
                  <span>{submitLabel}</span>
                )}
              </button>

              {running && (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="px-3.5 py-2 rounded-xl border border-line bg-surface text-xs font-medium text-content-secondary hover:text-content inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            {running && (
              <div className="flex-1 min-w-[240px]">
                <HonestProgressCard
                  percent={progressPct}
                  stageMessage={progressText || 'Working on your PDF…'}
                  startedAtMs={startedAtMs || undefined}
                  lastActivityAtMs={lastActivityAtMs || undefined}
                  ariaLabel={progressText || 'PDF processing progress'}
                  onCancel={() => abortRef.current?.abort()}
                />
              </div>
            )}
          </div>
        )}
      </form>

      {activeResult && (
        <WorkspaceResultCard
          fileName={activeResult.fileName}
          sizeBytes={activeResult.sizeBytes}
          elapsedMs={activeResult.elapsedMs}
          summary={activeResult.summary}
          statusLabel={isNativeApp ? 'On-Device' : 'On your device'}
          warnings={activeResult.warnings}
          editableName
          onDownload={handleDownload}
          onShare={handleShare}
          onReset={handleResetResult}
          resetLabel="Clear"
          chainHeading="Continue in another PDF tool"
          chainSublabel="Your file stays right here — no need to upload again"
          chainTargets={isPdfResult ? PDF_CHAIN_TARGETS.filter((t) => t.href !== currentHref) : []}
          onChainTo={handleChainTo}
        />
      )}
      <div className="mt-7 pt-4 border-t border-line flex flex-wrap items-center justify-between gap-2.5 text-[11px] text-content-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          <span>Runs right in your browser · Nothing uploaded</span>
        </span>
        <span>Works offline</span>
      </div>
    </UnifiedToolWorkspace>
  );
}
