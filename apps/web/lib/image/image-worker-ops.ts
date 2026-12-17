/**
 * Worker-safe Image Processing Operations
 * Uses OffscreenCanvas + createImageBitmap inside Dedicated Web Workers,
 * falling back seamlessly to HTMLCanvasElement when OffscreenCanvas is absent.
 */

import JSZip from 'jszip';

export type ImageTargetFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'bmp';

export interface ImageBinaryResult {
  bytes: ArrayBuffer;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  originalSizeBytes: number;
  width: number;
  height: number;
  elapsedMs: number;
  summary: string;
}

export type ImageOpProgress = (pct: number, stage?: string) => void;

type SurfaceCanvas = OffscreenCanvas | HTMLCanvasElement;
type Surface2DContext = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function createSurface(width: number, height: number): {
  canvas: SurfaceCanvas;
  ctx: Surface2DContext;
  cleanup: () => void;
} {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable.');
    return {
      canvas,
      ctx,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    return {
      canvas,
      ctx,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }
  throw new Error('No 2D Canvas surface available in this runtime.');
}

async function surfaceToBlob(
  canvas: SurfaceCanvas,
  format: ImageTargetFormat,
  quality: number
): Promise<Blob> {
  const mime = getMime(format);
  const clampedQ = format === 'png' ? undefined : Math.max(0.05, Math.min(1, quality));

  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    const blob = await canvas.convertToBlob({ type: mime, quality: clampedQ });
    if (blob && blob.size > 0) return blob;
    throw new Error(`Browser could not encode ${format.toUpperCase()} output.`);
  }

  const htmlCanvas = canvas as HTMLCanvasElement;
  return new Promise<Blob>((resolve, reject) => {
    htmlCanvas.toBlob(
      (b) => {
        if (b && b.size > 0) resolve(b);
        else reject(new Error(`Browser could not encode ${format.toUpperCase()} output.`));
      },
      mime,
      clampedQ
    );
  });
}

export function sanitizeStem(name: string, fallback = 'image'): string {
  const clean = (name || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return clean || fallback;
}

export function getMime(fmt: ImageTargetFormat): string {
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

export async function decodeBlobToBitmap(
  blob: Blob,
  resizeHint?: { maxWidth?: number; maxHeight?: number }
): Promise<{
  width: number;
  height: number;
  drawTo: (
    ctx: Surface2DContext,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    sx?: number,
    sy?: number,
    sw?: number,
    sh?: number
  ) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    let bmp = await createImageBitmap(blob);
    // Hardware-accelerated native decode downscale when shrinking large images
    if (resizeHint && (resizeHint.maxWidth || resizeHint.maxHeight)) {
      let tw = bmp.width;
      let th = bmp.height;
      if (resizeHint.maxWidth && resizeHint.maxWidth > 0 && tw > resizeHint.maxWidth) {
        th = Math.max(1, Math.round((th * resizeHint.maxWidth) / tw));
        tw = resizeHint.maxWidth;
      }
      if (resizeHint.maxHeight && resizeHint.maxHeight > 0 && th > resizeHint.maxHeight) {
        tw = Math.max(1, Math.round((tw * resizeHint.maxHeight) / th));
        th = resizeHint.maxHeight;
      }
      if (tw < bmp.width || th < bmp.height) {
        try {
          const resizedBmp = await createImageBitmap(blob, {
            resizeWidth: tw,
            resizeHeight: th,
            resizeQuality: 'high',
          });
          bmp.close();
          bmp = resizedBmp;
        } catch {
          // Fall back to full bitmap if browser doesn't support resize options on this codec
        }
      }
    }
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
        try {
          bmp.close();
        } catch {}
      },
    };
  }

  if (typeof document === 'undefined') {
    throw new Error('createImageBitmap unavailable inside worker.');
  }

  const objUrl = URL.createObjectURL(blob);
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

async function toBinaryResult(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  width: number,
  height: number,
  t0: number,
  summary: string
): Promise<ImageBinaryResult> {
  const bytes = await blob.arrayBuffer();
  return {
    bytes,
    fileName,
    mimeType: blob.type || 'application/octet-stream',
    sizeBytes: bytes.byteLength,
    originalSizeBytes,
    width,
    height,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    summary,
  };
}

