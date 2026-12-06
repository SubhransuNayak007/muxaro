export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ColorConversions {
  hex: string;
  rgb: string;
  hsl: string;
  hsv: string;
  oklch: string;
  components: RgbColor;
}

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function parseColorToRgb(input: string): RgbColor {
  const s = input.trim();
  const hexMatch = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let h = hexMatch[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }
  const rgbMatch = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return {
      r: clamp255(Number(rgbMatch[1])),
      g: clamp255(Number(rgbMatch[2])),
      b: clamp255(Number(rgbMatch[3])),
    };
  }
  throw new Error(`Unsupported color format: ${input}`);
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  return `#${[clamp255(r), clamp255(g), clamp255(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`.toLowerCase();
}

export function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToRgb(h: number, sPct: number, lPct: number): RgbColor {
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hh = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hh < 1) [r1, g1, b1] = [c, x, 0];
  else if (hh < 2) [r1, g1, b1] = [x, c, 0];
  else if (hh < 3) [r1, g1, b1] = [0, c, x];
  else if (hh < 4) [r1, g1, b1] = [0, x, c];
  else if (hh < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = l - c / 2;
  return {
    r: clamp255((r1 + m) * 255),
    g: clamp255((g1 + m) * 255),
    b: clamp255((b1 + m) * 255),
  };
}

export function rgbToHsv({ r, g, b }: RgbColor): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s: Math.round(s * 100), v: Math.round(max * 100) };
}

function srgbToLinear(c: number): number {
  const n = c / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
}

