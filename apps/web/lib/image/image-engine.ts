/**
 * MUXARO Client-Native Image Processing Engine
 * Executes 100% locally via HTML5 Canvas, ImageBitmap, SubtleCrypto, JSZip, and PDF-Lib.
 * Zero server uploads for standard image workflows.
 */

import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { createWorkerPool } from '../processing/worker-rpc.ts';
import {
  batchProcessImagesOp,
  compareImagesDiffOp,
  compressOrConvertOp,
  compressToTargetKbOp,
  extractImagePaletteOp,
  filtersAndWatermarkOp,
  removeBackgroundOp,
  resizeAndCropOp,
  traceImageToSvgOp,
  type ImageBinaryResult,
  type ImageOpProgress,
  type ImageTargetFormat,
} from './image-worker-ops.ts';

export type { ImageTargetFormat };

let imageWorkerPool: ReturnType<typeof createWorkerPool> | null = null;

function canUseImageWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined'
  );
}

function getImageWorkerPool() {
  if (!imageWorkerPool) {
    imageWorkerPool = createWorkerPool(
      () => new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' }),
      undefined,
      'ImageWorker'
    );
  }
  return imageWorkerPool;
}

/**
 * Eagerly spawns and warms the Image Web Worker pool on file pick/drop.
 */
export function prewarmImageWorker(): void {
  if (!canUseImageWorker()) return;
  try {
    getImageWorkerPool().prewarmAll();
  } catch {
    // Non-fatal prewarm failure
  }
}

function toProcessedImageResult(res: ImageBinaryResult): ProcessedImageResult {
  const blob = new Blob([res.bytes], { type: res.mimeType });
  return {
    blob,
    url: URL.createObjectURL(blob),
    fileName: res.fileName,
    mimeType: res.mimeType,
    sizeBytes: blob.size,
    originalSizeBytes: res.originalSizeBytes,
    width: res.width,
    height: res.height,
    elapsedMs: res.elapsedMs,
    summary: res.summary,
  };
}

export interface ProcessedImageResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  originalSizeBytes: number;
  width: number;
  height: number;
  elapsedMs: number;
  summary: string;
}

export interface ImageExifInspection {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  aspectRatio: string;
  sha256: string;
  hasExifSegment: boolean;
  tags: Array<{ name: string; value: string }>;
}

export interface PaletteSwatch {
  hex: string;
  rgb: [number, number, number];
  hsl: string;
  ratioPct: number;
}

function sanitizeStem(name: string, fallback = 'image'): string {
  const clean = (name || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return clean || fallback;
}

function getMime(fmt: ImageTargetFormat): string {
  switch (fmt) {
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'avif':
      return 'image/avif';
    case 'bmp':
      return 'image/bmp';
    default:
      return 'image/png';
  }
}

export async function probeSupportedImageCodecs(): Promise<Record<ImageTargetFormat, boolean>> {
  if (typeof document === 'undefined') {
    return { jpeg: true, png: true, webp: true, avif: false, bmp: false };
  }
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 2;
  const check = (mime: string) =>
    new Promise<boolean>((resolve) => {
      c.toBlob((b) => resolve(Boolean(b && b.type === mime)), mime, 0.8);
    });
  const [jpeg, png, webp, avif, bmp] = await Promise.all([
    check('image/jpeg'),
    check('image/png'),
    check('image/webp'),
    check('image/avif'),
    check('image/bmp'),
  ]);
  return { jpeg, png, webp, avif, bmp };
}

async function decodeImageFile(file: Blob): Promise<{
  width: number;
  height: number;
  drawTo: (ctx: CanvasRenderingContext2D, dx: number, dy: number, dw: number, dh: number, sx?: number, sy?: number, sw?: number, sh?: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    return {
      width: bmp.width,
      height: bmp.height,
      drawTo: (ctx, dx, dy, dw, dh, sx, sy, sw, sh) => {
        if (sx !== undefined && sy !== undefined && sw !== undefined && sh !== undefined) {
          ctx.drawImage(bmp, sx, sy, sw, sh, dx, dy, dw, dh);
        } else {
          ctx.drawImage(bmp, dx, dy, dw, dh);
        }
      },
      cleanup: () => {
        try { bmp.close(); } catch {}
      },
    };
  }
  const objUrl = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not decode image file in browser.'));
    img.src = objUrl;
  });
  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    drawTo: (ctx, dx, dy, dw, dh, sx, sy, sw, sh) => {
      if (sx !== undefined && sy !== undefined && sw !== undefined && sh !== undefined) {
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      } else {
        ctx.drawImage(img, dx, dy, dw, dh);
      }
    },
    cleanup: () => URL.revokeObjectURL(objUrl),
  };
}

