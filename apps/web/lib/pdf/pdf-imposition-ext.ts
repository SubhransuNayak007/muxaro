import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFString,
  PageSizes,
  StandardFonts,
  decodePDFRawStream,
  degrees,
  rgb,
} from 'pdf-lib';
import {
  BUSINESS_DOC_EXT_TITLES,
  PDF_EXTRA_SPEC_MAP,
  PDF_EXTRA_TOOL_SPECS,
  type ExtendedBusinessDocKind,
  type PdfExtToolSpec,
} from './pdf-ext-catalog.ts';
export {
  PDF_EXTRA_SPEC_MAP,
  PDF_EXTRA_TOOL_SPECS,
  type PdfExtToolSpec,
};

export type PaperSizeName = 'A4' | 'Letter' | 'A3' | 'A5' | 'Legal';

const PAPER_DIMENSIONS: Record<PaperSizeName, [number, number]> = {
  A4: PageSizes.A4,
  Letter: PageSizes.Letter,
  A3: PageSizes.A3,
  A5: PageSizes.A5,
  Legal: PageSizes.Legal,
};

export interface PdfDeepReport {
  pageCount: number;
  title: string;
  author: string;
  subject: string;
  creator: string;
  producer: string;
  pdfHeaderVersion: string;
  fileSizeBytes: number;
  isEncrypted: boolean;
  pages: {
    index: number;
    widthPt: number;
    heightPt: number;
    paperGuess: string;
    orientation: 'Portrait' | 'Landscape' | 'Square';
    rotation: number;
    mediaBox: [number, number, number, number];
    cropBox: [number, number, number, number];
  }[];
  objectCounts: {
    totalObjects: number;
    fontObjects: number;
    imageXObjects: number;
    annotationObjects: number;
    embeddedFileCount: number;
  };
}

function guessPaperName(w: number, h: number): string {
  const minD = Math.min(w, h);
  const maxD = Math.max(w, h);
  const match = (tw: number, th: number) => Math.abs(minD - tw) < 6 && Math.abs(maxD - th) < 6;
  if (match(595.28, 841.89)) return 'A4';
  if (match(612, 792)) return 'Letter';
  if (match(612, 1008)) return 'Legal';
  if (match(841.89, 1190.55)) return 'A3';
  if (match(419.53, 595.28)) return 'A5';
  return `${Math.round(w)}×${Math.round(h)} pt`;
}

export async function analyzePdfDeepMetadata(bytes: Uint8Array): Promise<PdfDeepReport> {
  const headerSlice = new TextDecoder('latin1').decode(bytes.slice(0, 24));
  const verMatch = headerSlice.match(/%PDF-(\d+\.\d+)/);
  const pdfHeaderVersion = verMatch ? verMatch[1] : 'Unknown';

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const rawBody = new TextDecoder('latin1').decode(bytes);
  const fontMatches = rawBody.match(/\/Type\s*\/Font\b/g)?.length ?? 0;
  const imgMatches = rawBody.match(/\/Subtype\s*\/Image\b/g)?.length ?? 0;
  const annotMatches = rawBody.match(/\/Type\s*\/Annot\b/g)?.length ?? 0;
  const embMatches = rawBody.match(/\/Type\s*\/Filespec\b/g)?.length ?? 0;

  const pages = doc.getPages().map((page, index) => {
    const { width, height } = page.getSize();
    const mb = page.getMediaBox();
    const cb = page.getCropBox();
    const rot = page.getRotation().angle;
    return {
      index: index + 1,
      widthPt: Math.round(width * 100) / 100,
      heightPt: Math.round(height * 100) / 100,
      paperGuess: guessPaperName(width, height),
      orientation: (width > height + 1 ? 'Landscape' : height > width + 1 ? 'Portrait' : 'Square') as 'Portrait' | 'Landscape' | 'Square',
      rotation: rot,
      mediaBox: [mb.x, mb.y, mb.width, mb.height] as [number, number, number, number],
      cropBox: [cb.x, cb.y, cb.width, cb.height] as [number, number, number, number],
    };
  });

  return {
    pageCount: doc.getPageCount(),
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    pdfHeaderVersion,
    fileSizeBytes: bytes.byteLength,
    isEncrypted: doc.isEncrypted,
    pages,
    objectCounts: {
      totalObjects: rawBody.match(/\b\d+\s+\d+\s+obj\b/g)?.length ?? 0,
      fontObjects: fontMatches,
      imageXObjects: imgMatches,
      annotationObjects: annotMatches,
      embeddedFileCount: embMatches,
    },
  };
}

