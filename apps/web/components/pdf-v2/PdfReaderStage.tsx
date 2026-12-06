'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Moon,
  PanelLeftOpen,
  PenTool,
  RotateCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BottomSheet, SegmentedSwitch } from '@/components/ds';
import {
  AdaptiveGlassButton,
  AdaptiveGlassButtonGroup,
  AdaptiveGlassButtonGroupItem,
  AdaptiveGlassButtonGroupSeparator,
  AdaptiveGlassTabs,
} from '@/components/glass/AdaptiveGlass';
import ChatWorkspace from '@/components/chat-v2/ChatWorkspace';
import {
  getPdfThumbnails,
  loadPdfJsDocument,
  renderPdfPageToCanvas,
  rotatePdfPages,
  saveWorkspaceOutput,
} from '@/lib/pdf';
import { saveOrShareArtifact } from '@/lib/native-bridge';
import type { CitationRef } from '@/lib/ai';
import PdfToolBottomSheet from './PdfToolBottomSheet';

type ReadingTheme = 'day' | 'sepia' | 'night';

const THEME_FILTER: Record<ReadingTheme, string> = {
  day: 'none',
  sepia: 'sepia(0.32) contrast(0.96) brightness(0.97)',
  night: 'invert(0.92) hue-rotate(180deg) contrast(1.06)',
};

export interface PdfReaderStageProps {
  file: File;
  onChangeFile: (nextFile: File) => void;
  onBackToHub?: () => void;
}

interface OutlineNode {
  title: string;
  pageNumber: number | null;
}

