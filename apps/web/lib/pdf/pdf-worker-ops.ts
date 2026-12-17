/**
 * Worker-safe PDF Processing Operations
 * Runs heavy pdf-lib parsing, merging, splitting, image recompression (OffscreenCanvas),
 * rotation, flattening, and deep sanitization off the main UI thread.
 */

import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  decodePDFRawStream,
  degrees,
} from 'pdf-lib';
import JSZip from 'jszip';
import { classifyPdfError, PdfToolError, sanitizeFilenameStem } from './errors.ts';
import { parsePageRange, parseSplitGroups } from './page-range.ts';
import type { PdfCompressMode } from './types.ts';

export type PdfOpProgress = (pct: number, status?: string) => void;

export interface PdfBinaryOpResult {
  bytes: ArrayBuffer;
  fileName: string;
  mimeType: string;
  pageCount: number;
  summary: string;
  warnings?: string[];
  elapsedMs: number;
}

export function stripInfoAndCatalogExtras(doc: PDFDocument): string[] {
  const wiped: string[] = [];
  if (doc.getTitle()) wiped.push(`Info/Title: ${doc.getTitle()}`);
  if (doc.getAuthor()) wiped.push(`Info/Author: ${doc.getAuthor()}`);
  if (doc.getSubject()) wiped.push(`Info/Subject: ${doc.getSubject()}`);
  if (doc.getKeywords()) wiped.push(`Info/Keywords: ${doc.getKeywords()}`);
  if (doc.getCreator()) wiped.push(`Info/Creator: ${doc.getCreator()}`);
  if (doc.getProducer()) wiped.push(`Info/Producer: ${doc.getProducer()}`);

  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');

  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const infoDict = doc.context.lookup(infoRef);
    if (infoDict instanceof PDFDict) {
      for (const [k] of infoDict.entries()) {
        const keyName = k.decodeText();
        if (!['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'].includes(keyName)) {
          wiped.push(`Info/${keyName}`);
        }
        infoDict.delete(k);
      }
    }
    if (infoRef instanceof PDFRef) {
      doc.context.delete(infoRef);
    }
    delete (doc.context.trailerInfo as Record<string, unknown>).Info;
  }

  for (const key of ['Metadata', 'ViewerPreferences', 'PieceInfo']) {
    const val = doc.catalog.get(PDFName.of(key));
    if (val) {
      wiped.push(`Catalog/${key}`);
      if (val instanceof PDFRef) doc.context.delete(val);
      doc.catalog.delete(PDFName.of(key));
    }
  }

  for (const page of doc.getPages()) {
    for (const pKey of ['Thumb', 'PieceInfo', 'Metadata']) {
      const pVal = page.node.get(PDFName.of(pKey));
      if (pVal) {
        wiped.push(`Page/${pKey}`);
        if (pVal instanceof PDFRef) doc.context.delete(pVal);
        page.node.delete(PDFName.of(pKey));
      }
    }
  }

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('XML')) {
      doc.context.delete(ref);
    }
  }

  return wiped;
}

async function loadPdfStrictBytes(bytes: ArrayBuffer, fileName: string, ignoreEncryption = false): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { ignoreEncryption });
  } catch (err) {
    throw classifyPdfError(err, fileName);
  }
}

function toResultBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function mergePdfBuffersOp(
  items: Array<{ bytes: ArrayBuffer; name: string; pageRange?: string }>,
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  if (items.length < 2) {
    throw new PdfToolError('Select at least 2 PDF files to merge.', 'validation');
  }
  const t0 = performance.now();
  const merged = await PDFDocument.create();

  for (let idx = 0; idx < items.length; idx += 1) {
    const { bytes, name, pageRange } = items[idx];
    onProgress?.(Math.max(4, Math.round((idx / items.length) * 85)), `Reading ${name} (${idx + 1}/${items.length})…`);
    const src = await loadPdfStrictBytes(bytes, name);
    const total = src.getPageCount();
    const { pages } = pageRange?.trim()
      ? parsePageRange(pageRange, total)
      : { pages: Array.from({ length: total }, (_, i) => i + 1) };

    if (pages.length > 0) {
      const copied = await merged.copyPages(
        src,
        pages.map((p) => p - 1)
      );
      for (const p of copied) merged.addPage(p);
    }
    onProgress?.(Math.round(((idx + 1) / items.length) * 86), `Merged ${idx + 1} of ${items.length} files…`);
  }

  onProgress?.(90, 'Serializing merged PDF…');
  const outBytes = await merged.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  const baseName = sanitizeFilenameStem(items[0].name, 'merged');
  return {
    bytes: toResultBuffer(outBytes),
    fileName: `${baseName}-merged.pdf`,
    mimeType: 'application/pdf',
    pageCount: merged.getPageCount(),
    summary: `Merged ${items.length} PDFs (${merged.getPageCount()} pages)`,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export async function splitPdfBufferOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  options:
    | { mode: 'pages-per-file'; pagesPerFile: number }
    | { mode: 'ranges'; rangeSpec: string; mergeRanges?: boolean }
    | { mode: 'max-size'; maxMb: number },
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  const t0 = performance.now();
  onProgress?.(6, 'Loading PDF structure…');
  const src = await loadPdfStrictBytes(inputBytes, fileName);
  const total = src.getPageCount();
  const stem = sanitizeFilenameStem(fileName, 'document');
  const zip = new JSZip();
  let partCount = 0;
  const warnings: string[] = [];

  const writeChunk = async (pageIndices: number[], partIdx: number) => {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pageIndices);
    for (const p of copied) out.addPage(p);
    const bytes = await out.save({ useObjectStreams: true });
    zip.file(`${stem}-part-${String(partIdx).padStart(3, '0')}.pdf`, bytes);
    return bytes;
  };

  if (options.mode === 'pages-per-file') {
    const step = Math.max(1, Math.floor(options.pagesPerFile));
    const totalParts = Math.ceil(total / step);
    for (let start = 0; start < total; start += step) {
      partCount += 1;
      const indices: number[] = [];
      for (let i = start; i < Math.min(total, start + step); i += 1) indices.push(i);
      await writeChunk(indices, partCount);
      onProgress?.(
        8 + Math.round((partCount / totalParts) * 80),
        `Building split part ${partCount} of ${totalParts}…`
      );
    }
  } else if (options.mode === 'ranges') {
    const groups = parseSplitGroups(options.rangeSpec, total);
    if (groups.length === 0) {
      throw new PdfToolError(
        'Enter valid page groups separated by semicolons (e.g. "1-3; 4-6; 7-last").',
        'validation'
      );
    }
    if (options.mergeRanges) {
      onProgress?.(35, 'Extracting selected page ranges…');
      const flat = groups.flat().map((p) => p - 1);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, flat);
      for (const p of copied) out.addPage(p);
      onProgress?.(85, 'Serializing extracted PDF…');
      const bytes = await out.save({ useObjectStreams: true });
      onProgress?.(100, 'Complete');
      return {
        bytes: toResultBuffer(bytes),
        fileName: `${stem}-extracted-ranges.pdf`,
        mimeType: 'application/pdf',
        pageCount: flat.length,
        summary: `Combined ${groups.length} range(s) into ${flat.length}-page PDF`,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      };
    }
    for (let i = 0; i < groups.length; i += 1) {
      partCount += 1;
      await writeChunk(
        groups[i].map((p) => p - 1),
        partCount
      );
      onProgress?.(
        8 + Math.round(((i + 1) / groups.length) * 80),
        `Building range part ${i + 1} of ${groups.length}…`
      );
    }
  } else {
    const maxBytes = Math.max(100_000, Math.round(options.maxMb * 1024 * 1024));
    let cursor = 0;
    while (cursor < total) {
      let lo = cursor;
      let hi = total - 1;
      let bestEnd = cursor;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const testDoc = await PDFDocument.create();
        const slice: number[] = [];
        for (let k = cursor; k <= mid; k += 1) slice.push(k);
        const copied = await testDoc.copyPages(src, slice);
        for (const p of copied) testDoc.addPage(p);
        // Fast probe save without object-stream compression; final part uses full object streams
        const testBytes = await testDoc.save({ useObjectStreams: false });
        if (testBytes.length <= maxBytes) {
          bestEnd = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      partCount += 1;
      const chunkIndices: number[] = [];
      for (let k = cursor; k <= bestEnd; k += 1) chunkIndices.push(k);
      const written = await writeChunk(chunkIndices, partCount);
      if (chunkIndices.length === 1 && written.length > maxBytes) {
        warnings.push(
          `Page ${cursor + 1} alone is ${(written.length / (1024 * 1024)).toFixed(2)} MB, exceeding the ${options.maxMb} MB target.`
        );
      }
      cursor = bestEnd + 1;
      onProgress?.(8 + Math.round((cursor / total) * 80), `Packed ${cursor} / ${total} pages…`);
    }
  }

  onProgress?.(90, 'Compressing ZIP archive…');
  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    onProgress?.(90 + Math.round((meta.percent / 100) * 9), 'Compressing ZIP archive…');
  });
  const zipBytes = await zipBlob.arrayBuffer();
  onProgress?.(100, 'Complete');
  return {
    bytes: zipBytes,
    fileName: `${stem}-split-${partCount}-parts.zip`,
    mimeType: 'application/zip',
    pageCount: total,
    summary: `Split ${total} pages into ${partCount} PDF files`,
    ...(warnings.length > 0 ? { warnings } : {}),
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

async function reencodeJpegInsideWorker(
  origBytes: Uint8Array,
  scale: number,
  quality: number,
  rawW?: number,
  rawH?: number
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (typeof createImageBitmap !== 'function') return null;
  const copy = new Uint8Array(origBytes.length);
  copy.set(origBytes);
  const srcBlob = new Blob([copy], { type: 'image/jpeg' });
  let bmp: ImageBitmap;
  if (scale < 0.99 && rawW && rawH && rawW > 0 && rawH > 0) {
    const rw = Math.max(64, Math.round(rawW * scale));
    const rh = Math.max(64, Math.round(rawH * scale));
    try {
      bmp = await createImageBitmap(srcBlob, {
        resizeWidth: rw,
        resizeHeight: rh,
        resizeQuality: 'high',
      });
    } catch {
      bmp = await createImageBitmap(srcBlob);
    }
  } else {
    bmp = await createImageBitmap(srcBlob);
  }
  try {
    const tw = rawW && scale < 0.99 ? Math.max(64, Math.round(rawW * scale)) : Math.max(64, Math.round(bmp.width * scale));
    const th = rawH && scale < 0.99 ? Math.max(64, Math.round(rawH * scale)) : Math.max(64, Math.round(bmp.height * scale));
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(tw, th);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(bmp, 0, 0, tw, th);
      const reBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
      canvas.width = 0;
      canvas.height = 0;
      if (!reBlob || reBlob.size >= origBytes.length) return null;
      return { bytes: new Uint8Array(await reBlob.arrayBuffer()), width: tw, height: th };
    }
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(bmp, 0, 0, tw, th);
      const reBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
      canvas.width = 0;
      canvas.height = 0;
      if (!reBlob || reBlob.size >= origBytes.length) return null;
      return { bytes: new Uint8Array(await reBlob.arrayBuffer()), width: tw, height: th };
    }
    return null;
  } finally {
    bmp.close();
  }
}