export function rgbToOklch({ r, g, b }: RgbColor): { l: number; c: number; h: number } {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);
  const l_ = Math.cbrt(0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl);
  const m_ = Math.cbrt(0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl);
  const s_ = Math.cbrt(0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const C = Math.sqrt(a * a + bk * bk);
  let H = (Math.atan2(bk, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return {
    l: Math.round(L * 1000) / 10,
    c: Math.round(C * 1000) / 1000,
    h: Math.round(H),
  };
}

export function convertColorFormats(input: string): ColorConversions {
  const rgb = parseColorToRgb(input);
  const hsl = rgbToHsl(rgb);
  const hsv = rgbToHsv(rgb);
  const oklch = rgbToOklch(rgb);
  return {
    hex: rgbToHex(rgb),
    rgb: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
    hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
    hsv: `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`,
    oklch: `oklch(${oklch.l}% ${oklch.c} ${oklch.h})`,
    components: rgb,
  };
}

export function computeRelativeLuminance(rgb: RgbColor): number {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeWcagContrast(fgInput: string, bgInput: string): {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
} {
  const fg = computeRelativeLuminance(parseColorToRgb(fgInput));
  const bg = computeRelativeLuminance(parseColorToRgb(bgInput));
  const bright = Math.max(fg, bg);
  const dark = Math.min(fg, bg);
  const ratio = Math.round(((bright + 0.05) / (dark + 0.05)) * 100) / 100;
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaaNormal: ratio >= 7,
    aaaLarge: ratio >= 4.5,
  };
}

export type ColorBlindnessType = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

const CB_MATRICES: Record<ColorBlindnessType, number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

export function simulateColorBlindnessRgb(rgb: RgbColor, kind: ColorBlindnessType): RgbColor {
  const m = CB_MATRICES[kind];
  return {
    r: clamp255(rgb.r * m[0] + rgb.g * m[1] + rgb.b * m[2]),
    g: clamp255(rgb.r * m[3] + rgb.g * m[4] + rgb.b * m[5]),
    b: clamp255(rgb.r * m[6] + rgb.g * m[7] + rgb.b * m[8]),
  };
}

export function generatePaletteHarmonies(baseHex: string): {
  scale: { step: number; hex: string }[];
  complementary: string[];
  analogous: string[];
  triadic: string[];
  splitComplementary: string[];
} {
  const baseHsl = rgbToHsl(parseColorToRgb(baseHex));
  const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
  const lightnessMap = [96, 90, 80, 68, 56, 46, 37, 28, 20, 13];
  const scale = steps.map((step, i) => ({
    step,
    hex: rgbToHex(hslToRgb(baseHsl.h, baseHsl.s, lightnessMap[i])),
  }));
  const shift = (deg: number) => rgbToHex(hslToRgb((baseHsl.h + deg) % 360, baseHsl.s, baseHsl.l));
  return {
    scale,
    complementary: [rgbToHex(parseColorToRgb(baseHex)), shift(180)],
    analogous: [shift(-30), rgbToHex(parseColorToRgb(baseHex)), shift(30)],
    triadic: [rgbToHex(parseColorToRgb(baseHex)), shift(120), shift(240)],
    splitComplementary: [rgbToHex(parseColorToRgb(baseHex)), shift(150), shift(210)],
  };
}

export function generateFluidClampCss(
  minPx: number,
  maxPx: number,
  minVw = 360,
  maxVw = 1280,
  rootPx = 16
): string {
  const minRem = minPx / rootPx;
  const maxRem = maxPx / rootPx;
  const slope = (maxPx - minPx) / Math.max(1, maxVw - minVw);
  const yAxisRem = (minPx - slope * minVw) / rootPx;
  const vwPart = Math.round(slope * 10000) / 100;
  return `clamp(${minRem.toFixed(3)}rem, ${yAxisRem.toFixed(3)}rem + ${vwPart}vw, ${maxRem.toFixed(3)}rem)`;
}

export function generateModularTypeScale(basePx = 16, ratio = 1.25): { name: string; px: number; rem: string }[] {
  const names = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'];
  return names.map((name, idx) => {
    const exp = idx - 2;
    const px = Math.round(basePx * ratio ** exp * 100) / 100;
    return { name, px, rem: `${(px / basePx).toFixed(3)}rem` };
  });
}

export function snapToGrid(valuePx: number, gridBase = 8): { snapped: number; rem: string } {
  const step = Math.max(1, gridBase);
  const snapped = Math.round(valuePx / step) * step;
  return { snapped, rem: `${(snapped / 16).toFixed(3)}rem` };
}

export function computeGoldenRatioSizes(sizePx: number): {
  major: number;
  minor: number;
  stepsUp: number[];
} {
  const phi = 1.61803398875;
  const major = Math.round((sizePx / phi) * 100) / 100;
  const minor = Math.round((sizePx - major) * 100) / 100;
  return {
    major,
    minor,
    stepsUp: [1, 2, 3, 4].map((p) => Math.round(sizePx * phi ** p * 100) / 100),
  };
}

export function computeCssSurfacePreset(kind: 'glassmorphism' | 'neumorphism' | 'neo-brutalism' | 'shadow' | 'blob', options?: {
  color?: string;
  blur?: number;
  opacity?: number;
  radius?: number;
}): string {
  const color = options?.color || '#3b82f6';
  const blur = options?.blur ?? 16;
  const opacity = options?.opacity ?? 0.22;
  const radius = options?.radius ?? 20;

  if (kind === 'glassmorphism') {
    return `background: rgba(255, 255, 255, ${opacity});\nbackdrop-filter: blur(${blur}px);\n-webkit-backdrop-filter: blur(${blur}px);\nborder: 1px solid rgba(255, 255, 255, 0.22);\nborder-radius: ${radius}px;\nbox-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);`;
  }
  if (kind === 'neumorphism') {
    return `background: #e6e9ef;\nborder-radius: ${radius}px;\nbox-shadow: 10px 10px 24px #c5c8ce, -10px -10px 24px #ffffff;`;
  }
  if (kind === 'neo-brutalism') {
    return `background: ${color};\nborder: 3px solid #0b0c0f;\nborder-radius: ${Math.min(12, radius)}px;\nbox-shadow: 6px 6px 0px #0b0c0f;`;
  }
  if (kind === 'blob') {
    return `border-radius: 62% 38% 46% 54% / 60% 44% 56% 40%;\nbackground: linear-gradient(135deg, ${color}, #10b981);`;
  }
  return `box-shadow: 0 2px 6px rgba(0,0,0,0.08), 0 12px 28px rgba(0,0,0,0.16);\nborder-radius: ${radius}px;`;
}

export function generateCssPatternCode(
  kind: 'dots' | 'grid' | 'stripes' | 'checker',
  fgHex: string,
  bgHex: string,
  sizePx = 24
): string {
  const s = Math.max(8, Math.min(120, sizePx));
  if (kind === 'dots') {
    return `background-color: ${bgHex};\nbackground-image: radial-gradient(${fgHex} 1.5px, transparent 1.5px);\nbackground-size: ${s}px ${s}px;`;
  }
  if (kind === 'grid') {
    return `background-color: ${bgHex};\nbackground-image: linear-gradient(to right, ${fgHex}33 1px, transparent 1px), linear-gradient(to bottom, ${fgHex}33 1px, transparent 1px);\nbackground-size: ${s}px ${s}px;`;
  }
  if (kind === 'stripes') {
    return `background-color: ${bgHex};\nbackground-image: repeating-linear-gradient(45deg, ${fgHex}28, ${fgHex}28 ${Math.round(s / 3)}px, transparent ${Math.round(s / 3)}px, transparent ${s}px);`;
  }
  return `background-color: ${bgHex};\nbackground-image: conic-gradient(${fgHex}22 90deg, transparent 90deg 180deg, ${fgHex}22 180deg 270deg, transparent 270deg);\nbackground-size: ${s}px ${s}px;`;
}

export function generateSvgNoiseDataUri(baseFreq = 0.65, opacity = 0.18): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${baseFreq}' numOctaves='3' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)' opacity='${opacity}'/></svg>`;
  return `background-image: url("data:image/svg+xml,${svg}");`;
}

export function simplifyAspectRatio(width: number, height: number): {
  ratioLabel: string;
  megapixels: string;
  decimal: number;
} {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(w, h);
  return {
    ratioLabel: `${w / g}:${h / g}`,
    megapixels: ((w * h) / 1_000_000).toFixed(2),
    decimal: Math.round((w / h) * 1000) / 1000,
  };
}

export function computeDpiPrintDimensions(widthPx: number, heightPx: number, dpi: number): {
  widthInches: number;
  heightInches: number;
  widthMm: number;
  heightMm: number;
} {
  const safeDpi = Math.max(1, dpi);
  const widthInches = Math.round((widthPx / safeDpi) * 100) / 100;
  const heightInches = Math.round((heightPx / safeDpi) * 100) / 100;
  return {
    widthInches,
    heightInches,
    widthMm: Math.round(widthInches * 25.4 * 10) / 10,
    heightMm: Math.round(heightInches * 25.4 * 10) / 10,
  };
}
