/**
 * Honest Browser-Local Image Forensics & Neural Vision Detector
 *
 * Strictly separates:
 * 1. Deterministic Binary Container Audit (exact C2PA/JUMBF, Stable Diffusion, ComfyUI,
 *    Midjourney, Firefly, DALL-E, and real camera EXIF strings read straight from file bytes).
 * 2. Objective Signal-Processing Telemetry (Laplacian smooth-region noise floor, R-G residual
 *    correlation, 8px block seam ratio, 1D FFT high-frequency energy ratio, + Residual Heatmap).
 *    Reports raw measurements only — never invents fake AI percentages from pixel heuristics.
 * 3. Real Vision Transformer ONNX Inference via `@huggingface/transformers`
 *    (`onnx-community/ai-image-detection-ONNX`) running in WebGPU/WASM inside browser memory.
 */

export const NEURAL_IMAGE_MODEL_ID = 'onnx-community/ai-image-detection-ONNX' as const;

export interface ImageContainerAudit {
  format: 'png' | 'jpeg' | 'webp' | 'unknown';
  aiSignaturesFound: string[];
  cameraMarkersFound: string[];
  c2paPresent: boolean;
  softwareTag: string | null;
}

export interface ImagePixelTelemetry {
  width: number;
  height: number;
  flatResidualMeanPx: number;
  rgResidualCorrelation: number;
  gridSeamDiffPct: number;
  fftHighFreqPct: number;
  container: ImageContainerAudit;
  heatmapRgba: Uint8ClampedArray;
}

export interface NeuralImageInferenceResult {
  modelId: string;
  device: 'webgpu' | 'wasm';
  aiProbability: number; // 0..100 from ViT softmax ('FAKE')
  realProbability: number; // 0..100 from ViT softmax ('REAL')
  verdict: 'AI / Synthetic-Leaning (ViT)' | 'Mixed / Uncertain (ViT)' | 'Real / Photo-Leaning (ViT)';
  rawLabel: string;
  elapsedMs: number;
}

const AI_SIGNATURE_RULES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /trainedAlgorithmicMedia/i, label: 'IPTC/C2PA trainedAlgorithmicMedia' },
  { pattern: /\bc2pa\b|jumb/i, label: 'C2PA / JUMBF Content Credentials' },
  { pattern: /Stable Diffusion|Negative prompt:|CFG scale:|Sampler:/i, label: 'Stable Diffusion / Automatic1111 parameters' },
  { pattern: /"class_type"\s*:\s*"KSampler"|ComfyUI/i, label: 'ComfyUI node workflow graph' },
  { pattern: /Midjourney/i, label: 'Midjourney generator tag' },
  { pattern: /DALL[-·\s]?E|OpenAI/i, label: 'OpenAI / DALL-E metadata tag' },
  { pattern: /Adobe Firefly/i, label: 'Adobe Firefly tag' },
  { pattern: /Google\s+Imagen|SynthID/i, label: 'Imagen / SynthID tag' },
  { pattern: /NovelAI|InvokeAI|FLUX\.\d|Black Forest Labs/i, label: 'Diffusion generator tag' },
];

const CAMERA_MARKER_RULES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:Apple|iPhone)\b/i, label: 'Apple iPhone EXIF' },
  { pattern: /\b(?:Canon|EOS\s+[R\d]+)\b/i, label: 'Canon camera EXIF' },
  { pattern: /\b(?:NIKON|Nikon\s+Z|Nikon\s+D)\b/i, label: 'Nikon camera EXIF' },
  { pattern: /\b(?:SONY|ILCE-)\b/i, label: 'Sony Alpha camera EXIF' },
  { pattern: /\b(?:FUJIFILM|X-T\d|X100)\b/i, label: 'Fujifilm camera EXIF' },
  { pattern: /\b(?:Google\s+Pixel|Samsung\s+SM-|LEICA)\b/i, label: 'Smartphone / Leica EXIF' },
  { pattern: /Exif\x00\x00/i, label: 'Binary EXIF header' },
  { pattern: /tiff:Make|exif:ExposureTime|exif:ISOSpeedRatings|LensModel/i, label: 'Optical shutter / ISO / Lens EXIF' },
];