export async function compressPdfStructOp(
  rawBytes: ArrayBuffer,
  fileName: string,
  options: {
    mode: Extract<PdfCompressMode, 'strip-images' | 'balanced' | 'less'>;
    quality: number;
    targetDpi: number;
  },
  onProgress?: PdfOpProgress
): Promise<{ savedBytes: ArrayBuffer; pageCount: number }> {
  onProgress?.(8, 'Parsing PDF object graph…');
  const doc = await loadPdfStrictBytes(rawBytes, fileName);
  const pageCount = doc.getPageCount();

  if (options.mode === 'strip-images') {
    const visitedForms = new Set<PDFDict>();
    const stripXObjectsFromResources = (res: PDFDict): string[] => {
      const removedNames: string[] = [];
      const xObj = res.lookupMaybe(PDFName.of('XObject'), PDFDict);
      if (!xObj) return removedNames;
      for (const [key, val] of xObj.entries()) {
        const target = doc.context.lookup(val);
        if (target instanceof PDFRawStream || target instanceof PDFStream) {
          const subtype = target.dict.lookup(PDFName.of('Subtype'));
          if (subtype === PDFName.of('Image')) {
            removedNames.push(key.decodeText());
            xObj.delete(key);
          } else if (subtype === PDFName.of('Form') && !visitedForms.has(target.dict)) {
            visitedForms.add(target.dict);
            const formRes = target.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
            if (formRes) {
              const nestedRemoved = stripXObjectsFromResources(formRes);
              if (nestedRemoved.length > 0 && target instanceof PDFRawStream && val instanceof PDFRef) {
                try {
                  const decoded = new TextDecoder('latin1').decode(decodePDFRawStream(target).decode());
                  let cleaned = decoded;
                  for (const name of nestedRemoved) {
                    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    cleaned = cleaned.replace(new RegExp(`/${escaped}\\s+Do\\b`, 'g'), '');
                  }
                  const replacement = doc.context.flateStream(cleaned, {
                    Type: 'XObject',
                    Subtype: 'Form',
                    BBox: target.dict.lookup(PDFName.of('BBox')) || [0, 0, 1, 1],
                    Resources: formRes,
                  });
                  doc.context.assign(val, replacement);
                } catch {}
              }
            }
          }
        }
      }
      return removedNames;
    };

    const pages = doc.getPages();
    for (let i = 0; i < pages.length; i += 1) {
      const page = pages[i];
      const res = page.node.Resources();
      if (res) {
        const removedNames = stripXObjectsFromResources(res);
        if (removedNames.length > 0) {
          const contentsObj = page.node.Contents();
          const streamRefs: PDFRef[] = [];
          if (contentsObj instanceof PDFArray) {
            for (let k = 0; k < contentsObj.size(); k += 1) {
              const item = contentsObj.get(k);
              if (item instanceof PDFRef) streamRefs.push(item);
            }
          } else {
            const rawRef = page.node.get(PDFName.of('Contents'));
            if (rawRef instanceof PDFRef) streamRefs.push(rawRef);
          }
          for (const sRef of streamRefs) {
            const stream = doc.context.lookup(sRef);
            if (!(stream instanceof PDFRawStream)) continue;
            try {
              const decoded = new TextDecoder('latin1').decode(decodePDFRawStream(stream).decode());
              let cleaned = decoded;
              for (const name of removedNames) {
                const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                cleaned = cleaned.replace(new RegExp(`/${escaped}\\s+Do\\b`, 'g'), '');
              }
              if (cleaned !== decoded) {
                doc.context.assign(sRef, doc.context.flateStream(cleaned));
              }
            } catch {}
          }
        }
      }
      onProgress?.(10 + Math.round(((i + 1) / Math.max(1, pages.length)) * 50), `Stripping images (page ${i + 1}/${pages.length})…`);
    }

    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) {
        const smask = obj.dict.get(PDFName.of('SMask'));
        const mask = obj.dict.get(PDFName.of('Mask'));
        doc.context.delete(ref);
        if (smask instanceof PDFRef) doc.context.delete(smask);
        if (mask instanceof PDFRef) doc.context.delete(mask);
      }
    }
  } else {
    const effectiveDpi = options.mode === 'less' ? Math.max(200, options.targetDpi) : options.targetDpi;
    const effectiveQuality = options.mode === 'less' ? Math.max(0.88, options.quality) : options.quality;
    const scale = Math.min(1, effectiveDpi / 150);
    const objs = doc.context.enumerateIndirectObjects();

    const imageTargets: Array<{ obj: PDFRawStream; dict: PDFDict; w: number; h: number }> = [];
    for (let idx = 0; idx < objs.length; idx += 1) {
      const [, obj] = objs[idx];
      if (!(obj instanceof PDFRawStream)) continue;
      const dict = obj.dict;
      if (
        dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image') &&
        !dict.has(PDFName.of('SMask')) &&
        !dict.has(PDFName.of('Mask'))
      ) {
        const w = Number(dict.lookup(PDFName.of('Width'))?.toString() || 0);
        const h = Number(dict.lookup(PDFName.of('Height'))?.toString() || 0);
        const filterStr = dict.lookup(PDFName.of('Filter'))?.toString() || '';
        if (w >= 120 && h >= 120 && filterStr.includes('DCTDecode') && !filterStr.includes('[')) {
          imageTargets.push({ obj, dict, w, h });
        }
      }
    }

    const CONCURRENCY = 6;
    for (let idx = 0; idx < imageTargets.length; idx += CONCURRENCY) {
      const batch = imageTargets.slice(idx, idx + CONCURRENCY);
      await Promise.all(
        batch.map(async ({ obj, dict, w, h }) => {
          try {
            const outImg = await reencodeJpegInsideWorker(obj.getContents(), scale, effectiveQuality, w, h);
            if (outImg) {
              dict.set(PDFName.of('Width'), doc.context.obj(outImg.width));
              dict.set(PDFName.of('Height'), doc.context.obj(outImg.height));
              dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
              dict.set(PDFName.of('BitsPerComponent'), doc.context.obj(8));
              dict.delete(PDFName.of('Decode'));
              dict.delete(PDFName.of('DecodeParms'));
              dict.set(PDFName.of('Length'), doc.context.obj(outImg.bytes.length));
              (obj as unknown as { contents: Uint8Array }).contents = outImg.bytes;
            }
          } catch {}
        })
      );
      const done = Math.min(imageTargets.length, idx + CONCURRENCY);
      onProgress?.(
        10 + Math.round((done / Math.max(1, imageTargets.length)) * 62),
        `Optimizing embedded images (${done}/${imageTargets.length})…`
      );
    }
  }

  onProgress?.(74, 'Writing compressed PDF streams…');
  const saved = await doc.save({ useObjectStreams: true });
  onProgress?.(82, 'Running lossless stream cleanup…');
  return { savedBytes: toResultBuffer(saved), pageCount };
}