export async function applyBatesNumberingPdf(
  bytes: Uint8Array,
  options: { prefix?: string; startNumber?: number; digits?: number; corner?: 'bottom-right' | 'bottom-left' | 'top-right' }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const prefix = options.prefix ?? 'DOC-';
  const start = options.startNumber ?? 1;
  const digits = Math.max(3, Math.min(10, options.digits ?? 6));
  const corner = options.corner ?? 'bottom-right';

  doc.getPages().forEach((page, i) => {
    const label = `${prefix}${String(start + i).padStart(digits, '0')}`;
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(label, 10);
    const x = corner === 'bottom-left' ? 28 : Math.max(24, width - tw - 28);
    const y = corner === 'top-right' ? height - 28 : 22;
    page.drawText(label, { x, y, size: 10, font, color: rgb(0.15, 0.2, 0.32) });
  });

  return doc.save();
}

export async function stampDateOnPdfPages(
  bytes: Uint8Array,
  dateString: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.getPages().forEach((page) => {
    const { width } = page.getSize();
    const tw = font.widthOfTextAtSize(dateString, 10);
    page.drawText(dateString, {
      x: Math.max(24, width - tw - 28),
      y: 22,
      size: 10,
      font,
      color: rgb(0.25, 0.25, 0.3),
    });
  });
  return doc.save();
}

export async function imposeNUpPdf(
  bytes: Uint8Array,
  pagesPerSheet: 2 | 4 | 6 | 9 | 16 = 4
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  if (total === 0) return out.save();

  const cols = pagesPerSheet === 2 ? 2 : pagesPerSheet === 4 ? 2 : pagesPerSheet === 6 ? 3 : pagesPerSheet === 9 ? 3 : 4;
  const rows = Math.ceil(pagesPerSheet / cols);
  const sheetW = pagesPerSheet === 2 || pagesPerSheet === 6 ? PageSizes.A4[1] : PageSizes.A4[0];
  const sheetH = pagesPerSheet === 2 || pagesPerSheet === 6 ? PageSizes.A4[0] : PageSizes.A4[1];
  const margin = 20;
  const cellW = (sheetW - margin * 2) / cols;
  const cellH = (sheetH - margin * 2) / rows;

  const embedded = await out.embedPages(src.getPages());

  for (let start = 0; start < embedded.length; start += pagesPerSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < pagesPerSheet && start + slot < embedded.length; slot += 1) {
      const emb = embedded[start + slot];
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const scale = Math.min((cellW - 8) / emb.width, (cellH - 8) / emb.height);
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;
      const x = margin + col * cellW + (cellW - drawW) / 2;
      const y = sheetH - margin - (row + 1) * cellH + (cellH - drawH) / 2;
      sheet.drawPage(emb, { x, y, width: drawW, height: drawH });
    }
  }
  return out.save();
}

export async function imposeBookletPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const rawCount = src.getPageCount();
  if (rawCount === 0) return out.save();
  const paddedTotal = Math.ceil(rawCount / 4) * 4;
  const embedded = await out.embedPages(src.getPages());

  const [sheetH, sheetW] = PageSizes.A4; // Landscape A4 spread
  const halfW = sheetW / 2;

  for (let i = 0; i < paddedTotal / 2; i += 1) {
    const leftIdx = i % 2 === 0 ? paddedTotal - 1 - i : i;
    const rightIdx = i % 2 === 0 ? i : paddedTotal - 1 - i;
    const sheet = out.addPage([sheetW, sheetH]);

    const drawHalf = (idx: number, xOffset: number) => {
      if (idx < 0 || idx >= embedded.length) return;
      const emb = embedded[idx];
      const scale = Math.min((halfW - 24) / emb.width, (sheetH - 24) / emb.height);
      const dw = emb.width * scale;
      const dh = emb.height * scale;
      sheet.drawPage(emb, {
        x: xOffset + (halfW - dw) / 2,
        y: (sheetH - dh) / 2,
        width: dw,
        height: dh,
      });
    };
    drawHalf(leftIdx, 0);
    drawHalf(rightIdx, halfW);
  }
  return out.save();
}

