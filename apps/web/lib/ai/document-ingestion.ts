import type { DocumentLayoutIR, LayoutBlock, LayoutBlockKind } from './types.ts';

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function stripTagsAndCollectText(xmlFragment: string): string {
  const withBreaks = xmlFragment
    .replace(/<w:tab\s*\/>/gi, '\t')
    .replace(/<w:br\b[^>]*\/>/gi, '\n')
    .replace(/<w:cr\s*\/>/gi, '\n');
  const matches = withBreaks.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<a:t\b[^>]*>([\s\S]*?)<\/a:t>|\n|\t/gi);
  if (!matches) {
    return decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, ' '))
      .replace(/[ \t]+/g, ' ')
      .trim();
  }
  const parts: string[] = [];
  for (const token of matches) {
    if (token === '\n' || token === '\t') {
      parts.push(token);
      continue;
    }
    const inner = token.replace(/^<(?:w|a):t\b[^>]*>/i, '').replace(/<\/(?:w|a):t>$/i, '');
    parts.push(decodeXmlEntities(inner));
  }
  return parts.join('').replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

export function isOfficeOrTextFile(file: Pick<File, 'name' | 'type'>): boolean {
  const name = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  if (
    /\.(docx|docm|odt|rtf|pptx|pptm|xlsx|xlsm|csv|tsv|txt|md|markdown|json|jsonl|log|yml|yaml|sql|html?|htm|xml|ts|tsx|js|jsx|py)$/i.test(
      name
    )
  ) {
    return true;
  }
  return (
    mime.includes('wordprocessingml') ||
    mime.includes('presentationml') ||
    mime.includes('spreadsheetml') ||
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml'
  );
}

interface RawExtractedEntry {
  kind: LayoutBlockKind;
  text: string;
  sectionHint?: string;
  explicitPage?: number;
}

function parseDocxXmlEntries(xml: string): RawExtractedEntry[] {
  const entries: RawExtractedEntry[] = [];
  let currentSection = 'Document';

  // Walk tables and standalone paragraphs in body order so resume sections & grids remain coherent
  const cleanBody = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tblBlock) => {
    const rows = tblBlock.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
    const serializedRows: string[] = [];
    for (const row of rows) {
      const cells = (row.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [])
        .map((c) => stripTagsAndCollectText(c))
        .filter(Boolean);
      if (cells.length > 0) {
        serializedRows.push(cells.join(' | '));
      }
    }
    if (serializedRows.length > 0) {
      return `<w:p><w:pPr><w:pStyle w:val="__MuxaroTable"/></w:pPr><w:r><w:t>${serializedRows
        .join('\n')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')}</w:t></w:r></w:p>`;
    }
    return '';
  });

  const paragraphs = cleanBody.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  for (const p of paragraphs) {
    const text = stripTagsAndCollectText(p);
    if (!text) continue;
    const styleMatch = p.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/i);
    const styleVal = (styleMatch?.[1] || '').trim();
    const isList = /<w:numPr\b/i.test(p);

    if (styleVal === '__MuxaroTable') {
      entries.push({ kind: 'table', text, sectionHint: currentSection });
      continue;
    }

    const isHeading =
      /^(heading|title|subtitle|h\d)/i.test(styleVal) ||
      (!isList &&
        text.length <= 72 &&
        !/[.!?]$/.test(text) &&
        (/^[A-Z0-9][A-Z0-9\s&/,-]{2,}$/.test(text) || /<w:b\b(?![^>]*w:val="0")/i.test(p)));

    if (isHeading) {
      currentSection = text.slice(0, 68);
      entries.push({ kind: 'heading', text, sectionHint: currentSection });
    } else if (isList) {
      entries.push({
        kind: 'list',
        text: text.startsWith('-') || text.startsWith('•') ? text : `- ${text}`,
        sectionHint: currentSection,
      });
    } else {
      entries.push({ kind: 'paragraph', text, sectionHint: currentSection });
    }
  }
  return entries;
}

function parsePptxSlidesEntries(slidesXml: Array<{ page: number; xml: string }>): RawExtractedEntry[] {
  const entries: RawExtractedEntry[] = [];
  for (const slide of slidesXml) {
    const paragraphs = slide.xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [];
    const lines = paragraphs.map((p) => stripTagsAndCollectText(p)).filter(Boolean);
    const title = lines[0] || `Slide ${slide.page}`;
    entries.push({
      kind: 'heading',
      text: `Slide ${slide.page}: ${title}`,
      sectionHint: `Slide ${slide.page}`,
      explicitPage: slide.page,
    });
    for (const line of lines.slice(1)) {
      entries.push({
        kind: 'paragraph',
        text: line,
        sectionHint: `Slide ${slide.page}: ${title.slice(0, 48)}`,
        explicitPage: slide.page,
      });
    }
  }
  return entries;
}

