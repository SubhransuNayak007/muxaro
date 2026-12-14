'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  FileText,
  Grid,
  Image as ImageIcon,
  Layers,
  Palette,
  RefreshCw,
  Scissors,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { formatBytes } from '@/lib/formatters';
import { BgTouchUpEditor } from '@/components/image/BgTouchUpEditor';
import HonestProgressCard from '@/components/studio/HonestProgressCard';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { assessDeviceMemoryGuardrail } from '@/lib/media/processing-capabilities';
import { downloadUrlAsArtifact, isNativeAppRuntime } from '@/lib/native-bridge';
import {
  applyImageFiltersAndWatermark,
  batchProcessImages,
  compareImagesDiff,
  compressOrConvertImage,
  convertImagesToSinglePdf,
  createImageCollage,
  extractImagePalette,
  inspectImageMetadata,
  optimizeSvgText,
  prewarmImageWorker,
  probeSupportedImageCodecs,
  removeImageBackground,
  resizeAndCropImage,
  stripImageExifClean,
  traceImageToSvg,
  type ImageExifInspection,
  type ImageTargetFormat,
  type PaletteSwatch,
  type ProcessedImageResult,
} from '@/lib/image/image-engine';

export type ImageToolSlug =
  | 'compress'
  | 'convert'
  | 'resize'
  | 'crop'
  | 'background-remove'
  | 'filters'
  | 'watermark'
  | 'exif'
  | 'palette'
  | 'image-to-svg'
  | 'compare'
  | 'collage'
  | 'social-passport'
  | 'batch';

const IMAGE_TABS: Array<{ slug: ImageToolSlug; label: string }> = [
  { slug: 'compress', label: 'Compress' },
  { slug: 'convert', label: 'Convert' },
  { slug: 'resize', label: 'Resize' },
  { slug: 'crop', label: 'Crop' },
  { slug: 'background-remove', label: 'BG Cutout' },
  { slug: 'filters', label: 'Adjust' },
  { slug: 'watermark', label: 'Watermark' },
  { slug: 'exif', label: 'EXIF' },
  { slug: 'palette', label: 'Palette' },
  { slug: 'image-to-svg', label: 'To SVG' },
  { slug: 'compare', label: 'Compare' },
  { slug: 'collage', label: 'Collage' },
  { slug: 'social-passport', label: 'Passport' },
  { slug: 'batch', label: 'Batch' },
];

const SOCIAL_PASSPORT_PRESETS: Array<{ id: string; label: string; w: number; h: number }> = [
  { id: 'passport-us', label: 'US Passport 2x2 in (600x600)', w: 600, h: 600 },
  { id: 'passport-intl', label: 'International 35x45mm (413x531)', w: 413, h: 531 },
  { id: 'ig-square', label: 'Instagram Square (1080x1080)', w: 1080, h: 1080 },
  { id: 'ig-portrait', label: 'Instagram 4:5 (1080x1350)', w: 1080, h: 1350 },
  { id: 'yt-thumb', label: 'YouTube Thumbnail (1280x720)', w: 1280, h: 720 },
  { id: 'story', label: 'Reels / Shorts 9:16 (1080x1920)', w: 1080, h: 1920 },
];

