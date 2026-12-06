'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Languages,
  Presentation,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import PdfToolShell from './PdfToolShell';
import type { AiRuntimeStatus, ExtractedTable, LayoutBlock, PiiFinding } from '@/lib/ai/types';
import { extractTablesFromPdf } from '@/lib/ai/table-extractor';
import { applyDestructivePiiRedaction, scanPdfForPii } from '@/lib/ai/pii-detector';
import { extractDocumentLayoutIR } from '@/lib/ai/layout-ir';
import { detectAiRuntimeStatus, executeUnifiedModelTurn, getSavedAiMode } from '@/lib/ai/model-router';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { getPageTextSpans, loadPdfJsDocument } from '@/lib/pdf/pdf-browser';
import {
  buildXlsxFromTables,
  convertPdfToPdfA,
  excelOrCsvToPdf,
  htmlOrMarkdownToPdf,
  pdfToMarkdownStructured,
  pdfToPptxDeck,
  validatePdfACompliance,
  verifyRedactedPdfHasNoText,
  type PdfAComplianceReport,
} from '@/lib/pdf/advanced-pdf';
import type { PdfProcessResult } from '@/lib/pdf/types';

/**
 * 1. Standalone Smart Destructive PII & Keyword Redactor (/tools/pdf/redact)
 */