export async function interleaveFrontBackPdfs(
  frontBytes: Uint8Array,
  backBytes: Uint8Array,
  reverseBackOrder = false
): Promise<Uint8Array> {
  const front = await PDFDocument.load(frontBytes);
  const back = await PDFDocument.load(backBytes);
  const out = await PDFDocument.create();
  const fCount = front.getPageCount();
  const bCount = back.getPageCount();
  const max = Math.max(fCount, bCount);

  for (let i = 0; i < max; i += 1) {
    if (i < fCount) {
      const [fp] = await out.copyPages(front, [i]);
      out.addPage(fp);
    }
    const bIdx = reverseBackOrder ? bCount - 1 - i : i;
    if (bIdx >= 0 && bIdx < bCount) {
      const [bp] = await out.copyPages(back, [bIdx]);
      out.addPage(bp);
    }
  }
  return out.save();
}

export async function extractOddOrEvenPdfPages(
  bytes: Uint8Array,
  mode: 'odd' | 'even'
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const indices: number[] = [];
  for (let i = 0; i < src.getPageCount(); i += 1) {
    const pageNum = i + 1;
    if ((mode === 'odd' && pageNum % 2 === 1) || (mode === 'even' && pageNum % 2 === 0)) {
      indices.push(i);
    }
  }
  if (indices.length > 0) {
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
  }
  return out.save();
}

export async function duplicatePdfPagesByIndices(
  bytes: Uint8Array,
  pageNumbersOneBased: number[],
  copies = 2
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const targetSet = new Set(pageNumbersOneBased);
  const total = src.getPageCount();
  for (let i = 0; i < total; i += 1) {
    const repeat = targetSet.size === 0 || targetSet.has(i + 1) ? Math.max(1, Math.min(10, copies)) : 1;
    for (let c = 0; c < repeat; c += 1) {
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
    }
  }
  return out.save();
}

export async function resizePdfPagesToStandard(
  bytes: Uint8Array,
  targetSize: PaperSizeName = 'A4'
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const [tw, th] = PAPER_DIMENSIONS[targetSize];
  const embedded = await out.embedPages(src.getPages());

  embedded.forEach((emb) => {
    const landscape = emb.width > emb.height;
    const pw = landscape ? Math.max(tw, th) : Math.min(tw, th);
    const ph = landscape ? Math.min(tw, th) : Math.max(tw, th);
    const scale = Math.min(pw / emb.width, ph / emb.height);
    const dw = emb.width * scale;
    const dh = emb.height * scale;
    const page = out.addPage([pw, ph]);
    page.drawPage(emb, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
  });
  return out.save();
}

export async function addBindingMarginsToPdf(
  bytes: Uint8Array,
  marginPt = 36
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const embedded = await out.embedPages(src.getPages());
  const pad = Math.max(0, marginPt);

  embedded.forEach((emb) => {
    const page = out.addPage([emb.width + pad * 2, emb.height + pad * 2]);
    page.drawPage(emb, { x: pad, y: pad, width: emb.width, height: emb.height });
  });
  return out.save();
}

export function convertPdfTextToSemanticHtml(pagesText: string[], title = 'Extracted Document'): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sections = pagesText.map((txt, idx) => {
    const blocks = txt
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((block) =>
        block.length < 70 && !block.endsWith('.')
          ? `    <h2>${esc(block)}</h2>`
          : `    <p>${esc(block).replace(/\n/g, '<br/>')}</p>`
      )
      .join('\n');
    return `  <section data-page="${idx + 1}">\n${blocks}\n  </section>`;
  });
  return `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8" />\n  <title>${esc(title)}</title>\n</head>\n<body>\n${sections.join('\n')}\n</body>\n</html>`;
}

export function parsePageNumbersList(spec: string, maxPages?: number): number[] {
  const out = new Set<number>();
  for (const part of spec.split(',').map((s) => s.trim()).filter(Boolean)) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.max(start, Number(rangeMatch[2]));
      const cap = maxPages ? Math.min(maxPages, end) : end;
      for (let i = start; i <= cap; i += 1) out.add(i);
    } else if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && (!maxPages || n <= maxPages)) out.add(n);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

