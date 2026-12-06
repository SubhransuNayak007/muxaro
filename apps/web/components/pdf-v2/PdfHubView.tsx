'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Camera,
  Cloud,
  FileCheck2,
  FilePlus2,
  FileText,
  Grid2x2,
  List,
  Lock,
  Minimize2,
  PenTool,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { BottomSheet, SegmentedSwitch } from '@/components/ds';
import { AdaptiveGlassButton, AdaptiveGlassTabs } from '@/components/glass/AdaptiveGlass';
import { useActiveDocument, thumbKeyForFile } from '@/hooks/useActiveDocument';
import { PDF_TOOLS_CATALOG, type PdfToolCategory } from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import { formatBytes } from '@/lib/formatters';

export interface PdfHubViewProps {
  onOpenFile: (file: File) => void;
  onScanCamera?: () => void;
  onOpenDrive?: () => void;
  onOpenAiWithFile?: (file?: File) => void;
}

const PDF_SUITES: ReadonlyArray<{
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: typeof FileText;
  tone: string;
}> = [
  {
    id: 'edit-sign',
    title: 'Edit & Sign',
    subtitle: 'Add text, ink signatures, highlights & fillable forms',
    href: '/tools/pdf/edit',
    icon: PenTool,
    tone: 'text-brand bg-brand/12 border-brand/20',
  },
  {
    id: 'compress-convert',
    title: 'Compress & Convert',
    subtitle: 'Shrink lossless QPDF, Word/Images/HTML to PDF & OCR',
    href: '/tools/pdf/compress',
    icon: Minimize2,
    tone: 'text-success bg-success-bg border-success/20',
  },
  {
    id: 'organize',
    title: 'Organize & Merge',
    subtitle: 'Combine documents, split chapters, rotate & reorder pages',
    href: '/tools/pdf/merge',
    icon: FilePlus2,
    tone: 'text-warning bg-warning-bg border-warning/25',
  },
  {
    id: 'security',
    title: 'Redact & Protect',
    subtitle: 'Burn PII permanently, encrypt AES-256 & scrub metadata',
    href: '/tools/pdf/redact',
    icon: Shield,
    tone: 'text-error bg-error-bg border-error/25',
  },
  {
    id: 'compare',
    title: 'Compare & PDF/A',
    subtitle: 'Visual diff overlay, archival ISO check & table extraction',
    href: '/tools/pdf/compare',
    icon: FileCheck2,
    tone: 'text-content bg-surface-elevated border-line',
  },
];

const PDF_CATS: Array<'All' | PdfToolCategory> = ['All', 'Create', 'Edit', 'Optimize', 'Convert', 'Secure'];