function extractPrintableRuns(bytes: Uint8Array, maxScanBytes = 380_000): string {
  const headLimit = Math.min(bytes.length, maxScanBytes);
  const chunks: string[] = [];
  let current = '';

  const scanSlice = (start: number, end: number) => {
    for (let i = start; i < end; i += 1) {
      const b = bytes[i];
      if ((b >= 0x20 && b <= 0x7e) || b === 0x0a || b === 0x09) {
        current += String.fromCharCode(b);
      } else {
        if (current.length >= 4) chunks.push(current);
        current = '';
      }
    }
    if (current.length >= 4) chunks.push(current);
    current = '';
  };

  scanSlice(0, headLimit);
  if (bytes.length > maxScanBytes) {
    const tailStart = Math.max(headLimit, bytes.length - 120_000);
    scanSlice(tailStart, bytes.length);
  }
  return chunks.join('\n');
}

export function inspectImageContainerBytes(bytes: Uint8Array): ImageContainerAudit {
  let format: ImageContainerAudit['format'] = 'unknown';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    format = 'png';
  } else if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    format = 'jpeg';
  } else if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    format = 'webp';
  }

  const textDump = extractPrintableRuns(bytes);
  const aiSignaturesFound: string[] = [];
  const cameraMarkersFound: string[] = [];

  for (const rule of AI_SIGNATURE_RULES) {
    if (rule.pattern.test(textDump) && !aiSignaturesFound.includes(rule.label)) {
      aiSignaturesFound.push(rule.label);
    }
  }
  for (const rule of CAMERA_MARKER_RULES) {
    if (rule.pattern.test(textDump) && !cameraMarkersFound.includes(rule.label)) {
      cameraMarkersFound.push(rule.label);
    }
  }

  const swMatch = textDump.match(/(?:Software|CreatorTool|tiff:Software)[\x00:=\s>"']+([A-Za-z0-9._\-\s]{3,42})/i);
  const c2paPresent = /\bc2pa\b|jumb|trainedAlgorithmicMedia/i.test(textDump);

  return {
    format,
    aiSignaturesFound,
    cameraMarkersFound,
    c2paPresent,
    softwareTag: swMatch ? swMatch[1].trim() : null,
  };
}

function computeHighFreqSpectralRatio(signal: Float64Array): number {
  const n = signal.length;
  if (n < 16 || (n & (n - 1)) !== 0) return 0;

  const re = new Float64Array(signal);
  const im = new Float64Array(n);

  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let k = 0; k < half; k += 1) {
        const uRe = re[i + k];
        const uIm = im[i + k];
        const vRe = re[i + k + half] * wRe - im[i + k + half] * wIm;
        const vIm = re[i + k + half] * wIm + im[i + k + half] * wRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + half] = uRe - vRe;
        im[i + k + half] = uIm - vIm;
        const nextRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextRe;
      }
    }
  }

  const halfN = n >> 1;
  let totalEnergy = 0;
  let highEnergy = 0;
  const hfCutoff = Math.floor(halfN * 0.45);
  for (let k = 1; k < halfN; k += 1) {
    const magSq = re[k] * re[k] + im[k] * im[k];
    totalEnergy += magSq;
    if (k >= hfCutoff) highEnergy += magSq;
  }

  return totalEnergy > 1e-6 ? highEnergy / totalEnergy : 0;
}

/**
 * Pure descriptive signal-processing audit: returns exact Laplacian residuals, cross-channel
 * correlation, 8px block seam deviation, 1D FFT HF ratio, and thermal residual heatmap.
 */