export function countPdfWordsPerPage(pagesText: string[]): {
  totalWords: number;
  totalCharsWithSpaces: number;
  totalCharsNoSpaces: number;
  readingMinutes: number;
  pages: { page: number; words: number; charsNoSpaces: number }[];
} {
  let totalWords = 0;
  let totalCharsWithSpaces = 0;
  let totalCharsNoSpaces = 0;
  const pages = pagesText.map((txt, idx) => {
    const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
    const charsNoSpaces = txt.replace(/\s+/g, '').length;
    totalWords += words;
    totalCharsWithSpaces += txt.length;
    totalCharsNoSpaces += charsNoSpaces;
    return { page: idx + 1, words, charsNoSpaces };
  });
  return {
    totalWords,
    totalCharsWithSpaces,
    totalCharsNoSpaces,
    readingMinutes: Math.max(1, Math.ceil(totalWords / 200)),
    pages,
  };
}

export interface PdfEmbeddedAttachment {
  name: string;
  sizeBytes: number;
  data: Uint8Array;
}

export async function extractPdfEmbeddedAttachments(bytes: Uint8Array): Promise<PdfEmbeddedAttachment[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const results: PdfEmbeddedAttachment[] = [];
  const seenNames = new Set<string>();

  const decodePdfNameOrStr = (obj: unknown): string => {
    if (obj instanceof PDFString || obj instanceof PDFHexString) return obj.decodeText();
    return '';
  };

  const pushFilespec = (filespec: PDFDict, fallbackName: string) => {
    const uf = decodePdfNameOrStr(filespec.lookup(PDFName.of('UF')));
    const f = decodePdfNameOrStr(filespec.lookup(PDFName.of('F')));
    const name = uf || f || fallbackName;
    const ef = filespec.lookup(PDFName.of('EF'));
    if (!(ef instanceof PDFDict)) return;
    const streamObj = ef.lookup(PDFName.of('UF')) ?? ef.lookup(PDFName.of('F'));
    if (!(streamObj instanceof PDFRawStream)) return;
    const decoded = decodePDFRawStream(streamObj).decode();
    let finalName = name;
    if (seenNames.has(finalName)) {
      finalName = `${results.length + 1}-${finalName}`;
    }
    seenNames.add(finalName);
    results.push({ name: finalName, sizeBytes: decoded.byteLength, data: decoded });
  };

  const walkNameTree = (node: unknown) => {
    if (!(node instanceof PDFDict)) return;
    const names = node.lookup(PDFName.of('Names'));
    if (names instanceof PDFArray) {
      for (let i = 0; i + 1 < names.size(); i += 2) {
        const keyStr = decodePdfNameOrStr(names.lookup(i)) || `attachment-${results.length + 1}`;
        const specObj = names.lookup(i + 1);
        if (specObj instanceof PDFDict) pushFilespec(specObj, keyStr);
      }
    }
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) {
      for (let i = 0; i < kids.size(); i += 1) {
        walkNameTree(kids.lookup(i));
      }
    }
  };

  const catalogNames = doc.catalog.lookup(PDFName.of('Names'));
  if (catalogNames instanceof PDFDict) {
    const emb = catalogNames.lookup(PDFName.of('EmbeddedFiles'));
    if (emb) walkNameTree(emb);
  }

  // Also scan indirect objects in context for annotation /Filespec entries
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      const typ = obj.get(PDFName.of('Type'));
      if (typ === PDFName.of('Filespec') && obj.lookup(PDFName.of('EF'))) {
        pushFilespec(obj, `attachment-${results.length + 1}`);
      }
    }
  }

  return results;
}

export function dummyDegreesReference(): number {
  return degrees(0).angle;
}

export async function convertCbzArchiveToPdf(zipBytes: Uint8Array): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(zipBytes);
  const imageNames = Object.keys(zip.files)
    .filter((name) => {
      const entry = zip.files[name];
      if (!entry || entry.dir) return false;
      if (name.includes('..') || name.startsWith('/') || name.startsWith('\\')) return false;
      return /\.(png|jpe?g|webp)$/i.test(name);
    })
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  if (imageNames.length === 0) {
    throw new Error('No PNG, JPG, or WebP comic pages found inside archive.');
  }

  const pdf = await PDFDocument.create();
  for (const name of imageNames.slice(0, 300)) {
    const raw = await zip.files[name].async('uint8array');
    const isPng = /\.png$/i.test(name);
    try {
      const embedded = isPng ? await pdf.embedPng(raw) : await pdf.embedJpg(raw);
      const page = pdf.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    } catch {
      /* skip unreadable image entry */
    }
  }
  if (pdf.getPageCount() === 0) {
    throw new Error('Archive images could not be embedded as PNG/JPG into PDF.');
  }
  return pdf.save();
}