export function PdfSmartRedactTool() {
  const [file, setFile] = useState<File | null>(null);
  const [findings, setFindings] = useState<PiiFinding[]>([]);
  const [customTermsRaw, setCustomTermsRaw] = useState('');
  const [scanning, setScanning] = useState(false);
  const [verifiedClean, setVerifiedClean] = useState<{ clean: boolean; remainingHits: string[] } | null>(null);

  useEffect(() => {
    if (!file) {
      setFindings([]);
      setVerifiedClean(null);
      return;
    }
    let cancelled = false;
    setScanning(true);
    setVerifiedClean(null);
    void scanPdfForPii(file)
      .then((hits) => {
        if (!cancelled) setFindings(hits);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setScanning(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  const scanCustomKeywords = async () => {
    if (!file || !customTermsRaw.trim()) return;
    const terms = customTermsRaw
      .split(/[\n,;]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    if (!terms.length) return;
    const pdf = await loadPdfJsDocument(file);
    const added: PiiFinding[] = [];
    try {
      for (let pNo = 1; pNo <= pdf.numPages; pNo += 1) {
        const spans = await getPageTextSpans(pdf, pNo);
        for (const sp of spans) {
          for (const kw of terms) {
            if (sp.text.toLowerCase().includes(kw.toLowerCase())) {
              added.push({
                id: `custom-${pNo}-${Math.random().toString(36).slice(2, 7)}`,
                category: 'Custom Sensitive Term',
                severity: 'high',
                pageNumber: pNo,
                maskedPreview: sp.text.slice(0, 32),
                rawMatch: kw,
                rect: { x: sp.x, y: sp.y, width: sp.width, height: sp.height },
                selected: true,
              });
            }
          }
        }
      }
    } finally {
      await pdf.destroy().catch(() => {});
    }
    if (added.length) {
      setFindings((prev) => [...prev, ...added]);
    }
  };

  return (
    <PdfToolShell
      title="Smart Redact PDF (Destructive)"
      description="Auto-detect emails, SSNs, cards, phone numbers, and custom keywords — then permanently burn redactions so zero underlying text remains."
      currentHref="/tools/pdf/redact"
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel={`Permanently Redact ${findings.filter((f) => f.selected).length} Item(s)`}
      onRun={async (onProgress) => {
        if (!file) throw new Error('Select a PDF first.');
        const active = findings.filter((f) => f.selected);
        if (!active.length) throw new Error('Select at least one detected finding or add a custom term.');
        const res = await applyDestructivePiiRedaction(file, active, (pct) => onProgress?.(pct));
        const terms = active.map((a) => a.rawMatch || a.maskedPreview).filter((s) => s && !s.includes('•'));
        const check = await verifyRedactedPdfHasNoText(res.blob, terms);
        setVerifiedClean(check);
        return res;
      }}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-content">
            <ShieldAlert className="w-4 h-4 text-rose-500" aria-hidden="true" />
            <span>Detected Sensitive Entities ({findings.length})</span>
          </div>
          {scanning && <span className="text-xs text-content-secondary">Scanning text spans…</span>}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={customTermsRaw}
            onChange={(e) => setCustomTermsRaw(e.target.value)}
            placeholder="Add custom phrases to redact (comma-separated)..."
            className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs text-content"
          />
          <button
            type="button"
            disabled={!file || !customTermsRaw.trim()}
            onClick={() => void scanCustomKeywords()}
            className="px-4 py-2 rounded-xl border border-line bg-surface-elevated hover:border-line-hover text-xs font-semibold disabled:opacity-50"
          >
            Find &amp; Mark Phrases
          </button>
        </div>

        {findings.length === 0 ? (
          <p className="text-xs text-content-secondary">
            {file ? 'No automatic PII patterns matched. Add custom phrases above to locate and burn text.' : 'Upload a PDF to scan sensitive fields automatically.'}
          </p>
        ) : (
          <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
            {findings.map((f) => (
              <label key={f.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs cursor-pointer">
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={f.selected}
                    onChange={() =>
                      setFindings((prev) =>
                        prev.map((item) => (item.id === f.id ? { ...item, selected: !item.selected } : item))
                      )
                    }
                  />
                  <span className="font-semibold text-content">{f.category}</span>
                  <span className="font-mono text-content-secondary truncate">{f.maskedPreview}</span>
                </span>
                <span className="font-mono text-[11px] text-content-secondary shrink-0">Page {f.pageNumber}</span>
              </label>
            ))}
          </div>
        )}

        {verifiedClean && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              verifiedClean.clean
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {verifiedClean.clean ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>
              {verifiedClean.clean
                ? 'Post-redaction verification passed: 0 target terms extractable from exported PDF text layer.'
                : `Warning: residual match check flagged: ${verifiedClean.remainingHits.join(', ')}`}
            </span>
          </div>
        )}
      </div>
    </PdfToolShell>
  );
}

/**
 * 2. Table Extractor & PDF to Excel (.xlsx / .csv / .json)
 */
export function PdfTableExtractTool({ targetHref = '/tools/pdf/table-extract' }: { targetHref?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<'xlsx' | 'csv' | 'json'>('xlsx');
  const [tables, setTables] = useState<ExtractedTable[]>([]);
  const [extracting, setExtracting] = useState(false);

  useEffect(() => {
    if (!file) {
      setTables([]);
      return;
    }
    let cancelled = false;
    setExtracting(true);
    void extractTablesFromPdf(file, 35)
      .then((list) => {
        if (!cancelled) setTables(list);
      })
      .catch(() => {
        if (!cancelled) setTables([]);
      })
      .finally(() => {
        if (!cancelled) setExtracting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  return (
    <PdfToolShell
      title={targetHref.includes('excel') ? 'PDF to Excel (.xlsx)' : 'PDF Table Extractor'}
      description="Detect multi-column tables spatially across PDF pages and export clean Excel (.xlsx), CSV, or JSON sheets locally."
      currentHref={targetHref}
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel={`Export ${format.toUpperCase()}`}
      onRun={async (onProgress) => {
        if (!file) throw new Error('Select a PDF first.');
        onProgress?.(20);
        const list = tables.length ? tables : await extractTablesFromPdf(file, 40);
        if (!list.length) throw new Error('No structured tables detected in this PDF.');
        onProgress?.(75);
        if (format === 'xlsx') {
          const out = await buildXlsxFromTables(list, file.name);
          onProgress?.(100);
          return out;
        }
        const stem = sanitizeFilenameStem(file.name, 'tables');
        if (format === 'json') {
          const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
          onProgress?.(100);
          return {
            blob,
            url: URL.createObjectURL(blob),
            fileName: `${stem}-tables.json`,
            mimeType: 'application/json',
            sizeBytes: blob.size,
            elapsedMs: 12,
            summary: `Exported ${list.length} table(s) as JSON`,
          };
        }
        const csvBody = list
          .map((t) => {
            const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
            return `# ${t.title}\n` + [t.headers, ...t.rows].map((r) => r.map(esc).join(',')).join('\n');
          })
          .join('\n\n');
        const blob = new Blob([csvBody], { type: 'text/csv' });
        onProgress?.(100);
        return {
          blob,
          url: URL.createObjectURL(blob),
          fileName: `${stem}-tables.csv`,
          mimeType: 'text/csv',
          sizeBytes: blob.size,
          elapsedMs: 12,
          summary: `Exported ${list.length} table(s) as CSV`,
        };
      }}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-content">
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            <span>Detected Tables ({extracting ? 'scanning…' : tables.length})</span>
          </div>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as 'xlsx' | 'csv' | 'json')}
            className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content"
          >
            <option value="xlsx">Excel Workbook (.xlsx)</option>
            <option value="csv">Spreadsheet (.csv)</option>
            <option value="json">Structured Data (.json)</option>
          </select>
        </div>

        {tables.slice(0, 2).map((tbl) => (
          <div key={tbl.id} className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface-elevated border-b border-line">
                <tr>
                  {tbl.headers.map((h, i) => (
                    <th key={i} className="px-3 py-2 font-semibold text-content">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tbl.rows.slice(0, 5).map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-1.5 text-content-secondary">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </PdfToolShell>
  );
}

/**
 * 3. Excel / CSV to PDF (/tools/pdf/excel-to-pdf)
 */
export function PdfExcelToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  return (
    <PdfToolShell
      title="Excel & CSV to PDF"
      description="Convert .xlsx workbooks and .csv/.tsv spreadsheets into cleanly paginated landscape PDF tables offline."
      currentHref="/tools/pdf/excel-to-pdf"
      accept=".xlsx,.csv,.tsv"
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel="Convert Sheet to PDF"
      onRun={(onProgress) => excelOrCsvToPdf(file!, onProgress)}
    >
      <div className="p-4 rounded-2xl border border-line bg-surface text-xs text-content-secondary">
        Supports OOXML Excel (<span className="font-mono">.xlsx</span>) shared strings &amp; worksheets, plus standard CSV/TSV files up to 600 rows per sheet.
      </div>
    </PdfToolShell>
  );
}

/**
 * 4. PDF to Markdown (/tools/pdf/pdf-to-markdown)
 */
export function PdfToMarkdownTool() {
  const [file, setFile] = useState<File | null>(null);
  const [previewMd, setPreviewMd] = useState('');
  return (
    <PdfToolShell
      title="PDF to Markdown"
      description="Extract structured headings, bullet lists, tables, and explicit Page N citations into clean Markdown (.md) for notes or LLMs."
      currentHref="/tools/pdf/pdf-to-markdown"
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel="Convert to Markdown"
      onRun={async (onProgress) => {
        const res = await pdfToMarkdownStructured(file!, onProgress);
        setPreviewMd(res.markdown);
        return res.result;
      }}
    >
      {previewMd ? (
        <div className="p-4 rounded-2xl border border-line bg-surface space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-content">Markdown Preview</span>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(previewMd)}
              className="text-brand font-semibold inline-flex items-center gap-1 hover:underline"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy Markdown</span>
            </button>
          </div>
          <pre className="p-3 rounded-xl border border-line bg-surface-elevated text-xs font-mono max-h-72 overflow-y-auto whitespace-pre-wrap">
            {previewMd}
          </pre>
        </div>
      ) : (
        <div className="p-4 rounded-2xl border border-line bg-surface text-xs text-content-secondary">
          Detects relative font sizing for headings, merges multi-column tables, and tags every section by source page number.
        </div>
      )}
    </PdfToolShell>
  );
}

/**
 * 5. PDF to PowerPoint (.pptx) (/tools/pdf/pdf-to-pptx)
 */
export function PdfToPptxTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageRange, setPageRange] = useState('');
  return (
    <PdfToolShell
      title="PDF to PowerPoint (.pptx)"
      description="Convert PDF pages cleanly into crisp widescreen/4:3 OOXML PowerPoint slides offline."
      currentHref="/tools/pdf/pdf-to-pptx"
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel="Export .pptx Presentation"
      onRun={(onProgress) => pdfToPptxDeck(file!, { pageRange }, onProgress)}
    >
      <div className="p-4 rounded-2xl border border-line bg-surface space-y-2 text-xs">
        <label className="block space-y-1 max-w-xs">
          <span className="text-content-secondary">Page range (blank = all pages up to 40)</span>
          <input
            type="text"
            value={pageRange}
            onChange={(e) => setPageRange(e.target.value)}
            placeholder="e.g. 1-10, 12"
            className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content font-mono"
          />
        </label>
      </div>
    </PdfToolShell>
  );
}

/**
 * 6. PDF/A Archival Converter & Compliance Checker (/tools/pdf/pdfa)
 */
export function PdfATool() {
  const [file, setFile] = useState<File | null>(null);
  const [variant, setVariant] = useState<'1b' | '2b'>('2b');
  const [audit, setAudit] = useState<PdfAComplianceReport | null>(null);

  useEffect(() => {
    if (!file) {
      setAudit(null);
      return;
    }
    void validatePdfACompliance(file).then(setAudit).catch(() => setAudit(null));
  }, [file]);

  return (
    <PdfToolShell
      title="PDF/A Archival Converter & Validator"
      description="Convert PDFs for long-term archival compliance with sRGB OutputIntent, PDF/A XMP schema, flattened forms, and script removal."
      currentHref="/tools/pdf/pdfa"
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel={`Convert to PDF/A-${variant}`}
      onRun={async (onProgress) => {
        const res = await convertPdfToPdfA(file!, variant, onProgress);
        const fOut = new File([res.blob], res.fileName, { type: 'application/pdf' });
        setAudit(await validatePdfACompliance(fOut));
        return res;
      }}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-content">Target Conformance:</span>
          <button
            type="button"
            onClick={() => setVariant('1b')}
            className={`px-3 py-1.5 rounded-xl border font-semibold ${variant === '1b' ? 'bg-brand text-brand-fg border-brand' : 'bg-surface-elevated border-line'}`}
          >
            PDF/A-1b
          </button>
          <button
            type="button"
            onClick={() => setVariant('2b')}
            className={`px-3 py-1.5 rounded-xl border font-semibold ${variant === '2b' ? 'bg-brand text-brand-fg border-brand' : 'bg-surface-elevated border-line'}`}
          >
            PDF/A-2b (Recommended)
          </button>
        </div>

        {audit && (
          <div className="space-y-2 pt-2 border-t border-line">
            <div className="font-semibold text-content">
              Archival Validation Status: {audit.isPdfA ? 'PDF/A Compliant' : 'Needs Conversion'}
            </div>
            {audit.checks.map((c, idx) => (
              <div key={idx} className="flex items-start gap-2">
                {c.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <span className="font-medium text-content">{c.label}</span>
                  <span className="block text-content-secondary">{c.detail}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PdfToolShell>
  );
}

/**
 * 7. HTML / Markdown / Text to PDF (/tools/pdf/html-to-pdf)
 */
export function PdfHtmlToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('# Project Notes\n\nPaste Markdown, HTML, or plain text to render a crisp PDF locally.');
  const [mode, setMode] = useState<'markdown' | 'html' | 'txt'>('markdown');
  const [docTitle, setDocTitle] = useState('Converted Document');

  useEffect(() => {
    if (!file) return;
    void file.text().then((t) => {
      setRawText(t);
      if (file.name.toLowerCase().endsWith('.html') || file.name.toLowerCase().endsWith('.htm')) setMode('html');
      else if (file.name.toLowerCase().endsWith('.txt')) setMode('txt');
      else setMode('markdown');
    });
  }, [file]);

  const effectiveFile = file || new File([rawText || ' '], mode === 'html' ? 'document.html' : 'document.md', { type: 'text/plain' });

  return (
    <PdfToolShell
      title="HTML, Markdown & Text to PDF"
      description="Convert .html, .md, and .txt files or pasted markup cleanly into paginated A4 PDF documents offline."
      currentHref="/tools/pdf/html-to-pdf"
      accept=".html,.htm,.md,.markdown,.txt"
      selectedFiles={[effectiveFile]}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel="Render Clean PDF"
      onRun={() => htmlOrMarkdownToPdf(rawText, { mode, title: docTitle })}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-3 text-xs">
        <div className="flex flex-wrap gap-3">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'markdown' | 'html' | 'txt')}
            className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content font-semibold"
          >
            <option value="markdown">Markdown</option>
            <option value="html">HTML Markup</option>
            <option value="txt">Plain Text</option>
          </select>
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Document Title"
            className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content"
          />
        </div>
        <textarea
          rows={8}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          className="w-full p-3 rounded-xl border border-line bg-surface-elevated font-mono text-xs text-content"
        />
      </div>
    </PdfToolShell>
  );
}

/**
 * 8. AI Document Translator (/tools/pdf/translate) & Quiz Generator (/tools/pdf/quiz)
 */
export function PdfAiDocIntelligenceTool({ kind }: { kind: 'translate' | 'quiz' }) {
  const [file, setFile] = useState<File | null>(null);
  const [targetLang, setTargetLang] = useState('Spanish');
  const [questionCount, setQuestionCount] = useState(5);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [outputMd, setOutputMd] = useState('');

  const runIntelligence = async (onProgress?: (pct: number) => void): Promise<PdfProcessResult> => {
    const t0 = performance.now();
    if (!file) throw new Error('Select a PDF first.');
    onProgress?.(20);
    const ir = await extractDocumentLayoutIR(file);
    const pagesText: string[] = [];
    for (let p = 1; p <= Math.min(ir.pageCount, 8); p += 1) {
      const snippet = ir.blocks
        .filter((b: LayoutBlock) => b.pageNumber === p)
        .map((b: LayoutBlock) => b.text)
        .join(' ')
        .slice(0, 1200);
      if (snippet) pagesText.push(`[Page ${p}] ${snippet}`);
    }
    const sourceExcerpt = pagesText.join('\n\n') || 'No readable text found in document (run OCR first).';
    onProgress?.(45);

    const status = await detectAiRuntimeStatus().catch(() => null);
    const preferredMode = getSavedAiMode();
    const isReady = Boolean(
      status &&
        (status.ollamaAvailable ||
          status.lmStudioAvailable ||
          status.llamaServerAvailable ||
          status.lanMeshReachable ||
          status.byokConfigured ||
          status.androidLocalSlmReady ||
          status.connectionState === 'connected')
    );
    const canGenerate = isReady && preferredMode !== 'tier0-offline';

    let finalMarkdown = '';
    if (canGenerate) {
      const prompt =
        kind === 'translate'
          ? `Translate the following PDF excerpts accurately into ${targetLang}. Preserve "[Page N]" markers so readers keep page context. Note honestly at the top that formatting is text-only.\n\n${sourceExcerpt}`
          : `Create a ${questionCount}-question study quiz (difficulty: ${difficulty}) mixing MCQs and short-answer questions based STRICTLY on these PDF excerpts. Cite [Page N] and include an Answer Key at the bottom.\n\n${sourceExcerpt}`;

      try {
        const res = await executeUnifiedModelTurn({
          mode: preferredMode,
          systemPrompt: 'You are a precise document intelligence assistant. Never invent page numbers or facts not present in the provided excerpts.',
          messages: [{ role: 'user', content: prompt }],
          tools: [],
          maskPii: preferredMode === 'byok-cloud',
        });
        finalMarkdown = res.text?.trim() || '';
      } catch {}
    }

    // Deterministic offline study-quiz / bilingual-structured extractor when no LLM runtime is connected
    if (!finalMarkdown) {
      if (kind === 'translate') {
        finalMarkdown = [
          `# Bilingual-Ready Extraction (${targetLang}) — ${file.name}`,
          '',
          `> Offline mode extracted every page below with \`[Page N]\` markers. Connect **WebGPU Local SLM**, **Ollama**, or a **BYOK API key** in [Settings](/settings) for full neural translation into ${targetLang}.`,
          '',
          sourceExcerpt,
        ].join('\n');
      } else {
        const candidateSentences = ir.blocks
          .flatMap((b: LayoutBlock) =>
            b.text
              .split(/(?<=[.!?])\s+/)
              .map((s) => s.trim())
              .filter((s) => s.length >= 35 && s.length <= 220)
              .map((s) => ({ page: b.pageNumber, text: s }))
          )
          .slice(0, Math.max(questionCount * 2, 12));

        const qaPairs: Array<{ q: string; a: string; page: number }> = [];
        for (const item of candidateSentences) {
          if (qaPairs.length >= questionCount) break;
          const numMatch = item.text.match(/\b(\d+(?:[.,]\d+)?%?|20\d{2}|19\d{2})\b/);
          const capMatch = item.text.match(/\b([A-Z][a-zA-Z]{4,}(?:\s+[A-Z][a-zA-Z]{3,})?)\b/);
          const targetTerm = numMatch?.[1] || capMatch?.[1];
          if (!targetTerm || item.text.startsWith(targetTerm)) continue;
          const blanked = item.text.replace(targetTerm, '________');
          qaPairs.push({
            q: `Fill in the blank [Page ${item.page}]: "${blanked}"`,
            a: `**${targetTerm}** (Page ${item.page})`,
            page: item.page,
          });
        }

        if (qaPairs.length === 0) {
          ir.blocks.slice(0, questionCount).forEach((b: LayoutBlock, idx: number) => {
            qaPairs.push({
              q: `Summarize the key point on Page ${b.pageNumber} (${idx + 1}): "${b.text.slice(0, 140)}…"`,
              a: `Reference Page ${b.pageNumber}`,
              page: b.pageNumber,
            });
          });
        }

        finalMarkdown = [
          `# Study Quiz & Answer Key (${file.name})`,
          '',
          `Generated deterministically offline from **${ir.pageCount} pages**.`,
          '',
          '## Questions',
          ...qaPairs.map((pair, idx) => `${idx + 1}. ${pair.q}`),
          '',
          '## Answer Key',
          ...qaPairs.map((pair, idx) => `${idx + 1}. ${pair.a}`),
        ].join('\n');
      }
    }

    onProgress?.(95);
    setOutputMd(finalMarkdown);
    const outName = `${sanitizeFilenameStem(file.name)}-${kind === 'translate' ? targetLang.toLowerCase() : 'quiz'}.md`;
    const blob = new Blob([finalMarkdown], { type: 'text/markdown' });
    onProgress?.(100);
    return {
      blob,
      url: URL.createObjectURL(blob),
      fileName: outName,
      mimeType: 'text/markdown',
      sizeBytes: blob.size,
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      summary: kind === 'translate' ? `Prepared ${targetLang} document output` : `Generated study quiz with page citations`,
    };
  };

  return (
    <PdfToolShell
      title={kind === 'translate' ? 'PDF Translator' : 'PDF Quiz & Question Generator'}
      description={
        kind === 'translate'
          ? 'Translate PDF page text while preserving [Page N] associations cleanly.'
          : 'Generate MCQs, short-answer questions, and page-cited answer keys from any PDF.'
      }
      currentHref={kind === 'translate' ? '/tools/pdf/translate' : '/tools/pdf/quiz'}
      selectedFiles={file ? [file] : []}
      onFilesSelected={(files) => setFile(files[0] || null)}
      submitLabel={kind === 'translate' ? `Translate to ${targetLang}` : `Generate ${questionCount} Questions`}
      onRun={runIntelligence}
    >
      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
        {kind === 'translate' ? (
          <label className="block space-y-1 max-w-xs">
            <span className="text-content-secondary font-medium">Target Language</span>
            <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content font-semibold">
              {['Spanish', 'French', 'German', 'Hindi', 'Portuguese', 'Japanese', 'Chinese (Simplified)', 'Arabic'].map((lang) => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </label>
        ) : (
          <div className="flex flex-wrap gap-4">
            <label className="space-y-1">
              <span className="block text-content-secondary font-medium">Questions</span>
              <select value={questionCount} onChange={(e) => setQuestionCount(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated font-semibold">
                <option value={5}>5 Questions</option>
                <option value={10}>10 Questions</option>
                <option value={15}>15 Questions</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-content-secondary font-medium">Difficulty</span>
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as any)} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated font-semibold">
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
          </div>
        )}

        {outputMd && (
          <pre className="p-3.5 rounded-xl border border-line bg-surface-elevated text-xs font-mono max-h-72 overflow-y-auto whitespace-pre-wrap">
            {outputMd}
          </pre>
        )}
      </div>
    </PdfToolShell>
  );
}
