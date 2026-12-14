/**
 * Browser-Local PDF Dark Mode & Saturation-Aware Photo Classifier Engine
 *
 * Outperforms naive 255-RGB inversion by:
 * 1. Detecting embedded photos and rich charts via spatial block saturation & tonal diversity
 *    (inspired by pdf-dark) with morphological border dilation + smooth feather blending.
 * 2. Preserving hue on colored text, diagrams, links, and syntax blocks via HSL lightness mapping.
 * 3. Mapping neutral page paper and ink cleanly onto Okular-style customizable accessibility
 *    color themes (Obsidian OLED, Matte Charcoal, Warm Paper, Abyssal Green, Sepia Amber,
 *    High Contrast, or custom Background + Ink hex values).
 */

export type PdfDarkThemeId =
  | 'obsidian'
  | 'charcoal'
  | 'warm-paper'
  | 'abyssal-green'
  | 'sepia-amber'
  | 'high-contrast'
  | 'custom';

export interface PdfDarkThemePreset {
  id: Exclude<PdfDarkThemeId, 'custom'>;
  name: string;
  subtitle: string;
  bgHex: string;
  fgHex: string;
}

export const PDF_DARK_THEMES: ReadonlyArray<PdfDarkThemePreset> = [
  {
    id: 'obsidian',
    name: 'Obsidian OLED',
    subtitle: 'Deep midnight slate + crisp ice ink',
    bgHex: '#0D1017',
    fgHex: '#EBF0F7',
  },
  {
    id: 'charcoal',
    name: 'Matte Charcoal',
    subtitle: 'Low-glare neutral dark + warm chalk',
    bgHex: '#1B1B19',
    fgHex: '#EFEFE8',
  },
  {
    id: 'warm-paper',
    name: 'Warm Paper Dark',
    subtitle: 'Claude-style warm espresso + bone ink',
    bgHex: '#1B1714',
    fgHex: '#F3ECE2',
  },
  {
    id: 'abyssal-green',
    name: 'Abyssal Green',
    subtitle: 'Forest midnight + botanical mint ink',
    bgHex: '#091512',
    fgHex: '#DCF5EC',
  },
  {
    id: 'sepia-amber',
    name: 'Sepia Amber',
    subtitle: 'Blue-light free amber e-ink night mode',
    bgHex: '#19130C',
    fgHex: '#F5DFB5',
  },
  {
    id: 'high-contrast',
    name: 'Pure High Contrast',
    subtitle: 'True #000 black + #FFF WCAG AAA contrast',
    bgHex: '#000000',
    fgHex: '#FFFFFF',
  },
];

export interface PdfDarkModeOptions {
  themeId?: PdfDarkThemeId;
  bgHex?: string;
  fgHex?: string;
  /** Keep embedded multi-tone photos and colorful charts in natural colors instead of inverting. */
  preservePhotos?: boolean;
  /** Sensitivity 10..80 (higher = classifies more colored/rich blocks as photos). Default 42. */
  photoSensitivity?: number;
  /** Gentle brightness scale (0.75..1.05) on preserved photos to prevent night glare. Default 0.94. */
  photoDim?: number;
  /** Invert HSL lightness while preserving hues on colored headings, code, and diagrams. Default true. */
  huePreserve?: boolean;
  /** Contrast boost 0.85..1.35 applied before mapping text/paper. Default 1.06. */
  contrastBoost?: number;
}

export interface PhotoClassificationResult {
  blockSize: number;
  cols: number;
  rows: number;
  /** 0 = inverted page/text, 1 = preserved photo/chart block (post-dilation). */
  photoMask: Uint8Array;
  photoBlockCount: number;
  photoCoveragePct: number;
}

export interface PdfDarkTransformResult {
  rgba: Uint8ClampedArray;
  classification: PhotoClassificationResult;
}

export function hexToRgbTuple(
  hex: string | undefined,
  fallback: readonly [number, number, number]
): [number, number, number] {
  if (!hex) return [fallback[0], fallback[1], fallback[2]];
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

export function resolvePdfDarkThemeColors(options: PdfDarkModeOptions): {
  bg: [number, number, number];
  fg: [number, number, number];
} {
  const preset =
    options.themeId && options.themeId !== 'custom'
      ? PDF_DARK_THEMES.find((t) => t.id === options.themeId) ?? PDF_DARK_THEMES[0]
      : PDF_DARK_THEMES[0];

  return {
    bg: hexToRgbTuple(options.bgHex ?? preset.bgHex, [13, 16, 23]),
    fg: hexToRgbTuple(options.fgHex ?? preset.fgHex, [235, 240, 247]),
  };
}

function rgbToHsl(rNorm: number, gNorm: number, bNorm: number): [number, number, number] {
  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rNorm) h = (gNorm - bNorm) / d + (gNorm < bNorm ? 6 : 0);
  else if (max === gNorm) h = (bNorm - rNorm) / d + 2;
  else h = (rNorm - gNorm) / d + 4;
  return [h / 6, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 0.5) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0.0001) {
    const v = Math.round(Math.max(0, Math.min(1, l)) * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, h + 1 / 3))) * 255),
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, h))) * 255),
    Math.round(Math.max(0, Math.min(1, hueToRgb(p, q, h - 1 / 3))) * 255),
  ];
}