export async function compressOrConvertOp(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  opts: {
    format: ImageTargetFormat;
    quality?: number;
    maxWidth?: number;
    maxHeight?: number;
    backgroundFill?: string;
    paletteColors?: number;
  },
  onProgress?: ImageOpProgress
): Promise<ImageBinaryResult> {
  const t0 = performance.now();
  onProgress?.(12, 'Decoding image bitmap…');
  const decoded = await decodeBlobToBitmap(blob, {
    maxWidth: opts.maxWidth,
    maxHeight: opts.maxHeight,
  });
  try {
    let targetW = decoded.width;
    let targetH = decoded.height;
    if (opts.maxWidth && opts.maxWidth > 0 && targetW > opts.maxWidth) {
      targetH = Math.max(1, Math.round((targetH * opts.maxWidth) / targetW));
      targetW = opts.maxWidth;
    }
    if (opts.maxHeight && opts.maxHeight > 0 && targetH > opts.maxHeight) {
      targetW = Math.max(1, Math.round((targetW * opts.maxHeight) / targetH));
      targetH = opts.maxHeight;
    }

    onProgress?.(36, `Scaling to ${targetW}×${targetH}…`);
    const surf = createSurface(targetW, targetH);
    try {
      const { canvas, ctx } = surf;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (opts.format === 'jpeg' || opts.backgroundFill) {
        ctx.fillStyle = opts.backgroundFill || '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      decoded.drawTo(ctx, 0, 0, targetW, targetH);

      if (opts.paletteColors && opts.paletteColors >= 2 && opts.paletteColors <= 128) {
        onProgress?.(55, 'Quantizing color palette…');
        const levels = Math.max(2, Math.round(Math.cbrt(opts.paletteColors)));
        const step = 255 / (levels - 1);
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          d[i] = Math.round(Math.round(d[i] / step) * step);
          d[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
          d[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
        }
        ctx.putImageData(imgData, 0, 0);
      }

      onProgress?.(78, `Encoding ${opts.format.toUpperCase()}…`);
      const outBlob = await surfaceToBlob(canvas, opts.format, opts.quality ?? 0.84);
      const ext = opts.format === 'jpeg' ? 'jpg' : opts.format;
      const deltaPct =
        originalSizeBytes > 0
          ? Math.round(((outBlob.size - originalSizeBytes) / originalSizeBytes) * 100)
          : 0;
      const summary = `${targetW}×${targetH} ${ext.toUpperCase()} (${
        deltaPct <= 0 ? `${Math.abs(deltaPct)}% smaller` : `+${deltaPct}%`
      })`;
      onProgress?.(100, 'Complete');
      return await toBinaryResult(
        outBlob,
        `${sanitizeStem(fileName)}.${ext}`,
        originalSizeBytes,
        targetW,
        targetH,
        t0,
        summary
      );
    } finally {
      surf.cleanup();
    }
  } finally {
    decoded.cleanup();
  }
}

/**
 * Single-decode in-worker binary search for exact target-KB image compression.
 * Decodes and scales the source image once, then iterates lightweight encode steps.
 */
export async function compressToTargetKbOp(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  opts: {
    format: ImageTargetFormat;
    targetMaxKb: number;
    maxWidth?: number;
    maxHeight?: number;
  },
  onProgress?: ImageOpProgress
): Promise<ImageBinaryResult> {
  const t0 = performance.now();
  const fmt: ImageTargetFormat = opts.format === 'png' ? 'webp' : opts.format;
  const targetBytes = Math.max(8, opts.targetMaxKb) * 1024;
  onProgress?.(10, 'Decoding & scaling once in worker…');
  const decoded = await decodeBlobToBitmap(blob, {
    maxWidth: opts.maxWidth,
    maxHeight: opts.maxHeight,
  });
  try {
    let targetW = decoded.width;
    let targetH = decoded.height;
    if (opts.maxWidth && opts.maxWidth > 0 && targetW > opts.maxWidth) {
      targetH = Math.max(1, Math.round((targetH * opts.maxWidth) / targetW));
      targetW = opts.maxWidth;
    }
    if (opts.maxHeight && opts.maxHeight > 0 && targetH > opts.maxHeight) {
      targetW = Math.max(1, Math.round((targetW * opts.maxHeight) / targetH));
      targetH = opts.maxHeight;
    }
    const surf = createSurface(targetW, targetH);
    try {
      const { canvas, ctx } = surf;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (fmt === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      decoded.drawTo(ctx, 0, 0, targetW, targetH);

      let lo = 0.12;
      let hi = 0.96;
      let bestBlob = await surfaceToBlob(canvas, fmt, 0.72);
      onProgress?.(22, 'Searching target KB quality…');

      for (let step = 0; step < 6; step += 1) {
        const mid = (lo + hi) / 2;
        const probeBlob = await surfaceToBlob(canvas, fmt, mid);
        onProgress?.(25 + Math.round(((step + 1) / 6) * 70), `Tuning quality pass ${step + 1} / 6…`);
        if (probeBlob.size <= targetBytes) {
          bestBlob = probeBlob;
          lo = mid;
        } else {
          if (bestBlob.size > targetBytes && probeBlob.size < bestBlob.size) {
            bestBlob = probeBlob;
          }
          hi = mid;
        }
      }

      const ext = fmt === 'jpeg' ? 'jpg' : fmt;
      const kb = (bestBlob.size / 1024).toFixed(1);
      onProgress?.(100, 'Complete');
      return await toBinaryResult(
        bestBlob,
        `${sanitizeStem(fileName)}-${opts.targetMaxKb}kb.${ext}`,
        originalSizeBytes,
        targetW,
        targetH,
        t0,
        `${targetW}×${targetH} ${ext.toUpperCase()} -> ${kb} KB`
      );
    } finally {
      surf.cleanup();
    }
  } finally {
    decoded.cleanup();
  }
}

export async function resizeAndCropOp(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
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
  onProgress?: ImageOpProgress
): Promise<ImageBinaryResult> {
  const t0 = performance.now();
  onProgress?.(14, 'Decoding image bitmap…');
  const decoded = await decodeBlobToBitmap(blob);
  try {
    const cr = opts.cropRectNorm || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.max(0, Math.round(cr.x * decoded.width));
    const sy = Math.max(0, Math.round(cr.y * decoded.height));
    const sw = Math.max(1, Math.min(decoded.width - sx, Math.round(cr.w * decoded.width)));
    const sh = Math.max(1, Math.min(decoded.height - sy, Math.round(cr.h * decoded.height)));

    const rot = opts.rotateDeg ?? 0;
    const swap = rot === 90 || rot === 270;
    const baseW =
      opts.targetWidth && opts.targetWidth > 0 ? Math.round(opts.targetWidth) : swap ? sh : sw;
    const baseH =
      opts.targetHeight && opts.targetHeight > 0 ? Math.round(opts.targetHeight) : swap ? sw : sh;
    const pad = Math.max(0, Math.round(opts.padPx || 0));

    onProgress?.(45, `Transforming to ${baseW + pad * 2}×${baseH + pad * 2}…`);
    const surf = createSurface(baseW + pad * 2, baseH + pad * 2);
    try {
      const { canvas, ctx } = surf;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (pad > 0 || opts.format === 'jpeg') {
        ctx.fillStyle = opts.padColor || '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      if (rot) ctx.rotate((rot * Math.PI) / 180);
      ctx.scale(opts.flipH ? -1 : 1, opts.flipV ? -1 : 1);
      const drawW = swap ? baseH : baseW;
      const drawH = swap ? baseW : baseH;
      decoded.drawTo(ctx, -drawW / 2, -drawH / 2, drawW, drawH, sx, sy, sw, sh);
      ctx.restore();

      const fmt = opts.format || (blob.type === 'image/png' ? 'png' : 'jpeg');
      const ext = fmt === 'jpeg' ? 'jpg' : fmt;
      onProgress?.(80, `Encoding ${ext.toUpperCase()}…`);
      const outBlob = await surfaceToBlob(canvas, fmt, opts.quality ?? 0.9);
      onProgress?.(100, 'Complete');
      return await toBinaryResult(
        outBlob,
        `${sanitizeStem(fileName)}-edited.${ext}`,
        originalSizeBytes,
        canvas.width,
        canvas.height,
        t0,
        `Output ${canvas.width}×${canvas.height} (${rot ? `rotated ${rot}°` : 'transformed'})`
      );
    } finally {
      surf.cleanup();
    }
  } finally {
    decoded.cleanup();
  }
}

export async function filtersAndWatermarkOp(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  opts: {
    brightnessPct?: number;
    contrastPct?: number;
    saturatePct?: number;
    blurPx?: number;
    sharpenAmount?: number;
    grayscale?: boolean;
    sepia?: boolean;
    watermarkText?: string;
    watermarkOpacity?: number;
    watermarkTiled?: boolean;
    format?: ImageTargetFormat;
    quality?: number;
  },
  onProgress?: ImageOpProgress
): Promise<ImageBinaryResult> {
  const t0 = performance.now();
  onProgress?.(12, 'Decoding image bitmap…');
  const decoded = await decodeBlobToBitmap(blob);
  try {
    const surf = createSurface(decoded.width, decoded.height);
    try {
      const { canvas, ctx } = surf;
      const filters: string[] = [];
      if ((opts.brightnessPct ?? 100) !== 100) filters.push(`brightness(${opts.brightnessPct}%)`);
      if ((opts.contrastPct ?? 100) !== 100) filters.push(`contrast(${opts.contrastPct}%)`);
      if ((opts.saturatePct ?? 100) !== 100) filters.push(`saturate(${opts.saturatePct}%)`);
      if (opts.blurPx && opts.blurPx > 0) filters.push(`blur(${opts.blurPx}px)`);
      if (opts.grayscale) filters.push('grayscale(100%)');
      if (opts.sepia) filters.push('sepia(100%)');
      if (filters.length) ctx.filter = filters.join(' ');
      onProgress?.(30, 'Applying color adjustments…');
      decoded.drawTo(ctx, 0, 0, canvas.width, canvas.height);
      ctx.filter = 'none';

      const sharp = Math.max(0, Math.min(1, opts.sharpenAmount || 0));
      if (sharp > 0.02) {
        onProgress?.(45, 'Running 3×3 sharpen kernel…');
        const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const out = ctx.createImageData(canvas.width, canvas.height);
        const w = canvas.width;
        const h = canvas.height;
        const sd = src.data;
        const od = out.data;
        const stride = w * 4;
        const oneMinus = 1 - sharp;
        const reportEvery = Math.max(64, Math.floor(h / 8));
        // Copy top & bottom boundary rows once
        od.set(sd.subarray(0, stride), 0);
        if (h > 1) od.set(sd.subarray((h - 1) * stride, h * stride), (h - 1) * stride);
        for (let y = 1; y < h - 1; y += 1) {
          const row = y * stride;
          const rowUp = row - stride;
          const rowDn = row + stride;
          od[row] = sd[row]; od[row + 1] = sd[row + 1]; od[row + 2] = sd[row + 2]; od[row + 3] = sd[row + 3];
          const lastCol = row + stride - 4;
          od[lastCol] = sd[lastCol]; od[lastCol + 1] = sd[lastCol + 1]; od[lastCol + 2] = sd[lastCol + 2]; od[lastCol + 3] = sd[lastCol + 3];
          for (let p = row + 4; p < lastCol; p += 4) {
            const pL = p - 4;
            const pR = p + 4;
            const pU = rowUp + (p - row);
            const pD = rowDn + (p - row);
            const r = sd[p] * oneMinus + (sd[p] * 5 - (sd[pU] + sd[pD] + sd[pL] + sd[pR])) * sharp;
            const g = sd[p + 1] * oneMinus + (sd[p + 1] * 5 - (sd[pU + 1] + sd[pD + 1] + sd[pL + 1] + sd[pR + 1])) * sharp;
            const b = sd[p + 2] * oneMinus + (sd[p + 2] * 5 - (sd[pU + 2] + sd[pD + 2] + sd[pL + 2] + sd[pR + 2])) * sharp;
            od[p] = r < 0 ? 0 : r > 255 ? 255 : (r + 0.5) | 0;
            od[p + 1] = g < 0 ? 0 : g > 255 ? 255 : (g + 0.5) | 0;
            od[p + 2] = b < 0 ? 0 : b > 255 ? 255 : (b + 0.5) | 0;
            od[p + 3] = sd[p + 3];
          }
          if (y % reportEvery === 0) {
            onProgress?.(45 + Math.round((y / h) * 30), 'Running sharpen kernel…');
          }
        }
        ctx.putImageData(out, 0, 0);
      }

      if (opts.watermarkText?.trim()) {
        onProgress?.(78, 'Compositing watermark…');
        const text = opts.watermarkText.trim();
        const fontSize = Math.max(16, Math.round(Math.min(canvas.width, canvas.height) * 0.045));
        ctx.save();
        ctx.globalAlpha = Math.max(0.08, Math.min(1, opts.watermarkOpacity ?? 0.35));
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = Math.max(1, fontSize * 0.06);
        ctx.font = `700 ${fontSize}px sans-serif`;
        if (opts.watermarkTiled) {
          const stepX = Math.max(180, ctx.measureText(text).width + 80);
          const stepY = Math.max(110, fontSize * 3);
          ctx.rotate(-0.35);
          for (let wy = -canvas.height; wy < canvas.height * 2; wy += stepY) {
            for (let wx = -canvas.width; wx < canvas.width * 2; wx += stepX) {
              ctx.strokeText(text, wx, wy);
              ctx.fillText(text, wx, wy);
            }
          }
        } else {
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.strokeText(text, canvas.width - 24, canvas.height - 20);
          ctx.fillText(text, canvas.width - 24, canvas.height - 20);
        }
        ctx.restore();
      }

      const fmt = opts.format || (blob.type === 'image/png' ? 'png' : 'webp');
      const ext = fmt === 'jpeg' ? 'jpg' : fmt;
      onProgress?.(88, `Encoding ${ext.toUpperCase()}…`);
      const outBlob = await surfaceToBlob(canvas, fmt, opts.quality ?? 0.9);
      onProgress?.(100, 'Complete');
      return await toBinaryResult(
        outBlob,
        `${sanitizeStem(fileName)}-adjusted.${ext}`,
        originalSizeBytes,
        canvas.width,
        canvas.height,
        t0,
        'Applied color, sharpen & watermark locally'
      );
    } finally {
      surf.cleanup();
    }
  } finally {
    decoded.cleanup();
  }
}

let cachedRmbgSegmenterPromise: Promise<{ segmenter: any; RawImage: any; modelId: string }> | null = null;

async function getRmbgSegmenter(
  onProgress?: (ev: { status?: string; loaded?: number; total?: number; progress?: number }) => void
): Promise<{ segmenter: any; RawImage: any; modelId: string }> {
  if (!cachedRmbgSegmenterPromise) {
    cachedRmbgSegmenterPromise = (async () => {
      const { pipeline, RawImage, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;

      const candidates: Array<{ id: string; opts: Record<string, unknown> }> = [
        { id: 'briaai/RMBG-1.4', opts: { device: 'wasm', dtype: 'q8', progress_callback: onProgress } },
        { id: 'briaai/RMBG-1.4', opts: { progress_callback: onProgress } },
        { id: 'Xenova/modnet', opts: { device: 'wasm', dtype: 'q8', progress_callback: onProgress } },
      ];

      let lastErr: unknown = null;
      for (const cand of candidates) {
        try {
          const segmenter = await (pipeline as any)('image-segmentation', cand.id, cand.opts);
          return { segmenter, RawImage, modelId: cand.id };
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('Failed to load neural segmentation weights.');
    })().catch((err) => {
      cachedRmbgSegmenterPromise = null;
      throw err;
    });
  }
  return cachedRmbgSegmenterPromise;
}

function sampleAlphaBilinear(
  data: Uint8Array | Uint8ClampedArray | Float32Array,
  mw: number,
  mh: number,
  channels: number,
  fx: number,
  fy: number
): number {
  const x0 = Math.max(0, Math.min(mw - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(mh - 1, Math.floor(fy)));
  const x1 = Math.min(mw - 1, x0 + 1);
  const y1 = Math.min(mh - 1, y0 + 1);
  const dx = fx - x0;
  const dy = fy - y0;
  const cOff = channels >= 4 ? 3 : 0;

  const at = (x: number, y: number) => {
    const val = data[(y * mw + x) * channels + cOff] ?? 0;
    return val <= 1 && data instanceof Float32Array ? val * 255 : val;
  };

  const v00 = at(x0, y0);
  const v10 = at(x1, y0);
  const v01 = at(x0, y1);
  const v11 = at(x1, y1);
  const top = v00 * (1 - dx) + v10 * dx;
  const bot = v01 * (1 - dx) + v11 * dx;
  return top * (1 - dy) + bot * dy;
}

function refineAndDecontaminateNeuralMatte(
  rgba: Uint8ClampedArray,
  alphaMask: Uint8Array,
  w: number,
  h: number
): void {
  // 1. Adaptive soft S-curve gate to clean faint bokeh haze while locking crisp edges
  for (let i = 0; i < alphaMask.length; i += 1) {
    const raw = alphaMask[i];
    let refined = raw;
    if (raw <= 18) refined = 0;
    else if (raw >= 238) refined = 255;
    else {
      const t = (raw - 18) / (238 - 18);
      refined = Math.round(255 * (t * t * (3 - 2 * t)));
    }
    alphaMask[i] = refined;
    rgba[i * 4 + 3] = refined;
  }

  // 2. Local background color spill decontamination on semi-transparent boundary pixels
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      const a = alphaMask[idx];
      if (a <= 10 || a >= 234) continue;

      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      let count = 0;
      for (let oy = -3; oy <= 3; oy += 2) {
        const ny = y + oy;
        if (ny < 0 || ny >= h) continue;
        for (let ox = -3; ox <= 3; ox += 2) {
          const nx = x + ox;
          if (nx < 0 || nx >= w) continue;
          const nIdx = ny * w + nx;
          if (alphaMask[nIdx] <= 24) {
            const np = nIdx * 4;
            bgR += rgba[np];
            bgG += rgba[np + 1];
            bgB += rgba[np + 2];
            count += 1;
          }
        }
      }
      if (count > 0) {
        const inv = 1 / count;
        const estR = bgR * inv;
        const estG = bgG * inv;
        const estB = bgB * inv;
        const aNorm = Math.max(0.22, a / 255);
        const p = idx * 4;
        rgba[p] = Math.min(255, Math.max(0, Math.round((rgba[p] - (1 - aNorm) * estR) / aNorm)));
        rgba[p + 1] = Math.min(255, Math.max(0, Math.round((rgba[p + 1] - (1 - aNorm) * estG) / aNorm)));
        rgba[p + 2] = Math.min(255, Math.max(0, Math.round((rgba[p + 2] - (1 - aNorm) * estB) / aNorm)));
      }
    }
  }
}

export async function removeBackgroundOp(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  opts: {
    engine?: 'smart-matte' | 'ai-neural';
    tolerance?: number;
    feather?: number;
    targetHex?: string;
    decontaminate?: boolean;
    backdropMode?: 'transparent' | 'solid' | 'gradient' | 'blur';
    backdropColor?: string;
    backdropColorEnd?: string;
    backdropBlurPx?: number;
    dropShadow?: boolean;
    outputFormat?: 'png' | 'webp';
  },
  onProgress?: ImageOpProgress
): Promise<ImageBinaryResult> {
  const t0 = performance.now();
  onProgress?.(10, 'Decoding source image…');
  const decoded = await decodeBlobToBitmap(blob);
  const w = decoded.width;
  const h = decoded.height;
  const srcSurf = createSurface(w, h);
  const fgSurf = createSurface(w, h);
  const outSurf = createSurface(w, h);

  try {
    let highWater = 0;
    const reportProgress = (pct: number, stage?: string) => {
      highWater = Math.max(highWater, Math.min(100, Math.round(pct)));
      onProgress?.(highWater, stage);
    };

    decoded.drawTo(srcSurf.ctx, 0, 0, w, h);
    fgSurf.ctx.drawImage(srcSurf.canvas as CanvasImageSource, 0, 0);

    let usedModelLabel = 'Edge-Decontaminated Studio Cutout';
    if (opts.engine === 'ai-neural') {
      reportProgress(16, 'Downloading private AI engine (~24–40 MB, one-time)…');
      let loaded: { segmenter: any; RawImage: any; modelId: string };
      try {
        loaded = await getRmbgSegmenter((ev) => {
          if (ev?.status === 'done' || (ev?.status === 'progress' && (ev.progress ?? 0) >= 95)) {
            reportProgress(60, 'Caching private AI engine offline…');
          } else if (ev?.status === 'progress' && typeof ev.progress === 'number') {
            reportProgress(
              16 + Math.round((ev.progress / 100) * 44),
              `Downloading private AI engine (${Math.round(ev.progress)}%, one-time)…`
            );
          }
        });
      } catch (err) {
        throw new Error(
          `Smart auto cutout could not load neural model weights (${
            err instanceof Error ? err.message : 'network error'
          }). Check connection for first-time download or use 'Solid backdrop edge'.`
        );
      }

      reportProgress(66, `Processing your file locally (${loaded.modelId})…`);
      const srcImg = fgSurf.ctx.getImageData(0, 0, w, h);
      const rawInput = new loaded.RawImage(new Uint8ClampedArray(srcImg.data), w, h, 4);
      const out = await loaded.segmenter(rawInput);

      const first = Array.isArray(out) ? out[0] : out;
      const maskObj = first?.mask || first;
      if (!maskObj || !maskObj.data || !maskObj.width || !maskObj.height) {
        throw new Error('Neural segmentation did not return a valid alpha matte.');
      }

      reportProgress(82, 'Refining subject boundaries & removing edge spill…');
      const mw = Number(maskObj.width);
      const mh = Number(maskObj.height);
      const channels = Number(maskObj.channels || 1);
      const maskData = maskObj.data as Uint8Array | Uint8ClampedArray | Float32Array;
      const alphaBuf = new Uint8Array(w * h);

      for (let y = 0; y < h; y += 1) {
        const fy = (y / Math.max(1, h - 1)) * Math.max(0, mh - 1);
        for (let x = 0; x < w; x += 1) {
          const fx = (x / Math.max(1, w - 1)) * Math.max(0, mw - 1);
          alphaBuf[y * w + x] = Math.max(0, Math.min(255, Math.round(sampleAlphaBilinear(maskData, mw, mh, channels, fx, fy))));
        }
      }

      refineAndDecontaminateNeuralMatte(srcImg.data, alphaBuf, w, h);
      fgSurf.ctx.putImageData(srcImg, 0, 0);
      usedModelLabel = `Neural Cutout (${loaded.modelId})`;
    } else {
      reportProgress(28, 'Sampling perimeter backdrop palette…');
      const img = fgSurf.ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const tol = Math.max(5, Math.min(140, opts.tolerance ?? 34));
      const feather = Math.max(0, Math.min(45, opts.feather ?? 14));

      const palette: Array<[number, number, number]> = [];
      if (opts.targetHex && /^#?[0-9a-f]{6}$/i.test(opts.targetHex.trim())) {
        const hex = opts.targetHex.trim().replace('#', '');
        palette.push([parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]);
      } else {
        const rawSamples: Array<[number, number, number]> = [];
        for (let i = 0; i < 8; i += 1) {
          const x = Math.min(w - 1, Math.floor((i / 7) * (w - 1)));
          const y = Math.min(h - 1, Math.floor((i / 7) * (h - 1)));
          for (const idx of [x, (h - 1) * w + x, y * w, y * w + (w - 1)]) {
            const p = idx * 4;
            rawSamples.push([d[p], d[p + 1], d[p + 2]]);
          }
        }
        // Cluster into up to 6 dominant perimeter swatches so studio gradients erase cleanly
        for (const s of rawSamples) {
          if (!palette.some((p) => Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]) < 26)) {
            palette.push(s);
            if (palette.length >= 6) break;
          }
        }
        if (!palette.length) palette.push([255, 255, 255]);
      }

      const total = w * h;
      const visited = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;

      const closestAt = (idx: number): { dist: number; rgb: [number, number, number] } => {
        const p = idx * 4;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        let bestSq = Infinity;
        let bestSw = palette[0];
        for (let sIdx = 0; sIdx < palette.length; sIdx++) {
          const sw = palette[sIdx];
          const dr = r - sw[0];
          const dg = g - sw[1];
          const db = b - sw[2];
          const sq = dr * dr + dg * dg + db * db;
          if (sq < bestSq) {
            bestSq = sq;
            bestSw = sw;
          }
        }
        return { dist: Math.sqrt(bestSq), rgb: bestSw };
      };

      const seedMaxSq = (tol + feather) * (tol + feather);
      const isSeedable = (idx: number): boolean => {
        const p = idx * 4;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        for (let sIdx = 0; sIdx < palette.length; sIdx++) {
          const sw = palette[sIdx];
          const dr = r - sw[0];
          const dg = g - sw[1];
          const db = b - sw[2];
          if (dr * dr + dg * dg + db * db <= seedMaxSq) return true;
        }
        return false;
      };

      const edgeBarrierAt = (x: number, y: number): boolean => {
        if (x <= 0 || x >= w - 1 || y <= 0 || y >= h - 1) return false;
        const pL = (y * w + (x - 1)) * 4;
        const pR = (y * w + (x + 1)) * 4;
        const pU = ((y - 1) * w + x) * 4;
        const pD = ((y + 1) * w + x) * 4;
        const gx = Math.abs(d[pR] - d[pL]) + Math.abs(d[pR + 1] - d[pL + 1]) + Math.abs(d[pR + 2] - d[pL + 2]);
        const gy = Math.abs(d[pD] - d[pU]) + Math.abs(d[pD + 1] - d[pU + 1]) + Math.abs(d[pD + 2] - d[pU + 2]);
        return gx + gy > 165;
      };

      const seed = (idx: number) => {
        if (visited[idx]) return;
        if (isSeedable(idx)) {
          visited[idx] = 1;
          queue[tail++] = idx;
        }
      };

      for (let x = 0; x < w; x += 1) {
        seed(x);
        seed((h - 1) * w + x);
      }
      for (let y = 0; y < h; y += 1) {
        seed(y * w);
        seed(y * w + (w - 1));
      }

      reportProgress(48, 'Feathering & decontaminating studio edges…');
      const reportStep = Math.max(8192, Math.floor(total / 10));
      while (head < tail) {
        const idx = queue[head++];
        const { dist, rgb: sw } = closestAt(idx);
        const p = idx * 4;
        if (dist <= tol) {
          d[p + 3] = 0;
        } else {
          const ratio = (dist - tol) / Math.max(1, feather);
          const alpha = Math.round(d[p + 3] * Math.max(0, Math.min(1, ratio)));
          d[p + 3] = alpha;
          if (opts.decontaminate !== false && alpha > 0 && alpha < 235) {
            const aNorm = alpha / 255;
            d[p] = Math.min(255, Math.max(0, Math.round((d[p] - (1 - aNorm) * sw[0]) / aNorm)));
            d[p + 1] = Math.min(255, Math.max(0, Math.round((d[p + 1] - (1 - aNorm) * sw[1]) / aNorm)));
            d[p + 2] = Math.min(255, Math.max(0, Math.round((d[p + 2] - (1 - aNorm) * sw[2]) / aNorm)));
          }
        }
        const x = idx % w;
        const y = (idx - x) / w;
        if (!edgeBarrierAt(x, y)) {
          if (x > 0) seed(idx - 1);
          if (x < w - 1) seed(idx + 1);
          if (y > 0) seed(idx - w);
          if (y < h - 1) seed(idx + w);
        }

        if (head % reportStep === 0) {
          reportProgress(48 + Math.min(34, Math.round((head / total) * 34)), 'Feathering subject edges…');
        }
      }

      fgSurf.ctx.putImageData(img, 0, 0);
    }

    reportProgress(86, 'Compositing cutout & backdrop…');
    const outCtx = outSurf.ctx;
    const bMode = opts.backdropMode || 'transparent';
    if (bMode === 'solid') {
      outCtx.fillStyle = opts.backdropColor || '#ffffff';
      outCtx.fillRect(0, 0, w, h);
    } else if (bMode === 'gradient') {
      const grad = outCtx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, opts.backdropColor || '#3b82f6');
      grad.addColorStop(1, opts.backdropColorEnd || '#111827');
      outCtx.fillStyle = grad;
      outCtx.fillRect(0, 0, w, h);
    } else if (bMode === 'blur') {
      outCtx.save();
      outCtx.filter = `blur(${Math.max(4, opts.backdropBlurPx ?? 16)}px)`;
      outCtx.drawImage(srcSurf.canvas as CanvasImageSource, 0, 0);
      outCtx.restore();
    }

    if (opts.dropShadow) {
      outCtx.save();
      outCtx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      outCtx.shadowBlur = Math.max(8, Math.round(Math.min(w, h) * 0.035));
      outCtx.shadowOffsetY = Math.max(4, Math.round(Math.min(w, h) * 0.015));
      outCtx.drawImage(fgSurf.canvas as CanvasImageSource, 0, 0);
      outCtx.restore();
    } else {
      outCtx.drawImage(fgSurf.canvas as CanvasImageSource, 0, 0);
    }

    const outFmt = opts.outputFormat === 'webp' ? 'webp' : 'png';
    reportProgress(94, `Encoding ${outFmt.toUpperCase()} cutout…`);
    const outBlob = await surfaceToBlob(outSurf.canvas, outFmt, outFmt === 'webp' ? 0.92 : 1);
    reportProgress(100, 'Complete');
    return await toBinaryResult(
      outBlob,
      `${sanitizeStem(fileName)}-cutout.${outFmt}`,
      originalSizeBytes,
      w,
      h,
      t0,
      `${usedModelLabel} (${bMode})`
    );
  } finally {
    decoded.cleanup();
    srcSurf.cleanup();
    fgSurf.cleanup();
    outSurf.cleanup();
  }
}

export async function batchProcessImagesOp(
  items: Array<{ blob: Blob; name: string; size: number }>,
  opts: { format: ImageTargetFormat; quality: number; maxWidth?: number; stripExif?: boolean },
  onProgress?: ImageOpProgress
): Promise<{
  zipBytes: ArrayBuffer;
  succeeded: number;
  failed: Array<{ name: string; error: string }>;
}> {
  const zip = new JSZip();
  let succeeded = 0;
  const failed: Array<{ name: string; error: string }> = [];
  const usedNames = new Set<string>();

  for (let i = 0; i < items.length; i += 1) {
    const f = items[i];
    try {
      const res = await compressOrConvertOp(f.blob, f.name, f.size, {
        format: opts.format,
        quality: opts.quality,
        maxWidth: opts.maxWidth,
      });
      let outName = res.fileName;
      let suffix = 2;
      while (usedNames.has(outName.toLowerCase())) {
        const dot = res.fileName.lastIndexOf('.');
        outName = `${res.fileName.slice(0, dot)}-${suffix}${res.fileName.slice(dot)}`;
        suffix += 1;
      }
      usedNames.add(outName.toLowerCase());
      zip.file(outName, res.bytes);
      succeeded += 1;
    } catch (e: unknown) {
      failed.push({ name: f.name, error: e instanceof Error ? e.message : 'Decode failed' });
    }
    onProgress?.(
      Math.max(2, Math.round(((i + 1) / Math.max(1, items.length)) * 90)),
      `Processed ${i + 1} / ${items.length} images…`
    );
  }

  const useStore = opts.format === 'jpeg' || opts.format === 'webp' || opts.format === 'avif';
  onProgress?.(91, 'Packaging ZIP archive…');
  const zipBlob = await zip.generateAsync(
    {
      type: 'blob',
      compression: useStore ? 'STORE' : 'DEFLATE',
      ...(useStore ? {} : { compressionOptions: { level: 3 } }),
    },
    (meta) => {
      onProgress?.(91 + Math.round((meta.percent / 100) * 8), 'Packaging ZIP archive…');
    }
  );
  const zipBytes = await zipBlob.arrayBuffer();
  onProgress?.(100, 'Complete');
  return { zipBytes, succeeded, failed };
}

export async function extractImagePaletteOp(
  blob: Blob,
  maxColors = 6
): Promise<Array<{ hex: string; rgb: [number, number, number]; hsl: string; ratioPct: number }>> {
  const decoded = await decodeBlobToBitmap(blob, { maxWidth: 96, maxHeight: 96 });
  try {
    const scale = Math.min(1, 96 / Math.max(1, decoded.width, decoded.height));
    const w = Math.max(8, Math.round(decoded.width * scale));
    const h = Math.max(8, Math.round(decoded.height * scale));
    const surf = createSurface(w, h);
    try {
      decoded.drawTo(surf.ctx, 0, 0, w, h);
      const data = surf.ctx.getImageData(0, 0, w, h).data;
      const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
      let totalOpaque = 0;

      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 96) continue;
        totalOpaque += 1;
        const key = `${(data[i] >> 4) << 4},${(data[i + 1] >> 4) << 4},${(data[i + 2] >> 4) << 4}`;
        const prev = buckets.get(key);
        if (prev) {
          prev.count += 1;
          prev.r += data[i];
          prev.g += data[i + 1];
          prev.b += data[i + 2];
        } else {
          buckets.set(key, { count: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
        }
      }

      const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
      const picked: Array<{ r: number; g: number; b: number; count: number }> = [];
      for (const item of sorted) {
        const avgR = Math.round(item.r / item.count);
        const avgG = Math.round(item.g / item.count);
        const avgB = Math.round(item.b / item.count);
        const tooClose = picked.some(
          (p) => (p.r - avgR) ** 2 + (p.g - avgG) ** 2 + (p.b - avgB) ** 2 < 38 * 38
        );
        if (!tooClose) picked.push({ r: avgR, g: avgG, b: avgB, count: item.count });
        if (picked.length >= maxColors) break;
      }

      return picked.map(({ r, g, b, count }) => {
        const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
        const rn = r / 255, gn = g / 255, bn = b / 255;
        const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
        const l = (max + min) / 2;
        let hue = 0, sat = 0;
        if (max !== min) {
          const d = max - min;
          sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
          hue = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
          hue /= 6;
        }
        return {
          hex,
          rgb: [r, g, b],
          hsl: `hsl(${Math.round(hue * 360)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)`,
          ratioPct: totalOpaque > 0 ? Math.max(1, Math.round((count / totalOpaque) * 100)) : 0,
        };
      });
    } finally {
      surf.cleanup();
    }
  } finally {
    decoded.cleanup();
  }
}

export async function compareImagesDiffOp(
  blobA: Blob,
  blobB: Blob
): Promise<{ diffPercent: number; bytes: ArrayBuffer; width: number; height: number }> {
  const [a, b] = await Promise.all([decodeBlobToBitmap(blobA), decodeBlobToBitmap(blobB)]);
  try {
    const w = Math.max(a.width, b.width);
    const h = Math.max(a.height, b.height);
    const sa = createSurface(w, h);
    const sb = createSurface(w, h);
    const out = createSurface(w, h);
    try {
      a.drawTo(sa.ctx, 0, 0, w, h);
      b.drawTo(sb.ctx, 0, 0, w, h);
      const da = sa.ctx.getImageData(0, 0, w, h).data;
      const db = sb.ctx.getImageData(0, 0, w, h).data;
      const outImg = out.ctx.createImageData(w, h);
      const od = outImg.data;
      let diffPixels = 0;

      for (let i = 0; i < da.length; i += 4) {
        const delta =
          Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
        if (delta > 36) {
          diffPixels += 1;
          od[i] = 225; od[i + 1] = 29; od[i + 2] = 72; od[i + 3] = 235;
        } else {
          const lum = ((da[i] + da[i + 1] + da[i + 2]) / 3) | 0;
          od[i] = lum; od[i + 1] = lum; od[i + 2] = lum; od[i + 3] = 110;
        }
      }
      out.ctx.putImageData(outImg, 0, 0);
      const diffBlob = await surfaceToBlob(out.canvas, 'png', 1);
      const bytes = await diffBlob.arrayBuffer();
      const diffPercent = Math.round((diffPixels / Math.max(1, w * h)) * 10000) / 100;
      return { diffPercent, bytes, width: w, height: h };
    } finally {
      sa.cleanup();
      sb.cleanup();
      out.cleanup();
    }
  } finally {
    a.cleanup();
    b.cleanup();
  }
}

export async function traceImageToSvgOp(
  blob: Blob,
  fileName: string,
  originalSizeBytes: number,
  opts: { gridSize?: number; colorLevels?: number }
): Promise<ImageBinaryResult & { svgText: string }> {
  const t0 = performance.now();
  const maxDim = Math.max(24, Math.min(128, opts.gridSize ?? 64));
  const decoded = await decodeBlobToBitmap(blob, { maxWidth: maxDim, maxHeight: maxDim });
  try {
    const scale = Math.min(1, maxDim / Math.max(1, decoded.width, decoded.height));
    const w = Math.max(8, Math.round(decoded.width * scale));
    const h = Math.max(8, Math.round(decoded.height * scale));
    const surf = createSurface(w, h);
    try {
      decoded.drawTo(surf.ctx, 0, 0, w, h);
      const data = surf.ctx.getImageData(0, 0, w, h).data;
      const step = 255 / Math.max(1, (opts.colorLevels ?? 4) - 1);
      const colorPaths = new Map<string, string[]>();

      for (let y = 0; y < h; y += 1) {
        let x = 0;
        while (x < w) {
          const idx = (y * w + x) * 4;
          if (data[idx + 3] < 128) { x += 1; continue; }
          const r = Math.round(Math.round(data[idx] / step) * step);
          const g = Math.round(Math.round(data[idx + 1] / step) * step);
          const b = Math.round(Math.round(data[idx + 2] / step) * step);
          const hex = `#${[r, g, b].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;
          let runLen = 1;
          while (x + runLen < w) {
            const nIdx = (y * w + x + runLen) * 4;
            if (data[nIdx + 3] < 128) break;
            const nr = Math.round(Math.round(data[nIdx] / step) * step);
            const ng = Math.round(Math.round(data[nIdx + 1] / step) * step);
            const nb = Math.round(Math.round(data[nIdx + 2] / step) * step);
            if (nr !== r || ng !== g || nb !== b) break;
            runLen += 1;
          }
          const list = colorPaths.get(hex) || [];
          list.push(`M${x} ${y}h${runLen}v1h-${runLen}Z`);
          colorPaths.set(hex, list);
          x += runLen;
        }
      }

      const pathTags = Array.from(colorPaths.entries())
        .map(([fill, cmds]) => `<path fill="${fill}" d="${cmds.join('')}"/>`)
        .join('');
      const svgText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${pathTags}</svg>`;
      const svgBlob = new Blob([svgText], { type: 'image/svg+xml' });
      const res = await toBinaryResult(
        svgBlob,
        `${sanitizeStem(fileName)}.svg`,
        originalSizeBytes,
        w,
        h,
        t0,
        `Vectorized ${w}×${h} run-length SVG (${colorPaths.size} palette paths)`
      );
      return { ...res, svgText };
    } finally {
      surf.cleanup();
    }
  } finally {
    decoded.cleanup();
  }
}
