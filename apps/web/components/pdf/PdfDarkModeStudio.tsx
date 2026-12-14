'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  Image as ImageIcon,
  Maximize2,
  Moon,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import { loadPdfJsDocument } from '@/lib/pdf/pdf-browser';
import { parsePageNumbersList } from '@/lib/pdf/pdf-imposition-ext';
import type { PdfExtToolSpec } from '@/lib/pdf/pdf-ext-catalog';
import {
  PDF_DARK_THEMES,
  transformPdfDarkModeRgba,
  type PdfDarkThemeId,
  type PhotoClassificationResult,
} from '@/lib/pdf/pdf-dark-mode';

function downloadBlobBytes(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeWinAnsiText(input: string): string {
  // Standard Helvetica WinAnsi supports 0x20-0x7E and basic Latin-1 0xA0-0xFF
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += input[i];
    } else if (code === 0x2013 || code === 0x2014) {
      out += '-';
    } else if (code === 0x2018 || code === 0x2019) {
      out += "'";
    } else if (code === 0x201c || code === 0x201d) {
      out += '"';
    }
  }
  return out;
}

async function buildSamplePdfWithColorPhoto(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontBody = await doc.embedFont(StandardFonts.Helvetica);

  const page1 = doc.addPage([612, 792]);
  page1.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: rgb(0.99, 0.99, 0.99) });
  page1.drawText('MUXARO Dark Mode Classifier Sample', {
    x: 48,
    y: 726,
    size: 20,
    font: fontBold,
    color: rgb(0.08, 0.1, 0.14),
  });
  page1.drawText('Blue Hyperlink & Syntax Accent Heading (Hue Preserved)', {
    x: 48,
    y: 696,
    size: 12,
    font: fontBold,
    color: rgb(0.14, 0.38, 0.85),
  });
  page1.drawText(
    'White backgrounds darken cleanly while body ink brightens for comfortable reading.',
    { x: 48, y: 668, size: 11, font: fontBody, color: rgb(0.15, 0.16, 0.19) }
  );
  page1.drawText(
    'Below is a rich multi-color gradient chart / photo block protected by saturation analysis:',
    { x: 48, y: 648, size: 11, font: fontBody, color: rgb(0.15, 0.16, 0.19) }
  );

  // Draw a vivid multi-hue embedded gradient figure simulating a photo / colorful chart
  const cols = 16;
  const rows = 10;
  const cellW = 30;
  const cellH = 22;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rr = Math.max(0.15, Math.min(0.95, c / cols));
      const gg = Math.max(0.2, Math.min(0.9, 1 - r / rows));
      const bb = Math.max(0.2, Math.min(0.95, 0.25 + (r / rows) * 0.7));
      page1.drawRectangle({
        x: 64 + c * cellW,
        y: 380 + r * cellH,
        width: cellW + 0.5,
        height: cellH + 0.5,
        color: rgb(rr, gg, bb),
      });
    }
  }
  page1.drawText('Figure 1: Multi-tone visual protected in natural color', {
    x: 64,
    y: 356,
    size: 10,
    font: fontBody,
    color: rgb(0.28, 0.3, 0.35),
  });
  page1.drawText(
    'Try Split Compare, Okular Custom Colors, or Export Searchable Dark PDF below.',
    { x: 48, y: 310, size: 11, font: fontBody, color: rgb(0.12, 0.14, 0.18) }
  );

  const page2 = doc.addPage([612, 792]);
  page2.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: rgb(1, 1, 1) });
  page2.drawText('Page 2: Accessibility & Keyboard Navigation', {
    x: 48,
    y: 726,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.1, 0.14),
  });
  page2.drawText(
    'Use Left / Right arrow keys in Reader mode or export all pages with an embedded searchable text layer.',
    { x: 48, y: 690, size: 11, font: fontBody, color: rgb(0.15, 0.16, 0.19) }
  );

  return doc.save();
}