export async function flattenStructuralPdfOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  const t0 = performance.now();
  onProgress?.(15, 'Loading PDF form fields…');
  const doc = await loadPdfStrictBytes(inputBytes, fileName);
  try {
    doc.getForm().flatten();
  } catch {}
  onProgress?.(70, 'Serializing flattened PDF…');
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  const stem = sanitizeFilenameStem(fileName, 'document');
  return {
    bytes: toResultBuffer(bytes),
    fileName: `${stem}-flattened.pdf`,
    mimeType: 'application/pdf',
    pageCount: doc.getPageCount(),
    summary: 'Flattened interactive form fields into static PDF layers',
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export async function rotatePdfBufferOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  rotationsByPage: Record<number, number>,
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  const t0 = performance.now();
  onProgress?.(18, 'Loading PDF pages…');
  const doc = await loadPdfStrictBytes(inputBytes, fileName);
  const pages = doc.getPages();
  let rotatedCount = 0;

  pages.forEach((page, idx) => {
    const delta = rotationsByPage[idx + 1] || 0;
    if (delta !== 0) {
      const current = page.getRotation().angle || 0;
      page.setRotation(degrees((current + delta + 360) % 360));
      rotatedCount += 1;
    }
    if ((idx + 1) % 5 === 0 || idx === pages.length - 1) {
      onProgress?.(20 + Math.round(((idx + 1) / Math.max(1, pages.length)) * 55), `Rotating page ${idx + 1}/${pages.length}…`);
    }
  });

  onProgress?.(82, 'Saving rotated PDF…');
  const bytes = await doc.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  const stem = sanitizeFilenameStem(fileName, 'document');
  return {
    bytes: toResultBuffer(bytes),
    fileName: `${stem}-rotated.pdf`,
    mimeType: 'application/pdf',
    pageCount: pages.length,
    summary: `Rotated ${rotatedCount} of ${pages.length} pages`,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export async function sanitizePdfStructOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  options: {
    stripJavaScript?: boolean;
    stripEmbeddedFiles?: boolean;
    stripMetadata?: boolean;
    stripAnnotations?: boolean;
    stripForms?: boolean;
    stripExternalActions?: boolean;
  },
  onProgress?: PdfOpProgress
): Promise<{ savedBytes: ArrayBuffer; pageCount: number }> {
  onProgress?.(12, 'Parsing PDF for sanitization…');
  const doc = await loadPdfStrictBytes(inputBytes, fileName);

  if (options.stripMetadata !== false) {
    stripInfoAndCatalogExtras(doc);
  }

  const stripJs = options.stripJavaScript !== false;
  const stripEf = options.stripEmbeddedFiles !== false;
  const stripExt = options.stripExternalActions !== false;

  if (stripJs) {
    for (const key of ['OpenAction', 'AA']) {
      const ref = doc.catalog.get(PDFName.of(key));
      if (ref instanceof PDFRef) doc.context.delete(ref);
      doc.catalog.delete(PDFName.of(key));
    }
  }

  const names = doc.catalog.lookup(PDFName.of('Names'));
  if (names instanceof PDFDict) {
    if (stripJs) {
      const r = names.get(PDFName.of('JavaScript'));
      if (r instanceof PDFRef) doc.context.delete(r);
      names.delete(PDFName.of('JavaScript'));
    }
    if (stripEf) {
      const r = names.get(PDFName.of('EmbeddedFiles'));
      if (r instanceof PDFRef) doc.context.delete(r);
      names.delete(PDFName.of('EmbeddedFiles'));
    }
  }
  if (stripEf) {
    const afRef = doc.catalog.get(PDFName.of('AF'));
    if (afRef instanceof PDFRef) doc.context.delete(afRef);
    doc.catalog.delete(PDFName.of('AF'));
  }

  if (options.stripForms) {
    const acroRef = doc.catalog.get(PDFName.of('AcroForm'));
    if (acroRef instanceof PDFRef) doc.context.delete(acroRef);
    doc.catalog.delete(PDFName.of('AcroForm'));
  }

  const dangerousActionTypes = new Set<string>([
    ...(stripJs ? ['JavaScript'] : []),
    ...(stripExt ? ['Launch', 'URI', 'GoToR', 'GoToE', 'SubmitForm', 'ImportData', 'ResetForm'] : []),
  ]);

  onProgress?.(40, 'Scrubbing JavaScript & external actions…');
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      const sName = obj.lookup(PDFName.of('S'));
      const sText = sName instanceof PDFName ? sName.decodeText() : '';
      if (dangerousActionTypes.has(sText)) {
        for (const k of ['JS', 'JavaScript', 'F', 'Win', 'Mac', 'Unix', 'URI', 'Next', 'S', 'Type']) {
          const v = obj.get(PDFName.of(k));
          if (v instanceof PDFRef) doc.context.delete(v);
          obj.delete(PDFName.of(k));
        }
        doc.context.delete(ref);
        continue;
      }
      if (stripJs) {
        for (const k of ['JS', 'JavaScript', 'AA', 'OpenAction']) {
          const v = obj.get(PDFName.of(k));
          if (v instanceof PDFRef) doc.context.delete(v);
          obj.delete(PDFName.of(k));
        }
      }
      if (stripEf && obj.lookup(PDFName.of('Type')) === PDFName.of('Filespec')) {
        const ef = obj.lookup(PDFName.of('EF'));
        if (ef instanceof PDFDict) {
          for (const [, fRef] of ef.entries()) {
            if (fRef instanceof PDFRef) doc.context.delete(fRef);
          }
        }
        doc.context.delete(ref);
      }
    }
  }

  const pages = doc.getPages();
  for (let idx = 0; idx < pages.length; idx += 1) {
    const page = pages[idx];
    if (stripJs) {
      const aa = page.node.get(PDFName.of('AA'));
      if (aa instanceof PDFRef) doc.context.delete(aa);
      page.node.delete(PDFName.of('AA'));
    }
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (annots && 'asArray' in annots && typeof annots.asArray === 'function') {
      const kept: unknown[] = [];
      for (const aRef of annots.asArray()) {
        const dict = doc.context.lookup(aRef as never);
        if (!(dict instanceof PDFDict)) {
          if (aRef instanceof PDFRef) doc.context.delete(aRef);
          continue;
        }
        const st = dict.lookup(PDFName.of('Subtype'));
        const stText = st instanceof PDFName ? st.decodeText() : '';
        const shouldRemove =
          (stripEf && stText === 'FileAttachment') ||
          (options.stripForms && stText === 'Widget') ||
          (options.stripAnnotations !== false && stText !== 'Widget' && !(stText === 'Link' && !stripExt)) ||
          (stripExt && stText === 'Link');
        if (shouldRemove) {
          if (aRef instanceof PDFRef) doc.context.delete(aRef);
        } else {
          if (stripJs) {
            dict.delete(PDFName.of('AA'));
          }
          kept.push(aRef);
        }
      }
      if (kept.length === 0) page.node.delete(PDFName.of('Annots'));
      else page.node.set(PDFName.of('Annots'), doc.context.obj(kept as never[]));
    }
    onProgress?.(45 + Math.round(((idx + 1) / Math.max(1, pages.length)) * 30), `Sanitizing page ${idx + 1}/${pages.length}…`);
  }

  onProgress?.(78, 'Serializing sanitized PDF…');
  const rawSaved = await doc.save({ useObjectStreams: true, updateFieldAppearances: false });
  onProgress?.(85, 'Purging orphaned objects…');
  return { savedBytes: toResultBuffer(rawSaved), pageCount: pages.length };
}