export function measureImagePixelTelemetry(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  rawFileBytes?: Uint8Array
): ImagePixelTelemetry {
  const container = rawFileBytes
    ? inspectImageContainerBytes(rawFileBytes)
    : { format: 'unknown' as const, aiSignaturesFound: [], cameraMarkersFound: [], c2paPresent: false, softwareTag: null };

  const heatmapRgba = new Uint8ClampedArray(rgba.length);
  if (width < 4 || height < 4) {
    return {
      width,
      height,
      flatResidualMeanPx: 0,
      rgResidualCorrelation: 0,
      gridSeamDiffPct: 0,
      fftHighFreqPct: 0,
      container,
      heatmapRgba,
    };
  }

  let flatSamples = 0;
  let flatResidualSum = 0;
  let gridResidualSum = 0;
  let gridSamples = 0;
  let innerResidualSum = 0;
  let innerSamples = 0;

  let sumRG = 0;
  let sumR2 = 0;
  let sumG2 = 0;
  let corrSamples = 0;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = (y * width + x) * 4;
      const up = ((y - 1) * width + x) * 4;
      const dn = ((y + 1) * width + x) * 4;
      const lf = (y * width + (x - 1)) * 4;
      const rt = (y * width + (x + 1)) * 4;

      const rRes = rgba[idx] - 0.25 * (rgba[up] + rgba[dn] + rgba[lf] + rgba[rt]);
      const gRes = rgba[idx + 1] - 0.25 * (rgba[up + 1] + rgba[dn + 1] + rgba[lf + 1] + rgba[rt + 1]);
      const bRes = rgba[idx + 2] - 0.25 * (rgba[up + 2] + rgba[dn + 2] + rgba[lf + 2] + rgba[rt + 2]);
      const mag = Math.abs(rRes) * 0.33 + Math.abs(gRes) * 0.34 + Math.abs(bRes) * 0.33;

      const heat = Math.min(255, Math.round(mag * 9));
      heatmapRgba[idx] = Math.min(255, Math.round(heat * 1.1));
      heatmapRgba[idx + 1] = Math.min(255, Math.round(heat * 0.72));
      heatmapRgba[idx + 2] = Math.max(24, 180 - Math.round(heat * 0.55));
      heatmapRgba[idx + 3] = 255;

      const gx = Math.abs(rgba[rt + 1] - rgba[lf + 1]);
      const gy = Math.abs(rgba[dn + 1] - rgba[up + 1]);
      if (gx + gy <= 14) {
        flatResidualSum += mag;
        flatSamples += 1;
      }

      if (x % 8 === 0 || y % 8 === 0) {
        gridResidualSum += mag;
        gridSamples += 1;
      } else {
        innerResidualSum += mag;
        innerSamples += 1;
      }

      if (corrSamples < 25_000 && ((x + y) & 1) === 0) {
        sumRG += rRes * gRes;
        sumR2 += rRes * rRes;
        sumG2 += gRes * gRes;
        corrSamples += 1;
      }
    }
  }

  const flatResidualMeanPx =
    flatSamples > 0 ? Math.round((flatResidualSum / flatSamples) * 100) / 100 : 0;
  const rgResidualCorrelation =
    sumR2 > 1e-5 && sumG2 > 1e-5
      ? Math.round(Math.max(-1, Math.min(1, sumRG / Math.sqrt(sumR2 * sumG2))) * 100) / 100
      : 0;
  const gridAvg = gridSamples > 0 ? gridResidualSum / gridSamples : 0;
  const innerAvg = innerSamples > 0 ? innerResidualSum / innerSamples : 0;
  const gridSeamDiffPct =
    innerAvg > 0.05 ? Math.round((Math.abs(gridAvg - innerAvg) / innerAvg) * 100) : 0;

  const fftLen = width >= 128 ? 128 : width >= 64 ? 64 : width >= 32 ? 32 : 16;
  const rowCount = Math.min(8, height);
  let hfSum = 0;
  for (let r = 0; r < rowCount; r += 1) {
    const sy = Math.min(height - 1, Math.floor(((r + 0.5) / rowCount) * height));
    const buf = new Float64Array(fftLen);
    let mean = 0;
    for (let x = 0; x < fftLen; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x / fftLen) * width));
      const idx = (sy * width + sx) * 4;
      const lum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      buf[x] = lum;
      mean += lum;
    }
    mean /= fftLen;
    for (let x = 0; x < fftLen; x += 1) buf[x] -= mean;
    hfSum += computeHighFreqSpectralRatio(buf);
  }
  const fftHighFreqPct = Math.round((hfSum / Math.max(1, rowCount)) * 1000) / 10;

  return {
    width,
    height,
    flatResidualMeanPx,
    rgResidualCorrelation,
    gridSeamDiffPct,
    fftHighFreqPct,
    container,
    heatmapRgba,
  };
}

