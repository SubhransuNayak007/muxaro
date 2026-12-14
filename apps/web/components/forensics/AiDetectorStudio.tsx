'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  FileSearch,
  FileText,
  Image as ImageIcon,
  Loader2,
  ScanText,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import {
  AI_DETECTOR_TEXT_SAMPLES,
  NEURAL_TEXT_MODELS,
  computeStylometricTelemetry,
  runNeuralTextDetection,
  type NeuralSentenceResult,
  type NeuralTextInferenceResult,
  type NeuralTextModelId,
} from '@/lib/forensics/ai-text-detector';
import {
  NEURAL_IMAGE_MODEL_ID,
  measureImagePixelTelemetry,
  runNeuralImageDetection,
  type ImagePixelTelemetry,
  type NeuralImageInferenceResult,
} from '@/lib/forensics/ai-image-detector';

type DetectorTab = 'text' | 'image';

async function decodeImageToRgba(fileBytes: Uint8Array, mimeType: string): Promise<{
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  previewUrl: string;
  dataUrl: string;
}> {
  const copy = new Uint8Array(fileBytes.byteLength);
  copy.set(fileBytes);
  const blob = new Blob([copy.buffer], { type: mimeType || 'image/png' });
  const previewUrl = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
      const w = Math.max(8, Math.round(img.naturalWidth * scale));
      const h = Math.max(8, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(previewUrl);
        reject(new Error('Canvas 2D unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const dataUrl = canvas.toDataURL('image/png');
      resolve({ rgba: data, width: w, height: h, previewUrl, dataUrl });
    };
    img.onerror = () => {
      URL.revokeObjectURL(previewUrl);
      reject(new Error('Unsupported or unreadable image format in this browser.'));
    };
    img.src = previewUrl;
  });
}

