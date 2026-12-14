'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Maximize2, Upload } from 'lucide-react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import PdfDarkModeStudio from '@/components/pdf/PdfDarkModeStudio';
import { loadPdfJsDocument } from '@/lib/pdf/pdf-browser';
import { protectPdfWithQpdf, unlockPdfWithQpdf } from '@/lib/pdf/qpdf-browser';
import {
  addBindingMarginsToPdf,
  analyzePdfDeepMetadata,
  applyBatesNumberingPdf,
  buildEpub3FromPages,
  convertCbzArchiveToPdf,
  convertPdfTextToSemanticHtml,
  countPdfWordsPerPage,
  duplicatePdfPagesByIndices,
  extractOddOrEvenPdfPages,
  extractPdfEmbeddedAttachments,
  imposeBookletPdf,
  imposeNUpPdf,
  interleaveFrontBackPdfs,
  parsePageNumbersList,
  PDF_EXTRA_SPEC_MAP,
  PDF_EXTRA_TOOL_SPECS,
  resizePdfPagesToStandard,
  setPdfOutlinesBookmarks,
  stampDateOnPdfPages,
  transformPdfPixelMode,
  type PaperSizeName,
  type PdfDeepReport,
  type PdfEmbeddedAttachment,
} from '@/lib/pdf/pdf-imposition-ext';
import { PDFDocument } from 'pdf-lib';
import { pdfToImagesZip } from '@/lib/pdf/office-convert';
import {
  renderExtendedBusinessDocPdf,
} from '@/lib/pdf/business-docs-ext';