/**
 * Spatial block saturation + tonal variance classifier.
 * Separates embedded photographs and multi-color figures from white paper, dark body text,
 * and flat single-color vector accents.
 */
export function classifyPhotoBlocks(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: Pick<PdfDarkModeOptions, 'preservePhotos' | 'photoSensitivity'> = {}
): PhotoClassificationResult {
  const blockSize = Math.max(4, Math.min(16, Math.min(width, height)));
  const cols = Math.max(1, Math.ceil(width / blockSize));
  const rows = Math.max(1, Math.ceil(height / blockSize));
  const rawMask = new Uint8Array(cols * rows);

  if (options.preservePhotos === false || width <= 0 || height <= 0) {
    return {
      blockSize,
      cols,
      rows,
      photoMask: rawMask,
      photoBlockCount: 0,
      photoCoveragePct: 0,
    };
  }

  const sensitivity = Math.max(10, Math.min(85, options.photoSensitivity ?? 42));
  // Higher sensitivity lowers saturation and fraction thresholds
  const satThreshold = 0.27 - (sensitivity - 10) * 0.0022;
  const covThreshold = 0.22 - (sensitivity - 10) * 0.0018;
  const step = width * height > 900_000 ? 2 : 1;

  for (let by = 0; by < rows; by += 1) {
    const y0 = by * blockSize;
    const y1 = Math.min(height, y0 + blockSize);
    for (let bx = 0; bx < cols; bx += 1) {
      const x0 = bx * blockSize;
      const x1 = Math.min(width, x0 + blockSize);

      let sampled = 0;
      let colorful = 0;
      let midtone = 0;
      let sumLum = 0;
      let sumLumSq = 0;
      let minHue = 1;
      let maxHue = 0;
      let coloredForHue = 0;

      for (let y = y0; y < y1; y += step) {
        const rowOff = y * width * 4;
        for (let x = x0; x < x1; x += step) {
          const idx = rowOff + x * 4;
          const r = rgba[idx];
          const g = rgba[idx + 1];
          const b = rgba[idx + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const delta = maxC - minC;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const sat = maxC === 0 ? 0 : delta / 255;

          sampled += 1;
          sumLum += lum;
          sumLumSq += lum * lum;

          if (lum > 0.06 && lum < 0.92) {
            midtone += 1;
          }
          if (sat >= satThreshold && lum > 0.06 && lum < 0.94) {
            colorful += 1;
            const [h] = rgbToHsl(r / 255, g / 255, b / 255);
            if (h < minHue) minHue = h;
            if (h > maxHue) maxHue = h;
            coloredForHue += 1;
          }
        }
      }

      if (sampled === 0) continue;
      const colorfulRatio = colorful / sampled;
      const midtoneRatio = midtone / sampled;
      const meanLum = sumLum / sampled;
      const lumVariance = Math.max(0, sumLumSq / sampled - meanLum * meanLum);
      const hueSpread = coloredForHue >= 3 ? maxHue - minHue : 0;

      // Photographic / rich figure heuristic:
      // Either broad multi-hue colorful fill OR dense continuous midtone photo variance
      const isColorfulFigure = colorfulRatio >= covThreshold && (hueSpread > 0.035 || lumVariance > 0.008 || colorfulRatio >= 0.48);
      const isRichGrayscalePhoto = midtoneRatio >= 0.62 && lumVariance >= 0.012 && lumVariance <= 0.12;

      if (isColorfulFigure || isRichGrayscalePhoto) {
        rawMask[by * cols + bx] = 1;
      }
    }
  }

  // 1-step morphological dilation + isolated noise pruning:
  // A single isolated edge block with zero neighbors is ignored unless very strong;
  // connected photo blocks expand 1 block to protect photo edges cleanly.
  const dilated = new Uint8Array(cols * rows);
  for (let by = 0; by < rows; by += 1) {
    for (let bx = 0; bx < cols; bx += 1) {
      let neighbors = 0;
      let hasDirect = false;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = by + dy;
        if (ny < 0 || ny >= rows) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = bx + dx;
          if (nx < 0 || nx >= cols) continue;
          if (rawMask[ny * cols + nx] === 1) {
            neighbors += 1;
            if (dx === 0 && dy === 0) hasDirect = true;
          }
        }
      }
      if (hasDirect || neighbors >= 2) {
        dilated[by * cols + bx] = 1;
      }
    }
  }

  let count = 0;
  for (let i = 0; i < dilated.length; i += 1) {
    if (dilated[i] === 1) count += 1;
  }

  return {
    blockSize,
    cols,
    rows,
    photoMask: dilated,
    photoBlockCount: count,
    photoCoveragePct: dilated.length > 0 ? Math.round((count / dilated.length) * 100) : 0,
  };
}