async function runImageOcrLocal(fileBytes: Uint8Array, mimeType: string): Promise<{
  text: string;
  confidence: number;
}> {
  const copy = new Uint8Array(fileBytes.byteLength);
  copy.set(fileBytes);
  const blob = new Blob([copy.buffer], { type: mimeType || 'image/png' });
  const { createWorker, OEM } = await import('tesseract.js');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  let hasLocalLang = false;
  try {
    const head = await fetch(`${origin}/vendor/tesseract/lang/eng.traineddata`, { method: 'HEAD' });
    hasLocalLang = head.ok;
  } catch {
    hasLocalLang = false;
  }
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${origin}/vendor/tesseract/worker.min.js`,
    corePath: hasLocalLang
      ? `${origin}/vendor/tesseract/core/`
      : 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/',
    langPath: hasLocalLang
      ? `${origin}/vendor/tesseract/lang/`
      : 'https://tessdata.projectnaptha.com/4.0.0/',
  });
  try {
    const result = await worker.recognize(blob);
    return {
      text: (result.data?.text ?? '').trim(),
      confidence: Math.round(result.data?.confidence ?? 0),
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

function buildDemoImageBlob(kind: 'smooth-gradient' | 'sensor-noise'): Promise<Blob> {
  const w = 320;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const baseR = Math.round(70 + (x / w) * 140);
      const baseG = Math.round(90 + (y / h) * 110);
      const baseB = Math.round(130 + ((x + y) / (w + h)) * 90);
      if (kind === 'sensor-noise') {
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const n1 = ((hash - Math.floor(hash)) - 0.5) * 18;
        const n2 = ((Math.sin(x * 41.1 + y * 17.7) + 1) * 0.5 - 0.5) * 15;
        img.data[idx] = Math.max(0, Math.min(255, Math.round(baseR + n1)));
        img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG + n2)));
        img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB - n1 * 0.8)));
      } else {
        img.data[idx] = baseR;
        img.data[idx + 1] = baseG;
        img.data[idx + 2] = baseB;
      }
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new Promise((res) => canvas.toBlob((b) => res(b!), 'image/png'));
}

export default function AiDetectorStudio({
  siblings,
}: {
  siblings: Array<{ href: string; title: string; tag: string }>;
}) {
  const [activeTab, setActiveTab] = useState<DetectorTab>('text');

  // Text + Real Neural RoBERTa state
  const [textInput, setTextInput] = useState<string>(AI_DETECTOR_TEXT_SAMPLES[0].text);
  const [textModelId, setTextModelId] = useState<NeuralTextModelId>(
    'onnx-community/chatgpt-detector-roberta-ONNX'
  );
  const [neuralTextLoading, setNeuralTextLoading] = useState(false);
  const [neuralTextProgress, setNeuralTextProgress] = useState('');
  const [neuralTextError, setNeuralTextError] = useState('');
  const [neuralTextResult, setNeuralTextResult] = useState<NeuralTextInferenceResult | null>(null);
  const [selectedSentence, setSelectedSentence] = useState<NeuralSentenceResult | null>(null);
  const [textStatus, setTextStatus] = useState('');

  // Image Telemetry + Real ViT ONNX + OCR state
  const [imageName, setImageName] = useState('');
  const [imageBytes, setImageBytes] = useState<Uint8Array | null>(null);
  const [imageMime, setImageMime] = useState('image/png');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [pixelTelemetry, setPixelTelemetry] = useState<ImagePixelTelemetry | null>(null);
  const [neuralImageLoading, setNeuralImageLoading] = useState(false);
  const [neuralImageProgress, setNeuralImageProgress] = useState('');
  const [neuralImageError, setNeuralImageError] = useState('');
  const [neuralImageResult, setNeuralImageResult] = useState<NeuralImageInferenceResult | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<{ text: string; confidence: number } | null>(null);
  const [imageStatus, setImageStatus] = useState('');
  const heatmapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const { telemetry: textTelemetry, sentences: parsedSentences } = useMemo(
    () => computeStylometricTelemetry(textInput),
    [textInput]
  );

  const selectedModelMeta = useMemo(
    () => NEURAL_TEXT_MODELS.find((m) => m.id === textModelId) ?? NEURAL_TEXT_MODELS[0],
    [textModelId]
  );

  const drawHeatmapCanvas = (res: ImagePixelTelemetry) => {
    const canvas = heatmapCanvasRef.current;
    if (!canvas) return;
    canvas.width = res.width;
    canvas.height = res.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const copy = new Uint8ClampedArray(res.heatmapRgba);
    ctx.putImageData(new ImageData(copy, res.width, res.height), 0, 0);
  };

  const inspectImageBytes = async (bytes: Uint8Array, name: string, mime: string) => {
    setImageStatus('');
    setNeuralImageError('');
    setNeuralImageResult(null);
    setOcrResult(null);
    setShowHeatmap(false);
    try {
      const decoded = await decodeImageToRgba(bytes, mime);
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      const telemetry = measureImagePixelTelemetry(decoded.rgba, decoded.width, decoded.height, bytes);
      setImageBytes(bytes);
      setImageName(name);
      setImageMime(mime);
      setImagePreviewUrl(decoded.previewUrl);
      setImageDataUrl(decoded.dataUrl);
      setPixelTelemetry(telemetry);
      setTimeout(() => drawHeatmapCanvas(telemetry), 0);
      setImageStatus(`Measured ${name} (${decoded.width}×${decoded.height}) locally.`);
    } catch (err) {
      setImageStatus(err instanceof Error ? err.message : 'Failed to inspect image.');
    }
  };

  const handleDocumentTextUpload = async (file: File) => {
    setTextStatus('');
    setNeuralTextResult(null);
    setSelectedSentence(null);
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      const { loadPdfJsDocument } = await import('@/lib/pdf/pdf-browser');
      const doc = await loadPdfJsDocument(new Uint8Array(await file.arrayBuffer()));
      try {
        const pages: string[] = [];
        for (let p = 1; p <= Math.min(doc.numPages, 25); p += 1) {
          const page = await doc.getPage(p);
          try {
            const content = await page.getTextContent();
            pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
          } finally {
            page.cleanup();
          }
        }
        setTextInput(pages.join('\n\n'));
        setTextStatus(`Extracted text from ${Math.min(doc.numPages, 25)} PDF page(s) locally.`);
      } finally {
        await doc.destroy().catch(() => {});
      }
      return;
    }
    const content = await file.text();
    setTextInput(content.slice(0, 100_000));
    setTextStatus(`Loaded ${file.name} locally.`);
  };

  const handleRunNeuralText = async () => {
    if (!textInput.trim() || neuralTextLoading) return;
    setNeuralTextLoading(true);
    setNeuralTextError('');
    setNeuralTextProgress('Initializing WebGPU / WASM ONNX runtime…');
    setSelectedSentence(null);
    try {
      const res = await runNeuralTextDetection(textInput, {
        modelId: textModelId,
        onProgress: (info) => {
          if (typeof info.progress === 'number') {
            setNeuralTextProgress(
              `Downloading ONNX weights (${info.file ?? 'model'}): ${Math.round(info.progress)}%`
            );
          } else if (info.status) {
            setNeuralTextProgress(`Runtime: ${info.status}`);
          }
        },
      });
      setNeuralTextResult(res);
      setNeuralTextProgress('');
      setTextStatus(
        `Ran ${selectedModelMeta.name} (${res.device.toUpperCase()}) in ${res.elapsedMs} ms.`
      );
    } catch (err) {
      setNeuralTextProgress('');
      setNeuralTextError(
        err instanceof Error
          ? err.message
          : 'Could not load or run ONNX weights in this browser session.'
      );
    } finally {
      setNeuralTextLoading(false);
    }
  };

  const handleRunNeuralImage = async () => {
    if (!imageDataUrl || neuralImageLoading) return;
    setNeuralImageLoading(true);
    setNeuralImageError('');
    setNeuralImageProgress('Initializing ViT ONNX classifier…');
    try {
      const res = await runNeuralImageDetection(imageDataUrl, (info) => {
        if (typeof info.progress === 'number') {
          setNeuralImageProgress(
            `Downloading ViT ONNX (${info.file ?? 'model'}): ${Math.round(info.progress)}%`
          );
        } else if (info.status) {
          setNeuralImageProgress(`Runtime: ${info.status}`);
        }
      });
      setNeuralImageResult(res);
      setNeuralImageProgress('');
      setImageStatus(
        `Ran ${NEURAL_IMAGE_MODEL_ID} (${res.device.toUpperCase()}) in ${res.elapsedMs} ms.`
      );
    } catch (err) {
      setNeuralImageProgress('');
      setNeuralImageError(
        err instanceof Error
          ? err.message
          : 'Could not load Vision Transformer weights in this browser session.'
      );
    } finally {
      setNeuralImageLoading(false);
    }
  };

  const handleRunOcr = async () => {
    if (!imageBytes || ocrLoading) return;
    setOcrLoading(true);
    setImageStatus('');
    try {
      const res = await runImageOcrLocal(imageBytes, imageMime);
      setOcrResult(res);
      setImageStatus(
        res.text
          ? `Extracted ${res.text.split(/\s+/).filter(Boolean).length} word(s) via local OCR (${res.confidence}% confidence).`
          : 'OCR finished — no readable text detected inside this image.'
      );
    } catch (err) {
      setImageStatus(err instanceof Error ? err.message : 'OCR scan failed.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleExportReport = () => {
    const payload =
      activeTab === 'text'
        ? {
            mode: 'text-forensics',
            timestamp: new Date().toISOString(),
            stylometry: textTelemetry,
            neuralInference: neuralTextResult,
          }
        : {
            mode: 'image-forensics',
            fileName: imageName,
            timestamp: new Date().toISOString(),
            pixelTelemetry: pixelTelemetry
              ? {
                  width: pixelTelemetry.width,
                  height: pixelTelemetry.height,
                  flatResidualMeanPx: pixelTelemetry.flatResidualMeanPx,
                  rgResidualCorrelation: pixelTelemetry.rgResidualCorrelation,
                  gridSeamDiffPct: pixelTelemetry.gridSeamDiffPct,
                  fftHighFreqPct: pixelTelemetry.fftHighFreqPct,
                  container: pixelTelemetry.container,
                }
              : null,
            neuralImageInference: neuralImageResult,
            ocrText: ocrResult?.text ?? null,
            ocrConfidence: ocrResult?.confidence ?? null,
          };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `muxaro-ai-detector-${activeTab}-report.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <StudioToolFrame
      categoryLabel="AI & Document Forensics"
      categoryHref="/tools/utilities"
      title="AI Detector (ONNX Neural + Honest Telemetry)"
      description="Zero hardcoded guesses or fake AI percentages: inspect real stylometry and binary C2PA/EXIF/FFT measurements immediately, and run open-source RoBERTa & Vision Transformer ONNX models directly in WebGPU/WASM."
      toolHref="/tools/ai-detector"
      badges={['Real ONNX RoBERTa + ViT', 'Zero Hardcoded Clichés', 'C2PA / EXIF + FFT', 'Local OCR']}
      siblings={siblings}
      steps={[
        'Paste text, upload TXT/PDF, or load an image to compute exact mathematical stylometry or binary container + pixel telemetry immediately.',
        'Click Run Real ONNX Detector to execute open-source RoBERTa / ViT weights directly in your browser (cached locally after first load).',
        'Inspect sentence-by-sentence Transformer logits, residual heatmaps, or extract image text via offline Tesseract OCR.',
      ]}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-line">
            <button
              type="button"
              onClick={() => setActiveTab('text')}
              className={`h-9 px-4 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                activeTab === 'text'
                  ? 'bg-brand text-white'
                  : 'text-content-secondary hover:text-content'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Text &amp; Document</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('image')}
              className={`h-9 px-4 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                activeTab === 'image'
                  ? 'bg-brand text-white'
                  : 'text-content-secondary hover:text-content'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Image Forensics + OCR</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportReport}
            disabled={activeTab === 'image' && !pixelTelemetry}
            className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Download className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            <span>Export JSON Report</span>
          </button>
        </div>

        {/* TEXT TAB */}
        {activeTab === 'text' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {AI_DETECTOR_TEXT_SAMPLES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          setTextInput(sample.text);
                          setNeuralTextResult(null);
                          setSelectedSentence(null);
                          setTextStatus('');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-line bg-base hover:border-line-hover text-[11px] font-medium text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>

                  <label className="ios-glass-pill h-7 px-3 rounded-full inline-flex items-center gap-1.5 text-[11px] font-medium text-content cursor-pointer focus-within:ring-2 focus-within:ring-focus">
                    <Upload className="w-3 h-3 text-brand" aria-hidden="true" />
                    <span>Upload TXT / PDF</span>
                    <input
                      type="file"
                      accept=".txt,.md,.csv,.json,.pdf,application/pdf,text/plain"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleDocumentTextUpload(f);
                      }}
                    />
                  </label>
                </div>

                <textarea
                  rows={8}
                  value={textInput}
                  onChange={(e) => {
                    setTextInput(e.target.value);
                    setNeuralTextResult(null);
                    setSelectedSentence(null);
                  }}
                  placeholder="Paste prose or upload TXT / PDF (40+ words recommended before running neural inference)…"
                  aria-label="Text to inspect"
                  className="w-full rounded-xl border border-line bg-base p-3.5 text-sm text-content leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-content-tertiary">
                  <span>
                    {textTelemetry.wordCount.toLocaleString()} words · {textTelemetry.sentenceCount} sentences · ~{textTelemetry.readTimeMinutes} min read
                  </span>
                  {textStatus ? (
                    <span className="text-success font-sans font-medium">{textStatus}</span>
                  ) : (
                    <span>Stylometry live · Neural runs on click</span>
                  )}
                </div>
              </div>

              {/* Sentence View (only shows AI/Human highlight when Real Neural Logits exist!) */}
              <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold text-content">
                    {neuralTextResult
                      ? 'Sentence-by-Sentence Neural Logits (Click a sentence)'
                      : 'Parsed Sentences (Run ONNX RoBERTa to score each sentence)'}
                  </h2>
                  {neuralTextResult && (
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        Human &lt; 38%
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        Mixed 38–64%
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-500/18 text-rose-600 dark:text-rose-400">
                        AI ≥ 65%
                      </span>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-line bg-base p-3.5 text-sm leading-relaxed space-x-1">
                  {neuralTextResult ? (
                    neuralTextResult.sentences.map((sent) => {
                      const active = selectedSentence?.index === sent.index;
                      const p = sent.aiProbability;
                      const cls =
                        p === null
                          ? 'text-content-secondary'
                          : p >= 65
                            ? 'bg-rose-500/18 hover:bg-rose-500/28 border-b-2 border-rose-500/60'
                            : p >= 38
                              ? 'bg-amber-500/14 hover:bg-amber-500/24 border-b border-amber-500/50'
                              : 'hover:bg-emerald-500/12';

                      return (
                        <button
                          key={sent.index}
                          type="button"
                          onClick={() => setSelectedSentence(sent)}
                          className={`inline text-left rounded px-1 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${cls} ${
                            active ? 'ring-2 ring-brand' : ''
                          }`}
                        >
                          {sent.text}
                        </button>
                      );
                    })
                  ) : parsedSentences.length === 0 ? (
                    <span className="text-xs text-content-tertiary">No text entered yet.</span>
                  ) : (
                    parsedSentences.map((s, i) => (
                      <span key={i} className="inline text-content">
                        {s}{' '}
                      </span>
                    ))
                  )}
                </div>

                {selectedSentence && (
                  <div className="rounded-xl border border-line bg-surface-elevated p-3 text-xs flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="font-semibold text-content">
                      Sentence #{selectedSentence.index + 1} ({selectedSentence.wordCount} words)
                    </span>
                    <span className="text-brand font-bold">
                      {selectedSentence.aiProbability === null
                        ? 'Skipped (< 4 words — too short for RoBERTa)'
                        : `${selectedSentence.aiProbability}% AI / ${selectedSentence.humanProbability}% Human (${selectedSentence.rawLabel})`}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Real Neural Runner + Descriptive Stylometry */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold text-content inline-flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-brand" aria-hidden="true" />
                      <span>Real In-Browser ONNX Neural Model</span>
                    </h2>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-surface-elevated text-content-secondary">
                      Transformers.js
                    </span>
                  </div>

                  <select
                    value={textModelId}
                    onChange={(e) => {
                      setTextModelId(e.target.value as NeuralTextModelId);
                      setNeuralTextResult(null);
                    }}
                    aria-label="Select ONNX text classification model"
                    className="w-full px-3 py-2 rounded-xl border border-line bg-base text-xs text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {NEURAL_TEXT_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-content-secondary leading-snug">
                    {selectedModelMeta.trainedOn}. {selectedModelMeta.caveat}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!textInput.trim() || neuralTextLoading}
                  onClick={() => void handleRunNeuralText()}
                  className="w-full h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {neuralTextLoading ? (
                    <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {neuralTextLoading
                      ? 'Running RoBERTa Inference…'
                      : `Run ${selectedModelMeta.name} Locally`}
                  </span>
                </button>

                {neuralTextProgress && (
                  <p className="text-[11px] font-mono text-brand">{neuralTextProgress}</p>
                )}
                {neuralTextError && (
                  <p className="text-[11px] text-rose-500 font-medium">{neuralTextError}</p>
                )}

                {neuralTextResult ? (
                  <div className="pt-3 border-t border-line space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[10px] font-mono text-content-tertiary uppercase">
                          ONNX Softmax ({neuralTextResult.device.toUpperCase()} · {neuralTextResult.chunksEvaluated} chunk)
                        </div>
                        <div className="text-lg font-display font-bold text-content mt-0.5">
                          {neuralTextResult.verdict}
                        </div>
                        <div className="text-xs text-content-secondary">
                          Human logit share: <span className="font-mono font-semibold text-content">{neuralTextResult.humanProbability}%</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-3xl font-mono font-bold text-brand tabular-nums">
                          {neuralTextResult.aiProbability}%
                        </div>
                        <div className="text-[10px] font-mono text-content-tertiary">AI softmax</div>
                      </div>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-emerald-500/20 overflow-hidden">
                      <div
                        className="h-full bg-rose-500"
                        style={{ width: `${neuralTextResult.aiProbability}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-line bg-base p-3 text-[11px] text-content-secondary">
                    No neural verdict computed yet. Below are pure mathematical measurements only — we never fabricate a fake AI% from word lists.
                  </div>
                )}
              </div>

              {/* Objective Descriptive Stylometry */}
              <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5 text-xs">
                <h2 className="font-bold text-content">Measured Stylometry (No Guesswork)</h2>
                <div className="grid grid-cols-2 gap-2.5 font-mono">
                  <div className="p-3 rounded-xl bg-base border border-line">
                    <div className="text-[10px] text-content-tertiary">Burstiness (CV)</div>
                    <div className="text-base font-bold text-content">{textTelemetry.burstinessCVPct}%</div>
                    <div className="text-[10px] text-content-secondary">σ = {textTelemetry.sentenceLengthStdDev} words</div>
                  </div>
                  <div className="p-3 rounded-xl bg-base border border-line">
                    <div className="text-[10px] text-content-tertiary">Mean Sentence</div>
                    <div className="text-base font-bold text-content">{textTelemetry.meanSentenceWords} w</div>
                    <div className="text-[10px] text-content-secondary">{textTelemetry.sentenceCount} sentences</div>
                  </div>
                  <div className="p-3 rounded-xl bg-base border border-line">
                    <div className="text-[10px] text-content-tertiary">Lexical TTR (40w)</div>
                    <div className="text-base font-bold text-content">{textTelemetry.lexicalDiversityPct}%</div>
                    <div className="text-[10px] text-content-secondary">Avg word {textTelemetry.avgWordLength} ch</div>
                  </div>
                  <div className="p-3 rounded-xl bg-base border border-line">
                    <div className="text-[10px] text-content-tertiary">Bigram Repetition</div>
                    <div className="text-base font-bold text-content">{textTelemetry.bigramRepeatPct}%</div>
                    <div className="text-[10px] text-content-secondary">{textTelemetry.charCount.toLocaleString()} chars</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* IMAGE TAB */}
        {activeTab === 'image' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-content">
                  <FileSearch className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {imageName ? `${imageName} (${pixelTelemetry?.width ?? '?'}×${pixelTelemetry?.height ?? '?'})` : 'Upload JPG, PNG, WebP, or Screenshot for Forensics & OCR'}
                  </span>
                </div>
                <p className="text-[11px] text-content-secondary">
                  Audits raw container bytes (C2PA / Stable Diffusion / ComfyUI / camera EXIF), Laplacian residuals, 1D FFT, optional ViT ONNX classifier, and Tesseract OCR.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content cursor-pointer focus-within:ring-2 focus-within:ring-focus">
                  <Upload className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                  <span>Choose Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const bytes = new Uint8Array(await f.arrayBuffer());
                      await inspectImageBytes(bytes, f.name, f.type || 'image/png');
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={async () => {
                    const blob = await buildDemoImageBlob('sensor-noise');
                    const bytes = new Uint8Array(await blob.arrayBuffer());
                    await inspectImageBytes(bytes, 'demo-noisy-gradient.png', 'image/png');
                  }}
                  className="ios-glass-pill h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content"
                >
                  <span>Test Noisy Sample</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const blob = await buildDemoImageBlob('smooth-gradient');
                    const bytes = new Uint8Array(await blob.arrayBuffer());
                    await inspectImageBytes(bytes, 'demo-flat-gradient.png', 'image/png');
                  }}
                  className="ios-glass-pill h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content"
                >
                  <span>Test Smooth Sample</span>
                </button>
              </div>
            </div>

            {imageStatus && <p className="text-xs font-medium text-success px-1">{imageStatus}</p>}

            {pixelTelemetry && imagePreviewUrl && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowHeatmap(false)}
                          className={`h-8 px-3 rounded-lg inline-flex items-center gap-1.5 font-medium ${
                            !showHeatmap ? 'bg-brand text-white' : 'bg-surface-elevated text-content-secondary'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Original</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowHeatmap(true)}
                          className={`h-8 px-3 rounded-lg inline-flex items-center gap-1.5 font-medium ${
                            showHeatmap ? 'bg-brand text-white' : 'bg-surface-elevated text-content-secondary'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Laplacian Residual Map</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleRunOcr()}
                        disabled={ocrLoading}
                        className="h-8 px-3 rounded-lg border border-line bg-base hover:border-line-hover inline-flex items-center gap-1.5 font-medium text-content disabled:opacity-50"
                      >
                        {ocrLoading ? (
                          <Loader2 className="w-3.5 h-3.5 text-brand motion-safe:animate-spin" aria-hidden="true" />
                        ) : (
                          <ScanText className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                        )}
                        <span>{ocrLoading ? 'Scanning OCR…' : 'Scan Text (Local OCR)'}</span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-line bg-base p-2 flex justify-center overflow-auto max-h-[460px]">
                      <img
                        src={imagePreviewUrl}
                        alt={imageName}
                        className={`max-w-full max-h-[430px] object-contain rounded-lg ${showHeatmap ? 'hidden' : 'block'}`}
                      />
                      <canvas
                        ref={heatmapCanvasRef}
                        aria-label="Laplacian reconstruction residual heatmap"
                        className={`max-w-full max-h-[430px] object-contain rounded-lg ${showHeatmap ? 'block' : 'hidden'}`}
                      />
                    </div>
                  </div>

                  {ocrResult && (
                    <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-content">
                          OCR Text Extracted ({ocrResult.confidence}% confidence)
                        </span>
                        {ocrResult.text && (
                          <button
                            type="button"
                            onClick={() => {
                              setTextInput(ocrResult.text);
                              setNeuralTextResult(null);
                              setSelectedSentence(null);
                              setActiveTab('text');
                            }}
                            className="text-brand font-semibold hover:underline"
                          >
                            Send Text to RoBERTa / Stylometry Tab →
                          </button>
                        )}
                      </div>
                      <pre className="rounded-xl border border-line bg-base p-3 font-sans text-xs text-content whitespace-pre-wrap max-h-48 overflow-auto">
                        {ocrResult.text || 'No readable text found.'}
                      </pre>
                    </div>
                  )}
                </div>

                {/* Right: Deterministic Provenance + ViT Neural + Pixel Signals */}
                <div className="lg:col-span-5 space-y-4">
                  {/* 1. Ground-Truth Container Audit */}
                  <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-content">Container Provenance (Deterministic)</span>
                      <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-surface-elevated text-content-secondary">
                        {pixelTelemetry.container.format}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {pixelTelemetry.container.aiSignaturesFound.map((sig) => (
                        <span key={sig} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 font-medium">
                          <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                          {sig}
                        </span>
                      ))}
                      {pixelTelemetry.container.cameraMarkersFound.map((cam) => (
                        <span key={cam} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          {cam}
                        </span>
                      ))}
                      {pixelTelemetry.container.aiSignaturesFound.length === 0 &&
                        pixelTelemetry.container.cameraMarkersFound.length === 0 && (
                          <span className="px-2.5 py-1 rounded-full bg-base border border-line text-content-secondary">
                            No AI generator chunks or camera EXIF headers present
                          </span>
                        )}
                    </div>
                  </div>

                  {/* 2. Real ViT Neural Image Classifier */}
                  <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-content inline-flex items-center gap-1.5">
                        <Cpu className="w-4 h-4 text-brand" aria-hidden="true" />
                        <span>ViT Neural Image Detector (ONNX)</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-content-secondary leading-snug">
                      Runs <code className="font-mono">{NEURAL_IMAGE_MODEL_ID}</code> locally in WebGPU/WASM (CIFAKE/ViT synthetic vs real classifier). Recompression or screenshots reduce accuracy.
                    </p>
                    <button
                      type="button"
                      disabled={neuralImageLoading}
                      onClick={() => void handleRunNeuralImage()}
                      className="w-full h-10 px-4 rounded-xl bg-brand text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
                    >
                      {neuralImageLoading ? (
                        <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{neuralImageLoading ? 'Running ViT Inference…' : 'Run ViT ONNX Classifier'}</span>
                    </button>
                    {neuralImageProgress && <p className="text-[11px] font-mono text-brand">{neuralImageProgress}</p>}
                    {neuralImageError && <p className="text-[11px] text-rose-500 font-medium">{neuralImageError}</p>}

                    {neuralImageResult && (
                      <div className="pt-3 border-t border-line flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-mono text-content-tertiary uppercase">
                            ViT Softmax ({neuralImageResult.device.toUpperCase()})
                          </div>
                          <div className="text-base font-bold text-content mt-0.5">
                            {neuralImageResult.verdict}
                          </div>
                          <div className="text-xs text-content-secondary font-mono">
                            Real: {neuralImageResult.realProbability}% · Label: {neuralImageResult.rawLabel}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-3xl font-mono font-bold text-brand tabular-nums">
                            {neuralImageResult.aiProbability}%
                          </div>
                          <div className="text-[10px] font-mono text-content-tertiary">FAKE softmax</div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Raw Physical Pixel Telemetry */}
                  <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5 text-xs">
                    <h2 className="font-bold text-content">Measured Pixel Signals (No Heuristic Score)</h2>
                    <div className="grid grid-cols-2 gap-2.5 font-mono">
                      <div className="p-3 rounded-xl bg-base border border-line">
                        <div className="text-[10px] text-content-tertiary">Smooth Noise Floor</div>
                        <div className="text-base font-bold text-content">{pixelTelemetry.flatResidualMeanPx} px</div>
                      </div>
                      <div className="p-3 rounded-xl bg-base border border-line">
                        <div className="text-[10px] text-content-tertiary">FFT HF (&gt;45% Nyq)</div>
                        <div className="text-base font-bold text-content">{pixelTelemetry.fftHighFreqPct}%</div>
                      </div>
                      <div className="p-3 rounded-xl bg-base border border-line">
                        <div className="text-[10px] text-content-tertiary">R-G Residual r</div>
                        <div className="text-base font-bold text-content">{pixelTelemetry.rgResidualCorrelation}</div>
                      </div>
                      <div className="p-3 rounded-xl bg-base border border-line">
                        <div className="text-[10px] text-content-tertiary">8px Grid Seam Diff</div>
                        <div className="text-base font-bold text-content">{pixelTelemetry.gridSeamDiffPct}%</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </StudioToolFrame>
  );
}
