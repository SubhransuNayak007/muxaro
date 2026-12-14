'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FolderArchive,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Trash2,
  FolderOpen,
  XCircle,
} from 'lucide-react';
import {
  detectFileDomain,
  packageBatchOutputsAsZip,
  runBatchOrchestration,
  type BatchJobItem,
} from '@/lib/processing/job-orchestrator';
import { UNIVERSAL_BATCH_PRESETS } from '@/lib/processing/workflow-runner';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { registerWorkspaceAsset } from '@/lib/workspace/project-store';
import { formatBytes } from '@/lib/formatters';
import HonestProgressCard from '@/components/studio/HonestProgressCard';

export default function BatchCentreWorkspace() {
  const [items, setItems] = useState<BatchJobItem[]>([]);
  const [running, setRunning] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [batchStartedAtMs, setBatchStartedAtMs] = useState(0);
  const [batchLastActivityMs, setBatchLastActivityMs] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const outputUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const nextUrls = items.map((it) => it.outputUrl).filter((u): u is string => Boolean(u));
    for (const prevUrl of outputUrlsRef.current) {
      if (!nextUrls.includes(prevUrl) && prevUrl.startsWith('blob:')) {
        URL.revokeObjectURL(prevUrl);
      }
    }
    outputUrlsRef.current = nextUrls;
  }, [items]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const u of outputUrlsRef.current) {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      }
      outputUrlsRef.current = [];
    };
  }, []);

  const defaultPresetForFile = (f: File): string => {
    const dom = detectFileDomain(f);
    const match = UNIVERSAL_BATCH_PRESETS.find((p) => p.domain === dom);
    return match ? match.id : UNIVERSAL_BATCH_PRESETS[0].id;
  };

  const addFiles = (files: File[]) => {
    const mapped: BatchJobItem[] = files.map((file, idx) => ({
      id: `job_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      domain: detectFileDomain(file),
      presetId: defaultPresetForFile(file),
      state: 'queued',
      progressPct: 0,
    }));
    setItems((prev) => [...prev, ...mapped]);
  };

  const applyDomainPresetToAll = (presetId: string) => {
    const spec = UNIVERSAL_BATCH_PRESETS.find((p) => p.id === presetId);
    if (!spec) return;
    setItems((prev) =>
      prev.map((it) =>
        it.domain === spec.domain && it.state !== 'running'
          ? { ...it, presetId, state: 'queued', progressPct: 0, error: undefined }
          : it
      )
    );
  };

  const startBatch = async () => {
    if (running || items.length === 0) return;
    const now = Date.now();
    setBatchStartedAtMs(now);
    setBatchLastActivityMs(now);
    setRunning(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await runBatchOrchestration(items, UNIVERSAL_BATCH_PRESETS, {
        concurrency: 2,
        signal: ctrl.signal,
        onUpdate: (updated) => {
          setBatchLastActivityMs(Date.now());
          setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
          if (updated.state === 'completed' && updated.outputFile) {
            void saveWorkspaceOutput({
              fileName: updated.outputFile.name,
              toolName: 'Batch Processing Centre',
              toolHref: '/tools/batch-centre',
              domain: updated.domain,
              mimeType: updated.outputFile.type,
              sizeBytes: updated.outputFile.size,
              blob: updated.outputFile,
            }).catch(() => {});
            void registerWorkspaceAsset({
              file: updated.outputFile,
              fileName: updated.outputFile.name,
              mimeType: updated.outputFile.type,
              domain: updated.domain,
              toolHref: '/tools/batch-centre',
            }).catch(() => {});
          }
        },
      });
    } finally {
      setRunning(false);
    }
  };

  const cancelBatch = () => {
    abortRef.current?.abort();
    setRunning(false);
  };

  const retryFailed = () => {
    setItems((prev) =>
      prev.map((it) =>
        it.state === 'failed' || it.state === 'cancelled'
          ? { ...it, state: 'queued', progressPct: 0, error: undefined }
          : it
      )
    );
  };

  const completedItems = useMemo(() => items.filter((it) => it.state === 'completed' && it.outputFile), [items]);
  const overallBatchPct = useMemo(() => {
    if (!items.length) return 0;
    const total = items.reduce(
      (sum, it) => sum + (it.state === 'completed' ? 100 : it.progressPct || 0),
      0
    );
    return Math.round(total / items.length);
  }, [items]);
  const failedCount = useMemo(() => items.filter((it) => it.state === 'failed').length, [items]);

  const handleDownloadAllZip = async () => {
    if (!completedItems.length || zipBusy) return;
    setZipBusy(true);
    try {
      const zipFile = await packageBatchOutputsAsZip(completedItems);
      const url = URL.createObjectURL(zipFile);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipFile.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setZipBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Tools</span>
        </Link>
        <Link
          href="/tools/workflows"
          className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs font-semibold hover:border-line-hover"
        >
          Open Multi-Step Workflow Builder
        </Link>
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <Layers className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>Central Job Queue with Isolated Recovery</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          Universal Batch Processing Centre
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">
          Queue PDFs, Images, Audio, and Video clips together, assign domain presets, process locally with isolated failure handling, and export everything in one ZIP archive.
        </p>
      </header>

      <label className="p-6 rounded-2xl border-2 border-dashed border-line bg-surface hover:border-line-hover cursor-pointer flex items-center gap-4">
        <FolderOpen className="w-7 h-7 text-brand shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-content">
            Drop or select multiple files across any domain
          </div>
          <div className="text-xs text-content-secondary">
            Automatically detects PDF, Image, Audio, and Video tracks and pairs matching presets.
          </div>
        </div>
        <input
          type="file"
          multiple
          className="sr-only"
          onChange={(e) => {
            const list = Array.from(e.target.files || []);
            if (list.length) addFiles(list);
            e.target.value = '';
          }}
        />
      </label>

      {items.length > 0 && (
        <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-bold text-sm text-content">
              Batch Queue ({items.length} file(s), {completedItems.length} completed
              {failedCount > 0 ? `, ${failedCount} failed` : ''})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => applyDomainPresetToAll('img_webp_clean')}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated hover:border-line-hover"
              >
                All Images: WebP
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => applyDomainPresetToAll('pdf_compress_balanced')}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated hover:border-line-hover"
              >
                All PDFs: Compress
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => setItems([])}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface text-content-secondary hover:text-error"
              >
                Clear Queue
              </button>
            </div>
          </div>

          <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
            {items.map((item) => {
              const matchingPresets = UNIVERSAL_BATCH_PRESETS.filter(
                (p) => p.domain === item.domain
              );
              const options = matchingPresets.length ? matchingPresets : UNIVERSAL_BATCH_PRESETS;
              return (
                <div
                  key={item.id}
                  className="p-3.5 bg-surface-elevated/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-surface border border-line font-mono text-[11px]">
                        {item.domain}
                      </span>
                      <span className="font-semibold text-content truncate">{item.file.name}</span>
                      <span className="text-content-secondary shrink-0">
                        ({formatBytes(item.file.size)})
                      </span>
                    </div>

                    {item.error && <div className="text-error font-medium">{item.error}</div>}
                    {item.state === 'running' && (
                      <div className="w-full max-w-xs h-1.5 rounded-full bg-surface border border-line overflow-hidden">
                        <div
                          className="h-full w-full bg-brand origin-left motion-safe:transition-transform motion-safe:duration-150 motion-reduce:transition-none"
                          style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, item.progressPct / 100))})` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      disabled={running || item.state === 'completed'}
                      value={item.presetId}
                      onChange={(e) => {
                        const presetId = e.target.value;
                        setItems((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, presetId, state: 'queued', error: undefined } : x
                          )
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-line bg-surface text-content font-medium"
                    >
                      {options.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>

                    {item.state === 'completed' && item.outputUrl && item.outputFile ? (
                      <a
                        href={item.outputUrl}
                        download={item.outputFile.name}
                        className="px-3 py-1.5 rounded-lg bg-success-bg border border-success/30 text-success font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{formatBytes(item.outputFile.size)}</span>
                      </a>
                    ) : item.state === 'failed' ? (
                      <span className="px-2 py-1 rounded-lg bg-error-bg text-error font-semibold inline-flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Failed</span>
                      </span>
                    ) : item.state === 'running' ? (
                      <span className="px-2 py-1 rounded-lg bg-surface border border-line font-mono inline-flex items-center gap-1">
                        <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin text-brand" />
                        <span>{item.progressPct}%</span>
                      </span>
                    ) : (
                      <span className="px-2 py-1 rounded-lg bg-surface border border-line font-mono text-content-secondary">
                        {item.state}
                      </span>
                    )}

                    {!running && (
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                        className="p-1.5 text-content-secondary hover:text-error"
                        aria-label={`Remove ${item.file.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {running && (
            <HonestProgressCard
              percent={overallBatchPct}
              stageMessage={`Processing batch queue (${completedItems.length}/${items.length} done)…`}
              startedAtMs={batchStartedAtMs || undefined}
              lastActivityAtMs={batchLastActivityMs || undefined}
              onCancel={cancelBatch}
              ariaLabel="Batch queue progress"
            />
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {!running ? (
              <button
                type="button"
                disabled={items.every((i) => i.state === 'completed')}
                onClick={() => void startBatch()}
                className="px-5 py-2.5 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-2 disabled:opacity-45"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Start Batch Queue</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={cancelBatch}
                className="px-5 py-2.5 rounded-xl bg-error text-white font-semibold inline-flex items-center gap-2"
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Cancel Running Queue</span>
              </button>
            )}

            {failedCount > 0 && !running && (
              <button
                type="button"
                onClick={retryFailed}
                className="px-4 py-2 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-Queue {failedCount} Failed Item(s)</span>
              </button>
            )}

            {completedItems.length > 0 && (
              <button
                type="button"
                disabled={zipBusy}
                onClick={() => void handleDownloadAllZip()}
                className="px-4 py-2 rounded-xl border border-brand/35 bg-surface-elevated text-brand font-semibold inline-flex items-center gap-1.5"
              >
                {zipBusy ? (
                  <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" />
                ) : (
                  <FolderArchive className="w-4 h-4" />
                )}
                <span>Download {completedItems.length} Output(s) as ZIP</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