async function canvasToBlob(canvas: HTMLCanvasElement, format: ImageTargetFormat, quality: number): Promise<Blob> {
  const mime = getMime(format);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b && b.size > 0) resolve(b);
        else reject(new Error(`Browser could not encode ${format.toUpperCase()} output.`));
      },
      mime,
      format === 'png' ? undefined : Math.max(0.05, Math.min(1, quality))
    );
  });
}

function finalizeResult(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  width: number,
  height: number,
  t0: number,
  summary: string
): ProcessedImageResult {
  return {
    blob,
    url: URL.createObjectURL(blob),
    fileName,
    mimeType: blob.type || 'application/octet-stream',
    sizeBytes: blob.size,
    originalSizeBytes,
    width,
    height,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    summary,
  };
}

function guardProgress(onProgress?: ImageOpProgress): ImageOpProgress | undefined {
  if (!onProgress) return undefined;
  let highWater = 0;
  return (pct, stage) => {
    highWater = Math.max(highWater, Math.min(100, Math.round(pct)));
    onProgress(highWater, stage);
  };
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
}

export async function compressOrConvertImage(
  file: File,
  opts: {
    format: ImageTargetFormat;
    quality?: number; // 0.1..1.0
    maxWidth?: number;
    maxHeight?: number;
    backgroundFill?: string;
    paletteColors?: number;
  },
  onProgress?: ImageOpProgress,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  throwIfAborted(signal);
  const report = guardProgress(onProgress);
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<Record<string, unknown>, ImageBinaryResult>(
        'compressOrConvert',
        { blob: file, fileName: file.name, originalSizeBytes: file.size, opts },
        { onProgress: report, signal }
      );
      return toProcessedImageResult(res);
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  }
  throwIfAborted(signal);
  const res = await compressOrConvertOp(file, file.name, file.size, opts, report);
  throwIfAborted(signal);
  return toProcessedImageResult(res);
}

export async function compressImageToTargetKb(
  file: File,
  opts: {
    format: ImageTargetFormat;
    targetMaxKb: number;
    maxWidth?: number;
    maxHeight?: number;
  },
  onProgress?: ImageOpProgress,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  throwIfAborted(signal);
  const report = guardProgress(onProgress);
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<Record<string, unknown>, ImageBinaryResult>(
        'compressToTargetKb',
        { blob: file, fileName: file.name, originalSizeBytes: file.size, opts },
        { onProgress: report, signal }
      );
      return toProcessedImageResult(res);
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  }
  throwIfAborted(signal);
  const res = await compressToTargetKbOp(file, file.name, file.size, opts, report);
  throwIfAborted(signal);
  return toProcessedImageResult(res);
}