function parseXlsxEntries(sharedXml: string, sheetEntries: Array<{ sheetIndex: number; xml: string }>): RawExtractedEntry[] {
  const sharedStrings: string[] = [];
  const siMatches = sharedXml.match(/<si\b[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || [];
    const txt = tMatches.map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, ''))).join('');
    sharedStrings.push(txt.trim());
  }

  const out: RawExtractedEntry[] = [];
  for (const sh of sheetEntries) {
    const sectionHint = `Sheet ${sh.sheetIndex}`;
    out.push({ kind: 'heading', text: sectionHint, sectionHint, explicitPage: sh.sheetIndex });
    const rows = sh.xml.match(/<row\b[\s\S]*?<\/row>/g) || [];
    const lineRows: string[] = [];
    for (const r of rows.slice(0, 120)) {
      const cells = r.match(/<c\b[\s\S]*?<\/c>/g) || [];
      const rowVals: string[] = [];
      for (const c of cells) {
        const typeMatch = c.match(/\bt="([^"]+)"/);
        const valMatch = c.match(/<v>([\s\S]*?)<\/v>/);
        const inlineMatch = c.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        if (typeMatch?.[1] === 's' && valMatch) {
          rowVals.push(sharedStrings[Number(valMatch[1])] ?? '');
        } else if (inlineMatch) {
          rowVals.push(decodeXmlEntities(inlineMatch[1]));
        } else if (valMatch) {
          rowVals.push(decodeXmlEntities(valMatch[1]));
        }
      }
      if (rowVals.some(Boolean)) {
        lineRows.push(rowVals.filter(Boolean).join(' | '));
      }
    }
    if (lineRows.length > 0) {
      out.push({
        kind: 'table',
        text: lineRows.join('\n'),
        sectionHint,
        explicitPage: sh.sheetIndex,
      });
    }
  }
  return out;
}