export async function buildEpub3FromPages(pagesText: string[], title: string): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const safeTitle = esc(title.replace(/\.pdf$/i, '') || 'Muxaro Document');
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  );

  const safePages = pagesText.length > 0 ? pagesText : ['Empty document'];
  const manifestItems: string[] = [];
  const spineRefs: string[] = [];
  const navLinks: string[] = [];

  safePages.forEach((txt, idx) => {
    const n = idx + 1;
    const fileName = `page-${n}.xhtml`;
    const paragraphs = txt
      .split(/\n{2,}|(?<=[.!?])\s{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${esc(p)}</p>`)
      .join('\n');
    zip.file(
      `OEBPS/${fileName}`,
      `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page ${n}</title></head><body><h2>Page ${n}</h2>${paragraphs || '<p>(Blank page)</p>'}</body></html>`
    );
    manifestItems.push(`<item id="p${n}" href="${fileName}" media-type="application/xhtml+xml"/>`);
    spineRefs.push(`<itemref idref="p${n}"/>`);
    navLinks.push(`<li><a href="${fileName}">Page ${n}</a></li>`);
  });

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><h1>${safeTitle}</h1><ol>${navLinks.join('')}</ol></nav></body></html>`
  );

  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:muxaro-${Date.now()}</dc:identifier><dc:title>${safeTitle}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">${nowIso}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifestItems.join('')}</manifest><spine>${spineRefs.join('')}</spine></package>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

export function transformPdfPixelMode(
  rgba: Uint8ClampedArray,
  mode: 'dark-mode' | 'grayscale' | 'scan-enhance'
): Uint8ClampedArray {
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    if (mode === 'grayscale') {
      const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      rgba[i] = lum;
      rgba[i + 1] = lum;
      rgba[i + 2] = lum;
    } else if (mode === 'dark-mode') {
      rgba[i] = Math.min(242, Math.max(18, 255 - r));
      rgba[i + 1] = Math.min(242, Math.max(20, 255 - g));
      rgba[i + 2] = Math.min(245, Math.max(24, 255 - b));
    } else {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 188) {
        rgba[i] = 255;
        rgba[i + 1] = 255;
        rgba[i + 2] = 255;
      } else {
        const boost = (v: number) => Math.max(0, Math.min(255, Math.round((v - 115) * 1.42 + 100)));
        rgba[i] = boost(r);
        rgba[i + 1] = boost(g);
        rgba[i + 2] = boost(b);
      }
    }
  }
  return rgba;
}

export async function setPdfOutlinesBookmarks(
  pdfBytes: Uint8Array,
  entries: Array<{ title: string; pageNumber: number }>
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  if (pages.length === 0) throw new Error('PDF contains no pages.');

  const valid = entries
    .map((e) => ({
      title: (e.title || 'Chapter').trim() || 'Chapter',
      pageIdx: Math.max(0, Math.min(pages.length - 1, Math.round(e.pageNumber || 1) - 1)),
    }))
    .slice(0, 200);

  if (valid.length === 0) {
    throw new Error('Add at least one bookmark entry.');
  }

  const outlineRootDict = doc.context.obj({
    Type: PDFName.of('Outlines'),
    Count: PDFNumber.of(valid.length),
  });
  const outlineRootRef = doc.context.register(outlineRootDict);

  const itemRefs = valid.map(() => doc.context.nextRef());
  for (let i = 0; i < valid.length; i += 1) {
    const dest = doc.context.obj([pages[valid[i].pageIdx].ref, PDFName.of('Fit')]);
    const itemDict = doc.context.obj({
      Title: PDFHexString.fromText(valid[i].title),
      Parent: outlineRootRef,
      Dest: dest,
    });
    if (i > 0) itemDict.set(PDFName.of('Prev'), itemRefs[i - 1]);
    if (i < valid.length - 1) itemDict.set(PDFName.of('Next'), itemRefs[i + 1]);
    doc.context.assign(itemRefs[i], itemDict);
  }

  outlineRootDict.set(PDFName.of('First'), itemRefs[0]);
  outlineRootDict.set(PDFName.of('Last'), itemRefs[itemRefs.length - 1]);
  doc.catalog.set(PDFName.of('Outlines'), outlineRootRef);

  return doc.save({ useObjectStreams: true });
}
