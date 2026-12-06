/**
 * MUXARO Client-Native Image Processing Engine
 * Executes 100% locally via HTML5 Canvas, ImageBitmap, SubtleCrypto, JSZip, and PDF-Lib.
 * Zero server uploads for standard image workflows.
 */

import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';

export type ImageTargetFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'bmp';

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

export async function compressOrConvertImage(
  file: File,
  opts: {
    format: ImageTargetFormat;
    quality?: number; // 0.1..1.0
    maxWidth?: number;
    maxHeight?: number;
    backgroundFill?: string;
    paletteColors?: number;
  }
): Promise<ProcessedImageResult> {
  const t0 = performance.now();
  const decoded = await decodeImageFile(file);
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

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (opts.format === 'jpeg' || opts.backgroundFill) {
      ctx.fillStyle = opts.backgroundFill || '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    decoded.drawTo(ctx, 0, 0, targetW, targetH);

    // Optional PNG color palette quantization (median quantization bucket reduction)
    if (opts.paletteColors && opts.paletteColors >= 2 && opts.paletteColors <= 128) {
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

    const blob = await canvasToBlob(canvas, opts.format, opts.quality ?? 0.84);
    const ext = opts.format === 'jpeg' ? 'jpg' : opts.format;
    const deltaPct = file.size > 0 ? Math.round(((blob.size - file.size) / file.size) * 100) : 0;
    const summary = `${targetW}×${targetH} ${ext.toUpperCase()} (${deltaPct <= 0 ? `${Math.abs(deltaPct)}% smaller` : `+${deltaPct}%`})`;
    return finalizeResult(blob, `${sanitizeStem(file.name)}.${ext}`, file.size, targetW, targetH, t0, summary);
  } finally {
    decoded.cleanup();
  }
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
  }
): Promise<ProcessedImageResult> {
  const t0 = performance.now();
  const decoded = await decodeImageFile(file);
  try {
    const cr = opts.cropRectNorm || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.max(0, Math.round(cr.x * decoded.width));
    const sy = Math.max(0, Math.round(cr.y * decoded.height));
    const sw = Math.max(1, Math.min(decoded.width - sx, Math.round(cr.w * decoded.width)));
    const sh = Math.max(1, Math.min(decoded.height - sy, Math.round(cr.h * decoded.height)));

    const rot = opts.rotateDeg ?? 0;
    const swap = rot === 90 || rot === 270;
    const baseW = opts.targetWidth && opts.targetWidth > 0 ? Math.round(opts.targetWidth) : swap ? sh : sw;
    const baseH = opts.targetHeight && opts.targetHeight > 0 ? Math.round(opts.targetHeight) : swap ? sw : sh;
    const pad = Math.max(0, Math.round(opts.padPx || 0));

    const canvas = document.createElement('canvas');
    canvas.width = baseW + pad * 2;
    canvas.height = baseH + pad * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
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

    const fmt = opts.format || (file.type === 'image/png' ? 'png' : 'jpeg');
    const ext = fmt === 'jpeg' ? 'jpg' : fmt;
    const blob = await canvasToBlob(canvas, fmt, opts.quality ?? 0.9);
    return finalizeResult(
      blob,
      `${sanitizeStem(file.name)}-edited.${ext}`,
      file.size,
      canvas.width,
      canvas.height,
      t0,
      `Output ${canvas.width}×${canvas.height} (${rot ? `rotated ${rot}°` : 'transformed'})`
    );
  } finally {
    decoded.cleanup();
  }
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
  }
): Promise<ProcessedImageResult> {
  const t0 = performance.now();
  const decoded = await decodeImageFile(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const filters: string[] = [];
    if ((opts.brightnessPct ?? 100) !== 100) filters.push(`brightness(${opts.brightnessPct}%)`);
    if ((opts.contrastPct ?? 100) !== 100) filters.push(`contrast(${opts.contrastPct}%)`);
    if ((opts.saturatePct ?? 100) !== 100) filters.push(`saturate(${opts.saturatePct}%)`);
    if (opts.blurPx && opts.blurPx > 0) filters.push(`blur(${opts.blurPx}px)`);
    if (opts.grayscale) filters.push('grayscale(100%)');
    if (opts.sepia) filters.push('sepia(100%)');
    if (filters.length) ctx.filter = filters.join(' ');
    decoded.drawTo(ctx, 0, 0, canvas.width, canvas.height);
    ctx.filter = 'none';

    // 3x3 unsharp-mask convolution kernel
    const sharp = Math.max(0, Math.min(1, opts.sharpenAmount || 0));
    if (sharp > 0.02) {
      const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const out = ctx.createImageData(canvas.width, canvas.height);
      const w = canvas.width;
      const h = canvas.height;
      const sd = src.data;
      const od = out.data;
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 4;
          if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
            od[i] = sd[i]; od[i + 1] = sd[i + 1]; od[i + 2] = sd[i + 2]; od[i + 3] = sd[i + 3];
            continue;
          }
          for (let c = 0; c < 3; c += 1) {
            const center = sd[i + c] * 5;
            const neighbors =
              sd[((y - 1) * w + x) * 4 + c] +
              sd[((y + 1) * w + x) * 4 + c] +
              sd[(y * w + (x - 1)) * 4 + c] +
              sd[(y * w + (x + 1)) * 4 + c];
            const val = sd[i + c] * (1 - sharp) + (center - neighbors) * sharp;
            od[i + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
          }
          od[i + 3] = sd[i + 3];
        }
      }
      ctx.putImageData(out, 0, 0);
    }

    if (opts.watermarkText?.trim()) {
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

    const fmt = opts.format || (file.type === 'image/png' ? 'png' : 'webp');
    const ext = fmt === 'jpeg' ? 'jpg' : fmt;
    const blob = await canvasToBlob(canvas, fmt, opts.quality ?? 0.9);
    return finalizeResult(blob, `${sanitizeStem(file.name)}-adjusted.${ext}`, file.size, canvas.width, canvas.height, t0, 'Applied color, sharpen & watermark locally');
  } finally {
    decoded.cleanup();
  }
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
  }
): Promise<ProcessedImageResult> {
  const t0 = performance.now();
  const decoded = await decodeImageFile(file);
  try {
    const w = decoded.width;
    const h = decoded.height;
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) throw new Error('Canvas 2D context unavailable.');
    decoded.drawTo(srcCtx, 0, 0, w, h);

    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = w;
    fgCanvas.height = h;
    const fgCtx = fgCanvas.getContext('2d');
    if (!fgCtx) throw new Error('Canvas 2D context unavailable.');
    fgCtx.drawImage(srcCanvas, 0, 0);

    let usedNeural = false;
    if (opts.engine === 'ai-neural') {
      try {
        const { pipeline, env } = await import('@huggingface/transformers');
        env.allowLocalModels = false;
        const segmenter = await (pipeline as any)('background-removal', 'briaai/RMBG-1.4');
        const dataUrl = srcCanvas.toDataURL('image/png');
        const outImg = await segmenter(dataUrl);
        const maskRaw = Array.isArray(outImg) ? outImg[0] : outImg;
        if (maskRaw && typeof maskRaw.toCanvas === 'function') {
          const maskedCanvas = maskRaw.toCanvas();
          fgCtx.clearRect(0, 0, w, h);
          fgCtx.drawImage(maskedCanvas, 0, 0, w, h);
          usedNeural = true;
        }
      } catch {
        /* graceful fallback to Smart Perimeter Matte if offline or model blocked */
      }
    }

    if (!usedNeural) {
      const img = fgCtx.getImageData(0, 0, w, h);
      const d = img.data;
      const tol = Math.max(5, Math.min(140, opts.tolerance ?? 34));
      const feather = Math.max(0, Math.min(45, opts.feather ?? 14));

      let bgR = 255, bgG = 255, bgB = 255;
      if (opts.targetHex && /^#?[0-9a-f]{6}$/i.test(opts.targetHex.trim())) {
        const hex = opts.targetHex.trim().replace('#', '');
        bgR = parseInt(hex.slice(0, 2), 16);
        bgG = parseInt(hex.slice(2, 4), 16);
        bgB = parseInt(hex.slice(4, 6), 16);
      } else {
        // 16-point perimeter sampling (median-like robust center around edge colors)
        const samples: Array<[number, number, number]> = [];
        for (let i = 0; i < 4; i += 1) {
          const x = Math.min(w - 1, Math.floor((i / 3) * (w - 1)));
          const y = Math.min(h - 1, Math.floor((i / 3) * (h - 1)));
          for (const idx of [x, (h - 1) * w + x, y * w, y * w + (w - 1)]) {
            const p = idx * 4;
            samples.push([d[p], d[p + 1], d[p + 2]]);
          }
        }
        const rs = samples.map((s) => s[0]).sort((a, b) => a - b);
        const gs = samples.map((s) => s[1]).sort((a, b) => a - b);
        const bs = samples.map((s) => s[2]).sort((a, b) => a - b);
        const mid = Math.floor(samples.length / 2);
        bgR = rs[mid];
        bgG = gs[mid];
        bgB = bs[mid];
      }

      const total = w * h;
      const visited = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;

      const distAt = (idx: number) => {
        const p = idx * 4;
        return Math.hypot(d[p] - bgR, d[p + 1] - bgG, d[p + 2] - bgB);
      };

      const seed = (idx: number) => {
        if (visited[idx]) return;
        if (distAt(idx) <= tol + feather) {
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

      while (head < tail) {
        const idx = queue[head++];
        const dist = distAt(idx);
        const p = idx * 4;
        if (dist <= tol) {
          d[p + 3] = 0;
        } else {
          const ratio = (dist - tol) / Math.max(1, feather);
          const alpha = Math.round(d[p + 3] * Math.max(0, Math.min(1, ratio)));
          d[p + 3] = alpha;
          // Color decontamination on semi-transparent boundary pixels to remove halo fringe
          if (opts.decontaminate !== false && alpha > 0 && alpha < 235) {
            const aNorm = alpha / 255;
            d[p] = Math.min(255, Math.max(0, Math.round((d[p] - (1 - aNorm) * bgR) / aNorm)));
            d[p + 1] = Math.min(255, Math.max(0, Math.round((d[p + 1] - (1 - aNorm) * bgG) / aNorm)));
            d[p + 2] = Math.min(255, Math.max(0, Math.round((d[p + 2] - (1 - aNorm) * bgB) / aNorm)));
          }
        }
        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) seed(idx - 1);
        if (x < w - 1) seed(idx + 1);
        if (y > 0) seed(idx - w);
        if (y < h - 1) seed(idx + w);
      }

      fgCtx.putImageData(img, 0, 0);
    }

    // Compose backdrop (Transparent, Solid, Studio Gradient, or Portrait Depth Blur) + optional Drop Shadow
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('Canvas 2D context unavailable.');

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
      outCtx.drawImage(srcCanvas, 0, 0);
      outCtx.restore();
    }

    if (opts.dropShadow) {
      outCtx.save();
      outCtx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      outCtx.shadowBlur = Math.max(8, Math.round(Math.min(w, h) * 0.035));
      outCtx.shadowOffsetY = Math.max(4, Math.round(Math.min(w, h) * 0.015));
      outCtx.drawImage(fgCanvas, 0, 0);
      outCtx.restore();
    } else {
      outCtx.drawImage(fgCanvas, 0, 0);
    }

    const blob = await canvasToBlob(outCanvas, 'png', 1);
    const label = usedNeural ? 'AI Neural Subject Cutout' : 'Edge-Decontaminated Smart Cutout';
    return finalizeResult(blob, `${sanitizeStem(file.name)}-cutout.png`, file.size, w, h, t0, `${label} (${bMode})`);
  } finally {
    decoded.cleanup();
  }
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