export async function resizeAndCropImage(
  file: File,
  opts: {
    targetWidth?: number;
    targetHeight?: number;
    cropRectNorm?: { x: number; y: number; w: number; h: number };
    rotateDeg?: 0 | 90 | 180 | 270;
    flipH?: boolean;
    flipV?: boolean;
    padPx?: number;
    padColor?: string;
    format?: ImageTargetFormat;
    quality?: number;
  },
  onProgress?: ImageOpProgress,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  throwIfAborted(signal);
  const report = guardProgress(onProgress);
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<Record<string, unknown>, ImageBinaryResult>(
        'resizeAndCrop',
        { blob: file, fileName: file.name, originalSizeBytes: file.size, opts },
        { onProgress: report, signal }
      );
      return toProcessedImageResult(res);
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  }
  throwIfAborted(signal);
  const res = await resizeAndCropOp(file, file.name, file.size, opts, report);
  throwIfAborted(signal);
  return toProcessedImageResult(res);
}

export async function applyImageFiltersAndWatermark(
  file: File,
  opts: {
    brightnessPct?: number; // default 100
    contrastPct?: number; // default 100
    saturatePct?: number; // default 100
    blurPx?: number; // 0..16
    sharpenAmount?: number; // 0..1.0
    grayscale?: boolean;
    sepia?: boolean;
    watermarkText?: string;
    watermarkOpacity?: number;
    watermarkTiled?: boolean;
    format?: ImageTargetFormat;
    quality?: number;
  },
  onProgress?: ImageOpProgress,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  throwIfAborted(signal);
  const report = guardProgress(onProgress);
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<Record<string, unknown>, ImageBinaryResult>(
        'filtersAndWatermark',
        { blob: file, fileName: file.name, originalSizeBytes: file.size, opts },
        { onProgress: report, signal }
      );
      return toProcessedImageResult(res);
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  }
  throwIfAborted(signal);
  const res = await filtersAndWatermarkOp(file, file.name, file.size, opts, report);
  throwIfAborted(signal);
  return toProcessedImageResult(res);
}

/**
 * Corner-seeded flood fill + chroma cutout with soft edge alpha feathering.
 * Ideal for logos, product shots, diagrams, and clean solid/gradient backdrops.
 */
export async function removeImageBackground(
  file: File,
  opts: {
    engine?: 'smart-matte' | 'ai-neural';
    tolerance?: number; // 8..140
    feather?: number; // 0..45
    targetHex?: string; // optional override instead of edge sampling
    decontaminate?: boolean; // strip background color fringe on semi-transparent edges
    backdropMode?: 'transparent' | 'solid' | 'gradient' | 'blur';
    backdropColor?: string;
    backdropColorEnd?: string;
    backdropBlurPx?: number;
    dropShadow?: boolean;
    outputFormat?: 'png' | 'webp';
  },
  onProgress?: ImageOpProgress,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  throwIfAborted(signal);
  const report = guardProgress(onProgress);
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<Record<string, unknown>, ImageBinaryResult>(
        'removeBackground',
        { blob: file, fileName: file.name, originalSizeBytes: file.size, opts },
        { onProgress: report, signal }
      );
      return toProcessedImageResult(res);
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  }
  throwIfAborted(signal);
  const res = await removeBackgroundOp(file, file.name, file.size, opts, report);
  throwIfAborted(signal);
  return toProcessedImageResult(res);
}

