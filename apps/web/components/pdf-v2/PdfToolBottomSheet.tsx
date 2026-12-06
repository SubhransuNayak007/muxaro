'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  FileText,
  GitCompare,
  Hash,
  Layers,
  Lock,
  Minimize2,
  PenTool,
  RotateCw,
  ScanText,
  Shield,
  ShieldCheck,
  Stamp,
  Type,
} from 'lucide-react';
import { BottomSheet, ExecutionTimeline } from '@/components/ds';
import {
  addPageNumbersToPdf,
  addWatermarkToPdf,
  compressPdfSmart,
  pdfToDocxRich,
  protectPdfWithQpdf,
  rotatePdfPages,
  runPdfOcr,
  sanitizePdfDeep,
  saveWorkspaceOutput,
} from '@/lib/pdf';
import { saveOrShareArtifact } from '@/lib/native-bridge';
import { formatBytes } from '@/lib/formatters';

export interface PdfToolBottomSheetProps {
  open: boolean;
  onClose: () => void;
  file: File;
  currentPage: number;
  onPdfMutated: (nextFile: File, summary: string) => void;
}

type InlineToolMode = null | 'compress' | 'watermark' | 'protect';

const STUDIO_EDITOR_LINKS = [
  { href: '/tools/pdf/edit', label: 'Edit & Markup', note: 'Inline text, shapes, redaction', icon: Type },
  { href: '/tools/pdf/sign', label: 'Sign Document', note: 'Draw or stamp signatures', icon: PenTool },
  { href: '/tools/pdf/redact', label: 'Smart PII Redact', note: 'Burn emails, phones, cards', icon: Shield },
  { href: '/tools/pdf/reorder', label: 'Organize Pages', note: 'Reorder, delete, split, merge', icon: Layers },
  { href: '/tools/pdf/compare', label: 'Compare Versions', note: 'Visual & text diff', icon: GitCompare },
] as const;