export async function stripImageExifClean(file: File, targetFormat?: ImageTargetFormat): Promise<ProcessedImageResult> {
  const t0 = performance.now();
  const decoded = await decodeImageFile(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    decoded.drawTo(ctx, 0, 0, decoded.width, decoded.height);
    const fmt = targetFormat || (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpeg');
    const ext = fmt === 'jpeg' ? 'jpg' : fmt;
    const blob = await canvasToBlob(canvas, fmt, 0.92);
    return finalizeResult(
      blob,
      `${sanitizeStem(file.name)}-clean.${ext}`,
      file.size,
      decoded.width,
      decoded.height,
      t0,
      'Re-encoded cleanly without EXIF, GPS, or XMP chunks'
    );
  } finally {
    decoded.cleanup();
  }
}

export async function extractImagePalette(file: File, maxColors = 6): Promise<PaletteSwatch[]> {
  const decoded = await decodeImageFile(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 96 / Math.max(1, decoded.width, decoded.height));
    canvas.width = Math.max(8, Math.round(decoded.width * scale));
    canvas.height = Math.max(8, Math.round(decoded.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    decoded.drawTo(ctx, 0, 0, canvas.width, canvas.height);

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
    let totalOpaque = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 96) continue;
      totalOpaque += 1;
      const qr = (data[i] >> 4) << 4;
      const qg = (data[i + 1] >> 4) << 4;
      const qb = (data[i + 2] >> 4) << 4;
      const key = `${qr},${qg},${qb}`;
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
      const tooClose = picked.some((p) => Math.hypot(p.r - avgR, p.g - avgG, p.b - avgB) < 38);
      if (!tooClose) picked.push({ r: avgR, g: avgG, b: avgB, count: item.count });
      if (picked.length >= maxColors) break;
    }

    return picked.map(({ r, g, b, count }) => {
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
      const rn = r / 255, gn = g / 255, bn = b / 255;
      const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
      const l = (max + min) / 2;
      let h = 0, s = 0;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
        h /= 6;
      }
      return {
        hex,
        rgb: [r, g, b],
        hsl: `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
        ratioPct: totalOpaque > 0 ? Math.max(1, Math.round((count / totalOpaque) * 100)) : 0,
      };
    });
  } finally {
    decoded.cleanup();
  }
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
  const t0 = performance.now();
  const decoded = await decodeImageFile(file);
  try {
    const maxDim = Math.max(24, Math.min(128, opts.gridSize ?? 64));
    const scale = Math.min(1, maxDim / Math.max(1, decoded.width, decoded.height));
    const w = Math.max(8, Math.round(decoded.width * scale));
    const h = Math.max(8, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    decoded.drawTo(ctx, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h).data;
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
    const blob = new Blob([svgText], { type: 'image/svg+xml' });
    return {
      ...finalizeResult(blob, `${sanitizeStem(file.name)}.svg`, file.size, w, h, t0, `Vectorized ${w}×${h} run-length SVG (${colorPaths.size} palette paths)`),
      svgText,
    };
  } finally {
    decoded.cleanup();
  }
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
  const [a, b] = await Promise.all([decodeImageFile(fileA), decodeImageFile(fileB)]);
  try {
    const w = Math.max(a.width, b.width);
    const h = Math.max(a.height, b.height);
    const makeData = (dec: Awaited<ReturnType<typeof decodeImageFile>>) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const cx = c.getContext('2d')!;
      dec.drawTo(cx, 0, 0, w, h);
      return cx.getImageData(0, 0, w, h).data;
    };
    const da = makeData(a);
    const db = makeData(b);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d')!;
    const outImg = outCtx.createImageData(w, h);
    const od = outImg.data;
    let diffPixels = 0;

    for (let i = 0; i < da.length; i += 4) {
      const delta = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
      if (delta > 12) {
        diffPixels += 1;
        od[i] = 225; od[i + 1] = 29; od[i + 2] = 72; od[i + 3] = 235;
      } else {
        const lum = Math.round((da[i] + da[i + 1] + da[i + 2]) / 3);
        od[i] = lum; od[i + 1] = lum; od[i + 2] = lum; od[i + 3] = 110;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    const diffBlob = await canvasToBlob(outCanvas, 'png', 1);
    const diffPercent = Math.round((diffPixels / Math.max(1, w * h)) * 10000) / 100;
    return { diffPercent, diffBlob, diffUrl: URL.createObjectURL(diffBlob), width: w, height: h };
  } finally {
    a.cleanup();
    b.cleanup();
  }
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
  onProgress?: (pct: number) => void
): Promise<{
  zipBlob: Blob;
  zipUrl: string;
  succeeded: number;
  failed: Array<{ name: string; error: string }>;
}> {
  const zip = new JSZip();
  let succeeded = 0;
  const failed: Array<{ name: string; error: string }> = [];
  const usedNames = new Set<string>();

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    try {
      const res = await compressOrConvertImage(f, {
        format: opts.format,
        quality: opts.quality,
        maxWidth: opts.maxWidth,
      });
      URL.revokeObjectURL(res.url);
      let outName = res.fileName;
      let suffix = 2;
      while (usedNames.has(outName.toLowerCase())) {
        const dot = res.fileName.lastIndexOf('.');
        outName = `${res.fileName.slice(0, dot)}-${suffix}${res.fileName.slice(dot)}`;
        suffix += 1;
      }
      usedNames.add(outName.toLowerCase());
      zip.file(outName, res.blob);
      succeeded += 1;
    } catch (e: any) {
      failed.push({ name: f.name, error: e?.message || 'Decode failed' });
    }
    onProgress?.(Math.round(((i + 1) / Math.max(1, files.length)) * 95));
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  onProgress?.(100);
  return { zipBlob, zipUrl: URL.createObjectURL(zipBlob), succeeded, failed };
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