export async function inspectImageMetadata(file: File): Promise<ImageExifInspection> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let sha256 = 'unavailable';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const dig = await crypto.subtle.digest('SHA-256', buf);
    sha256 = Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  let width = 0;
  let height = 0;
  try {
    const dec = await decodeImageFile(file);
    width = dec.width;
    height = dec.height;
    dec.cleanup();
  } catch {}

  const tags: Array<{ name: string; value: string }> = [];
  let hasExifSegment = false;

  // Detect JPEG APP1 EXIF/XMP/IPTC markers & extract ASCII printable device strings cleanly
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let pos = 2;
    while (pos + 4 < bytes.length) {
      if (bytes[pos] !== 0xff) break;
      const marker = bytes[pos + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (segLen < 2 || pos + 2 + segLen > bytes.length) break;
      const segData = bytes.subarray(pos + 4, pos + 2 + segLen);
      const head = new TextDecoder('latin1').decode(segData.subarray(0, 12));
      if (marker === 0xe1 && head.startsWith('Exif')) {
        hasExifSegment = true;
        tags.push({ name: 'APP1 EXIF Segment', value: `${segLen} bytes (Camera / GPS / Date metadata)` });
      } else if (marker === 0xe1 && head.includes('http://ns.adobe')) {
        hasExifSegment = true;
        tags.push({ name: 'APP1 XMP Packet', value: `${segLen} bytes` });
      } else if (marker === 0xed) {
        hasExifSegment = true;
        tags.push({ name: 'APP13 IPTC / Photoshop', value: `${segLen} bytes` });
      } else if (marker === 0xfe) {
        tags.push({ name: 'COM Comment', value: new TextDecoder('utf-8', { fatal: false }).decode(segData).slice(0, 80) });
      }
      pos += 2 + segLen;
    }
  } else {
    // Check PNG text/eXIf chunks
    const latin = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
    if (/tEXt|iTXt|zTXt|eXIf/.test(latin)) {
      hasExifSegment = true;
      tags.push({ name: 'PNG Ancillary Text / eXIf', value: 'Embedded PNG metadata chunk detected' });
    }
  }

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = width > 0 && height > 0 ? gcd(width, height) : 1;

  return {
    fileName: file.name,
    mimeType: file.type || 'image/unknown',
    sizeBytes: file.size,
    width,
    height,
    aspectRatio: width > 0 ? `${Math.round(width / d)}:${Math.round(height / d)}` : 'Unknown',
    sha256,
    hasExifSegment,
    tags,
  };
}

export async function stripImageExifClean(
  file: File,
  targetFormat?: ImageTargetFormat,
  onProgress?: ImageOpProgress,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  const fmt = targetFormat || (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpeg');
  const ext = fmt === 'jpeg' ? 'jpg' : fmt;
  const res = await compressOrConvertImage(file, { format: fmt, quality: 0.92 }, onProgress, signal);
  return {
    ...res,
    fileName: `${sanitizeStem(file.name)}-clean.${ext}`,
    summary: 'Re-encoded cleanly without EXIF, GPS, or XMP chunks',
  };
}

export async function extractImagePalette(file: File, maxColors = 6): Promise<PaletteSwatch[]> {
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      return await client.call<Record<string, unknown>, PaletteSwatch[]>('extractPalette', {
        blob: file,
        maxColors,
      });
    } catch {
      // Fall back to inline worker op
    }
  }
  return await extractImagePaletteOp(file, maxColors);
}

/**
 * Pure TypeScript SVG Optimizer + Quantized Bitmap-to-SVG Run-Length Vectorizer
 */
export function optimizeSvgText(rawSvg: string): { optimized: string; savedPct: number } {
  const clean = rawSvg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/\s+(id|data-[a-z-]+)="[^"]*"/gi, (m, k) => (k.startsWith('data-') ? '' : m))
    .replace(/(\d+\.\d{2})\d+/g, '$1')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const savedPct = rawSvg.length > 0 ? Math.max(0, Math.round(((rawSvg.length - clean.length) / rawSvg.length) * 100)) : 0;
  return { optimized: clean, savedPct };
}

export async function traceImageToSvg(
  file: File,
  opts: { gridSize?: number; colorLevels?: number }
): Promise<ProcessedImageResult & { svgText: string }> {
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<Record<string, unknown>, ImageBinaryResult & { svgText: string }>(
        'traceSvg',
        { blob: file, fileName: file.name, originalSizeBytes: file.size, opts }
      );
      return {
        ...toProcessedImageResult(res),
        svgText: res.svgText,
      };
    } catch {
      // Fall back to inline execution
    }
  }
  const res = await traceImageToSvgOp(file, file.name, file.size, opts);
  return {
    ...toProcessedImageResult(res),
    svgText: res.svgText,
  };
}