export async function extractPagesBufferOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  selectedPages: number[],
  separateFiles = false,
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  const t0 = performance.now();
  const src = await loadPdfStrictBytes(inputBytes, fileName);
  const total = src.getPageCount();
  const valid = selectedPages.filter((p) => p >= 1 && p <= total);
  if (valid.length === 0) {
    throw new PdfToolError('Select at least one valid page to extract.', 'validation');
  }
  const stem = sanitizeFilenameStem(fileName, 'document');

  if (separateFiles) {
    const zip = new JSZip();
    for (let i = 0; i < valid.length; i += 1) {
      const pNo = valid[i];
      const out = await PDFDocument.create();
      const [copied] = await out.copyPages(src, [pNo - 1]);
      out.addPage(copied);
      const bytes = await out.save({ useObjectStreams: true });
      zip.file(`${stem}-page-${String(pNo).padStart(3, '0')}.pdf`, bytes);
      onProgress?.(Math.round(((i + 1) / valid.length) * 90), `Extracting page ${pNo}…`);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } });
    onProgress?.(100, 'Complete');
    return {
      bytes: await zipBlob.arrayBuffer(),
      fileName: `${stem}-extracted-pages.zip`,
      mimeType: 'application/zip',
      pageCount: valid.length,
      summary: `Extracted ${valid.length} page(s) as separate PDFs`,
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    };
  }

  onProgress?.(35, `Extracting ${valid.length} page(s)…`);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(
    src,
    valid.map((p) => p - 1)
  );
  for (const p of copied) out.addPage(p);
  onProgress?.(85, 'Serializing extracted PDF…');
  const bytes = await out.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  return {
    bytes: toResultBuffer(bytes),
    fileName: `${stem}-extracted.pdf`,
    mimeType: 'application/pdf',
    pageCount: valid.length,
    summary: `Extracted ${valid.length} of ${total} pages`,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export async function deletePagesBufferOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  pagesToDelete: number[],
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  const t0 = performance.now();
  onProgress?.(15, 'Loading PDF pages…');
  const src = await loadPdfStrictBytes(inputBytes, fileName);
  const total = src.getPageCount();
  const removeSet = new Set(pagesToDelete);
  const keepIndices: number[] = [];
  for (let i = 1; i <= total; i += 1) {
    if (!removeSet.has(i)) keepIndices.push(i - 1);
  }
  if (keepIndices.length === 0) {
    throw new PdfToolError('Cannot delete every page in the document.', 'validation');
  }
  onProgress?.(45, `Removing ${total - keepIndices.length} page(s)…`);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  for (const p of copied) out.addPage(p);
  onProgress?.(85, 'Saving trimmed PDF…');
  const bytes = await out.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  const stem = sanitizeFilenameStem(fileName, 'document');
  return {
    bytes: toResultBuffer(bytes),
    fileName: `${stem}-trimmed.pdf`,
    mimeType: 'application/pdf',
    pageCount: keepIndices.length,
    summary: `Removed ${total - keepIndices.length} page(s); ${keepIndices.length} remaining`,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}

export async function reorderPagesBufferOp(
  inputBytes: ArrayBuffer,
  fileName: string,
  newOrderOneBased: number[],
  rotationsByIndex: Record<number, number> = {},
  onProgress?: PdfOpProgress
): Promise<PdfBinaryOpResult> {
  const t0 = performance.now();
  onProgress?.(15, 'Reordering PDF pages…');
  const src = await loadPdfStrictBytes(inputBytes, fileName);
  const total = src.getPageCount();
  const valid = newOrderOneBased.filter((p) => p >= 1 && p <= total);
  if (valid.length === 0) {
    throw new PdfToolError('Page order cannot be empty.', 'validation');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(
    src,
    valid.map((p) => p - 1)
  );
  copied.forEach((p, idx) => {
    const delta = rotationsByIndex[idx] || 0;
    if (delta !== 0) {
      const cur = p.getRotation().angle || 0;
      p.setRotation(degrees((cur + delta + 360) % 360));
    }
    out.addPage(p);
  });
  onProgress?.(85, 'Saving reordered PDF…');
  const bytes = await out.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  const stem = sanitizeFilenameStem(fileName, 'document');
  return {
    bytes: toResultBuffer(bytes),
    fileName: `${stem}-reordered.pdf`,
    mimeType: 'application/pdf',
    pageCount: valid.length,
    summary: `Saved ${valid.length} reordered pages`,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}