export default function PdfDarkModeStudio({
  spec,
  siblings,
}: {
  spec: PdfExtToolSpec;
  siblings: Array<{ href: string; title: string; tag: string }>;
}) {
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('document.pdf');
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  // Dark Mode & Okular color state
  const [themeId, setThemeId] = useState<PdfDarkThemeId>('obsidian');
  const [customBgHex, setCustomBgHex] = useState('#141820');
  const [customFgHex, setCustomFgHex] = useState('#EDF2F7');
  const [preservePhotos, setPreservePhotos] = useState(true);
  const [photoSensitivity, setPhotoSensitivity] = useState(42);
  const [photoDim, setPhotoDim] = useState(94);
  const [huePreserve, setHuePreserve] = useState(true);
  const [contrastBoost, setContrastBoost] = useState(106);

  // Preview & Reader UI state
  const [viewMode, setViewMode] = useState<'split' | 'reader'>('split');
  const [splitPct, setSplitPct] = useState(52);
  const [showClassifierMask, setShowClassifierMask] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [classificationInfo, setClassificationInfo] = useState<PhotoClassificationResult | null>(null);

  // Export state
  const [exportDpi, setExportDpi] = useState<110 | 150 | 220>(150);
  const [pageRange, setPageRange] = useState('');
  const [preserveTextLayer, setPreserveTextLayer] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [status, setStatus] = useState('');

  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const darkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const origImageDataRef = useRef<ImageData | null>(null);
  const cancelExportRef = useRef(false);

  const activeColors = useMemo(() => {
    if (themeId === 'custom') return { bgHex: customBgHex, fgHex: customFgHex };
    const found = PDF_DARK_THEMES.find((t) => t.id === themeId) ?? PDF_DARK_THEMES[0];
    return { bgHex: found.bgHex, fgHex: found.fgHex };
  }, [themeId, customBgHex, customFgHex]);

  const applyDarkTransformToActiveCanvas = useCallback(() => {
    const raw = origImageDataRef.current;
    const darkCanvas = darkCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!raw || !darkCanvas) return;

    const cloned = new Uint8ClampedArray(raw.data);
    const { classification } = transformPdfDarkModeRgba(cloned, raw.width, raw.height, {
      themeId,
      bgHex: activeColors.bgHex,
      fgHex: activeColors.fgHex,
      preservePhotos,
      photoSensitivity,
      photoDim: photoDim / 100,
      huePreserve,
      contrastBoost: contrastBoost / 100,
    });

    setClassificationInfo(classification);
    const dCtx = darkCanvas.getContext('2d');
    if (dCtx) {
      dCtx.putImageData(new ImageData(cloned, raw.width, raw.height), 0, 0);
    }

    if (maskCanvas) {
      maskCanvas.width = raw.width;
      maskCanvas.height = raw.height;
      const mCtx = maskCanvas.getContext('2d');
      if (mCtx) {
        mCtx.clearRect(0, 0, raw.width, raw.height);
        if (showClassifierMask && classification.photoBlockCount > 0) {
          mCtx.fillStyle = 'rgba(16, 185, 129, 0.26)';
          mCtx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
          mCtx.lineWidth = 1;
          const bs = classification.blockSize;
          for (let by = 0; by < classification.rows; by += 1) {
            for (let bx = 0; bx < classification.cols; bx += 1) {
              if (classification.photoMask[by * classification.cols + bx] === 1) {
                mCtx.fillRect(bx * bs, by * bs, bs, bs);
              }
            }
          }
        }
      }
    }
  }, [
    activeColors.bgHex,
    activeColors.fgHex,
    contrastBoost,
    huePreserve,
    photoDim,
    photoSensitivity,
    preservePhotos,
    showClassifierMask,
    themeId,
  ]);

  // Render active page from PDF.js once per page change, caching raw pixels in memory
  useEffect(() => {
    if (!pdfBytes) return;
    let cancelled = false;
    (async () => {
      const pdfDoc = await loadPdfJsDocument(pdfBytes);
      try {
        if (cancelled) return;
        setNumPages(pdfDoc.numPages);
        const safePage = Math.max(1, Math.min(pdfDoc.numPages, currentPage));
        const page = await pdfDoc.getPage(safePage);
        try {
          const vp = page.getViewport({ scale: 1.5 });
          const w = Math.max(1, Math.round(vp.width));
          const h = Math.max(1, Math.round(vp.height));

          const origCanvas = origCanvasRef.current;
          const darkCanvas = darkCanvasRef.current;
          if (!origCanvas || !darkCanvas || cancelled) return;

          origCanvas.width = w;
          origCanvas.height = h;
          darkCanvas.width = w;
          darkCanvas.height = h;

          const oCtx = origCanvas.getContext('2d');
          if (!oCtx) return;
          await page.render({ canvasContext: oCtx, viewport: vp }).promise;
          if (cancelled) return;

          origImageDataRef.current = oCtx.getImageData(0, 0, w, h);
          applyDarkTransformToActiveCanvas();
        } finally {
          page.cleanup();
        }
      } finally {
        await pdfDoc.destroy().catch(() => {});
      }
    })().catch(() => {
      if (!cancelled) setStatus('Could not render PDF page preview.');
    });

    return () => {
      cancelled = true;
    };
  }, [pdfBytes, currentPage, applyDarkTransformToActiveCanvas]);

  // Re-apply color/classifier tweaks immediately from cached ImageData without re-rendering PDF.js
  useEffect(() => {
    if (origImageDataRef.current) {
      applyDarkTransformToActiveCanvas();
    }
  }, [applyDarkTransformToActiveCanvas]);

  // Keyboard navigation in Reader / Preview stage
  useEffect(() => {
    if (!pdfBytes || numPages <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pdfBytes, numPages]);

  const loadFileBytes = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    origImageDataRef.current = null;
    setPdfBytes(bytes);
    setFileName(file.name);
    setCurrentPage(1);
    setStatus(`Loaded ${file.name} locally in memory.`);
  };

  const handleLoadSample = async () => {
    const bytes = await buildSamplePdfWithColorPhoto();
    origImageDataRef.current = null;
    setPdfBytes(bytes);
    setFileName('muxaro-dark-sample.pdf');
    setCurrentPage(1);
    setStatus('Generated 2-page color + chart sample PDF locally.');
  };

  const handleExportDarkPdf = async () => {
    if (!pdfBytes || exporting) return;
    cancelExportRef.current = false;
    setExporting(true);
    setStatus('');

    let pdfJs: Awaited<ReturnType<typeof loadPdfJsDocument>> | null = null;
    const workCanvas = document.createElement('canvas');
    try {
      pdfJs = await loadPdfJsDocument(pdfBytes);
      const selectedPages = pageRange.trim()
        ? parsePageNumbersList(pageRange, pdfJs.numPages)
        : Array.from({ length: pdfJs.numPages }, (_, i) => i + 1);

      if (selectedPages.length === 0) {
        setStatus('No valid page numbers matched your page range.');
        setExporting(false);
        return;
      }

      const renderScale = exportDpi / 72;
      const outPdf = await PDFDocument.create();
      const hiddenFont = preserveTextLayer
        ? await outPdf.embedFont(StandardFonts.Helvetica)
        : null;

      const wCtx = workCanvas.getContext('2d');
      if (!wCtx) throw new Error('Canvas 2D unavailable.');

      for (let i = 0; i < selectedPages.length; i += 1) {
        if (cancelExportRef.current) {
          setStatus('Export cancelled.');
          setExporting(false);
          setProgress(null);
          return;
        }

        const pNum = selectedPages[i];
        setProgress({ done: i + 1, total: selectedPages.length });

        const page = await pdfJs.getPage(pNum);
        try {
          const vp = page.getViewport({ scale: renderScale });
          workCanvas.width = Math.max(1, Math.round(vp.width));
          workCanvas.height = Math.max(1, Math.round(vp.height));

          await page.render({ canvasContext: wCtx, viewport: vp }).promise;
          const imgData = wCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);

          transformPdfDarkModeRgba(imgData.data, workCanvas.width, workCanvas.height, {
            themeId,
            bgHex: activeColors.bgHex,
            fgHex: activeColors.fgHex,
            preservePhotos,
            photoSensitivity,
            photoDim: photoDim / 100,
            huePreserve,
            contrastBoost: contrastBoost / 100,
          });
          wCtx.putImageData(imgData, 0, 0);

          const jpgBlob = await new Promise<Blob | null>((res) =>
            workCanvas.toBlob(res, 'image/jpeg', exportDpi >= 200 ? 0.92 : 0.88)
          );
          if (!jpgBlob) continue;

          const emb = await outPdf.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
          const origVp = page.getViewport({ scale: 1 });
          const pdfPage = outPdf.addPage([origVp.width, origVp.height]);
          pdfPage.drawImage(emb, { x: 0, y: 0, width: origVp.width, height: origVp.height });

          // Preserve invisible searchable text layer (Ctrl+F & copy-paste) when requested
          if (hiddenFont) {
            const textContent = await page.getTextContent();
            for (const rawItem of textContent.items) {
              if (!('str' in rawItem) || !rawItem.str) continue;
              const cleanStr = sanitizeWinAnsiText(rawItem.str);
              if (!cleanStr.trim()) continue;
              const tr = rawItem.transform;
              if (!Array.isArray(tr) || tr.length < 6) continue;
              const fontSize = Math.max(4, Math.min(96, Math.hypot(tr[2], tr[3]) || Math.hypot(tr[0], tr[1]) || 10));
              const x = Number(tr[4]) || 0;
              const y = Number(tr[5]) || 0;
              if (x < -100 || x > origVp.width + 100 || y < -100 || y > origVp.height + 100) continue;
              try {
                pdfPage.drawText(cleanStr, {
                  x,
                  y,
                  size: fontSize,
                  font: hiddenFont,
                  color: rgb(1, 1, 1),
                  opacity: 0,
                });
              } catch {
                // Skip any unencodable glyph cleanly
              }
            }
          }
        } finally {
          page.cleanup();
        }

        // Yield to UI thread so progress updates & cancel remain snappy
        await new Promise((r) => setTimeout(r, 0));
      }

      const saved = await outPdf.save({ useObjectStreams: true });
      const stem = fileName.replace(/\.pdf$/i, '') || 'document';
      const suffix = themeId === 'custom' ? 'dark-custom' : `dark-${themeId}`;
      downloadBlobBytes(saved, `${stem}-${suffix}.pdf`);
      setStatus(
        `Exported ${selectedPages.length} dark-mode page(s) (${(saved.byteLength / 1024).toFixed(1)} KB)${preserveTextLayer ? ' with searchable text layer' : ''}.`
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Dark-mode PDF export failed.');
    } finally {
      workCanvas.width = 0;
      workCanvas.height = 0;
      if (pdfJs) await pdfJs.destroy().catch(() => {});
      setExporting(false);
      setProgress(null);
    }
  };

  return (
    <StudioToolFrame
      categoryLabel="PDF Studio"
      categoryHref="/tools?section=pdf"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/pdf/extra/${spec.slug}`}
      badges={[spec.tag, 'Photo Classifier', 'Searchable Export', '100% Local']}
      siblings={siblings}
      steps={[
        'Drop any white-background PDF (or load the built-in chart sample) directly in browser memory.',
        'Pick an Okular accessibility palette or custom ink/paper colors, with saturation-based photo & chart preservation.',
        'Read live in Split Compare or Fullscreen Night Reader, or export a permanent searchable Dark-Mode PDF.',
      ]}
    >
      <div className="space-y-4">
        {/* Upload / Quick Sample Strip */}
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-content">
              <Moon className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span className="truncate">
                {pdfBytes ? `${fileName} (${numPages} page${numPages === 1 ? '' : 's'})` : 'Load a PDF to start night reading or conversion'}
              </span>
            </div>
            <p className="text-[11px] text-content-secondary">
              Runs offline in your browser — zero server uploads, real-time saturation classifier &amp; hue preservation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content cursor-pointer focus-within:ring-2 focus-within:ring-focus">
              <Upload className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>{pdfBytes ? 'Replace PDF' : 'Choose PDF'}</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadFileBytes(file);
                }}
              />
            </label>

            <button
              type="button"
              onClick={() => void handleLoadSample()}
              className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Try Sample PDF</span>
            </button>
          </div>
        </div>

        {/* Okular Theme Presets + Custom Color Mapping */}
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-content">Accessibility Color Mapping (Okular Presets)</h2>
              <p className="text-[11px] text-content-secondary mt-0.5">
                Pick a low-glare reading palette or customize exact paper &amp; ink colors.
              </p>
            </div>
            <span className="font-mono text-[11px] text-content-tertiary">
              {activeColors.bgHex.toUpperCase()} / {activeColors.fgHex.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {PDF_DARK_THEMES.map((preset) => {
              const selected = themeId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setThemeId(preset.id)}
                  className={`text-left rounded-xl border p-2.5 transition-[border-color,transform] duration-100 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    selected
                      ? 'border-brand ring-1 ring-brand/40 bg-surface-elevated/70'
                      : 'border-line bg-base/40 hover:border-line-hover'
                  }`}
                >
                  <div
                    className="h-9 rounded-lg border border-white/10 px-2 flex flex-col justify-center gap-1"
                    style={{ backgroundColor: preset.bgHex }}
                  >
                    <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: preset.fgHex, opacity: 0.9 }} />
                    <span className="h-1 w-6 rounded-full" style={{ backgroundColor: preset.fgHex, opacity: 0.5 }} />
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-content truncate">{preset.name}</div>
                  <div className="text-[10px] text-content-tertiary truncate">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Custom Color Pickers + Classifier Switches */}
          <div className="pt-3 border-t border-line grid grid-cols-1 lg:grid-cols-12 gap-4 items-center text-xs">
            <div className="lg:col-span-4 flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-content-secondary">
                <span>Paper</span>
                <input
                  type="color"
                  value={activeColors.bgHex}
                  onChange={(e) => {
                    setThemeId('custom');
                    setCustomBgHex(e.target.value);
                  }}
                  aria-label="Custom dark background color"
                  className="h-7 w-9 rounded cursor-pointer border border-line bg-transparent p-0"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-content-secondary">
                <span>Ink</span>
                <input
                  type="color"
                  value={activeColors.fgHex}
                  onChange={(e) => {
                    setThemeId('custom');
                    setCustomFgHex(e.target.value);
                  }}
                  aria-label="Custom dark text ink color"
                  className="h-7 w-9 rounded cursor-pointer border border-line bg-transparent p-0"
                />
              </label>
            </div>

            <div className="lg:col-span-8 flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer text-content">
                <input
                  type="checkbox"
                  checked={preservePhotos}
                  onChange={(e) => setPreservePhotos(e.target.checked)}
                  className="accent-brand rounded"
                />
                <span>Preserve Photos &amp; Charts (Saturation Classifier)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-content">
                <input
                  type="checkbox"
                  checked={huePreserve}
                  onChange={(e) => setHuePreserve(e.target.checked)}
                  className="accent-brand rounded"
                />
                <span>Hue-Preserving Highlights</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-content-secondary">
                <input
                  type="checkbox"
                  checked={showClassifierMask}
                  onChange={(e) => setShowClassifierMask(e.target.checked)}
                  className="accent-brand rounded"
                />
                <span>Highlight Protected Regions</span>
              </label>
            </div>
          </div>

          {/* Fine-tuning Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-line/70 text-[11px]">
            <label className="space-y-1 text-content-secondary block">
              <div className="flex justify-between font-mono">
                <span>Photo Classifier Sensitivity</span>
                <span className="text-content">{photoSensitivity}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={80}
                value={photoSensitivity}
                disabled={!preservePhotos}
                onChange={(e) => setPhotoSensitivity(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <label className="space-y-1 text-content-secondary block">
              <div className="flex justify-between font-mono">
                <span>Photo Night Dim</span>
                <span className="text-content">{photoDim}%</span>
              </div>
              <input
                type="range"
                min={75}
                max={105}
                value={photoDim}
                disabled={!preservePhotos}
                onChange={(e) => setPhotoDim(Number(e.target.value))}
                className="w-full"
              />
            </label>

            <label className="space-y-1 text-content-secondary block">
              <div className="flex justify-between font-mono">
                <span>Text Contrast Curve</span>
                <span className="text-content">{contrastBoost}%</span>
              </div>
              <input
                type="range"
                min={85}
                max={135}
                value={contrastBoost}
                onChange={(e) => setContrastBoost(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>
        </div>

        {/* Live Split-Compare & Interactive Dark Mode Reader */}
        {pdfBytes && (
          <div
            ref={stageRef}
            className="rounded-2xl border border-line bg-surface p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`h-8 px-3 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    viewMode === 'split'
                      ? 'bg-brand text-white'
                      : 'bg-surface-elevated text-content-secondary hover:text-content'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Split Compare</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('reader')}
                  className={`h-8 px-3 rounded-lg inline-flex items-center gap-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    viewMode === 'reader'
                      ? 'bg-brand text-white'
                      : 'bg-surface-elevated text-content-secondary hover:text-content'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dark Reader</span>
                </button>
                {classificationInfo && (
                  <span className="px-2.5 py-1 rounded-md bg-surface-elevated font-mono text-[11px] text-content-secondary inline-flex items-center gap-1">
                    <ImageIcon className="w-3 h-3 text-brand" aria-hidden="true" />
                    <span>Protected photos: {classificationInfo.photoCoveragePct}%</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="h-8 w-8 rounded-lg border border-line bg-base inline-grid place-items-center disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="text-[11px] text-content tabular-nums">
                  {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  aria-label="Next page"
                  className="h-8 w-8 rounded-lg border border-line bg-base inline-grid place-items-center disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewZoom((z) => (z >= 140 ? 90 : z + 20))}
                  className="h-8 px-2.5 rounded-lg border border-line bg-base text-[11px] text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {previewZoom}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!document.fullscreenElement) stageRef.current?.requestFullscreen?.().catch(() => {});
                    else document.exitFullscreen?.().catch(() => {});
                  }}
                  aria-label="Toggle fullscreen reader"
                  className="h-8 px-2.5 rounded-lg border border-line bg-base inline-flex items-center gap-1 text-[11px] text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </button>
              </div>
            </div>

            {viewMode === 'split' && (
              <div className="flex items-center gap-3 text-[11px] font-mono text-content-secondary">
                <span>Original ({splitPct}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  aria-label="Split comparison divider position"
                  className="flex-1"
                />
                <span>Dark Mode ({100 - splitPct}%)</span>
              </div>
            )}

            <div className="overflow-auto max-h-[680px] rounded-xl border border-line bg-base p-3 flex justify-center">
              <div
                className="relative inline-block select-none shadow-lg"
                style={{ width: `${Math.round(previewZoom * 0.92)}%`, maxWidth: '860px' }}
              >
                {/* Dark Mode Transformed Canvas (Base layer) */}
                <canvas
                  ref={darkCanvasRef}
                  aria-label="Dark mode PDF preview page"
                  className="w-full h-auto block rounded-lg"
                />

                {/* Original White Canvas Clipped Left-Side for Split Compare */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden pointer-events-none rounded-lg"
                  style={{
                    clipPath: viewMode === 'split' ? `inset(0 ${100 - splitPct}% 0 0)` : 'inset(0 100% 0 0)',
                  }}
                >
                  <canvas ref={origCanvasRef} className="w-full h-auto block" />
                </div>

                {/* Classifier Photo Overlay Mask */}
                <canvas
                  ref={maskCanvasRef}
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-auto block pointer-events-none rounded-lg"
                />

                {/* Split Hairline Handle */}
                {viewMode === 'split' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-brand shadow-sm"
                    style={{ left: `${splitPct}%` }}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Export Controls */}
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-content-secondary">
                <span>Quality</span>
                <select
                  value={exportDpi}
                  onChange={(e) => setExportDpi(Number(e.target.value) as 110 | 150 | 220)}
                  className="px-2.5 py-1.5 rounded-lg border border-line bg-base text-content font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <option value={110}>110 DPI (Compact)</option>
                  <option value={150}>150 DPI (Balanced)</option>
                  <option value={220}>220 DPI (Ultra Sharp)</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-content-secondary">
                <span>Pages</span>
                <input
                  type="text"
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder="All (or e.g. 1-5, 8)"
                  className="w-36 px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-content">
                <input
                  type="checkbox"
                  checked={preserveTextLayer}
                  onChange={(e) => setPreserveTextLayer(e.target.checked)}
                  className="accent-brand rounded"
                />
                <span>Preserve Searchable Text Layer (Ctrl+F)</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              {exporting && (
                <button
                  type="button"
                  onClick={() => {
                    cancelExportRef.current = true;
                  }}
                  className="h-9 px-3 rounded-xl border border-line bg-base text-content-secondary hover:text-content inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}

              <button
                type="button"
                disabled={!pdfBytes || exporting}
                onClick={() => void handleExportDarkPdf()}
                className="h-9 px-4 rounded-xl bg-brand text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {exporting && progress
                    ? `Converting ${progress.done}/${progress.total}…`
                    : 'Export Dark Mode PDF'}
                </span>
              </button>
            </div>
          </div>

          {exporting && progress && (
            <div className="w-full h-1.5 rounded-full bg-surface-elevated overflow-hidden">
              <div
                className="h-full w-full bg-brand origin-left transition-transform duration-150"
                style={{ transform: `scaleX(${Math.max(0.02, progress.done / progress.total)})` }}
              />
            </div>
          )}

          {status && <p className="text-success font-medium">{status}</p>}
        </div>
      </div>
    </StudioToolFrame>
  );
}
