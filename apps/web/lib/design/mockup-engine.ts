export interface SvgSafetyReport {
  safe: boolean;
  warnings: string[];
  sanitizedSvg: string;
  width: string;
  height: string;
  viewBox: string;
  elementCount: number;
}

export function inspectAndSanitizeSvg(rawSvg: string, minify = false): SvgSafetyReport {
  const warnings: string[] = [];
  if (/<script\b/i.test(rawSvg)) warnings.push('Removed executable <script> tags.');
  if (/\son[a-z]+\s*=/i.test(rawSvg)) warnings.push('Removed inline on* event handlers.');
  if (/javascript:|data:text\/html/i.test(rawSvg)) warnings.push('Removed dangerous URI schemes.');
  if (/href\s*=\s*["']https?:/i.test(rawSvg)) warnings.push('External http(s) SVG reference flagged.');

  let cleaned = rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, '');

  if (minify) {
    cleaned = cleaned
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s*(metadata|inkscape:[a-z-]+|sodipodi:[a-z-]+)\s*=\s*("[^"]*"|'[^']*')/gi, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  const widthMatch = cleaned.match(/\bwidth\s*=\s*["']([^"']+)["']/i);
  const heightMatch = cleaned.match(/\bheight\s*=\s*["']([^"']+)["']/i);
  const viewBoxMatch = cleaned.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  const tags = cleaned.match(/<[a-zA-Z][a-zA-Z0-9:-]*\b/g) ?? [];

  return {
    safe: warnings.length === 0,
    warnings,
    sanitizedSvg: cleaned,
    width: widthMatch?.[1] ?? 'auto',
    height: heightMatch?.[1] ?? 'auto',
    viewBox: viewBoxMatch?.[1] ?? 'none',
    elementCount: tags.length,
  };
}

/**
 * Encodes one or more PNG-encoded icon payloads into a standard binary Windows `.ico` container.
 */
export function encodePngBuffersToIco(entries: { width: number; height: number; pngBytes: Uint8Array }[]): Uint8Array {
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let dataOffset = headerSize + count * dirEntrySize;
  const totalBytes = dataOffset + entries.reduce((sum, e) => sum + e.pngBytes.length, 0);
  const buffer = new Uint8Array(totalBytes);
  const view = new DataView(buffer.buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, count, true);

  entries.forEach((entry, idx) => {
    const off = headerSize + idx * dirEntrySize;
    buffer[off] = entry.width >= 256 ? 0 : entry.width;
    buffer[off + 1] = entry.height >= 256 ? 0 : entry.height;
    buffer[off + 2] = 0; // palette count
    buffer[off + 3] = 0; // reserved
    view.setUint16(off + 4, 1, true); // color planes
    view.setUint16(off + 6, 32, true); // bits per pixel
    view.setUint32(off + 8, entry.pngBytes.length, true);
    view.setUint32(off + 12, dataOffset, true);
    buffer.set(entry.pngBytes, dataOffset);
    dataOffset += entry.pngBytes.length;
  });

  return buffer;
}

export async function renderLetterFaviconCanvas(
  glyph: string,
  bgColor: string,
  fgColor: string,
  size = 128,
  roundedPct = 22
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');
  const radius = (size * roundedPct) / 100;
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, radius);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(size * 0.56)}px system-ui, sans-serif`;
  ctx.fillText((glyph || 'M').slice(0, 2), size / 2, size / 2 + size * 0.03);
  return canvas;
}

export async function canvasToPngUint8Array(canvas: HTMLCanvasElement, targetSize?: number): Promise<Uint8Array> {
  const src =
    targetSize && (canvas.width !== targetSize || canvas.height !== targetSize)
      ? (() => {
          const c = document.createElement('canvas');
          c.width = targetSize;
          c.height = targetSize;
          const ctx = c.getContext('2d');
          ctx?.drawImage(canvas, 0, 0, targetSize, targetSize);
          return c;
        })()
      : canvas;
  const blob = await new Promise<Blob>((resolve, reject) => {
    src.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export type MockupFrameStyle = 'none' | 'browser' | 'macos' | 'windows' | 'phone' | 'laptop';

export async function renderFramedScreenshotCanvas(
  img: HTMLImageElement,
  options: {
    frame: MockupFrameStyle;
    bgFrom: string;
    bgTo: string;
    padding: number;
    radius: number;
    shadowBlur: number;
    caption?: string;
  }
): Promise<HTMLCanvasElement> {
  const pad = Math.max(0, options.padding);
  const chromeTop = options.frame === 'browser' || options.frame === 'macos' || options.frame === 'windows' ? 40 : 0;
  const phoneBezel = options.frame === 'phone' ? 18 : 0;
  const laptopBase = options.frame === 'laptop' ? 28 : 0;
  const innerW = img.naturalWidth || 800;
  const innerH = img.naturalHeight || 500;
  const cardW = innerW + phoneBezel * 2;
  const cardH = innerH + chromeTop + phoneBezel * 2;
  const totalW = cardW + pad * 2;
  const totalH = cardH + pad * 2 + laptopBase + (options.caption ? 42 : 0);

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const grad = ctx.createLinearGradient(0, 0, totalW, totalH);
  grad.addColorStop(0, options.bgFrom);
  grad.addColorStop(1, options.bgTo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, totalW, totalH);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = options.shadowBlur;
  ctx.shadowOffsetY = Math.round(options.shadowBlur * 0.35);

  ctx.fillStyle = options.frame === 'phone' ? '#111827' : '#181a20';
  ctx.beginPath();
  ctx.roundRect(pad, pad, cardW, cardH, options.radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, cardW, cardH, options.radius);
  ctx.clip();

  if (options.frame === 'browser' || options.frame === 'macos' || options.frame === 'windows') {
    ctx.fillStyle = '#1f232c';
    ctx.fillRect(pad, pad, cardW, chromeTop);
    if (options.frame === 'windows') {
      ctx.fillStyle = '#9ca3af';
      ctx.font = '14px sans-serif';
      ctx.fillText('—   □   ✕', pad + cardW - 84, pad + 24);
    } else {
      ['#ef4444', '#f59e0b', '#10b981'].forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(pad + 20 + idx * 18, pad + 20, 5.5, 0, Math.PI * 2);
        ctx.fill();
      });
      if (options.frame === 'browser') {
        ctx.fillStyle = '#111318';
        ctx.beginPath();
        ctx.roundRect(pad + 86, pad + 9, Math.min(340, cardW - 110), 22, 6);
        ctx.fill();
      }
    }
  }

  ctx.drawImage(img, pad + phoneBezel, pad + chromeTop + phoneBezel, innerW, innerH);
  ctx.restore();

  if (options.frame === 'laptop') {
    ctx.fillStyle = '#374151';
    ctx.beginPath();
    ctx.roundRect(Math.max(12, pad - 24), pad + cardH, cardW + 48, 16, 8);
    ctx.fill();
  }

  if (options.caption) {
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(options.caption, totalW / 2, totalH - 18);
  }

  return canvas;
}

export async function stitchImagesGrid(
  images: HTMLImageElement[],
  direction: 'vertical' | 'horizontal',
  gap = 0,
  bgColor = '#0b0c0f'
): Promise<HTMLCanvasElement> {
  if (images.length === 0) throw new Error('Select at least 1 image.');
  const width =
    direction === 'vertical'
      ? Math.max(...images.map((i) => i.naturalWidth))
      : images.reduce((acc, i) => acc + i.naturalWidth, 0) + gap * (images.length - 1);
  const height =
    direction === 'vertical'
      ? images.reduce((acc, i) => acc + i.naturalHeight, 0) + gap * (images.length - 1)
      : Math.max(...images.map((i) => i.naturalHeight));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  let offset = 0;
  for (const img of images) {
    if (direction === 'vertical') {
      ctx.drawImage(img, 0, offset);
      offset += img.naturalHeight + gap;
    } else {
      ctx.drawImage(img, offset, 0);
      offset += img.naturalWidth + gap;
    }
  }
  return canvas;
}

export async function renderCodeCardCanvas(options: {
  code: string;
  title?: string;
  bgFrom: string;
  bgTo: string;
  lineNumbers?: boolean;
}): Promise<HTMLCanvasElement> {
  const lines = options.code.replace(/\t/g, '  ').split('\n').slice(0, 45);
  const maxCols = Math.max(36, ...lines.map((l) => l.length));
  const charW = 8.4;
  const lineH = 22;
  const pad = 44;
  const cardW = Math.min(1200, Math.round(maxCols * charW + 100));
  const cardH = lines.length * lineH + 74;

  const canvas = document.createElement('canvas');
  canvas.width = cardW + pad * 2;
  canvas.height = cardH + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, options.bgFrom);
  grad.addColorStop(1, options.bgTo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(pad, pad, cardW, cardH, 16);
  ctx.fill();
  ctx.restore();

  ['#ef4444', '#f59e0b', '#10b981'].forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(pad + 22 + idx * 18, pad + 22, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });
  if (options.title) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillText(options.title, pad + 88, pad + 26);
  }

  ctx.font = '14px ui-monospace, SFMono-Regular, Menlo, monospace';
  lines.forEach((line, idx) => {
    const y = pad + 62 + idx * lineH;
    if (options.lineNumbers) {
      ctx.fillStyle = '#475569';
      ctx.fillText(String(idx + 1).padStart(2, ' '), pad + 20, y);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(line, pad + (options.lineNumbers ? 56 : 24), y);
  });

  return canvas;
}

export async function packSpriteSheet(
  files: { name: string; img: HTMLImageElement }[],
  padding = 4
): Promise<{ canvas: HTMLCanvasElement; css: string; json: string }> {
  const cols = Math.ceil(Math.sqrt(files.length));
  const cellW = Math.max(32, ...files.map((f) => f.img.naturalWidth)) + padding;
  const cellH = Math.max(32, ...files.map((f) => f.img.naturalHeight)) + padding;
  const rows = Math.ceil(files.length / cols);

  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const frames: Record<string, { x: number; y: number; w: number; h: number }> = {};
  const cssLines: string[] = [`.sprite { background-image: url('sprite.png'); background-repeat: no-repeat; display: inline-block; }`];

  files.forEach((entry, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = col * cellW;
    const y = row * cellH;
    const w = entry.img.naturalWidth;
    const h = entry.img.naturalHeight;
    ctx.drawImage(entry.img, x, y);
    const cleanName = entry.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-');
    frames[cleanName] = { x, y, w, h };
    cssLines.push(`.sprite-${cleanName} { width: ${w}px; height: ${h}px; background-position: -${x}px -${y}px; }`);
  });

  return {
    canvas,
    css: cssLines.join('\n'),
    json: JSON.stringify({ width: canvas.width, height: canvas.height, frames }, null, 2),
  };
}