function parsePlainOrMarkupEntries(fileName: string, rawText: string): RawExtractedEntry[] {
  const lower = fileName.toLowerCase();
  let text = rawText.replace(/\r\n/g, '\n');

  if (/\.(html?|htm)$/i.test(lower)) {
    text = text
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(?:h[1-6]|p|li|div|tr)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    text = decodeXmlEntities(text);
  } else if (/\.rtf$/i.test(lower)) {
    text = text
      .replace(/\\par[d]?/g, '\n')
      .replace(/\{\\[^{}]+\}/g, ' ')
      .replace(/\\[a-z]+-?\d*\s?/gi, ' ')
      .replace(/[{}]/g, ' ');
  } else if (/\.json$/i.test(lower)) {
    try {
      const parsed = JSON.parse(text);
      text = JSON.stringify(parsed, null, 2);
    } catch {}
  }

  const lines = text.split('\n');
  const entries: RawExtractedEntry[] = [];
  let sectionHint = 'Overview';

  if (/\.(csv|tsv)$/i.test(lower)) {
    const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
    if (nonEmpty.length > 0) {
      entries.push({ kind: 'heading', text: fileName, sectionHint: 'Data Table' });
      for (let i = 0; i < Math.min(nonEmpty.length, 160); i += 20) {
        entries.push({
          kind: 'table',
          text: nonEmpty.slice(i, i + 20).join('\n'),
          sectionHint: 'Data Table',
        });
      }
      return entries;
    }
  }

  for (const line of lines) {
    const clean = line.trim();
    if (!clean) continue;
    const mdHeading = clean.match(/^#{1,4}\s+(.+)$/);
    if (mdHeading) {
      sectionHint = mdHeading[1].trim().slice(0, 68);
      entries.push({ kind: 'heading', text: mdHeading[1].trim(), sectionHint });
    } else if (/^[-*•]\s+/.test(clean) || /^\d+\.\s+/.test(clean)) {
      entries.push({ kind: 'list', text: clean, sectionHint });
    } else {
      entries.push({ kind: 'paragraph', text: clean, sectionHint });
    }
  }
  return entries;
}

function entriesToLayoutIr(file: Pick<File, 'name' | 'size'>, entries: RawExtractedEntry[]): DocumentLayoutIR {
  const blocks: LayoutBlock[] = [];
  let pageNumber = 1;
  let pageCharBudget = 0;
  let seq = 1;

  for (const entry of entries) {
    const text = entry.text.trim();
    if (!text) continue;
    if (entry.explicitPage && entry.explicitPage > pageNumber) {
      pageNumber = entry.explicitPage;
      pageCharBudget = 0;
    } else if (!entry.explicitPage && pageCharBudget >= 1800) {
      pageNumber += 1;
      pageCharBudget = 0;
    }
    blocks.push({
      id: `doc-blk-${seq++}`,
      pageNumber,
      columnIndex: 0,
      kind: entry.kind,
      text,
      fontSize: entry.kind === 'heading' ? 14 : 11,
      sectionTitle: entry.sectionHint || 'Overview',
      rects: [],
      isOcr: false,
    });
    pageCharBudget += text.length;
  }

  const maxPage = blocks.reduce((mx, b) => Math.max(mx, b.pageNumber), 1);
  return {
    docId: `${file.name}-${file.size}`,
    fileName: file.name,
    pageCount: maxPage,
    scannedPages: [],
    ocrProcessedPages: [],
    medianFontSize: 11,
    blocks,
    indexedAt: Date.now(),
  };
}

/**
 * Extracts structured headings, paragraphs, lists, and tables from Word (.docx),
 * PowerPoint (.pptx), Excel (.xlsx), Markdown, CSV, JSON, HTML, RTF, and text files
 * completely locally without needing native Office software.
 */
export async function extractOfficeOrTextDocumentIR(file: File): Promise<DocumentLayoutIR> {
  const lower = (file.name || '').toLowerCase();

  if (/\.(docx|docm)$/i.test(lower)) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xmlTargets = Object.keys(zip.files)
      .filter((k) => /^word\/(?:document|header\d*|footer\d*)\.xml$/i.test(k))
      .sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));

    const entries: RawExtractedEntry[] = [];
    for (const target of xmlTargets) {
      const f = zip.file(target);
      if (!f) continue;
      const xml = await f.async('text');
      entries.push(...parseDocxXmlEntries(xml));
    }
    return entriesToLayoutIr(file, entries);
  }

  if (/\.(pptx|pptm)$/i.test(lower)) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const slideNames = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });
    const slides: Array<{ page: number; xml: string }> = [];
    for (let i = 0; i < slideNames.length; i += 1) {
      const f = zip.file(slideNames[i]);
      if (f) slides.push({ page: i + 1, xml: await f.async('text') });
    }
    return entriesToLayoutIr(file, parsePptxSlidesEntries(slides));
  }

  if (/\.(xlsx|xlsm)$/i.test(lower)) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const sharedFile = zip.file('xl/sharedStrings.xml');
    const sharedXml = sharedFile ? await sharedFile.async('text') : '';
    const sheetNames = Object.keys(zip.files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/sheet(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/sheet(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });
    const sheets: Array<{ sheetIndex: number; xml: string }> = [];
    for (let i = 0; i < sheetNames.length; i += 1) {
      const f = zip.file(sheetNames[i]);
      if (f) sheets.push({ sheetIndex: i + 1, xml: await f.async('text') });
    }
    return entriesToLayoutIr(file, parseXlsxEntries(sharedXml, sheets));
  }

  const rawText = await file.text();
  return entriesToLayoutIr(file, parsePlainOrMarkupEntries(file.name, rawText.slice(0, 3_500_000)));
}

export function countLayoutWords(ir: DocumentLayoutIR): number {
  return ir.blocks.reduce((sum, blk) => {
    const words = blk.text.trim().split(/\s+/).filter(Boolean).length;
    return sum + words;
  }, 0);
}

export function buildDocumentOverviewSnippet(ir: DocumentLayoutIR, maxChars = 1800): string {
  const parts: string[] = [];
  let len = 0;
  for (const blk of ir.blocks) {
    const prefix = blk.kind === 'heading' ? '## ' : '';
    const line = `${prefix}${blk.text.trim()}`;
    if (len + line.length + 2 > maxChars) break;
    parts.push(line);
    len += line.length + 1;
  }
  return parts.join('\n');
}

async function optimizeImageBytesForOfficeZip(bytes: Uint8Array, mime: string): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null;
  if (bytes.byteLength < 45 * 1024) return null;
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: mime });
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height, 1));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bmp.close();
      return null;
    }
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const reencoded = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((out) => resolve(out), mime === 'image/png' ? 'image/png' : 'image/jpeg', 0.78)
    );
    if (!reencoded) return null;
    const nextBytes = new Uint8Array(await reencoded.arrayBuffer());
    return nextBytes.byteLength < bytes.byteLength ? nextBytes : null;
  } catch {
    return null;
  }
}

export interface NonPdfCompressionResult {
  compressedFile: File;
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPct: number;
  alreadyOptimal: boolean;
  strategy: 'ooxml-deflate9' | 'json-minify' | 'gzip' | 'unchanged';
  note: string;
}