export default function ImageStudioWorkspace({
  initialTool = 'compress',
  initialFormat,
}: {
  initialTool?: ImageToolSlug;
  initialFormat?: ImageTargetFormat;
}) {
  const { artifact, sessionFiles, setArtifactFromFile, setArtifactFromBlob } = useOpenedArtifact();
  const dismissedIdRef = useRef<string | null>(null);
  const [activeTool, setActiveTool] = useState<ImageToolSlug>(initialTool);
  const [codecs, setCodecs] = useState<Record<ImageTargetFormat, boolean>>({
    jpeg: true,
    png: true,
    webp: true,
    avif: false,
    bmp: false,
  });

  const [primaryFile, setPrimaryFile] = useState<File | null>(null);
  const [secondaryFile, setSecondaryFile] = useState<File | null>(null);
  const [multiFiles, setMultiFiles] = useState<File[]>([]);
  const [previewSrcUrl, setPreviewSrcUrl] = useState<string>('');
  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [compareSplitPct, setCompareSplitPct] = useState<number>(50);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [memoryWarning, setMemoryWarning] = useState<string | null>(null);

  // Tool parameters
  const [targetFormat, setTargetFormat] = useState<ImageTargetFormat>(initialFormat ?? 'webp');
  const [qualityPct, setQualityPct] = useState<number>(82);
  const [useTargetKb, setUseTargetKb] = useState<boolean>(false);
  const [targetMaxKb, setTargetMaxKb] = useState<number>(150);
  const [showBgTouchUp, setShowBgTouchUp] = useState<boolean>(false);
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [resizeW, setResizeW] = useState<number>(1280);
  const [resizeH, setResizeH] = useState<number>(720);
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [cropPreset, setCropPreset] = useState<'full' | '1:1' | '16:9' | '4:5'>('1:1');

  const [bgTolerance, setBgTolerance] = useState<number>(36);
  const [bgFeather, setBgFeather] = useState<number>(14);
  const [bgEngine, setBgEngine] = useState<'smart-matte' | 'ai-neural'>('ai-neural');
  const [bgDecontaminate, setBgDecontaminate] = useState<boolean>(true);
  const [bgBackdropMode, setBgBackdropMode] = useState<'transparent' | 'solid' | 'gradient' | 'blur'>('transparent');
  const [bgBackdropColor, setBgBackdropColor] = useState<string>('#ffffff');
  const [bgBackdropColorEnd, setBgBackdropColorEnd] = useState<string>('#0f172a');
  const [bgBlurPx, setBgBlurPx] = useState<number>(16);
  const [bgDropShadow, setBgDropShadow] = useState<boolean>(false);
  const [bgOutputFormat, setBgOutputFormat] = useState<'png' | 'webp'>('png');

  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);
  const [saturation, setSaturation] = useState<number>(100);
  const [sharpen, setSharpen] = useState<number>(0);
  const [blurPx, setBlurPx] = useState<number>(0);
  const [grayscale, setGrayscale] = useState(false);

  const [wmText, setWmText] = useState('MUXARO');
  const [wmOpacity, setWmOpacity] = useState<number>(35);
  const [wmTiled, setWmTiled] = useState(false);

  const [exifInfo, setExifInfo] = useState<ImageExifInspection | null>(null);
  const [palette, setPalette] = useState<PaletteSwatch[]>([]);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [svgInputText, setSvgInputText] = useState('');
  const [svgOutputText, setSvgOutputText] = useState('');
  const [svgLevels, setSvgLevels] = useState<number>(6);
  const [diffSummary, setDiffSummary] = useState<{ pct: number; url: string } | null>(null);
  const [socialPresetId, setSocialPresetId] = useState<string>('passport-intl');
  const [collageCols, setCollageCols] = useState<number>(2);
  const [batchProgress, setBatchProgress] = useState<number>(0);
  const [progressStageLabel, setProgressStageLabel] = useState<string>('Processing image locally…');
  const [progressStartedAtMs, setProgressStartedAtMs] = useState<number>(0);
  const [progressActivityAtMs, setProgressActivityAtMs] = useState<number>(0);
  const [batchFailed, setBatchFailed] = useState<Array<{ name: string; error: string }>>([]);
  const abortRef = useRef<AbortController | null>(null);
  const diffUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = diffUrlRef.current;
    const next = diffSummary?.url ?? null;
    if (prev && prev !== next && prev.startsWith('blob:')) {
      URL.revokeObjectURL(prev);
    }
    diffUrlRef.current = next;
  }, [diffSummary?.url]);

  useEffect(() => {
    resultUrlRef.current = result?.url ?? null;
  }, [result?.url]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (diffUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(diffUrlRef.current);
      if (resultUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  useEffect(() => {
    void probeSupportedImageCodecs().then(setCodecs);
  }, []);

  useEffect(() => {
    if (!primaryFile && artifact?.domain === 'image' && dismissedIdRef.current !== artifact.id) {
      setPrimaryFile(artifact.file);
    }
  }, [artifact, primaryFile]);

  useEffect(() => {
    if (!primaryFile) {
      setPreviewSrcUrl('');
      return;
    }
    const url = URL.createObjectURL(primaryFile);
    setPreviewSrcUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [primaryFile]);

  const recordOutput = useCallback(
    (res: ProcessedImageResult, toolLabel: string) => {
      setResult((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return res;
      });
      setArtifactFromBlob(res.blob, res.fileName, 'image', `/tools/image/${activeTool}`);
      void saveWorkspaceOutput({
        fileName: res.fileName,
        toolName: toolLabel,
        toolHref: `/tools/image/${activeTool}`,
        domain: 'image',
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
        blob: res.blob,
      });
    },
    [activeTool, setArtifactFromBlob]
  );

  const handlePrimaryPicked = (files: FileList | null) => {
    const picked = Array.from(files || []);
    if (picked.length === 0) return;
    setErrorMsg(null);
    prewarmImageWorker();
    if (activeTool === 'collage' || activeTool === 'batch') {
      setMultiFiles((prev) => [...prev, ...picked]);
      if (!primaryFile) setPrimaryFile(picked[0]);
      return;
    }
    const f = picked[0];
    const guardrail = assessDeviceMemoryGuardrail(
      f.size,
      activeTool === 'background-remove' ? 'onnx' : 'ffmpeg'
    );
    setMemoryWarning(guardrail.level === 'warn' ? guardrail.message : null);
    setPrimaryFile(f);
    setArtifactFromFile(f, 'image', `/tools/image/${activeTool}`);
  };

  const updateImageProgress = (pct: number, label?: string) => {
    setProgressActivityAtMs(Date.now());
    setBatchProgress((prev) => Math.max(prev, Math.min(100, Math.round(pct))));
    if (label) setProgressStageLabel(label);
  };

  const runToolAction = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setErrorMsg(null);
    setProcessing(true);
    const now = Date.now();
    setProgressStartedAtMs(now);
    setProgressActivityAtMs(now);
    setBatchProgress(2);
    setProgressStageLabel('Decoding image locally…');
    try {
      if (activeTool === 'batch') {
        const list = multiFiles.length > 0 ? multiFiles : primaryFile ? [primaryFile] : [];
        if (!list.length) throw new Error('Select 1 or more images for batch optimization.');
        const res = await batchProcessImages(
          list,
          { format: targetFormat, quality: qualityPct / 100, maxWidth: maxWidth > 0 ? maxWidth : undefined },
          (pct) => updateImageProgress(pct, `Optimizing batch (${list.length} files)…`),
          ctrl.signal
        );
        setBatchFailed(res.failed);
        recordOutput(
          {
            blob: res.zipBlob,
            url: res.zipUrl,
            fileName: `muxaro-images-batch-${list.length}.zip`,
            mimeType: 'application/zip',
            sizeBytes: res.zipBlob.size,
            originalSizeBytes: list.reduce((s, f) => s + f.size, 0),
            width: 0,
            height: 0,
            elapsedMs: 1,
            summary: `Processed ${res.succeeded} images cleanly (${res.failed.length} failed)`,
          },
          'Batch Image Processor'
        );
        return;
      }

      if (activeTool === 'collage') {
        const list = multiFiles.length > 0 ? multiFiles : primaryFile ? [primaryFile] : [];
        if (!list.length) throw new Error('Select images for your collage.');
        updateImageProgress(35, `Compositing ${list.length} images into grid…`);
        const out = await createImageCollage(list, { columns: collageCols, format: targetFormat === 'avif' ? 'webp' : targetFormat });
        updateImageProgress(100, 'Complete');
        recordOutput(out, 'Image Collage');
        return;
      }

      if (!primaryFile) throw new Error('Pick or drop an image first.');

      if (activeTool === 'compress' || activeTool === 'convert') {
        if (activeTool === 'compress' && useTargetKb) {
          const targetBytes = Math.max(8, targetMaxKb) * 1024;
          const fmt: ImageTargetFormat = targetFormat === 'png' ? 'webp' : targetFormat;
          let lo = 0.12;
          let hi = 0.96;
          let best = await compressOrConvertImage(
            primaryFile,
            { format: fmt, quality: 0.72, maxWidth: maxWidth > 0 ? maxWidth : undefined },
            (pct, stage) => updateImageProgress(Math.round(pct * 0.15), stage || 'Sampling quality…'),
            ctrl.signal
          );
          updateImageProgress(15, 'Searching target KB quality…');
          for (let step = 0; step < 6; step += 1) {
            if (ctrl.signal.aborted) {
              if (best.url.startsWith('blob:')) URL.revokeObjectURL(best.url);
              throw new DOMException('Aborted', 'AbortError');
            }
            const mid = (lo + hi) / 2;
            const probe = await compressOrConvertImage(
              primaryFile,
              {
                format: fmt,
                quality: mid,
                maxWidth: maxWidth > 0 ? maxWidth : undefined,
              },
              undefined,
              ctrl.signal
            );
            updateImageProgress(20 + Math.round(((step + 1) / 6) * 75), `Testing pass ${step + 1} / 6…`);
            if (probe.sizeBytes <= targetBytes) {
              if (best.url !== probe.url && best.url.startsWith('blob:')) {
                URL.revokeObjectURL(best.url);
              }
              best = probe;
              lo = mid;
            } else {
              if (probe.url.startsWith('blob:')) {
                URL.revokeObjectURL(probe.url);
              }
              hi = mid;
            }
          }
          updateImageProgress(100, 'Complete');
          recordOutput(best, `Compress Image (Target ${targetMaxKb} KB)`);
        } else {
          updateImageProgress(20, `Encoding ${targetFormat.toUpperCase()} in worker…`);
          const out = await compressOrConvertImage(
            primaryFile,
            {
              format: targetFormat,
              quality: qualityPct / 100,
              maxWidth: maxWidth > 0 ? maxWidth : undefined,
            },
            (pct, stage) => updateImageProgress(pct, stage),
            ctrl.signal
          );
          updateImageProgress(100, 'Complete');
          recordOutput(out, activeTool === 'compress' ? 'Compress Image' : 'Convert Image');
        }
      } else if (activeTool === 'resize') {
        const out = await resizeAndCropImage(
          primaryFile,
          {
            targetWidth: resizeW,
            targetHeight: resizeH,
            format: targetFormat,
            quality: qualityPct / 100,
          },
          (pct, stage) => updateImageProgress(pct, stage),
          ctrl.signal
        );
        updateImageProgress(100, 'Complete');
        recordOutput(out, 'Resize Image');
      } else if (activeTool === 'crop') {
        const cropRectNorm =
          cropPreset === '1:1'
            ? { x: 0.125, y: 0, w: 0.75, h: 1 }
            : cropPreset === '16:9'
            ? { x: 0, y: 0.15, w: 1, h: 0.7 }
            : cropPreset === '4:5'
            ? { x: 0.15, y: 0, w: 0.7, h: 1 }
            : { x: 0, y: 0, w: 1, h: 1 };
        const out = await resizeAndCropImage(
          primaryFile,
          {
            cropRectNorm,
            rotateDeg,
            flipH,
            format: targetFormat,
            quality: qualityPct / 100,
          },
          (pct, stage) => updateImageProgress(pct, stage),
          ctrl.signal
        );
        updateImageProgress(100, 'Complete');
        recordOutput(out, 'Crop & Rotate Image');
      } else if (activeTool === 'social-passport') {
        const p = SOCIAL_PASSPORT_PRESETS.find((x) => x.id === socialPresetId) || SOCIAL_PASSPORT_PRESETS[0];
        const out = await resizeAndCropImage(
          primaryFile,
          {
            targetWidth: p.w,
            targetHeight: p.h,
            format: 'jpeg',
            quality: 0.94,
          },
          (pct, stage) => updateImageProgress(pct, stage),
          ctrl.signal
        );
        updateImageProgress(100, 'Complete');
        recordOutput(out, p.label);
      } else if (activeTool === 'background-remove') {
        updateImageProgress(18, bgEngine === 'ai-neural' ? 'Running neural foreground matte…' : 'Scanning perimeter backdrop…');
        const out = await removeImageBackground(
          primaryFile,
          {
            engine: bgEngine,
            tolerance: bgTolerance,
            feather: bgFeather,
            decontaminate: bgDecontaminate,
            backdropMode: bgBackdropMode,
            backdropColor: bgBackdropColor,
            backdropColorEnd: bgBackdropColorEnd,
            backdropBlurPx: bgBlurPx,
            dropShadow: bgDropShadow,
            outputFormat: bgOutputFormat,
          },
          (pct, stage) => updateImageProgress(pct, stage),
          ctrl.signal
        );
        updateImageProgress(100, 'Complete');
        recordOutput(out, 'Remove Image Background');
      } else if (activeTool === 'filters' || activeTool === 'watermark') {
        const out = await applyImageFiltersAndWatermark(
          primaryFile,
          {
            brightnessPct: brightness,
            contrastPct: contrast,
            saturatePct: saturation,
            sharpenAmount: sharpen / 100,
            blurPx,
            grayscale,
            watermarkText: activeTool === 'watermark' ? wmText : undefined,
            watermarkOpacity: wmOpacity / 100,
            watermarkTiled: wmTiled,
            format: targetFormat,
            quality: qualityPct / 100,
          },
          (pct, stage) => updateImageProgress(pct, stage),
          ctrl.signal
        );
        updateImageProgress(100, 'Complete');
        recordOutput(out, activeTool === 'watermark' ? 'Watermark Image' : 'Adjust Image');
      } else if (activeTool === 'exif') {
        updateImageProgress(35, 'Inspecting EXIF / XMP segments…');
        const info = await inspectImageMetadata(primaryFile);
        setExifInfo(info);
        const clean = await stripImageExifClean(
          primaryFile,
          targetFormat,
          (pct, stage) => updateImageProgress(Math.max(35, pct), stage),
          ctrl.signal
        );
        updateImageProgress(100, 'Complete');
        recordOutput(clean, 'EXIF Privacy Clean');
      } else if (activeTool === 'palette') {
        updateImageProgress(45, 'Sampling dominant palette…');
        const swatches = await extractImagePalette(primaryFile, 6);
        setPalette(swatches);
        updateImageProgress(100, 'Complete');
      } else if (activeTool === 'image-to-svg') {
        updateImageProgress(40, 'Vectorizing color contours to SVG…');
        const traced = await traceImageToSvg(primaryFile, { colorLevels: svgLevels, gridSize: 72 });
        setSvgOutputText(traced.svgText);
        updateImageProgress(100, 'Complete');
        recordOutput(traced, 'Image to SVG Vector');
      } else if (activeTool === 'compare') {
        if (!secondaryFile) throw new Error('Select a second image to compare against.');
        updateImageProgress(45, 'Computing per-pixel visual diff…');
        const d = await compareImagesDiff(primaryFile, secondaryFile);
        setDiffSummary({ pct: d.diffPercent, url: d.diffUrl });
        updateImageProgress(100, 'Complete');
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        setErrorMsg(e?.message || 'Image processing failed.');
      }
    } finally {
      if (abortRef.current === ctrl) {
        abortRef.current = null;
      }
      setProcessing(false);
    }
  };

  const handleSaveAsPdf = async () => {
    const files = multiFiles.length > 0 ? multiFiles : primaryFile ? [primaryFile] : [];
    if (!files.length) return;
    setProcessing(true);
    try {
      const pdfBlob = await convertImagesToSinglePdf(files);
      const url = URL.createObjectURL(pdfBlob);
      setArtifactFromBlob(pdfBlob, 'images-bundle.pdf', 'pdf', `/tools/image/${activeTool}`);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'images-bundle.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: any) {
      setErrorMsg(e?.message || 'PDF export failed.');
    } finally {
      setProcessing(false);
    }
  };

  const deltaDisplay = useMemo(() => {
    if (!result || !result.originalSizeBytes) return null;
    const pct = Math.round(((result.sizeBytes - result.originalSizeBytes) / result.originalSizeBytes) * 100);
    return pct <= 0 ? `${Math.abs(pct)}% smaller` : `+${pct}% larger`;
  }, [result]);

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs text-content-secondary">
            <Link href="/tools" className="inline-flex items-center gap-1 hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>All tools</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span>Image Studio</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-content tracking-[-0.03em]">
            Image Studio
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary">
            Compress, resize, convert formats, remove backgrounds, clean photo details, or create collages on your device.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-brand text-btn-fg text-xs font-semibold cursor-pointer hover:bg-brand-hover transition-colors focus-within:ring-2 focus-within:ring-focus">
          <Upload className="w-4 h-4" aria-hidden="true" />
          <span>{activeTool === 'collage' || activeTool === 'batch' ? 'Add Images' : 'Select Image'}</span>
          <input
            type="file"
            multiple={activeTool === 'collage' || activeTool === 'batch'}
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handlePrimaryPicked(e.target.files);
              e.currentTarget.value = '';
            }}
          />
        </label>
      </div>

      {/* Category Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1" role="tablist" aria-label="Image tool modes">
        {IMAGE_TABS.map((tab) => (
          <button
            key={tab.slug}
            type="button"
            role="tab"
            aria-selected={activeTool === tab.slug}
            onClick={() => {
              setActiveTool(tab.slug);
              setErrorMsg(null);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              activeTool === tab.slug
                ? 'bg-content text-base border-content font-semibold'
                : 'bg-surface border-line text-content-secondary hover:text-content'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Session image quick-pick pills */}
      {sessionFiles.filter((sf) => sf.domain === 'image').length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-content-secondary">Workspace images:</span>
          {sessionFiles
            .filter((sf) => sf.domain === 'image')
            .map((sf) => (
              <button
                key={sf.id}
                type="button"
                onClick={() => setPrimaryFile(sf.file)}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated hover:border-line-hover text-content"
              >
                {sf.file.name}
              </button>
            ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        {/* Main Visual Canvas / Split Comparator */}
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4 min-w-0">
          {!primaryFile ? (
            <label className="flex flex-col items-center justify-center min-h-[280px] rounded-xl border border-dashed border-line bg-surface-elevated/40 p-6 text-center cursor-pointer hover:border-line-hover transition-colors">
              <ImageIcon className="w-8 h-8 text-content-secondary mb-2" aria-hidden="true" />
              <span className="text-sm font-semibold text-content">Drop an image or tap to choose</span>
              <span className="text-xs text-content-secondary mt-1">
                Supports PNG, JPEG, WebP, GIF, BMP, SVG
              </span>
              <input
                type="file"
                multiple={activeTool === 'collage' || activeTool === 'batch'}
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePrimaryPicked(e.target.files)}
              />
            </label>
          ) : (
            <div className="space-y-3">
              {memoryWarning && (
                <div
                  role="status"
                  className="rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-2.5 text-xs text-warning flex items-start justify-between gap-2"
                >
                  <span>{memoryWarning}</span>
                  <button
                    type="button"
                    onClick={() => setMemoryWarning(null)}
                    className="font-semibold hover:underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-content truncate block">{primaryFile.name}</span>
                  <span className="text-content-secondary font-mono">Original: {formatBytes(primaryFile.size)}</span>
                </div>
                <div className="flex items-center gap-2">
                  {result && (
                    <span className="px-2.5 py-1 rounded-lg bg-success/10 text-success font-mono font-semibold">
                      Output: {formatBytes(result.sizeBytes)} {deltaDisplay ? `(${deltaDisplay})` : ''}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryFile(null);
                      setMultiFiles([]);
                      setErrorMsg(null);
                      setResult((prev) => {
                        if (prev?.url) URL.revokeObjectURL(prev.url);
                        return null;
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content-secondary hover:text-content hover:border-line-hover transition-colors"
                  >
                    Switch image
                  </button>
                </div>
              </div>

              {/* Interactive Before / After Split Viewport */}
              {result && result.mimeType.startsWith('image/') && previewSrcUrl ? (
                <div className="space-y-2">
                  <div
                    className="relative w-full overflow-hidden rounded-xl border border-line bg-surface-elevated min-h-[260px] flex items-center justify-center"
                    style={
                      activeTool === 'background-remove' && bgBackdropMode === 'transparent'
                        ? {
                            backgroundImage:
                              'linear-gradient(45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.16) 75%)',
                            backgroundSize: '18px 18px',
                            backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                          }
                        : undefined
                    }
                  >
                    <img
                      src={result.url}
                      alt="Processed output preview"
                      className="max-h-[420px] w-auto object-contain block"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden pointer-events-none flex items-center justify-center"
                      style={{ clipPath: `inset(0 ${100 - compareSplitPct}% 0 0)` }}
                    >
                      <img
                        src={previewSrcUrl}
                        alt="Original input comparison"
                        className="max-h-[420px] w-auto object-contain block"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-3 text-xs text-content-secondary">
                    <span>Original</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={compareSplitPct}
                      onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                      aria-label="Before and after split comparison position"
                      className="flex-1"
                    />
                    <span>Output</span>
                  </label>
                  {activeTool === 'background-remove' && (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowBgTouchUp((v) => !v)}
                        className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover"
                      >
                        {showBgTouchUp ? 'Hide Edge Touch-Up Brush' : 'Refine Edges with Touch-Up Brush'}
                      </button>
                      {showBgTouchUp && (
                        <BgTouchUpEditor
                          originalSrcUrl={previewSrcUrl}
                          cutoutSrcUrl={result.url}
                          onApplyBlob={(blob, width, height) => {
                            const stem = primaryFile.name.replace(/\.[^.]+$/, '');
                            recordOutput(
                              {
                                blob,
                                url: URL.createObjectURL(blob),
                                fileName: `${stem}-cutout-refined.png`,
                                mimeType: 'image/png',
                                sizeBytes: blob.size,
                                originalSizeBytes: primaryFile.size,
                                width,
                                height,
                                elapsedMs: 1,
                                summary: 'Refined cutout PNG with manual brush touch-up.',
                              },
                              'BG Cutout Touch-Up'
                            );
                            setShowBgTouchUp(false);
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              ) : previewSrcUrl ? (
                <div className="rounded-xl border border-line bg-surface-elevated p-3 flex items-center justify-center">
                  <img
                    src={diffSummary?.url || previewSrcUrl}
                    alt="Active image workspace preview"
                    className="max-h-[380px] w-auto object-contain rounded-lg"
                  />
                </div>
              ) : null}

              {multiFiles.length > 0 && (activeTool === 'batch' || activeTool === 'collage') && (
                <div className="text-xs text-content-secondary flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span>{multiFiles.length} image(s) queued in workspace</span>
                  <button
                    type="button"
                    onClick={() => setMultiFiles([])}
                    className="text-content hover:underline"
                  >
                    Clear queue
                  </button>
                </div>
              )}

              {activeTool === 'compare' && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-line">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{secondaryFile ? secondaryFile.name : 'Choose Comparison Image B'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setSecondaryFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  {diffSummary && (
                    <span className="text-xs font-mono text-content">
                      Pixel difference: {diffSummary.pct}%
                    </span>
                  )}
                </div>
              )}

              {exifInfo && activeTool === 'exif' && (
                <div className="p-3.5 rounded-xl border border-line bg-surface-elevated text-xs space-y-1.5">
                  <div className="font-semibold text-content">
                    {exifInfo.width}x{exifInfo.height} ({exifInfo.aspectRatio}) — EXIF present: {exifInfo.hasExifSegment ? 'Yes' : 'None detected'}
                  </div>
                  <div className="font-mono text-[11px] text-content-secondary break-all">
                    SHA-256: {exifInfo.sha256}
                  </div>
                  {exifInfo.tags.map((t, idx) => (
                    <div key={idx} className="text-content-secondary">
                      <span className="font-medium text-content">{t.name}:</span> {t.value}
                    </div>
                  ))}
                </div>
              )}

              {palette.length > 0 && activeTool === 'palette' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                  {palette.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(sw.hex);
                        setCopiedHex(sw.hex);
                        setTimeout(() => setCopiedHex(null), 1500);
                      }}
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-line bg-surface-elevated text-left hover:border-line-hover"
                    >
                      <span className="w-7 h-7 rounded-lg border border-line shrink-0" style={{ backgroundColor: sw.hex }} />
                      <span className="min-w-0">
                        <span className="block text-xs font-mono font-semibold text-content">
                          {copiedHex === sw.hex ? 'Copied!' : sw.hex}
                        </span>
                        <span className="block text-[11px] text-content-secondary">{sw.ratioPct}% area</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {activeTool === 'image-to-svg' && (
                <div className="space-y-2 pt-2 border-t border-line">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-content">SVG Optimizer (Paste or inspect traced SVG)</span>
                    <button
                      type="button"
                      onClick={() => {
                        const res = optimizeSvgText(svgInputText || svgOutputText);
                        setSvgOutputText(res.optimized);
                      }}
                      className="text-brand font-semibold hover:underline"
                    >
                      Minify SVG
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={svgOutputText || svgInputText}
                    onChange={(e) => {
                      setSvgInputText(e.target.value);
                      setSvgOutputText(e.target.value);
                    }}
                    placeholder="Trace raster image above or paste raw SVG markup here to minify..."
                    className="w-full rounded-xl border border-line bg-surface-elevated p-3 text-xs font-mono text-content"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inspector Sidebar */}
        <aside className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between text-xs font-semibold text-content">
            <span>Settings</span>
            <span className="text-content-secondary font-normal">Browser Local</span>
          </div>

          {(activeTool === 'compress' ||
            activeTool === 'convert' ||
            activeTool === 'resize' ||
            activeTool === 'crop' ||
            activeTool === 'filters' ||
            activeTool === 'watermark' ||
            activeTool === 'exif' ||
            activeTool === 'batch') && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-content-secondary">Output Format</span>
                <select
                  value={targetFormat}
                  onChange={(e) => setTargetFormat(e.target.value as ImageTargetFormat)}
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs text-content"
                >
                  <option value="webp">WebP (Smallest Web)</option>
                  <option value="jpeg">JPEG (Universal)</option>
                  <option value="png">PNG (Lossless / Alpha)</option>
                  {codecs.avif && <option value="avif">AVIF (Compact Modern)</option>}
                </select>
              </label>

              {targetFormat !== 'png' && !(activeTool === 'compress' && useTargetKb) && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs text-content-secondary">
                    <span>Quality</span>
                    <span className="font-mono text-content">{qualityPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    value={qualityPct}
                    onChange={(e) => setQualityPct(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              )}

              {activeTool === 'compress' && (
                <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2 text-xs">
                  <label className="flex items-center gap-2 text-content cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={useTargetKb}
                      onChange={(e) => setUseTargetKb(e.target.checked)}
                    />
                    <span>Target Max Size (KB)</span>
                  </label>
                  {useTargetKb && (
                    <input
                      type="number"
                      min={10}
                      max={20000}
                      value={targetMaxKb}
                      onChange={(e) => setTargetMaxKb(Math.max(10, Number(e.target.value) || 100))}
                      aria-label="Target max KB"
                      className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content"
                    />
                  )}
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-xs text-content-secondary">Max Width px (0 = keep original)</span>
                <input
                  type="number"
                  min={0}
                  max={8192}
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-mono text-content"
                />
              </label>
            </div>
          )}

          {activeTool === 'resize' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-xs text-content-secondary">Width px</span>
                <input
                  type="number"
                  min={16}
                  value={resizeW}
                  onChange={(e) => setResizeW(Math.max(16, Number(e.target.value) || 16))}
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-mono text-content"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-content-secondary">Height px</span>
                <input
                  type="number"
                  min={16}
                  value={resizeH}
                  onChange={(e) => setResizeH(Math.max(16, Number(e.target.value) || 16))}
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-mono text-content"
                />
              </label>
            </div>
          )}

          {activeTool === 'crop' && (
            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="text-content-secondary">Aspect Crop</span>
                <select
                  value={cropPreset}
                  onChange={(e) => setCropPreset(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content"
                >
                  <option value="full">Full Frame</option>
                  <option value="1:1">Square 1:1</option>
                  <option value="16:9">Widescreen 16:9</option>
                  <option value="4:5">Portrait 4:5</option>
                </select>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))}
                  className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-elevated font-medium"
                >
                  Rotate ({rotateDeg}°)
                </button>
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  className={`flex-1 px-3 py-2 rounded-xl border font-medium ${flipH ? 'border-content bg-content text-base' : 'border-line bg-surface-elevated'}`}
                >
                  Flip H
                </button>
              </div>
            </div>
          )}

          {activeTool === 'social-passport' && (
            <label className="block space-y-1">
              <span className="text-xs text-content-secondary">Size Preset</span>
              <select
                value={socialPresetId}
                onChange={(e) => setSocialPresetId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs text-content"
              >
                {SOCIAL_PASSPORT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>
          )}

          {activeTool === 'background-remove' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBgEngine('ai-neural')}
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold ${bgEngine === 'ai-neural' ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-surface-elevated text-content-secondary'}`}
                >
                  Smart auto cutout
                </button>
                <button
                  type="button"
                  onClick={() => setBgEngine('smart-matte')}
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold ${bgEngine === 'smart-matte' ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-surface-elevated text-content-secondary'}`}
                >
                  Solid backdrop edge
                </button>
              </div>
              {bgEngine === 'smart-matte' && (
                <>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-content-secondary">
                      <span>Edge Color Tolerance</span>
                      <span className="font-mono text-content">{bgTolerance}</span>
                    </div>
                    <input type="range" min={8} max={96} value={bgTolerance} onChange={(e) => setBgTolerance(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-content-secondary">
                      <span>Soft Feather</span>
                      <span className="font-mono text-content">{bgFeather}</span>
                    </div>
                    <input type="range" min={0} max={35} value={bgFeather} onChange={(e) => setBgFeather(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="flex items-center gap-2 text-content-secondary">
                    <input type="checkbox" checked={bgDecontaminate} onChange={(e) => setBgDecontaminate(e.target.checked)} />
                    <span>De-fringe Edge Halo</span>
                  </label>
                </>
              )}
              <label className="block space-y-1">
                <span className="text-content-secondary">Backdrop Replacement</span>
                <select value={bgBackdropMode} onChange={(e) => setBgBackdropMode(e.target.value as any)} className="w-full px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-content">
                  <option value="transparent">Transparent Cutout</option>
                  <option value="solid">Solid Color Fill</option>
                  <option value="gradient">Studio Gradient</option>
                  <option value="blur">Portrait Depth Blur</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-content-secondary">Export Format</span>
                <select value={bgOutputFormat} onChange={(e) => setBgOutputFormat(e.target.value as 'png' | 'webp')} className="w-full px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-content">
                  <option value="png">Lossless PNG (Universal Alpha)</option>
                  <option value="webp">Compact WebP (Smaller File)</option>
                </select>
              </label>
              {(bgBackdropMode === 'solid' || bgBackdropMode === 'gradient') && (
                <div className="flex items-center gap-2">
                  <input type="color" value={bgBackdropColor} onChange={(e) => setBgBackdropColor(e.target.value)} aria-label="Primary backdrop color" className="w-8 h-8 rounded border border-line" />
                  {bgBackdropMode === 'gradient' && (
                    <input type="color" value={bgBackdropColorEnd} onChange={(e) => setBgBackdropColorEnd(e.target.value)} aria-label="Secondary gradient color" className="w-8 h-8 rounded border border-line" />
                  )}
                </div>
              )}
              {bgBackdropMode === 'blur' && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-content-secondary">
                    <span>Background Blur</span>
                    <span className="font-mono text-content">{bgBlurPx}px</span>
                  </div>
                  <input type="range" min={4} max={36} value={bgBlurPx} onChange={(e) => setBgBlurPx(Number(e.target.value))} className="w-full" />
                </label>
              )}
              <label className="flex items-center gap-2 text-content-secondary">
                <input type="checkbox" checked={bgDropShadow} onChange={(e) => setBgDropShadow(e.target.checked)} />
                <span>Add Studio Drop-Shadow</span>
              </label>
              <p className="text-[11px] text-content-secondary">
                Runs privately on your device. Smart auto cutout takes a few seconds the first time you use it.
              </p>
            </div>
          )}

          {(activeTool === 'filters' || activeTool === 'watermark') && (
            <div className="space-y-2.5 text-xs">
              {activeTool === 'filters' ? (
                <>
                  <label className="block space-y-1">
                    <div className="flex justify-between"><span>Brightness</span><span className="font-mono">{brightness}%</span></div>
                    <input type="range" min={50} max={160} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between"><span>Contrast</span><span className="font-mono">{contrast}%</span></div>
                    <input type="range" min={50} max={160} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between"><span>Sharpen</span><span className="font-mono">{sharpen}%</span></div>
                    <input type="range" min={0} max={100} value={sharpen} onChange={(e) => setSharpen(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between"><span>Blur</span><span className="font-mono">{blurPx}px</span></div>
                    <input type="range" min={0} max={12} value={blurPx} onChange={(e) => setBlurPx(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} />
                    <span>Black &amp; White</span>
                  </label>
                </>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="text-content-secondary">Watermark Text</span>
                    <input type="text" value={wmText} onChange={(e) => setWmText(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated" />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between"><span>Opacity</span><span className="font-mono">{wmOpacity}%</span></div>
                    <input type="range" min={10} max={90} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={wmTiled} onChange={(e) => setWmTiled(e.target.checked)} />
                    <span>Diagonal Tiled Pattern</span>
                  </label>
                </>
              )}
            </div>
          )}

          {activeTool === 'image-to-svg' && (
            <label className="block space-y-1 text-xs">
              <div className="flex justify-between text-content-secondary"><span>Color Levels</span><span className="font-mono">{svgLevels}</span></div>
              <input type="range" min={2} max={12} value={svgLevels} onChange={(e) => setSvgLevels(Number(e.target.value))} className="w-full" />
            </label>
          )}

          {activeTool === 'collage' && (
            <label className="block space-y-1 text-xs">
              <span className="text-content-secondary">Grid Columns</span>
              <select value={collageCols} onChange={(e) => setCollageCols(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated">
                <option value={2}>2 Columns</option>
                <option value={3}>3 Columns</option>
                <option value={4}>4 Columns</option>
              </select>
            </label>
          )}

          {errorMsg && (
            <p role="alert" className="p-3 rounded-xl bg-error-bg text-error text-xs">
              {errorMsg}
            </p>
          )}

          {processing && (
            <HonestProgressCard
              percent={batchProgress}
              stageMessage={progressStageLabel}
              startedAtMs={progressStartedAtMs || undefined}
              lastActivityAtMs={progressActivityAtMs || undefined}
              onCancel={() => abortRef.current?.abort()}
              ariaLabel="Image processing progress"
            />
          )}
          {batchFailed.length > 0 && (
            <div className="p-2.5 rounded-xl bg-error-bg text-error text-xs">
              {batchFailed.length} item(s) could not be decoded.
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-line">
            <button
              type="button"
              disabled={processing}
              onClick={() => void runToolAction()}
              className="w-full py-2.5 px-4 rounded-xl bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>
                {processing
                  ? 'Working on your image…'
                  : activeTool === 'background-remove'
                    ? 'Remove background'
                    : activeTool === 'compress'
                      ? 'Compress image'
                      : activeTool === 'convert'
                        ? 'Convert image'
                        : activeTool === 'resize'
                          ? 'Resize image'
                          : activeTool === 'crop'
                            ? 'Crop image'
                            : activeTool === 'exif'
                              ? 'Clean photo info'
                              : 'Apply changes'}
              </span>
            </button>

            {primaryFile && (
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleSaveAsPdf()}
                className="w-full py-2 px-4 rounded-xl border border-line bg-surface-elevated hover:border-line-hover text-xs font-medium text-content inline-flex items-center justify-center gap-2"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export as PDF</span>
              </button>
            )}

            {result && (
              <a
                href={result.url}
                download={result.fileName}
                onClick={(e) => {
                  if (isNativeAppRuntime() && result.url.startsWith('blob:')) {
                    e.preventDefault();
                    void downloadUrlAsArtifact(result.url, result.fileName);
                  }
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-success hover:opacity-95 text-brand-fg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-opacity"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download {result.fileName}</span>
              </a>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