export function parseImageClassifierOutput(
  output: Array<{ label: string; score: number }> | { label: string; score: number }
): { aiProbability: number; realProbability: number; rawLabel: string } {
  const arr = Array.isArray(output) ? output : [output];
  let fakeScore = 0;
  let realScore = 0;
  let hasFake = false;
  let hasReal = false;

  for (const item of arr) {
    const lbl = (item.label || '').trim().toLowerCase();
    const s = Math.max(0, Math.min(1, Number(item.score) || 0));
    if (lbl === 'fake' || lbl === 'ai' || lbl === 'artificial' || lbl === 'synthetic' || lbl === 'label_1') {
      fakeScore = s;
      hasFake = true;
    } else if (lbl === 'real' || lbl === 'human' || lbl === 'authentic' || lbl === 'label_0') {
      realScore = s;
      hasReal = true;
    }
  }

  if (hasFake && !hasReal) realScore = 1 - fakeScore;
  else if (hasReal && !hasFake) fakeScore = 1 - realScore;
  else if (!hasFake && !hasReal) {
    fakeScore = 0.5;
    realScore = 0.5;
  }

  const total = fakeScore + realScore;
  const aiProbability = total > 0 ? Math.max(0, Math.min(100, Math.round((fakeScore / total) * 100))) : 50;
  return {
    aiProbability,
    realProbability: 100 - aiProbability,
    rawLabel: arr[0]?.label ?? '',
  };
}

type ImageClassifierPipe = (
  input: string,
  opts?: { top_k?: number | null }
) => Promise<Array<{ label: string; score: number }>>;

let imageClassifierPromise: Promise<{ pipe: ImageClassifierPipe; device: 'webgpu' | 'wasm' }> | null = null;

export async function runNeuralImageDetection(
  imageDataUrl: string,
  onProgress?: (info: { status: string; progress?: number; file?: string }) => void
): Promise<NeuralImageInferenceResult> {
  if (typeof window === 'undefined') {
    throw new Error('Neural image detection must run in the browser.');
  }

  if (!imageClassifierPromise) {
    imageClassifierPromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
      const device: 'webgpu' | 'wasm' = hasWebGpu ? 'webgpu' : 'wasm';

      const pipe = await (pipeline as unknown as (
        task: string,
        model: string,
        opts: Record<string, unknown>
      ) => Promise<ImageClassifierPipe>)('image-classification', NEURAL_IMAGE_MODEL_ID, {
        device,
        dtype: 'q8',
        progress_callback: onProgress,
      });
      return { pipe, device };
    })().catch((err) => {
      imageClassifierPromise = null;
      throw err;
    });
  }

  const { pipe, device } = await imageClassifierPromise;
  const t0 = performance.now();
  const raw = await pipe(imageDataUrl, { top_k: 2 });
  const parsed = parseImageClassifierOutput(raw);

  const verdict: NeuralImageInferenceResult['verdict'] =
    parsed.aiProbability >= 65
      ? 'AI / Synthetic-Leaning (ViT)'
      : parsed.aiProbability >= 38
        ? 'Mixed / Uncertain (ViT)'
        : 'Real / Photo-Leaning (ViT)';

  return {
    modelId: NEURAL_IMAGE_MODEL_ID,
    device,
    aiProbability: parsed.aiProbability,
    realProbability: parsed.realProbability,
    verdict,
    rawLabel: parsed.rawLabel,
    elapsedMs: Math.round(performance.now() - t0),
  };
}