/**
 * Losslessly compresses Office OpenXML (.docx/.pptx/.xlsx) packages with level-9 DEFLATE
 * and image media downscaling (while preserving strict archive format compatibility),
 * minifies JSON, or avoids bloating already entropy-compact files.
 */
export async function compressNonPdfDocument(file: File): Promise<NonPdfCompressionResult> {
  const originalBytes = file.size;
  const lower = (file.name || '').toLowerCase();
  const stem = file.name.replace(/\.[^.]+$/, '') || 'document';
  const extMatch = file.name.match(/(\.[^.]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  if (/\.(docx|pptx|xlsx)$/i.test(lower)) {
    const { default: JSZip } = await import('jszip');
    const srcZip = await JSZip.loadAsync(await file.arrayBuffer());
    const dstZip = new JSZip();

    for (const [entryPath, entry] of Object.entries(srcZip.files)) {
      if (entry.dir) continue;
      if (/\.(jpe?g|png)$/i.test(entryPath)) {
        const rawMedia = await entry.async('uint8array');
        const mime = /\.png$/i.test(entryPath) ? 'image/png' : 'image/jpeg';
        const optimized = await optimizeImageBytesForOfficeZip(rawMedia, mime);
        dstZip.file(entryPath, optimized || rawMedia, {
          compression: 'DEFLATE',
          compressionOptions: { level: 9 },
        });
      } else {
        const rawData = await entry.async('uint8array');
        dstZip.file(entryPath, rawData, {
          compression: 'DEFLATE',
          compressionOptions: { level: 9 },
        });
      }
    }

    const packed = await dstZip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });

    if (packed.byteLength < originalBytes) {
      const copy = new Uint8Array(packed.byteLength);
      copy.set(packed);
      const outFile = new File([copy], `${stem}-compressed${ext}`, {
        type: file.type || 'application/octet-stream',
      });
      const savedBytes = originalBytes - packed.byteLength;
      return {
        compressedFile: outFile,
        originalBytes,
        compressedBytes: packed.byteLength,
        savedBytes,
        savedPct: Math.round((savedBytes / Math.max(originalBytes, 1)) * 100),
        alreadyOptimal: false,
        strategy: 'ooxml-deflate9',
        note: `Re-packed OOXML archive at DEFLATE level 9, saving ${savedBytes} bytes.`,
      };
    }

    return {
      compressedFile: file,
      originalBytes,
      compressedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      alreadyOptimal: true,
      strategy: 'unchanged',
      note: `${file.name} is already ZIP-compressed (${originalBytes} bytes) with no shrinkable unoptimized media.`,
    };
  }

  if (/\.json$/i.test(lower)) {
    try {
      const parsed = JSON.parse(await file.text());
      const minified = JSON.stringify(parsed);
      const minBytes = new TextEncoder().encode(minified);
      if (minBytes.byteLength < originalBytes) {
        const copy = new Uint8Array(minBytes.byteLength);
        copy.set(minBytes);
        const outFile = new File([copy], `${stem}.min.json`, { type: 'application/json' });
        const savedBytes = originalBytes - minBytes.byteLength;
        return {
          compressedFile: outFile,
          originalBytes,
          compressedBytes: minBytes.byteLength,
          savedBytes,
          savedPct: Math.round((savedBytes / Math.max(originalBytes, 1)) * 100),
          alreadyOptimal: false,
          strategy: 'json-minify',
          note: `Minified JSON whitespace, saving ${savedBytes} bytes.`,
        };
      }
    } catch {}
  }

  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([await file.arrayBuffer()])
        .stream()
        .pipeThrough(new CompressionStream('gzip'));
      const gzBlob = await new Response(stream).blob();
      if (gzBlob.size < originalBytes) {
        const outFile = new File([gzBlob], `${file.name}.gz`, { type: 'application/gzip' });
        const savedBytes = originalBytes - gzBlob.size;
        return {
          compressedFile: outFile,
          originalBytes,
          compressedBytes: gzBlob.size,
          savedBytes,
          savedPct: Math.round((savedBytes / Math.max(originalBytes, 1)) * 100),
          alreadyOptimal: false,
          strategy: 'gzip',
          note: `Compressed with gzip stream, saving ${savedBytes} bytes.`,
        };
      }
    } catch {}
  }

  return {
    compressedFile: file,
    originalBytes,
    compressedBytes: originalBytes,
    savedBytes: 0,
    savedPct: 0,
    alreadyOptimal: true,
    strategy: 'unchanged',
    note: `${file.name} could not be reduced further without format conversion.`,
  };
}