export default function PdfToolBottomSheet({
  open,
  onClose,
  file,
  currentPage,
  onPdfMutated,
}: PdfToolBottomSheetProps) {
  const router = useRouter();
  const [runningLabel, setRunningLabel] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSubMode, setActiveSubMode] = useState<InlineToolMode>(null);
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [lockPwd, setLockPwd] = useState('');

  const applyPdfResult = async (
    blob: Blob,
    fileName: string,
    summary: string,
    toolHref: string,
    toolTitle: string
  ) => {
    const outFile = new File([blob], fileName, { type: blob.type || 'application/pdf' });
    await saveWorkspaceOutput({
      fileName: outFile.name,
      toolName: toolTitle,
      toolHref,
      domain: 'pdf',
      mimeType: outFile.type,
      sizeBytes: outFile.size,
      blob,
    });
    if (outFile.type === 'application/pdf') {
      onPdfMutated(outFile, summary);
      onClose();
    } else {
      await saveOrShareArtifact(outFile, outFile.name, outFile.name);
      onClose();
    }
  };

  const runInPlaceTask = async (label: string, fn: () => Promise<void>) => {
    setErrorMsg(null);
    setRunningLabel(label);
    setProgressPct(10);
    try {
      await fn();
      setActiveSubMode(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF operation failed.');
    } finally {
      setRunningLabel(null);
      setProgressPct(0);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!runningLabel) {
          setActiveSubMode(null);
          setErrorMsg(null);
          onClose();
        }
      }}
      overlayId="v2-pdf-tools-sheet"
      title="Document Actions"
      subtitle={`${file.name} (${formatBytes(file.size)})`}
    >
      <div className="space-y-4">
        {runningLabel && (
          <ExecutionTimeline
            running
            title={runningLabel}
            progressPct={progressPct}
            steps={[
              { id: 'prep', label: 'Loading local PDF buffer', status: 'done' },
              { id: 'exec', label: runningLabel, status: 'active' },
            ]}
          />
        )}

        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl border border-error/30 bg-error-bg text-error text-xs">
            {errorMsg}
          </div>
        )}

        {/* Inline Parameter Panel when Compress / Watermark / Protect selected */}
        {activeSubMode === 'compress' && (
          <div className="p-3.5 rounded-2xl border border-brand/30 bg-surface-elevated space-y-3">
            <div className="text-xs font-semibold text-content">Choose Compression Profile</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'lossless', label: 'Lossless QPDF', q: 0.92, dpi: 150 },
                  { id: 'balanced', label: 'Balanced', q: 0.72, dpi: 120 },
                  { id: 'compact', label: 'Max Shrink', q: 0.52, dpi: 96 },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={Boolean(runningLabel)}
                  onClick={() =>
                    void runInPlaceTask(`Compressing PDF (${preset.label})…`, async () => {
                      const res = await compressPdfSmart(
                        file,
                        {
                          mode: preset.id === 'lossless' ? 'lossless' : 'balanced',
                          quality: preset.q,
                          targetDpi: preset.dpi,
                        },
                        (p) => setProgressPct(p)
                      );
                      await applyPdfResult(
                        res.blob,
                        res.fileName,
                        res.summary || `Compressed (${formatBytes(res.blob.size)})`,
                        '/tools/pdf/compress',
                        'Compress PDF'
                      );
                    })
                  }
                  className="min-h-[42px] px-2.5 py-2 rounded-xl border border-line bg-surface hover:border-brand text-xs font-semibold text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeSubMode === 'watermark' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runInPlaceTask('Stamping diagonal watermark…', async () => {
                const res = await addWatermarkToPdf(
                  file,
                  {
                    kind: 'text',
                    text: wmText.trim() || 'CONFIDENTIAL',
                    fontSize: 38,
                    opacity: 0.24,
                    rotation: -35,
                    color: '#2563eb',
                    layout: 'center',
                  },
                  (p) => setProgressPct(p)
                );
                await applyPdfResult(res.blob, res.fileName, 'Watermark stamped', '/tools/pdf/watermark', 'Watermark PDF');
              });
            }}
            className="p-3.5 rounded-2xl border border-brand/30 bg-surface-elevated space-y-2.5"
          >
            <label className="block text-xs font-semibold text-content">
              Watermark Stamp Text
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                className="mt-1.5 w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus:outline-none focus:border-brand"
              />
            </label>
            <button
              type="submit"
              disabled={Boolean(runningLabel)}
              className="w-full min-h-[40px] rounded-xl bg-brand text-brand-fg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              Stamp All Pages
            </button>
          </form>
        )}

        {activeSubMode === 'protect' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (lockPwd.trim().length < 4) {
                setErrorMsg('Use at least 4 characters for PDF encryption.');
                return;
              }
              void runInPlaceTask('Encrypting with AES-256 QPDF…', async () => {
                const bytes = new Uint8Array(await file.arrayBuffer());
                const encrypted = await protectPdfWithQpdf(bytes, { userPassword: lockPwd.trim() });
                const copy = new Uint8Array(encrypted.byteLength);
                copy.set(encrypted);
                await applyPdfResult(
                  new Blob([copy.buffer], { type: 'application/pdf' }),
                  file.name.replace(/\.pdf$/i, '-locked.pdf'),
                  'Encrypted with AES-256',
                  '/tools/pdf/protect',
                  'Protect PDF'
                );
              });
            }}
            className="p-3.5 rounded-2xl border border-brand/30 bg-surface-elevated space-y-2.5"
          >
            <label className="block text-xs font-semibold text-content">
              Encryption Password
              <input
                type="password"
                value={lockPwd}
                onChange={(e) => setLockPwd(e.target.value)}
                placeholder="Min 4 characters"
                className="mt-1.5 w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus:outline-none focus:border-brand"
              />
            </label>
            <button
              type="submit"
              disabled={Boolean(runningLabel)}
              className="w-full min-h-[40px] rounded-xl bg-brand text-brand-fg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              Lock PDF with AES-256
            </button>
          </form>
        )}

        {/* Instant In-Place Document Actions */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-content-secondary">In-Place Actions (Updates Active PDF)</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveSubMode((m) => (m === 'compress' ? null : 'compress'))}
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Minimize2 className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Compress</span>
            </button>

            <button
              type="button"
              disabled={Boolean(runningLabel)}
              onClick={() =>
                void runInPlaceTask(`Rotating page ${currentPage} by 90°…`, async () => {
                  const res = await rotatePdfPages(file, { [currentPage]: 90 });
                  await applyPdfResult(res.blob, res.fileName, `Rotated page ${currentPage}`, '/tools/pdf/rotate', 'Rotate PDF');
                })
              }
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <RotateCw className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Rotate Page {currentPage}</span>
            </button>

            <button
              type="button"
              disabled={Boolean(runningLabel)}
              onClick={() =>
                void runInPlaceTask('Making text searchable (OCR)…', async () => {
                  const res = await runPdfOcr(
                    file,
                    { mode: 'ocr', outputFormat: 'searchable-pdf', maxPages: 30 },
                    (p) => setProgressPct(p)
                  );
                  await applyPdfResult(res.result.blob, res.result.fileName, 'Searchable OCR added', '/tools/pdf/ocr', 'OCR PDF');
                })
              }
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ScanText className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Searchable OCR</span>
            </button>

            <button
              type="button"
              disabled={Boolean(runningLabel)}
              onClick={() =>
                void runInPlaceTask('Adding page numbers…', async () => {
                  const res = await addPageNumbersToPdf(
                    file,
                    {
                      format: 'Page {n} of {total}',
                      position: 'bottom-center',
                      fontSize: 10,
                      startNumber: 1,
                      marginPt: 20,
                      color: '#475569',
                    },
                    (p) => setProgressPct(p)
                  );
                  await applyPdfResult(res.blob, res.fileName, 'Page numbers added', '/tools/pdf/page-numbers', 'Page Numbers');
                })
              }
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Hash className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Page Numbers</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubMode((m) => (m === 'watermark' ? null : 'watermark'))}
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Stamp className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Watermark</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubMode((m) => (m === 'protect' ? null : 'protect'))}
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Lock className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Password Lock</span>
            </button>

            <button
              type="button"
              disabled={Boolean(runningLabel)}
              onClick={() =>
                void runInPlaceTask('Scrubbing metadata & scripts…', async () => {
                  const res = await sanitizePdfDeep(
                    file,
                    { stripJavaScript: true, stripEmbeddedFiles: true, stripMetadata: true },
                    (p) => setProgressPct(p)
                  );
                  await applyPdfResult(res.blob, res.fileName, 'Metadata & scripts scrubbed', '/tools/pdf/sanitize', 'Sanitize PDF');
                })
              }
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Scrub Privacy</span>
            </button>

            <button
              type="button"
              disabled={Boolean(runningLabel)}
              onClick={() =>
                void runInPlaceTask('Converting PDF to Word (.docx)…', async () => {
                  const res = await pdfToDocxRich(file, (p) => setProgressPct(p));
                  await applyPdfResult(res.blob, res.fileName, 'Exported Word document', '/tools/pdf/pdf-to-word', 'PDF to Word');
                })
              }
              className="min-h-[46px] p-3 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-content">Export Word</span>
            </button>
          </div>
        </div>

        {/* Dedicated Specialized Workspaces */}
        <div className="space-y-2 pt-2 border-t border-line">
          <div className="text-xs font-semibold text-content-secondary">Full Canvas Studios (Carries Active PDF)</div>
          <div className="space-y-1.5">
            {STUDIO_EDITOR_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push(`${item.href}?handoff=1`);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-surface-elevated border border-line hover:border-brand flex items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-content">{item.label}</div>
                      <div className="text-[11px] text-content-secondary truncate">{item.note}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-content-tertiary shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