export default function PdfHubView({
  onOpenFile,
  onScanCamera,
  onOpenDrive,
  onOpenAiWithFile,
}: PdfHubViewProps) {
  const router = useRouter();
  const openPdfInputRef = useRef<HTMLInputElement>(null);
  const {
    artifact,
    vaultItems,
    thumbs,
    ensurePdfThumbnail,
    openVaultItemAsArtifact,
    removeVaultItem,
  } = useActiveDocument();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [dirQuery, setDirQuery] = useState('');
  const [dirCategory, setDirCategory] = useState<'All' | PdfToolCategory>('All');

  const pdfVaultItems = useMemo(
    () => vaultItems.filter((item) => item.domain === 'pdf'),
    [vaultItems]
  );

  // Lazy-render up to 3 page-1 thumbnails cleanly without blocking mobile UI thread
  useEffect(() => {
    if (artifact?.domain === 'pdf') {
      void ensurePdfThumbnail(artifact.file);
    }
    pdfVaultItems.slice(0, 3).forEach((item) => {
      if (item.blob) {
        const file = new File([item.blob], item.fileName, { type: item.mimeType || 'application/pdf' });
        void ensurePdfThumbnail(file, item.contentHash);
      }
    });
  }, [artifact, pdfVaultItems, ensurePdfThumbnail]);

  const directoryMatches = useMemo(() => {
    const q = dirQuery.trim().toLowerCase();
    return PDF_TOOLS_CATALOG.filter((tool) => {
      if (dirCategory !== 'All' && tool.category !== dirCategory) return false;
      if (!q) return true;
      return `${tool.title} ${tool.description} ${tool.tag}`.toLowerCase().includes(q);
    });
  }, [dirQuery, dirCategory]);

  const activeThumb =
    artifact?.domain === 'pdf'
      ? thumbs[thumbKeyForFile(artifact.file.name, artifact.file.size)]
      : undefined;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Adobe/PDFgear Action Header */}
        <section className="rounded-2xl border border-line bg-surface p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h1 className="text-lg font-display font-semibold text-content">
                Document Workspace
              </h1>
              <p className="text-xs text-content-secondary">
                Open any PDF to read, annotate, sign, compress, or redact offline on your device.
              </p>
            </div>
            <AdaptiveGlassButton
              size="sm"
              material="clear"
              onClick={() => setDirectoryOpen(true)}
              className="shrink-0"
            >
              All {PDF_TOOLS_CATALOG.length} tools
            </AdaptiveGlassButton>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={openPdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onOpenFile(f);
                e.target.value = '';
              }}
            />
            <AdaptiveGlassButton
              size="md"
              material="tinted"
              onClick={() => openPdfInputRef.current?.click()}
              icon={<UploadCloud aria-hidden="true" />}
              iconPosition="start"
              className="bg-brand text-white"
            >
              <span>Open PDF</span>
            </AdaptiveGlassButton>

            <AdaptiveGlassButton
              size="md"
              material="clear"
              onClick={() => {
                if (onScanCamera) onScanCamera();
                else router.push('/tools/pdf/make-pdf');
              }}
              icon={<Camera className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
              iconPosition="start"
            >
              <span>Scan Paper</span>
            </AdaptiveGlassButton>

            {onOpenDrive && (
              <AdaptiveGlassButton
                size="md"
                material="clear"
                onClick={onOpenDrive}
                icon={<Cloud className="text-brand" aria-hidden="true" />}
                iconPosition="start"
              >
                <span>Google Drive</span>
              </AdaptiveGlassButton>
            )}
          </div>
        </section>

        {/* Active Document Continuity Card */}
        {artifact && artifact.domain === 'pdf' && (
          <section className="rounded-2xl border border-brand/35 bg-surface p-3.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpenFile(artifact.file)}
              className="flex items-center gap-3 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-xl"
            >
              <div className="w-12 h-14 rounded-lg border border-line bg-surface-elevated overflow-hidden flex items-center justify-center shrink-0">
                {activeThumb ? (
                  <img src={activeThumb} alt={`${artifact.file.name} preview`} className="w-full h-full object-cover" />
                ) : (
                  <FileText className="w-5 h-5 text-brand" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-brand">Continue Editing</div>
                <div className="text-xs font-semibold text-content truncate">{artifact.file.name}</div>
                <div className="text-[11px] font-mono text-content-secondary tabular-nums">
                  {formatBytes(artifact.file.size)}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {onOpenAiWithFile && (
                <AdaptiveGlassButton
                  size="sm"
                  material="clear"
                  onClick={() => onOpenAiWithFile(artifact.file)}
                  aria-label="Ask AI about active PDF"
                  className="w-8 !px-0"
                >
                  <Sparkles className="text-brand" aria-hidden="true" />
                </AdaptiveGlassButton>
              )}
              <AdaptiveGlassButton
                size="sm"
                material="tinted"
                onClick={() => onOpenFile(artifact.file)}
                className="bg-brand text-white"
              >
                Open Reader
              </AdaptiveGlassButton>
            </div>
          </section>
        )}

        {/* Recent Documents Shelf (Real Thumbnails + Adaptive Glass Grid/List Switch) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-xs font-semibold text-content-secondary">
              Recent Documents ({pdfVaultItems.length})
            </h2>
            <AdaptiveGlassTabs<'grid' | 'list'>
              aria-label="Document list layout"
              size="sm"
              value={viewMode}
              onValueChange={setViewMode}
              highlightClassName="bg-white dark:bg-zinc-800 shadow-sm"
              options={[
                { value: 'grid', label: <Grid2x2 aria-hidden="true" />, 'aria-label': 'Grid view' },
                { value: 'list', label: <List aria-hidden="true" />, 'aria-label': 'List view' },
              ]}
            />
          </div>

          {pdfVaultItems.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface p-5 text-center space-y-1.5">
              <div className="text-xs font-semibold text-content">No recent PDFs saved yet</div>
              <p className="text-[11px] text-content-secondary">
                Documents you inspect, sign, scan, or compress appear here with instant previews.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {pdfVaultItems.slice(0, 6).map((item) => {
                const thumb = thumbs[thumbKeyForFile(item.fileName, item.sizeBytes, item.contentHash)];
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-line bg-surface overflow-hidden flex flex-col justify-between hover:border-line-hover"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const art = openVaultItemAsArtifact(item);
                        if (art) onOpenFile(art.file);
                      }}
                      className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <div className="h-28 w-full bg-surface-elevated border-b border-line flex items-center justify-center overflow-hidden">
                        {thumb ? (
                          <img src={thumb} alt={item.fileName} className="w-full h-full object-cover object-top" />
                        ) : (
                          <FileText className="w-6 h-6 text-content-tertiary" aria-hidden="true" />
                        )}
                      </div>
                      <div className="p-2.5">
                        <div className="text-xs font-semibold text-content truncate">{item.fileName}</div>
                        <div className="text-[10px] font-mono text-content-secondary mt-0.5 tabular-nums">
                          {formatBytes(item.sizeBytes)}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1.5">
              {pdfVaultItems.slice(0, 10).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-line bg-surface p-2.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const art = openVaultItemAsArtifact(item);
                      if (art) onOpenFile(art.file);
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
                  >
                    <FileText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-content truncate">{item.fileName}</div>
                      <div className="text-[11px] font-mono text-content-secondary tabular-nums">
                        {formatBytes(item.sizeBytes)}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeVaultItem(item.id)}
                    aria-label={`Delete ${item.fileName}`}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-content-tertiary hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Curated Core Workflows (Replaces 48-Card Clutter) */}
        <section className="space-y-2.5 pb-4">
          <h2 className="text-xs font-semibold text-content-secondary px-0.5">Core Document Suites</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PDF_SUITES.map((suite) => {
              const Icon = suite.icon;
              return (
                <button
                  key={suite.id}
                  type="button"
                  onClick={() => {
                    const clean = suite.href.endsWith('/') ? suite.href : `${suite.href}/`;
                    router.push(artifact?.domain === 'pdf' ? `${clean}?handoff=1` : clean);
                  }}
                  className="p-3.5 rounded-2xl bg-surface border border-line hover:border-brand/40 text-left flex items-start gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${suite.tone}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-content">{suite.title}</div>
                    <div className="text-[11px] text-content-secondary mt-0.5 leading-snug line-clamp-2">
                      {suite.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => router.push('/tools/pdf/protect/')}
              className="p-3.5 rounded-2xl bg-surface border border-line hover:border-brand/40 text-left flex items-start gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span className="w-10 h-10 rounded-xl border border-line bg-surface-elevated text-content flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-brand" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-content">Encrypt &amp; Unlock</div>
                <div className="text-[11px] text-content-secondary mt-0.5 leading-snug line-clamp-2">
                  QPDF AES-256 password locks and authorized PDF decryption
                </div>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* All 48 PDF Tools Searchable Directory Sheet */}
      <BottomSheet
        open={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        overlayId="v2-pdf-directory-sheet"
        title={`All ${PDF_TOOLS_CATALOG.length} PDF Tools`}
        subtitle="100% browser-local execution with zero uploads"
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-elevated border border-line">
            <Search className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={dirQuery}
              onChange={(e) => setDirQuery(e.target.value)}
              placeholder="Search merge, ocr, redact, invoice, word…"
              aria-label="Filter PDF tools"
              className="flex-1 min-w-0 bg-transparent text-xs text-content placeholder:text-content-tertiary focus:outline-none"
            />
          </div>

          <SegmentedSwitch<string>
            ariaLabel="Filter PDF tool categories"
            value={dirCategory}
            onChange={(v) => setDirCategory(v as 'All' | PdfToolCategory)}
            size="sm"
            className="w-full overflow-x-auto"
            options={PDF_CATS.map((c) => ({ id: c, label: c }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[48dvh] overflow-y-auto">
            {directoryMatches.map((tool) => {
              const Icon = getToolIcon(tool.href);
              const tone = TOOL_ICON_TONE[tool.accentKind];
              return (
                <button
                  key={tool.href}
                  type="button"
                  onClick={() => {
                    setDirectoryOpen(false);
                    const clean = tool.href.endsWith('/') ? tool.href : `${tool.href}/`;
                    router.push(artifact?.domain === 'pdf' ? `${clean}?handoff=1` : clean);
                  }}
                  className="p-2.5 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${tone}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-content truncate">{tool.title}</div>
                    <div className="text-[11px] text-content-secondary truncate">{tool.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