export async function compareImagesDiff(
  fileA: File,
  fileB: File
): Promise<{
  diffPercent: number;
  diffBlob: Blob;
  diffUrl: string;
  width: number;
  height: number;
}> {
  if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<
        Record<string, unknown>,
        { diffPercent: number; bytes: ArrayBuffer; width: number; height: number }
      >('compareDiff', { blobA: fileA, blobB: fileB });
      const diffBlob = new Blob([res.bytes], { type: 'image/png' });
      return {
        diffPercent: res.diffPercent,
        diffBlob,
        diffUrl: URL.createObjectURL(diffBlob),
        width: res.width,
        height: res.height,
      };
    } catch {
      // Fall back to inline execution
    }
  }
  const res = await compareImagesDiffOp(fileA, fileB);
  const diffBlob = new Blob([res.bytes], { type: 'image/png' });
  return {
    diffPercent: res.diffPercent,
    diffBlob,
    diffUrl: URL.createObjectURL(diffBlob),
    width: res.width,
    height: res.height,
  };
}

export async function createImageCollage(
  files: File[],
  opts: { columns?: number; cellSizePx?: number; gapPx?: number; bgHex?: string; format?: ImageTargetFormat }
): Promise<ProcessedImageResult> {
  const t0 = performance.now();
  if (files.length === 0) throw new Error('Select at least 1 image for collage.');
  const cols = Math.max(1, Math.min(4, opts.columns ?? (files.length <= 2 ? 2 : files.length <= 4 ? 2 : 3)));
  const rows = Math.ceil(files.length / cols);
  const cell = Math.max(180, Math.min(900, opts.cellSizePx ?? 520));
  const gap = Math.max(0, Math.min(48, opts.gapPx ?? 16));

  const w = cols * cell + (cols + 1) * gap;
  const h = rows * cell + (rows + 1) * gap;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.fillStyle = opts.bgHex || '#ffffff';
  ctx.fillRect(0, 0, w, h);

  const decodedList = await Promise.all(files.map((f) => decodeImageFile(f)));
  try {
    for (let i = 0; i < decodedList.length; i += 1) {
      const dec = decodedList[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = gap + c * (cell + gap);
      const y = gap + r * (cell + gap);
      // Cover-crop cleanly inside square cell
      const srcRatio = dec.width / Math.max(1, dec.height);
      const sw = srcRatio > 1 ? Math.round(dec.height) : dec.width;
      const sh = srcRatio > 1 ? dec.height : Math.round(dec.width);
      const sx = Math.round((dec.width - sw) / 2);
      const sy = Math.round((dec.height - sh) / 2);
      dec.drawTo(ctx, x, y, cell, cell, sx, sy, sw, sh);
    }
    const fmt = opts.format || 'jpeg';
    const ext = fmt === 'jpeg' ? 'jpg' : fmt;
    const totalInput = files.reduce((s, f) => s + f.size, 0);
    const blob = await canvasToBlob(canvas, fmt, 0.9);
    return finalizeResult(blob, `collage-${files.length}.${ext}`, totalInput, w, h, t0, `${cols}×${rows} collage (${w}×${h})`);
  } finally {
    decodedList.forEach((d) => d.cleanup());
  }
}

export async function batchProcessImages(
  files: File[],
  opts: { format: ImageTargetFormat; quality: number; maxWidth?: number; stripExif?: boolean },
  onProgress?: (pct: number, stage?: string) => void,
  signal?: AbortSignal
): Promise<{
  zipBlob: Blob;
  zipUrl: string;
  succeeded: number;
  failed: Array<{ name: string; error: string }>;
}> {
  throwIfAborted(signal);
  const report = guardProgress(onProgress);
  const items = files.map((f) => ({ blob: f, name: f.name, size: f.size }));

  // Fan out parallel per-image transforms across all workers in the pool simultaneously
  if (canUseImageWorker() && items.length > 1) {
    try {
      const pool = getImageWorkerPool();
      const concurrency = Math.min(pool.size, items.length);
      let cursor = 0;
      let doneCount = 0;
      let succeeded = 0;
      const failed: Array<{ name: string; error: string }> = [];
      const results: Array<ImageBinaryResult | null> = new Array(items.length).fill(null);

      const workerTask = async () => {
        while (cursor < items.length) {
          throwIfAborted(signal);
          const idx = cursor++;
          const f = items[idx];
          try {
            const client = pool.nextClient();
            results[idx] = await client.call<Record<string, unknown>, ImageBinaryResult>(
              'compressOrConvert',
              {
                blob: f.blob,
                fileName: f.name,
                originalSizeBytes: f.size,
                opts: { format: opts.format, quality: opts.quality, maxWidth: opts.maxWidth },
              },
              { signal }
            );
            succeeded += 1;
          } catch (e: unknown) {
            if (signal?.aborted || (e as Error)?.name === 'AbortError') throw e;
            failed.push({ name: f.name, error: e instanceof Error ? e.message : 'Decode failed' });
          } finally {
            doneCount += 1;
            report?.(
              Math.max(2, Math.round((doneCount / items.length) * 88)),
              `Processed ${doneCount} / ${items.length} images (${concurrency}x parallel)…`
            );
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => workerTask()));
      throwIfAborted(signal);

      report?.(90, 'Packaging ZIP archive…');
      const zip = new JSZip();
      const usedNames = new Set<string>();
      for (const r of results) {
        if (!r) continue;
        let outName = r.fileName;
        let suffix = 2;
        while (usedNames.has(outName.toLowerCase())) {
          const dot = r.fileName.lastIndexOf('.');
          outName = `${r.fileName.slice(0, dot)}-${suffix}${r.fileName.slice(dot)}`;
          suffix += 1;
        }
        usedNames.add(outName.toLowerCase());
        zip.file(outName, r.bytes);
      }
      const useStore = opts.format === 'jpeg' || opts.format === 'webp' || opts.format === 'avif';
      const zipBlob = await zip.generateAsync(
        {
          type: 'blob',
          compression: useStore ? 'STORE' : 'DEFLATE',
          ...(useStore ? {} : { compressionOptions: { level: 3 } }),
        },
        (meta) => {
          report?.(90 + Math.round((meta.percent / 100) * 9), 'Packaging ZIP archive…');
        }
      );
      report?.(100, 'Complete');
      return {
        zipBlob,
        zipUrl: URL.createObjectURL(zipBlob),
        succeeded,
        failed,
      };
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  } else if (canUseImageWorker()) {
    try {
      const client = getImageWorkerPool().nextClient();
      const res = await client.call<
        Record<string, unknown>,
        { zipBytes: ArrayBuffer; succeeded: number; failed: Array<{ name: string; error: string }> }
      >('batchZip', { items, opts }, { onProgress: report, signal });
      const zipBlob = new Blob([res.zipBytes], { type: 'application/zip' });
      return {
        zipBlob,
        zipUrl: URL.createObjectURL(zipBlob),
        succeeded: res.succeeded,
        failed: res.failed,
      };
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') throw err;
    }
  }
  throwIfAborted(signal);
  const res = await batchProcessImagesOp(items, opts, report);
  throwIfAborted(signal);
  const zipBlob = new Blob([res.zipBytes], { type: 'application/zip' });
  return {
    zipBlob,
    zipUrl: URL.createObjectURL(zipBlob),
    succeeded: res.succeeded,
    failed: res.failed,
  };
}

export async function convertImagesToSinglePdf(files: File[]): Promise<Blob> {
  const doc = await PDFDocument.create();
  for (const file of files) {
    const res = await compressOrConvertImage(file, { format: 'jpeg', quality: 0.9 });
    URL.revokeObjectURL(res.url);
    const bytes = await res.blob.arrayBuffer();
    const img = await doc.embedJpg(bytes);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  const out = await doc.save();
  return new Blob([new Uint8Array(out).buffer], { type: 'application/pdf' });
}