/**
 * Transform an RGBA canvas buffer into calibrated Dark Mode while preserving photos
 * and hue-accurate vector highlights. Mutates `rgba` in place and returns diagnostics.
 */
export function transformPdfDarkModeRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: PdfDarkModeOptions = {}
): PdfDarkTransformResult {
  const { bg, fg } = resolvePdfDarkThemeColors(options);
  const bgLum = (0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]) / 255;
  const fgLum = (0.299 * fg[0] + 0.587 * fg[1] + 0.114 * fg[2]) / 255;
  const contrast = Math.max(0.8, Math.min(1.4, options.contrastBoost ?? 1.06));
  const photoDim = Math.max(0.7, Math.min(1.05, options.photoDim ?? 0.94));
  const huePreserve = options.huePreserve !== false;

  const classification = classifyPhotoBlocks(rgba, width, height, options);
  const { blockSize, cols, rows, photoMask } = classification;
  const hasPhotos = classification.photoBlockCount > 0;

  for (let y = 0; y < height; y += 1) {
    const byFloat = y / blockSize - 0.5;
    const by0 = Math.max(0, Math.min(rows - 1, Math.floor(byFloat)));
    const by1 = Math.max(0, Math.min(rows - 1, by0 + 1));
    const ty = Math.max(0, Math.min(1, byFloat - by0));

    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];

      let photoWeight = 0;
      if (hasPhotos) {
        const bxFloat = x / blockSize - 0.5;
        const bx0 = Math.max(0, Math.min(cols - 1, Math.floor(bxFloat)));
        const bx1 = Math.max(0, Math.min(cols - 1, bx0 + 1));
        const tx = Math.max(0, Math.min(1, bxFloat - bx0));

        const m00 = photoMask[by0 * cols + bx0];
        const m10 = photoMask[by0 * cols + bx1];
        const m01 = photoMask[by1 * cols + bx0];
        const m11 = photoMask[by1 * cols + bx1];
        const top = m00 + (m10 - m00) * tx;
        const bot = m01 + (m11 - m01) * tx;
        photoWeight = top + (bot - top) * ty;
      }

      if (photoWeight >= 0.995) {
        rgba[idx] = Math.min(255, Math.round(r * photoDim));
        rgba[idx + 1] = Math.min(255, Math.round(g * photoDim));
        rgba[idx + 2] = Math.min(255, Math.round(b * photoDim));
        continue;
      }

      const rNorm = r / 255;
      const gNorm = g / 255;
      const bNorm = b / 255;

      // Perceptual luminance shaped with contrast curve around midtones
      const rawLum = 0.299 * rNorm + 0.587 * gNorm + 0.114 * bNorm;
      const shapedLum = Math.max(0, Math.min(1, 0.5 + (rawLum - 0.5) * contrast));
      const invT = 1 - shapedLum;

      let outR = bg[0] + (fg[0] - bg[0]) * invT;
      let outG = bg[1] + (fg[1] - bg[1]) * invT;
      let outB = bg[2] + (fg[2] - bg[2]) * invT;

      if (huePreserve) {
        const [h, s, l] = rgbToHsl(rNorm, gNorm, bNorm);
        // Preserve hue for chromatic vector text/links/accents without darkening white backgrounds
        if (s > 0.14 && l > 0.04 && l < 0.94) {
          const invertedL = bgLum + (fgLum - bgLum) * (1 - Math.max(0, Math.min(1, l)));
          // Keep vibrant chroma readable against dark backgrounds
          const adjustedS = Math.min(0.92, Math.max(0.24, s * 0.95));
          const [hr, hg, hb] = hslToRgb(h, adjustedS, Math.max(bgLum + 0.08, Math.min(0.86, invertedL)));
          // Smoothly mix neutral ramp and chromatic hue by saturation strength
          const chromaBlend = Math.min(1, (s - 0.14) / 0.26);
          outR = outR + (hr - outR) * chromaBlend;
          outG = outG + (hg - outG) * chromaBlend;
          outB = outB + (hb - outB) * chromaBlend;
        }
      }

      if (photoWeight > 0.005) {
        const pR = Math.min(255, r * photoDim);
        const pG = Math.min(255, g * photoDim);
        const pB = Math.min(255, b * photoDim);
        outR = outR + (pR - outR) * photoWeight;
        outG = outG + (pG - outG) * photoWeight;
        outB = outB + (pB - outB) * photoWeight;
      }

      rgba[idx] = Math.max(0, Math.min(255, Math.round(outR)));
      rgba[idx + 1] = Math.max(0, Math.min(255, Math.round(outG)));
      rgba[idx + 2] = Math.max(0, Math.min(255, Math.round(outB)));
    }
  }

  return { rgba, classification };
}