function downloadPdf(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PdfExtendedToolsPanel({ slug }: { slug: string }) {
  const spec = PDF_EXTRA_SPEC_MAP[slug] ?? PDF_EXTRA_TOOL_SPECS[0];
  const [prefix, setPrefix] = useState('ACME-');
  const [nUp, setNUp] = useState<2 | 4 | 6 | 9 | 16>(4);
  const [oddEven, setOddEven] = useState<'odd' | 'even'>('odd');
  const [paperSize, setPaperSize] = useState<PaperSizeName>('A4');
  const [marginPt, setMarginPt] = useState(36);
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<PdfDeepReport | null>(null);
  const [status, setStatus] = useState('');
  const [htmlText, setHtmlText] = useState('');

  // Duplicate / Interleave controls
  const [dupPagesStr, setDupPagesStr] = useState('1');
  const [dupCopies, setDupCopies] = useState(2);
  const [reverseBack, setReverseBack] = useState(true);

  // Word counter / Attachments
  const [wordStats, setWordStats] = useState<ReturnType<typeof countPdfWordsPerPage> | null>(null);
  const [attachments, setAttachments] = useState<PdfEmbeddedAttachment[]>([]);

  // Presentation & Screenshot canvas state
  const [loadedPdfBytes, setLoadedPdfBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [renderScale, setRenderScale] = useState(1.5);
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // QPDF Restrict / Change Password
  const [currentPw, setCurrentPw] = useState('');
  const [userPw, setUserPw] = useState('');
  const [ownerPw, setOwnerPw] = useState('');
  const [keyBits, setKeyBits] = useState<128 | 256>(256);
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
  const [allowModify, setAllowModify] = useState(false);
  const [allowAnnotate, setAllowAnnotate] = useState(false);
  const [targetPdfKb, setTargetPdfKb] = useState(200);
  const [batchImgDpi, setBatchImgDpi] = useState<72 | 150 | 300>(150);
  const [batchImgQuality, setBatchImgQuality] = useState(90);
  const [batchPageRange, setBatchPageRange] = useState('');
  const [bookmarks, setBookmarks] = useState<Array<{ title: string; pageNumber: number }>>([
    { title: 'Cover / Overview', pageNumber: 1 },
    { title: 'Section 1', pageNumber: 2 },
  ]);

  // Render active PDF page to canvas for presentation or screenshot modes
  useEffect(() => {
    if (!loadedPdfBytes || (spec.mode !== 'presentation' && spec.mode !== 'screenshot')) return;
    let cancelled = false;
    (async () => {
      const pdfDoc = await loadPdfJsDocument(loadedPdfBytes);
      try {
        if (cancelled) return;
        setPageCount(pdfDoc.numPages);
        const targetPage = Math.max(1, Math.min(pdfDoc.numPages, currentPage));
        const page = await pdfDoc.getPage(targetPage);
        try {
          const viewport = page.getViewport({ scale: renderScale });
          const canvas = canvasRef.current;
          if (!canvas || cancelled) return;
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          await page.render({ canvasContext: ctx, viewport }).promise;
        } finally {
          page.cleanup();
        }
      } finally {
        await pdfDoc.destroy().catch(() => {});
      }
    })().catch(() => {
      if (!cancelled) setStatus('Failed to render PDF page.');
    });
    return () => {
      cancelled = true;
    };
  }, [loadedPdfBytes, currentPage, renderScale, spec.mode]);

  useEffect(() => {
    if (spec.mode !== 'presentation' || pageCount <= 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        setCurrentPage((p) => Math.min(pageCount, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spec.mode, pageCount]);

  // Business doc form fields
  const [docNumber, setDocNumber] = useState('DOC-2026-01');
  const [fromName, setFromName] = useState('MUXARO Studio LLC');
  const [toName, setToName] = useState('Acme Engineering');
  const [lineDesc, setLineDesc] = useState('Engineering Deliverable');
  const [lineQty, setLineQty] = useState(10);
  const [lineRate, setLineRate] = useState(125);
  const [taxPct, setTaxPct] = useState(8);

  const siblings = useMemo(
    () =>
      PDF_EXTRA_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
        .slice(0, 4)
        .map((s) => ({
          href: `/tools/pdf/extra/${s.slug}`,
          title: s.title,
          tag: s.tag,
        })),
    [spec.slug]
  );

  if (spec.mode === 'pdf-dark-mode') {
    return <PdfDarkModeStudio spec={spec} siblings={siblings} />;
  }

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const primary = new Uint8Array(await files[0].arrayBuffer());
    setStatus('');

    if (spec.mode === 'analyzer') {
      const rep = await analyzePdfDeepMetadata(primary);
      setReport(rep);
      setStatus(`Analyzed ${files[0].name} (${rep.pageCount} pages).`);
      return;
    }

    if (spec.mode === 'presentation' || spec.mode === 'screenshot') {
      setLoadedPdfBytes(primary);
      setCurrentPage(1);
      setCropRect(null);
      setStatus(`Loaded ${files[0].name} ready for ${spec.mode === 'presentation' ? 'slide deck navigation' : 'region capture'}.`);
      return;
    }

    if (spec.mode === 'attachments') {
      const found = await extractPdfEmbeddedAttachments(primary);
      setAttachments(found);
      setStatus(found.length > 0 ? `Found ${found.length} embedded file(s) in ${files[0].name}.` : `No embedded /Filespec attachments found in ${files[0].name}.`);
      return;
    }

    if (spec.mode === 'cbz-to-pdf') {
      const pdfBytes = await convertCbzArchiveToPdf(primary);
      downloadPdf(pdfBytes, `${files[0].name.replace(/\.(cbz|zip)$/i, '')}.pdf`);
      setStatus(`Converted ${files[0].name} to PDF locally.`);
      return;
    }

    if (spec.mode === 'pdf-to-epub') {
      const pdfDoc = await loadPdfJsDocument(primary);
      let numPages = 0;
      const pagesText: string[] = [];
      try {
        numPages = pdfDoc.numPages;
        for (let p = 1; p <= pdfDoc.numPages; p += 1) {
          const page = await pdfDoc.getPage(p);
          try {
            const content = await page.getTextContent();
            pagesText.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
          } finally {
            page.cleanup();
          }
        }
      } finally {
        await pdfDoc.destroy().catch(() => {});
      }
      const epubBytes = await buildEpub3FromPages(pagesText, files[0].name);
      const copy = new Uint8Array(epubBytes.byteLength);
      copy.set(epubBytes);
      const blob = new Blob([copy.buffer], { type: 'application/epub+zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${files[0].name.replace(/\.pdf$/i, '')}.epub`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Exported ${numPages}-page EPUB 3 ebook (${(blob.size / 1024).toFixed(1)} KB).`);
      return;
    }

    if (spec.mode === 'pdf-to-images-batch') {
      const fmt = spec.slug.includes('webp') ? 'webp' : 'png';
      const res = await pdfToImagesZip(files[0], {
        format: fmt,
        dpi: batchImgDpi,
        quality: batchImgQuality / 100,
        pageRange: batchPageRange.trim() || undefined,
      });
      const a = document.createElement('a');
      a.href = res.url;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(res.url), 1000);
      setStatus(`${res.summary} (${(res.sizeBytes / 1024).toFixed(1)} KB).`);
      return;
    }

    if (spec.mode === 'pdf-dark-mode' || spec.mode === 'pdf-grayscale' || spec.mode === 'pdf-scan-enhance') {
      const modeKind = spec.mode === 'pdf-dark-mode' ? 'dark-mode' : spec.mode === 'pdf-grayscale' ? 'grayscale' : 'scan-enhance';
      const pdfJs = await loadPdfJsDocument(primary);
      const outPdf = await PDFDocument.create();
      const canvas = document.createElement('canvas');
      let numPages = 0;
      try {
        numPages = pdfJs.numPages;
        for (let p = 1; p <= pdfJs.numPages; p += 1) {
          const page = await pdfJs.getPage(p);
          try {
            const vp = page.getViewport({ scale: 1.5 });
            canvas.width = Math.max(1, Math.round(vp.width));
            canvas.height = Math.max(1, Math.round(vp.height));
            const ctx = canvas.getContext('2d')!;
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            transformPdfPixelMode(imgData.data, modeKind);
            ctx.putImageData(imgData, 0, 0);
            const jpgBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.88));
            if (!jpgBlob) continue;
            const emb = await outPdf.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
            const origVp = page.getViewport({ scale: 1 });
            const pdfPage = outPdf.addPage([origVp.width, origVp.height]);
            pdfPage.drawImage(emb, { x: 0, y: 0, width: origVp.width, height: origVp.height });
          } finally {
            page.cleanup();
          }
        }
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        await pdfJs.destroy().catch(() => {});
      }
      const saved = await outPdf.save({ useObjectStreams: true });
      downloadPdf(saved, `${files[0].name.replace(/\.pdf$/i, '')}-${modeKind}.pdf`);
      setStatus(`Processed ${numPages} page(s) with ${modeKind} filter locally.`);
      return;
    }

    if (spec.mode === 'pdf-bookmarks') {
      const saved = await setPdfOutlinesBookmarks(primary, bookmarks);
      downloadPdf(saved, `${files[0].name.replace(/\.pdf$/i, '')}-bookmarked.pdf`);
      setStatus(`Embedded ${bookmarks.length} clickable /Outlines bookmark(s) locally.`);
      return;
    }

    if (spec.mode === 'compress-kb') {
      const maxBytes = Math.max(20, targetPdfKb) * 1024;
      const pdfJs = await loadPdfJsDocument(primary);
      const canvas = document.createElement('canvas');
      let bestBytes: Uint8Array | null = null;
      try {
        const attempts = [
          { scale: 1.25, quality: 0.72 },
          { scale: 1.0, quality: 0.56 },
          { scale: 0.85, quality: 0.42 },
          { scale: 0.7, quality: 0.28 },
          { scale: 0.55, quality: 0.18 },
        ];
        for (const att of attempts) {
          const outPdf = await PDFDocument.create();
          for (let p = 1; p <= pdfJs.numPages; p += 1) {
            const page = await pdfJs.getPage(p);
            try {
              const vp = page.getViewport({ scale: att.scale });
              canvas.width = Math.max(1, Math.round(vp.width));
              canvas.height = Math.max(1, Math.round(vp.height));
              await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
              const jpgBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', att.quality));
              if (!jpgBlob) continue;
              const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
              const img = await outPdf.embedJpg(jpgBytes);
              const origVp = page.getViewport({ scale: 1 });
              const pdfPage = outPdf.addPage([origVp.width, origVp.height]);
              pdfPage.drawImage(img, { x: 0, y: 0, width: origVp.width, height: origVp.height });
            } finally {
              page.cleanup();
            }
          }
          const saved = await outPdf.save({ useObjectStreams: true });
          bestBytes = saved;
          if (saved.byteLength <= maxBytes) break;
        }
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        await pdfJs.destroy().catch(() => {});
      }
      if (bestBytes) {
        downloadPdf(bestBytes, `${files[0].name.replace(/\.pdf$/i, '')}-${targetPdfKb}kb.pdf`);
        setStatus(`Compressed PDF to ${(bestBytes.byteLength / 1024).toFixed(1)} KB (target <= ${targetPdfKb} KB).`);
      }
      return;
    }

    if (spec.mode === 'pdf-to-html' || spec.mode === 'word-counter') {
      const pdfDoc = await loadPdfJsDocument(primary);
      let numPages = 0;
      const pagesText: string[] = [];
      try {
        numPages = pdfDoc.numPages;
        for (let p = 1; p <= pdfDoc.numPages; p += 1) {
          const page = await pdfDoc.getPage(p);
          try {
            const content = await page.getTextContent();
            pagesText.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
          } finally {
            page.cleanup();
          }
        }
      } finally {
        await pdfDoc.destroy().catch(() => {});
      }
      if (spec.mode === 'word-counter') {
        const stats = countPdfWordsPerPage(pagesText);
        setWordStats(stats);
        setStatus(`Counted ${stats.totalWords.toLocaleString()} words across ${numPages} page(s).`);
      } else {
        setHtmlText(convertPdfTextToSemanticHtml(pagesText, files[0].name));
        setStatus(`Extracted ${numPages} page(s) to HTML.`);
      }
      return;
    }

    let out: Uint8Array;
    if (spec.mode === 'bates') out = await applyBatesNumberingPdf(primary, { prefix });
    else if (spec.mode === 'n-up') out = await imposeNUpPdf(primary, nUp);
    else if (spec.mode === 'booklet') out = await imposeBookletPdf(primary);
    else if (spec.mode === 'interleave' && files.length >= 2) {
      const secondary = new Uint8Array(await files[1].arrayBuffer());
      out = await interleaveFrontBackPdfs(primary, secondary, reverseBack);
    } else if (spec.mode === 'odd-even') out = await extractOddOrEvenPdfPages(primary, oddEven);
    else if (spec.mode === 'duplicate') {
      const indices = parsePageNumbersList(dupPagesStr);
      out = await duplicatePdfPagesByIndices(primary, indices, dupCopies);
    } else if (spec.mode === 'margins') out = await addBindingMarginsToPdf(primary, marginPt);
    else if (spec.mode === 'resize') out = await resizePdfPagesToStandard(primary, paperSize);
    else if (spec.mode === 'restrict') {
      out = await protectPdfWithQpdf(primary, {
        userPassword: userPw,
        ownerPassword: ownerPw || userPw || 'muxaro-owner',
        keyBits,
        allowPrint,
        allowCopy,
        allowModify,
        allowAnnotate,
      });
    } else if (spec.mode === 'change-password') {
      const unlocked = await unlockPdfWithQpdf(primary, currentPw);
      out = await protectPdfWithQpdf(unlocked, {
        userPassword: userPw,
        ownerPassword: ownerPw || userPw,
        keyBits,
        allowPrint: true,
        allowCopy: true,
        allowModify: true,
        allowAnnotate: true,
      });
    } else {
      out = await stampDateOnPdfPages(primary, dateStr);
    }

    downloadPdf(out, `${spec.slug}.pdf`);
    setStatus(`Exported ${spec.slug}.pdf locally.`);
  };

  return (
    <StudioToolFrame
      categoryLabel="PDF Studio"
      categoryHref="/tools?section=pdf"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/pdf/extra/${spec.slug}`}
      badges={[spec.tag, 'Browser Local']}
      siblings={siblings}
      steps={[
        'Configure options or drop PDF file(s) directly inside the browser.',
        'Imposition, Bates stamping, inspection, or PDF assembly runs locally via pdf-lib.',
        'Download the finished PDF immediately without uploading your document.',
      ]}
    >
      {spec.mode === 'business' && spec.businessKind ? (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder="Document #" className="px-3 py-2 rounded-xl border border-line bg-base text-content font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            <input value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="From Company / Person" className="px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            <input value={toName} onChange={(e) => setToName(e.target.value)} placeholder="Recipient Name" className="px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={lineDesc} onChange={(e) => setLineDesc(e.target.value)} placeholder="Line description" className="sm:col-span-2 px-3 py-2 rounded-xl border border-line bg-base text-content" />
            <input type="number" value={lineQty} onChange={(e) => setLineQty(Number(e.target.value) || 1)} placeholder="Qty / Hours" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            <input type="number" value={lineRate} onChange={(e) => setLineRate(Number(e.target.value) || 0)} placeholder="Unit Rate" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-content-secondary">
              Tax %
              <input type="number" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value) || 0)} className="w-20 px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content" />
            </label>
            <button
              type="button"
              onClick={async () => {
                const pdf = await renderExtendedBusinessDocPdf({
                  kind: spec.businessKind!,
                  docNumber,
                  issueDate: dateStr,
                  fromName,
                  fromDetails: 'billing@muxaro.app',
                  toName,
                  toDetails: 'client@example.org',
                  currencySymbol: '$',
                  taxPct,
                  notes: 'Generated locally with zero server upload.',
                  items: [{ description: lineDesc, quantity: lineQty, unitPrice: lineRate }],
                });
                downloadPdf(pdf, `${spec.slug}-${docNumber}.pdf`);
                setStatus(`Downloaded ${spec.title} PDF.`);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Generate Printable PDF
            </button>
          </div>
          {status && <p className="text-success">{status}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {spec.mode === 'bates' && (
                <input value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Prefix e.g. ACME-" className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" />
              )}
              {spec.mode === 'n-up' && (
                <select value={nUp} onChange={(e) => setNUp(Number(e.target.value) as 2 | 4 | 6 | 9 | 16)} className="px-3 py-1.5 rounded-lg border border-line bg-base text-content">
                  {[2, 4, 6, 9, 16].map((n) => <option key={n} value={n}>{n} pages / sheet</option>)}
                </select>
              )}
              {spec.mode === 'odd-even' && (
                <select value={oddEven} onChange={(e) => setOddEven(e.target.value as 'odd' | 'even')} className="px-3 py-1.5 rounded-lg border border-line bg-base text-content">
                  <option value="odd">Extract Odd Pages</option>
                  <option value="even">Extract Even Pages</option>
                </select>
              )}
              {spec.mode === 'resize' && (
                <select value={paperSize} onChange={(e) => setPaperSize(e.target.value as PaperSizeName)} className="px-3 py-1.5 rounded-lg border border-line bg-base text-content">
                  {(['A4', 'Letter', 'A3', 'A5', 'Legal'] as PaperSizeName[]).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
              {spec.mode === 'margins' && (
                <input type="number" value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value) || 36)} className="w-24 px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" />
              )}
              {spec.mode === 'date' && (
                <input type="text" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              )}
              {spec.mode === 'duplicate' && (
                <>
                  <label className="flex items-center gap-2 text-content-secondary">
                    Pages (empty = all)
                    <input value={dupPagesStr} onChange={(e) => setDupPagesStr(e.target.value)} placeholder="1, 3-4" className="w-28 px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                  </label>
                  <label className="flex items-center gap-2 text-content-secondary">
                    Copies
                    <input type="number" min={2} max={10} value={dupCopies} onChange={(e) => setDupCopies(Number(e.target.value) || 2)} className="w-20 px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                  </label>
                </>
              )}
              {spec.mode === 'interleave' && (
                <label className="inline-flex items-center gap-2 text-content-secondary cursor-pointer">
                  <input type="checkbox" checked={reverseBack} onChange={(e) => setReverseBack(e.target.checked)} />
                  Reverse back-scan page order (for duplex tray stacks)
                </label>
              )}
              {spec.mode === 'compress-kb' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-content-secondary font-medium">Target max size:</span>
                  {[100, 200, 500, 1000].map((kb) => (
                    <button key={kb} type="button" onClick={() => setTargetPdfKb(kb)} className={`px-2.5 py-1 rounded-lg border font-mono ${targetPdfKb === kb ? 'border-brand text-brand font-bold' : 'border-line text-content-secondary'}`}>
                      {kb} KB
                    </button>
                  ))}
                  <input type="number" min={20} max={10000} value={targetPdfKb} onChange={(e) => setTargetPdfKb(Number(e.target.value) || 200)} className="w-24 px-2.5 py-1 rounded-lg border border-line bg-base font-mono text-content" />
                </div>
              )}
              {spec.mode === 'pdf-to-images-batch' && (
                <div className="flex flex-wrap items-center gap-3 w-full">
                  <label className="flex items-center gap-1.5 text-content-secondary">
                    DPI
                    <select value={batchImgDpi} onChange={(e) => setBatchImgDpi(Number(e.target.value) as 72 | 150 | 300)} className="px-2.5 py-1 rounded-lg border border-line bg-base text-content">
                      <option value={72}>72 DPI (Screen)</option>
                      <option value={150}>150 DPI (Standard)</option>
                      <option value={300}>300 DPI (Print HD)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-content-secondary">
                    Quality ({batchImgQuality}%)
                    <input type="range" min={50} max={100} value={batchImgQuality} onChange={(e) => setBatchImgQuality(Number(e.target.value))} />
                  </label>
                  <input value={batchPageRange} onChange={(e) => setBatchPageRange(e.target.value)} placeholder="Page range (empty = all)" className="px-2.5 py-1 rounded-lg border border-line bg-base font-mono text-content" />
                </div>
              )}
              {spec.mode === 'pdf-bookmarks' && (
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-content">Chapter Bookmarks ({bookmarks.length})</span>
                    <button
                      type="button"
                      onClick={() => setBookmarks((b) => [...b, { title: `Section ${b.length + 1}`, pageNumber: b.length + 1 }])}
                      className="px-2.5 py-1 rounded-lg border border-line bg-base text-brand font-medium"
                    >
                      + Add Bookmark
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-52 overflow-auto">
                    {bookmarks.map((bm, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          value={bm.title}
                          onChange={(e) => setBookmarks((prev) => prev.map((row, idx) => (idx === i ? { ...row, title: e.target.value } : row)))}
                          placeholder="Chapter Title"
                          className="flex-1 px-2.5 py-1 rounded-lg border border-line bg-base text-content"
                        />
                        <input
                          type="number"
                          min={1}
                          value={bm.pageNumber}
                          onChange={(e) => setBookmarks((prev) => prev.map((row, idx) => (idx === i ? { ...row, pageNumber: Number(e.target.value) || 1 } : row)))}
                          className="w-20 px-2.5 py-1 rounded-lg border border-line bg-base font-mono text-content"
                        />
                        <button
                          type="button"
                          onClick={() => setBookmarks((prev) => prev.filter((_, idx) => idx !== i))}
                          className="px-2 py-1 rounded-lg border border-line text-content-secondary hover:text-error"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {(spec.mode === 'restrict' || spec.mode === 'change-password') && (
                <div className="w-full space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {spec.mode === 'change-password' && (
                      <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} placeholder="Current PDF password" className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                    )}
                    <input type="password" value={userPw} onChange={(e) => setUserPw(e.target.value)} placeholder={spec.mode === 'change-password' ? 'New Open password (min 4 chars)' : 'Open password (optional)'} className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                    <input type="password" value={ownerPw} onChange={(e) => setOwnerPw(e.target.value)} placeholder="Owner / Permissions password (min 4 chars)" className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                    <select value={keyBits} onChange={(e) => setKeyBits(Number(e.target.value) as 128 | 256)} className="px-3 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      <option value={256}>AES-256</option>
                      <option value={128}>AES-128</option>
                    </select>
                  </div>
                  {spec.mode === 'restrict' && (
                    <div className="flex flex-wrap gap-4 text-content-secondary">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={allowPrint} onChange={(e) => setAllowPrint(e.target.checked)} /> Allow Printing</label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={allowCopy} onChange={(e) => setAllowCopy(e.target.checked)} /> Allow Text Copy</label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={allowModify} onChange={(e) => setAllowModify(e.target.checked)} /> Allow Editing</label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={allowAnnotate} onChange={(e) => setAllowAnnotate(e.target.checked)} /> Allow Annotations</label>
                    </div>
                  )}
                </div>
              )}
            </div>

            <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-xs text-content-secondary hover:text-content focus-within:ring-2 focus-within:ring-focus">
              <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
              <span>
                {spec.mode === 'interleave'
                  ? 'Select Front Scan PDF + Back Scan PDF (2 files)'
                  : spec.mode === 'cbz-to-pdf'
                    ? 'Select a .cbz or .zip comic archive to convert locally'
                    : 'Select a PDF file to process locally'}
              </span>
              <input
                type="file"
                accept={spec.mode === 'cbz-to-pdf' ? '.cbz,.zip,application/zip' : 'application/pdf,.pdf'}
                multiple={spec.mode === 'interleave'}
                className="hidden"
                onChange={(e) => {
                  handleFiles(Array.from(e.target.files ?? [])).catch((err) =>
                    setStatus(err instanceof Error ? err.message : 'PDF processing error.')
                  );
                }}
              />
            </label>
            {status && <p className="text-xs text-success">{status}</p>}
          </div>

          {loadedPdfBytes && (spec.mode === 'presentation' || spec.mode === 'screenshot') && (
            <div ref={stageRef} className="rounded-2xl border border-line bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage <= 1} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Prev</button>
                  <span className="font-mono text-content-secondary">Page {currentPage} / {pageCount || 1}</span>
                  <button type="button" onClick={() => setCurrentPage((p) => Math.min(pageCount || 1, p + 1))} disabled={currentPage >= pageCount} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Next</button>
                  <select value={renderScale} onChange={(e) => setRenderScale(Number(e.target.value))} aria-label="Render zoom scale" className="px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                    <option value={1}>1x</option>
                    <option value={1.5}>1.5x</option>
                    <option value={2}>2x</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  {spec.mode === 'presentation' ? (
                    <button type="button" onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" /> Fullscreen Slides
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const c = canvasRef.current;
                        if (!c) return;
                        const rect = cropRect && cropRect.w > 8 && cropRect.h > 8 ? cropRect : { x: 0, y: 0, w: c.width, h: c.height };
                        const outCanvas = document.createElement('canvas');
                        outCanvas.width = Math.round(rect.w);
                        outCanvas.height = Math.round(rect.h);
                        outCanvas.getContext('2d')?.drawImage(c, rect.x, rect.y, rect.w, rect.h, 0, 0, outCanvas.width, outCanvas.height);
                        outCanvas.toBlob((blob) => {
                          if (!blob) return;
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `pdf-page-${currentPage}-capture.png`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                          outCanvas.width = 0;
                          outCanvas.height = 0;
                          setStatus(`Captured ${outCanvas.width}×${outCanvas.height} PNG from page ${currentPage}.`);
                        }, 'image/png');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      {cropRect && cropRect.w > 8 ? 'Download Selected Region PNG' : 'Download Full Page PNG'}
                    </button>
                  )}
                </div>
              </div>
              <div className="relative overflow-auto max-h-[640px] rounded-xl border border-line bg-base flex justify-center p-2">
                <div className="relative inline-block">
                  <canvas
                    ref={canvasRef}
                    aria-label={spec.mode === 'presentation' ? 'PDF slide canvas' : 'PDF screenshot selection canvas'}
                    className={`max-w-full h-auto block ${spec.mode === 'screenshot' ? 'cursor-crosshair' : ''}`}
                    onMouseDown={(e) => {
                      if (spec.mode !== 'screenshot' || !canvasRef.current) return;
                      const b = canvasRef.current.getBoundingClientRect();
                      const sx = canvasRef.current.width / b.width;
                      const sy = canvasRef.current.height / b.height;
                      dragStartRef.current = { x: (e.clientX - b.left) * sx, y: (e.clientY - b.top) * sy };
                      setCropRect(null);
                    }}
                    onMouseMove={(e) => {
                      if (spec.mode !== 'screenshot' || !dragStartRef.current || !canvasRef.current) return;
                      const b = canvasRef.current.getBoundingClientRect();
                      const sx = canvasRef.current.width / b.width;
                      const sy = canvasRef.current.height / b.height;
                      const cx = (e.clientX - b.left) * sx;
                      const cy = (e.clientY - b.top) * sy;
                      setCropRect({
                        x: Math.min(dragStartRef.current.x, cx),
                        y: Math.min(dragStartRef.current.y, cy),
                        w: Math.abs(cx - dragStartRef.current.x),
                        h: Math.abs(cy - dragStartRef.current.y),
                      });
                    }}
                    onMouseUp={() => { dragStartRef.current = null; }}
                  />
                  {spec.mode === 'screenshot' && cropRect && canvasRef.current && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute border-2 border-brand bg-brand/15"
                      style={{
                        left: `${(cropRect.x / canvasRef.current.width) * 100}%`,
                        top: `${(cropRect.y / canvasRef.current.height) * 100}%`,
                        width: `${(cropRect.w / canvasRef.current.width) * 100}%`,
                        height: `${(cropRect.h / canvasRef.current.height) * 100}%`,
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {spec.mode === 'word-counter' && wordStats && (
            <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Total Words</div><div className="text-lg font-bold text-brand">{wordStats.totalWords.toLocaleString()}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Chars (no spaces)</div><div className="text-lg font-bold text-content">{wordStats.totalCharsNoSpaces.toLocaleString()}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Reading Time</div><div className="text-lg font-bold text-success">{wordStats.readingMinutes} min</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Pages</div><div className="text-lg font-bold text-content">{wordStats.pages.length}</div></div>
              </div>
              <div className="space-y-1 font-mono max-h-60 overflow-auto">
                {wordStats.pages.map((p) => (
                  <div key={p.page} className="flex justify-between p-2 rounded-lg bg-surface-elevated text-content-secondary">
                    <span>Page {p.page}</span>
                    <span>{p.words.toLocaleString()} words / {p.charsNoSpaces.toLocaleString()} chars</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {spec.mode === 'attachments' && attachments.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-content">Embedded Attachments ({attachments.length})</span>
                <button
                  type="button"
                  onClick={async () => {
                    const { default: JSZip } = await import('jszip');
                    const zip = new JSZip();
                    attachments.forEach((a) => zip.file(a.name, a.data));
                    const blob = await zip.generateAsync({ type: 'blob' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'pdf-attachments.zip';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Download All ZIP
                </button>
              </div>
              <div className="space-y-2 font-mono">
                {attachments.map((att) => (
                  <div key={att.name} className="flex items-center justify-between p-2.5 rounded-xl bg-surface-elevated">
                    <span className="text-content truncate mr-2">{att.name} ({(att.sizeBytes / 1024).toFixed(1)} KB)</span>
                    <button
                      type="button"
                      onClick={() => {
                        const copy = new Uint8Array(att.data.byteLength);
                        copy.set(att.data);
                        const blob = new Blob([copy.buffer]);
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = att.name;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-line bg-base text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      Save
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report && (
            <pre className="rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content overflow-auto max-h-96">
              {JSON.stringify(report, null, 2)}
            </pre>
          )}
          {htmlText && (
            <textarea readOnly rows={12} value={htmlText} className="w-full rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content" />
          )}
        </div>
      )}
    </StudioToolFrame>
  );
}