export default function PdfReaderStage({
  file,
  onChangeFile,
  onBackToHub,
}: PdfReaderStageProps) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1.2);
  const [rendering, setRendering] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ReadingTheme>('day');

  const [chromeHidden, setChromeHidden] = useState(false);
  const [pagesSheetOpen, setPagesSheetOpen] = useState(false);
  const [pagesSheetTab, setPagesSheetTab] = useState<'thumbs' | 'outline' | 'theme'>('thumbs');
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [matchingPages, setMatchingPages] = useState<number[]>([]);
  const [matchCursor, setMatchCursor] = useState(0);

  const [thumbs, setThumbs] = useState<Array<{ pageNumber: number; dataUrl: string }>>([]);
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [citationHighlight, setCitationHighlight] = useState<{
    pageNumber: number;
    rects: CitationRef['rects'];
  } | null>(null);

  // Render active page cleanly on canvas
  useEffect(() => {
    let cancelled = false;
    const renderCurrent = async () => {
      if (!canvasRef.current) return;
      setRendering(true);
      setViewerError(null);
      try {
        const pdf = await loadPdfJsDocument(file);
        if (cancelled) {
          await pdf.destroy().catch(() => {});
          return;
        }
        setNumPages(pdf.numPages);
        const safePage = Math.max(1, Math.min(pageNumber, pdf.numPages));
        if (safePage !== pageNumber) setPageNumber(safePage);
        await renderPdfPageToCanvas(pdf, safePage, canvasRef.current, zoom);
        await pdf.destroy().catch(() => {});
      } catch (err) {
        if (!cancelled) {
          setViewerError(err instanceof Error ? err.message : 'Unable to render PDF page.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };
    void renderCurrent();
    return () => {
      cancelled = true;
    };
  }, [file, pageNumber, zoom]);

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  // Lazy load page thumbnails + document outline when Pages drawer opens
  useEffect(() => {
    if (!pagesSheetOpen) return;
    let aborted = false;
    const ctrl = new AbortController();
    void getPdfThumbnails(file, { scale: 0.28, maxPages: 32, signal: ctrl.signal })
      .then((res) => {
        if (!aborted) setThumbs(res.map((t) => ({ pageNumber: t.pageNumber, dataUrl: t.dataUrl })));
      })
      .catch(() => {});

    void loadPdfJsDocument(file)
      .then(async (pdf) => {
        try {
          const rawOutline = await pdf.getOutline();
          if (!rawOutline || aborted) return;
          const items: OutlineNode[] = [];
          for (const node of rawOutline.slice(0, 60)) {
            let resolvedPage: number | null = null;
            if (Array.isArray(node.dest)) {
              const ref = node.dest[0];
              if (ref) resolvedPage = (await pdf.getPageIndex(ref)) + 1;
            }
            items.push({ title: node.title || 'Section', pageNumber: resolvedPage });
          }
          if (!aborted) setOutline(items);
        } finally {
          await pdf.destroy().catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      aborted = true;
      ctrl.abort();
    };
  }, [file, pagesSheetOpen]);

  const handleFitWidth = async () => {
    if (!stageRef.current) return;
    const pdf = await loadPdfJsDocument(file);
    try {
      const pg = await pdf.getPage(pageNumber);
      const vp = pg.getViewport({ scale: 1 });
      const avail = Math.max(240, stageRef.current.clientWidth - 32);
      setZoom(Number(Math.max(0.5, Math.min(2.6, avail / vp.width)).toFixed(2)));
      pg.cleanup();
    } finally {
      await pdf.destroy().catch(() => {});
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      setMatchingPages([]);
      return;
    }
    const q = searchTerm.trim().toLowerCase();
    const pdf = await loadPdfJsDocument(file);
    const hits: number[] = [];
    try {
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const pg = await pdf.getPage(i);
        const tc = await pg.getTextContent();
        const txt = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').toLowerCase();
        if (txt.includes(q)) hits.push(i);
        pg.cleanup();
      }
      setMatchingPages(hits);
      setMatchCursor(0);
      if (hits[0]) setPageNumber(hits[0]);
    } finally {
      await pdf.destroy().catch(() => {});
    }
  };

  const quickRotate = async () => {
    const res = await rotatePdfPages(file, { [pageNumber]: 90 });
    const nextFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
    await saveWorkspaceOutput({
      fileName: nextFile.name,
      toolName: 'Rotate PDF',
      toolHref: '/tools/pdf/rotate',
      domain: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: nextFile.size,
      blob: res.blob,
    });
    onChangeFile(nextFile);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-base relative overflow-hidden">
      {/* Minimal Auto-Hiding Native Reader Top Bar */}
      {!chromeHidden && (
        <header className="shrink-0 z-20 muxaro-refraction-band border-b border-line bg-surface/95 backdrop-blur-xl px-3 py-2">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AdaptiveGlassButtonGroup size="sm" material="clear" aria-label="Reader navigation">
                {onBackToHub && (
                  <>
                    <AdaptiveGlassButtonGroupItem onClick={onBackToHub} aria-label="Back to PDF Hub">
                      <ArrowLeft aria-hidden="true" />
                    </AdaptiveGlassButtonGroupItem>
                    <AdaptiveGlassButtonGroupSeparator />
                  </>
                )}
                <AdaptiveGlassButtonGroupItem
                  onClick={() => setPagesSheetOpen(true)}
                  aria-label="Show pages drawer"
                >
                  <PanelLeftOpen aria-hidden="true" />
                </AdaptiveGlassButtonGroupItem>
              </AdaptiveGlassButtonGroup>
              <span className="text-xs font-semibold text-content truncate">{file.name}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <AdaptiveGlassButtonGroup size="sm" material="clear" aria-label="Reader view controls">
                <AdaptiveGlassButtonGroupItem
                  onClick={() => setSearchOpen((s) => !s)}
                  aria-label="Search inside PDF"
                  className={searchOpen ? 'text-brand font-semibold' : ''}
                >
                  <Search aria-hidden="true" />
                </AdaptiveGlassButtonGroupItem>
                <AdaptiveGlassButtonGroupSeparator className="hidden sm:block" />
                <AdaptiveGlassButtonGroupItem
                  onClick={() => void handleFitWidth()}
                  aria-label="Fit width"
                  className="hidden sm:inline-flex"
                >
                  <Maximize2 aria-hidden="true" />
                </AdaptiveGlassButtonGroupItem>
              </AdaptiveGlassButtonGroup>

              <AdaptiveGlassButton
                size="sm"
                material="tinted"
                onClick={() => void saveOrShareArtifact(file, file.name, file.name)}
                aria-label="Save or share PDF"
                icon={<Download aria-hidden="true" />}
                iconPosition="start"
                className="bg-brand text-white"
              >
                <span className="hidden xs:inline">Save</span>
              </AdaptiveGlassButton>
            </div>
          </div>

          {searchOpen && (
            <form onSubmit={(e) => void handleSearch(e)} className="max-w-5xl mx-auto mt-2 flex items-center gap-2">
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search document text…"
                aria-label="Find in PDF"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs text-content focus:outline-none focus:border-brand"
              />
              {matchingPages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = (matchCursor + 1) % matchingPages.length;
                    setMatchCursor(next);
                    setPageNumber(matchingPages[next]);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs font-mono text-content shrink-0"
                >
                  {matchCursor + 1}/{matchingPages.length}
                </button>
              )}
              <button
                type="submit"
                className="min-h-[34px] px-3 py-1 rounded-xl bg-brand text-brand-fg text-xs font-semibold shrink-0"
              >
                Find
              </button>
            </form>
          )}
        </header>
      )}

      {/* Split Grid on Desktop when AI Assistant open, Full Immersive Stage on Mobile */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div
          ref={stageRef}
          onClick={(e) => {
            if (e.target === stageRef.current || e.target === canvasRef.current) {
              setChromeHidden((h) => !h);
            }
          }}
          className="flex-1 min-w-0 min-h-0 overflow-auto p-3 sm:p-6 flex flex-col items-center justify-start relative bg-base"
        >
          {viewerError && (
            <div role="alert" className="mb-3 w-full max-w-xl p-3 rounded-xl bg-error-bg border border-error text-error text-xs">
              {viewerError}
            </div>
          )}

          {/* Compact Page Navigation HUD */}
          {!chromeHidden && (
            <div className="mb-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-line shadow-sm text-xs">
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="p-1 rounded-full disabled:opacity-35 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Math.max(1, Math.min(numPages || 1, Number(pageInput) || 1));
                  setPageNumber(n);
                }}
                className="inline-flex items-center gap-1 font-mono"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  aria-label="Current page number"
                  className="w-9 text-center py-0.5 rounded bg-surface-elevated border border-line text-xs text-content"
                />
                <span className="text-content-secondary tabular-nums">/ {numPages || 1}</span>
              </form>
              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                aria-label="Next page"
                className="p-1 rounded-full disabled:opacity-35 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="w-px h-3.5 bg-line mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                aria-label="Zoom out"
                className="p-1 rounded-full hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="font-mono text-[11px] tabular-nums">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.2).toFixed(2))))}
                aria-label="Zoom in"
                className="p-1 rounded-full hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="relative pb-24">
            {rendering && (
              <div className="text-center text-[11px] font-medium text-content-secondary mb-1.5">
                Rendering page…
              </div>
            )}
            <canvas
              ref={canvasRef}
              aria-label="Rendered PDF page"
              style={{ filter: THEME_FILTER[theme] }}
              className="rounded-xl shadow-lg bg-white max-w-full h-auto"
            />
            {citationHighlight &&
              citationHighlight.pageNumber === pageNumber &&
              citationHighlight.rects.map((r, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  style={{
                    left: `${Math.max(0, Math.min(99, r.x * 100))}%`,
                    top: `${Math.max(0, Math.min(99, r.y * 100))}%`,
                    width: `${Math.max(1, Math.min(100, r.width * 100))}%`,
                    height: `${Math.max(1, Math.min(100, r.height * 100))}%`,
                  }}
                  className="pointer-events-none absolute rounded bg-amber-400/35 ring-2 ring-brand"
                />
              ))}
          </div>

          {chromeHidden && (
            <div className="fixed top-4 right-4 z-30">
              <AdaptiveGlassButton
                size="sm"
                material="clear"
                onClick={() => setChromeHidden(false)}
              >
                Show Controls
              </AdaptiveGlassButton>
            </div>
          )}
        </div>

        {/* Desktop Split-Pane Gemini AI */}
        {copilotOpen && (
          <div className="hidden lg:flex w-96 border-l border-line bg-surface flex-col shrink-0">
            <ChatWorkspace
              variant="split"
              nativeAppSurface
              open={copilotOpen}
              onClose={() => setCopilotOpen(false)}
              activeFile={file}
              onJumpToCitation={(pg, rects) => {
                setPageNumber(pg);
                setCitationHighlight({ pageNumber: pg, rects });
              }}
              onFileMutated={(next) => {
                setCitationHighlight(null);
                onChangeFile(next);
              }}
            />
          </div>
        )}
      </div>

      {/* Liquid Glass Thumb-Zone Quick Action Dock + Detached Tools Node */}
      {!chromeHidden && (
        <div className="pointer-events-none absolute bottom-3 left-2 right-2 sm:left-3 sm:right-3 z-30 flex items-center justify-center gap-2">
          <div
            data-testid="pdf-floating-pill"
            className="pointer-events-auto max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-full shadow-[0_14px_34px_-12px_rgba(18,16,12,0.28)]"
          >
            <AdaptiveGlassButtonGroup
              size="md"
              material="clear"
              aria-label="PDF quick actions"
              className="bg-white/78 dark:bg-[#131620]/84 border border-black/[0.08] dark:border-white/[0.14]"
            >
              <AdaptiveGlassButtonGroupItem
                onClick={() => setCopilotOpen((v) => !v)}
                className={copilotOpen ? 'text-brand font-semibold' : ''}
              >
                <Sparkles className="text-brand" aria-hidden="true" />
                <span>Ask AI</span>
              </AdaptiveGlassButtonGroupItem>
              <AdaptiveGlassButtonGroupSeparator />
              <AdaptiveGlassButtonGroupItem onClick={() => void quickRotate()}>
                <RotateCw aria-hidden="true" />
                <span className="hidden xs:inline">Rotate</span>
              </AdaptiveGlassButtonGroupItem>
              <AdaptiveGlassButtonGroupItem onClick={() => router.push('/tools/pdf/sign?handoff=1')}>
                <PenTool aria-hidden="true" />
                <span>Sign</span>
              </AdaptiveGlassButtonGroupItem>
              <AdaptiveGlassButtonGroupItem onClick={() => router.push('/tools/pdf/edit?handoff=1')}>
                <Type aria-hidden="true" />
                <span>Edit</span>
              </AdaptiveGlassButtonGroupItem>
            </AdaptiveGlassButtonGroup>
          </div>

          <div className="pointer-events-auto shrink-0 shadow-[0_14px_34px_-12px_rgba(18,16,12,0.28)] rounded-full">
            <AdaptiveGlassButton
              size="md"
              material="tinted"
              onClick={() => setToolsSheetOpen(true)}
              icon={<SlidersHorizontal aria-hidden="true" />}
              iconPosition="start"
              className="bg-brand text-white"
            >
              <span>Tools</span>
            </AdaptiveGlassButton>
          </div>
        </div>
      )}

      {/* Mobile Copilot Bottom Sheet */}
      {copilotOpen && (
        <div className="lg:hidden">
          <ChatWorkspace
            variant="sheet"
            nativeAppSurface
            open={copilotOpen}
            onClose={() => setCopilotOpen(false)}
            activeFile={file}
            compactMobile
            onJumpToCitation={(pg, rects) => {
              setPageNumber(pg);
              setCitationHighlight({ pageNumber: pg, rects });
              setCopilotOpen(false);
            }}
            onFileMutated={(next) => {
              setCitationHighlight(null);
              onChangeFile(next);
            }}
          />
        </div>
      )}

      {/* Pages / Outline / Theme Drawer */}
      <BottomSheet
        open={pagesSheetOpen}
        onClose={() => setPagesSheetOpen(false)}
        overlayId="v2-pdf-pages-sheet"
        title="Pages & Appearance"
        subtitle={`${numPages || 1} total pages`}
      >
        <div className="space-y-4">
          <SegmentedSwitch<'thumbs' | 'outline' | 'theme'>
            ariaLabel="Document drawer tabs"
            value={pagesSheetTab}
            onChange={setPagesSheetTab}
            size="sm"
            className="w-full"
            options={[
              { id: 'thumbs', label: 'Pages' },
              { id: 'outline', label: 'Outline' },
              { id: 'theme', label: 'Display' },
            ]}
          />

          {pagesSheetTab === 'thumbs' && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-[50dvh] overflow-y-auto">
              {thumbs.map((t) => (
                <button
                  key={t.pageNumber}
                  type="button"
                  onClick={() => {
                    setPageNumber(t.pageNumber);
                    setPagesSheetOpen(false);
                  }}
                  className={`p-1.5 rounded-xl border text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    pageNumber === t.pageNumber ? 'border-brand ring-2 ring-brand/25 bg-brand/5' : 'border-line bg-surface-elevated'
                  }`}
                >
                  <img src={t.dataUrl} alt={`Page ${t.pageNumber}`} className="w-full rounded bg-white" />
                  <span className="block text-[10px] font-mono text-content-secondary mt-1">{t.pageNumber}</span>
                </button>
              ))}
            </div>
          )}

          {pagesSheetTab === 'outline' && (
            <div className="space-y-1 max-h-[50dvh] overflow-y-auto">
              {outline.length === 0 ? (
                <div className="py-8 text-center text-xs text-content-secondary">
                  No bookmarks embedded in this PDF.
                </div>
              ) : (
                outline.map((node, idx) => (
                  <button
                    key={`${node.title}-${idx}`}
                    type="button"
                    disabled={!node.pageNumber}
                    onClick={() => {
                      if (node.pageNumber) {
                        setPageNumber(node.pageNumber);
                        setPagesSheetOpen(false);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left text-xs flex items-center justify-between gap-2 disabled:opacity-45"
                  >
                    <span className="truncate font-medium text-content">{node.title}</span>
                    {node.pageNumber && <span className="font-mono text-[11px] text-brand shrink-0">p.{node.pageNumber}</span>}
                  </button>
                ))
              )}
            </div>
          )}

          {pagesSheetTab === 'theme' && (
            <div className="flex justify-center">
              <AdaptiveGlassTabs<ReadingTheme>
                aria-label="Reading display theme"
                size="lg"
                value={theme}
                onValueChange={setTheme}
                highlightClassName="bg-white dark:bg-zinc-800 shadow-sm"
                options={[
                  { value: 'day', label: <><Sun aria-hidden="true" /><span>Day Paper</span></> },
                  { value: 'sepia', label: <><Sun aria-hidden="true" /><span>Sepia</span></> },
                  { value: 'night', label: <><Moon aria-hidden="true" /><span>Night</span></> },
                ]}
              />
            </div>
          )}
        </div>
      </BottomSheet>

      <PdfToolBottomSheet
        open={toolsSheetOpen}
        onClose={() => setToolsSheetOpen(false)}
        file={file}
        currentPage={pageNumber}
        onPdfMutated={(nextFile) => {
          setCitationHighlight(null);
          onChangeFile(nextFile);
        }}
      />
    </div>
  );
}
