'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AdaptiveRangeSlider } from '@/components/glass/AdaptiveGlass';
import SpecularCard from '@/components/motion/SpecularCard';
import { formatBytes } from '@/lib/formatters';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';
import { getToolIcon } from '@/lib/tool-icons';
import { classifyFileSync } from '@/lib/smart-drop-router';

type ShowcaseCategory = 'popular' | 'pdf' | 'media' | 'image' | 'dev' | 'data';

const STUDIO_MATRIX_TABS: Array<{ id: ShowcaseCategory; label: string; count: number }> = [
  { id: 'popular', label: 'Core Studios', count: 9 },
  { id: 'media', label: 'Video & Audio', count: 47 },
  { id: 'pdf', label: 'PDF Studio', count: 80 },
  { id: 'image', label: 'Image Studio', count: 86 },
  { id: 'dev', label: 'Dev & Security', count: 95 },
  { id: 'data', label: 'Data & Calc', count: 117 },
];

const FEATURED_MATRIX_HREFS = [
  '/ai',
  '/tools/video-compressor',
  '/tools/video-trimmer',
  '/tools/pdf/compress',
  '/tools/pdf/pdf-to-excel',
  '/tools/pdf/sign',
  '/tools/image/compress',
  '/tools/audio-editor',
  '/tools/dev/secret-scanner',
];

const VIDEO_TARGET_PRESETS = [
  { label: 'Discord', mb: 10 },
  { label: 'WhatsApp', mb: 16 },
  { label: 'Email / Slack', mb: 25 },
  { label: 'HQ 50 MB', mb: 50 },
] as const;

const PDF_PIPELINE_MODES = [
  { href: '/tools/pdf/compress', label: 'Compress PDF' },
  { href: '/tools/pdf/pdf-to-excel', label: 'PDF → Excel' },
  { href: '/tools/pdf/merge', label: 'Merge Pages' },
  { href: '/tools/pdf/redact', label: 'Redact PII' },
  { href: '/tools/pdf/ocr', label: 'OCR Search' },
  { href: '/tools/pdf/sign', label: 'Sign PDF' },
] as const;

const COPILOT_RECIPES = [
  {
    id: 'excel',
    label: 'PDF → Excel',
    meta: 'Local table extraction',
    prompt: 'Extract all tables to an Excel workbook',
    steps: ['Parse PDF tables in WASM', 'Clean numeric columns', 'Export .xlsx workbook'],
  },
  {
    id: 'python',
    label: 'Python Analytics',
    meta: 'WASM numpy & charts',
    prompt: 'Analyze the attached CSV and plot monthly growth',
    steps: ['Boot Pyodide runtime', 'Compute trends in NumPy', 'Render inline chart PNG'],
  },
  {
    id: 'secrets',
    label: 'Audit Secrets',
    meta: 'API & JWT leak scan',
    prompt: '/secrets',
    steps: ['Scan pasted env or repo', 'Match token signatures', 'Report redactions locally'],
  },
  {
    id: 'zod',
    label: 'JSON → Zod Schema',
    meta: 'Typed schema generator',
    prompt: '/zod',
    steps: ['Infer strict field types', 'Handle optional nullables', 'Emit copy-ready TypeScript'],
  },
] as const;

export default function HomeInteractiveBento() {
  const router = useRouter();
  const { setArtifactFromFile } = useOpenedArtifact();

  // Hardware capabilities live telemetry
  const [hwInfo, setHwInfo] = useState({ webgpu: false, sab: false, opfs: false });
  useEffect(() => {
    const nav = navigator as any;
    const sab = typeof SharedArrayBuffer !== 'undefined';
    const webgpu = Boolean(nav?.gpu);
    const opfs = typeof navigator.storage?.getDirectory === 'function';
    setHwInfo({ webgpu, sab, opfs });
    if (nav?.gpu?.requestAdapter) {
      nav.gpu.requestAdapter().then((a: unknown) => {
        setHwInfo((prev) => ({ ...prev, webgpu: Boolean(a) }));
      }).catch(() => {});
    }
  }, []);

  // Card 1: Streamlined Video Target-Size Estimator -> /tools/video-compressor?mb=...
  const [targetMb, setTargetMb] = useState(10);
  const [clipSec, setClipSec] = useState(30);
  const bitrateBudget = useMemo(() => {
    const totalKbps = Math.floor((targetMb * 0.94 * 8000) / Math.max(5, clipSec));
    const audioKbps = Math.min(128, Math.max(48, Math.round(totalKbps / 5)));
    const videoKbps = Math.max(120, totalKbps - audioKbps);
    const res = videoKbps < 380 ? '480p' : videoKbps < 1100 ? '720p' : '1080p';
    return { videoKbps, audioKbps, res };
  }, [targetMb, clipSec]);

  // Card 2: Streamlined PDF Workflow Pipeline -> /tools/pdf/...?handoff=1
  const [selectedPdfHref, setSelectedPdfHref] = useState<string>('/tools/pdf/compress');
  const [samplePdfLoading, setSamplePdfLoading] = useState(false);

  const launchPdfWithSample = async () => {
    setSamplePdfLoading(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      for (let i = 1; i <= 2; i += 1) {
        const page = doc.addPage([612, 792]);
        page.drawText(`MUXARO Local Studio — Sample Document (${i}/2)`, {
          x: 48,
          y: 720,
          size: 15,
          font: bold,
          color: rgb(0.1, 0.14, 0.22),
        });
        page.drawText('Processed locally inside your browser tab via WebAssembly.', {
          x: 48,
          y: 688,
          size: 11,
          font: regular,
          color: rgb(0.28, 0.32, 0.4),
        });
      }
      const bytes = await doc.save();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const sampleFile = new File([copy], 'muxaro-sample-report.pdf', { type: 'application/pdf' });
      setArtifactFromFile(sampleFile, 'pdf', '/');
      router.push(`${selectedPdfHref}?handoff=1`);
    } finally {
      setSamplePdfLoading(false);
    }
  };

  // Card 3: Copilot Workflow Card
  const [copilotRecipeId, setCopilotRecipeId] = useState<(typeof COPILOT_RECIPES)[number]['id']>('excel');
  const activeRecipe = useMemo(
    () => COPILOT_RECIPES.find((r) => r.id === copilotRecipeId) ?? COPILOT_RECIPES[0],
    [copilotRecipeId]
  );

  // Card 4: Universal Smart Drop & Quick Look Router
  const [routedInfo, setRoutedInfo] = useState<{
    name: string;
    sizeBytes: number;
    domain: string;
    routes: Array<{ href: string; label: string }>;
  } | null>(null);

  const handleUniversalFile = (file: File) => {
    const res = classifyFileSync(file);
    if (res) {
      setArtifactFromFile(file, res.artifactDomain, '/');
      setRoutedInfo({
        name: file.name,
        sizeBytes: file.size,
        domain: res.domain,
        routes: res.routes.slice(0, 3).map((r) => ({ href: r.href, label: r.label })),
      });
    }
  };

  const handleQuickSampleRoute = (kind: 'csv' | 'json') => {
    const file =
      kind === 'csv'
        ? new File(['month,revenue\nJan,12400\nFeb,18900'], 'sample-metrics.csv', { type: 'text/csv' })
        : new File(['{"id":"ws_01","tools":576,"local":true}'], 'sample-config.json', { type: 'application/json' });
    handleUniversalFile(file);
  };

  // Card 5: Lossless Media Remux Path Matrix
  const [srcFmt, setSrcFmt] = useState<'MKV' | 'MOV' | 'WebM' | 'MP4'>('MKV');
  const [dstFmt, setDstFmt] = useState<'MP4' | 'MP3' | 'FLAC' | 'GIF'>('MP4');
  const remuxNote =
    (srcFmt === 'MKV' || srcFmt === 'MOV') && dstFmt === 'MP4'
      ? 'Stream copy (-c copy) — ~2s'
      : dstFmt === 'MP3' || dstFmt === 'FLAC'
        ? 'Audio extract (-vn) — Fast'
        : 'Client FFmpeg WASM encode';

  // Card 6: Image Quality & WebP/AVIF Savings Preview
  const [imgFmt, setImgFmt] = useState<'WebP' | 'AVIF' | 'PNG'>('WebP');
  const [imgQuality, setImgQuality] = useState(82);
  const estSavingsPct = useMemo(() => {
    if (imgFmt === 'PNG') return Math.max(12, Math.round((100 - imgQuality) * 0.6));
    const base = imgFmt === 'AVIF' ? 68 : 56;
    return Math.min(84, Math.max(25, Math.round(base + (90 - imgQuality) * 0.45)));
  }, [imgFmt, imgQuality]);

  // Tabbed Studio Matrix with sliding indicator
  const [matrixTab, setMatrixTab] = useState<ShowcaseCategory>('popular');
  const matrixTabListRef = useRef<HTMLDivElement>(null);
  const matrixTabRefs = useRef<Map<ShowcaseCategory, HTMLButtonElement>>(new Map());
  const [matrixIndicator, setMatrixIndicator] = useState<{ x: number; w: number; ready: boolean }>({
    x: 0,
    w: 0,
    ready: false,
  });

  useEffect(() => {
    const measure = () => {
      const btn = matrixTabRefs.current.get(matrixTab);
      if (!btn) return;
      if (btn.offsetWidth > 0) {
        setMatrixIndicator({ x: btn.offsetLeft, w: btn.offsetWidth, ready: true });
      }
    };
    measure();
    const el = matrixTabListRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [matrixTab]);

  const matrixTools = useMemo(() => {
    if (matrixTab === 'popular') {
      const map = new Map(ALL_STUDIO_TOOLS.map((t) => [t.href, t]));
      return FEATURED_MATRIX_HREFS.map((h) => map.get(h)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    }
    if (matrixTab === 'media') {
      return ALL_STUDIO_TOOLS.filter((t) => t.domain === 'video' || t.domain === 'audio').slice(0, 9);
    }
    if (matrixTab === 'data') {
      return ALL_STUDIO_TOOLS.filter((t) => t.domain === 'data' || t.domain === 'calculators').slice(0, 9);
    }
    return ALL_STUDIO_TOOLS.filter((t) => t.domain === matrixTab).slice(0, 9);
  }, [matrixTab]);

  return (
    <div className="w-full space-y-10 pb-12">
      {/* 1. Streamlined Local Hardware & Capabilities Bar */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="ios-glass-card rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-content">
              <Cpu className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>On-Device Engine</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full border border-line bg-surface-elevated font-mono text-[11px] text-content-secondary">
              WebGPU: {hwInfo.webgpu ? 'Ready' : 'CPU Fallback'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full border border-line bg-surface-elevated font-mono text-[11px] text-content-secondary">
              Threads: {hwInfo.sab ? 'Multi-core' : 'Standard'}
            </span>
            <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full border border-line bg-surface-elevated font-mono text-[11px] text-content-secondary">
              {hwInfo.opfs ? 'OPFS Sandbox' : 'Tab Memory'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full border border-line bg-surface-elevated font-mono text-[11px] text-content-secondary tabular-nums">
              {ALL_STUDIO_TOOLS.length} Local Tools
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/ai" className="text-brand font-semibold hover:underline inline-flex items-center gap-1">
              <span>Open Copilot</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <Link href="/docs/security" className="ios-glass-pill px-3 py-1 rounded-full font-medium text-content-secondary hover:text-content">
              Security
            </Link>
            <Link href="/tools" className="ios-glass-pill px-3 py-1 rounded-full font-semibold text-content">
              All Studios
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Streamlined Interactive Studio Cards */}
      <section
        aria-label="Interactive Studio Workflows"
        className="muxaro-cv-section max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl sm:text-2xl font-display font-semibold text-content tracking-[-0.025em]">
            Interactive Studios
          </h2>
          <Link
            href="/tools"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <span>Browse all {ALL_STUDIO_TOOLS.length}</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Real Target-Size Media Bitrate Bench -> hands off directly to /tools/video-compressor */}
          <SpecularCard className="md:col-span-2 ios-glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl border border-line bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-brand">
                  <Film className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-sm font-semibold text-content block leading-tight">
                    Target-Size Video Compressor
                  </span>
                  <span className="text-[11px] text-content-secondary">
                    Calculates exact bitrate inside browser memory
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-brand/10 text-brand text-[11px] font-mono font-medium tabular-nums">
                {bitrateBudget.res} at {bitrateBudget.videoKbps} kbps
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {VIDEO_TARGET_PRESETS.map((p) => {
                const active = targetMb === p.mb;
                return (
                  <button
                    key={p.mb}
                    type="button"
                    onClick={() => setTargetMb(p.mb)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white shadow-sm'
                        : 'ios-glass-pill text-content-secondary hover:text-content'
                    }`}
                  >
                    {p.label} ({p.mb} MB)
                  </button>
                );
              })}
            </div>

            {/* Live Bitrate Stream Split Visualizer (GPU scaleX only) */}
            <div className="rounded-xl border border-line/80 bg-white/60 dark:bg-white/[0.04] px-3.5 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-content-secondary">
                <span>Video {bitrateBudget.videoKbps} kbps</span>
                <span>Audio {bitrateBudget.audioKbps} kbps</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                <div
                  className="h-full w-full rounded-full bg-brand origin-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `scaleX(${Math.max(
                      0.55,
                      Math.min(0.95, bitrateBudget.videoKbps / (bitrateBudget.videoKbps + bitrateBudget.audioKbps))
                    )})`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-1">
              <div className="sm:col-span-7 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-content-secondary">Clip duration estimate</span>
                  <span className="font-mono font-semibold text-content tabular-nums">{clipSec}s</span>
                </div>
                <AdaptiveRangeSlider
                  min={5}
                  max={180}
                  step={5}
                  value={clipSec}
                  onChange={setClipSec}
                  aria-label="Estimated clip duration in seconds"
                />
              </div>

              <div className="sm:col-span-5 flex items-center justify-end">
                <Link
                  href={`/tools/video-compressor?mb=${targetMb}&sec=${clipSec}`}
                  className="w-full sm:w-auto h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-[background-color,transform] duration-150"
                >
                  <span>Compress to {targetMb} MB</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </SpecularCard>

          {/* Card 2: Streamlined PDF Workflow Pipeline */}
          <div className="ios-glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl border border-line bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-brand">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-content">PDF Pipeline</span>
              </div>
              <Link
                href="/tools/pdf"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <span>80 tools</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {PDF_PIPELINE_MODES.map((m) => {
                const active = selectedPdfHref === m.href;
                return (
                  <button
                    key={m.href}
                    type="button"
                    onClick={() => setSelectedPdfHref(m.href)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-medium border text-left truncate transition-colors ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white font-semibold shadow-sm'
                        : 'bg-white/75 dark:bg-white/[0.05] border-line text-content-secondary hover:text-content hover:border-line-hover'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={selectedPdfHref}
                className="flex-1 h-9 px-3.5 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
              >
                <span>Open Tool</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                disabled={samplePdfLoading}
                onClick={() => void launchPdfWithSample()}
                className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1 disabled:opacity-50"
              >
                <span>{samplePdfLoading ? 'Loading…' : 'Sample'}</span>
                <ArrowUpRight className="w-3 h-3 text-content-secondary" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Card 3: Copilot Agent Harness Launcher */}
          <div className="ios-glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl border border-line bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-brand">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-content">Muxaro Copilot</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full border border-line bg-white/70 dark:bg-white/[0.05] font-mono text-[10px] text-content-secondary">
                Agent Harness
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {COPILOT_RECIPES.map((rec) => {
                const active = copilotRecipeId === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setCopilotRecipeId(rec.id)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-medium border text-left truncate transition-colors ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white font-semibold shadow-sm'
                        : 'bg-white/75 dark:bg-white/[0.05] border-line text-content-secondary hover:text-content hover:border-line-hover'
                    }`}
                  >
                    {rec.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-line/80 bg-white/60 dark:bg-white/[0.04] px-3 py-2 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-content-secondary">
                <span>{activeRecipe.meta}</span>
                <FileSpreadsheet className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
              </div>
              <ol className="space-y-1 pt-0.5">
                {activeRecipe.steps.map((step, i) => (
                  <li key={step} className="flex items-center gap-1.5 text-[11px] text-content">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-[10px] text-content-tertiary">{i + 1}.</span>
                    <span className="truncate">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <Link
              href={`/ai?prompt=${encodeURIComponent(activeRecipe.prompt)}`}
              className="h-9 px-3.5 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-[background-color,transform] duration-150"
            >
              <span>Launch in Copilot</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Card 4: Universal Drop & Quick Look File Router */}
          <div className="md:col-span-2 ios-glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl border border-line bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-emerald-500">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-sm font-semibold text-content block leading-tight">
                    Universal File Quick-Route
                  </span>
                  <span className="text-[11px] text-content-secondary">
                    Detects file type locally and opens matching engines
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleQuickSampleRoute('csv')}
                  className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-content-secondary hover:text-content"
                >
                  sample.csv
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSampleRoute('json')}
                  className="ios-glass-pill px-2.5 py-1 rounded-full font-mono text-content-secondary hover:text-content"
                >
                  config.json
                </button>
              </div>
            </div>

            <label className="ios-dropzone rounded-2xl px-4 py-4 flex items-center justify-between gap-3 cursor-pointer text-xs hover:border-brand/50 transition-colors">
              <span className="flex items-center gap-2.5 min-w-0">
                <Upload className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                <span className="font-medium text-content truncate">
                  {routedInfo
                    ? `${routedInfo.name} (${formatBytes(routedInfo.sizeBytes)})`
                    : 'Drop PDF, MP4, MP3, PNG, CSV, JSON, or ZIP — routed locally with zero uploads'}
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {routedInfo && (
                  <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand font-mono text-[10px] uppercase">
                    {routedInfo.domain}
                  </span>
                )}
                <span className="ios-glass-pill px-3.5 py-1 rounded-full font-semibold text-content">
                  Choose file
                </span>
              </span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUniversalFile(f);
                }}
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {(routedInfo?.routes || [
                { href: '/tools/pdf/compress', label: 'Compress PDF' },
                { href: '/tools/video-trimmer', label: 'Trim Video' },
                { href: '/tools/image/remove-background', label: 'Remove Background' },
              ]).map((r) => (
                <Link
                  key={r.href}
                  href={r.href}
                  className="ios-glass-pill h-8 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
                >
                  <span>{r.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          {/* Card 5: Lossless Media Remux Strategy */}
          <div className="ios-glass-card rounded-[24px] p-5 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl border border-line bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-brand">
                  <Layers className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-content">Container Remux</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono font-medium">
                FFmpeg
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-content-secondary w-12 shrink-0">Input</span>
                <div className="flex flex-wrap justify-end gap-1">
                  {(['MKV', 'MOV', 'WebM', 'MP4'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSrcFmt(f)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition-colors ${
                        srcFmt === f
                          ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                          : 'bg-white/75 dark:bg-white/[0.05] border-line text-content-secondary hover:text-content'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-content-secondary w-12 shrink-0">Output</span>
                <div className="flex flex-wrap justify-end gap-1">
                  {(['MP4', 'MP3', 'FLAC', 'GIF'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setDstFmt(f)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition-colors ${
                        dstFmt === f
                          ? 'bg-brand text-white border-brand'
                          : 'bg-white/75 dark:bg-white/[0.05] border-line text-content-secondary hover:text-content'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-3 py-2 rounded-xl bg-white/65 dark:bg-white/[0.04] border border-line text-[11px] font-mono text-content-secondary">
              {remuxNote.replace(' · ', ' — ')}
            </div>

            <Link
              href="/tools/media-converter"
              className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center justify-center gap-1.5"
            >
              <span>Open Media Converter</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            </Link>
          </div>

          {/* Card 6: Image Optimization & Cutout Control */}
          <div className="md:col-span-2 ios-glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl border border-line bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-brand">
                  <ImageIcon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="text-sm font-semibold text-content block leading-tight">
                    Image Optimization &amp; Cutout
                  </span>
                  <span className="text-[11px] text-content-secondary">
                    Client-side WebP, AVIF &amp; background removal with EXIF stripping
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-semibold tabular-nums">
                Est. −{estSavingsPct}% payload
              </span>
            </div>

            {/* Live Payload Footprint Visualizer (eliminates dead vertical space cleanly) */}
            <div className="rounded-2xl border border-line/80 bg-white/60 dark:bg-white/[0.04] px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-content-secondary">
                  Sample 2.4 MB PNG output in <strong className="text-content">{imgFmt}</strong>
                </span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  ≈ {Math.max(120, Math.round(2400 * (1 - estSavingsPct / 100)))} KB
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-black/[0.07] dark:bg-white/[0.10] overflow-hidden">
                <div
                  className="h-full w-full rounded-full bg-emerald-500 origin-left transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `scaleX(${Math.max(0.14, (100 - estSavingsPct) / 100)})` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-4 flex flex-wrap gap-1.5">
                {(['WebP', 'AVIF', 'PNG'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setImgFmt(fmt)}
                    className={`px-3 py-1.5 rounded-full text-xs font-mono border transition-colors ${
                      imgFmt === fmt
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 shadow-sm'
                        : 'ios-glass-pill text-content-secondary hover:text-content'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              <div className="sm:col-span-4 space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-content-secondary">Quality</span>
                  <span className="font-mono font-semibold text-content tabular-nums">{imgQuality}%</span>
                </div>
                <AdaptiveRangeSlider
                  min={50}
                  max={96}
                  step={2}
                  value={imgQuality}
                  onChange={setImgQuality}
                  aria-label="Image output quality percentage"
                />
              </div>
              <div className="sm:col-span-4 flex items-center justify-end gap-2">
                <Link
                  href="/tools/image/remove-background"
                  className="ios-glass-pill h-9 px-3.5 rounded-full text-xs font-semibold text-content inline-flex items-center"
                >
                  Cutout
                </Link>
                <Link
                  href="/tools/image/compress"
                  className="h-9 px-4 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <span>Compress</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Tabbed Apple Studio Index Matrix (Clean Hairline Bento, Zero Prose Bloat) */}
      <section
        aria-label="Studio Categories Matrix"
        className="muxaro-cv-section max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 border-t border-line space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            ref={matrixTabListRef}
            role="tablist"
            aria-label="Studio category tabs"
            className="relative flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5"
          >
            {matrixIndicator.ready && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full bg-zinc-950 dark:bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{
                  width: `${matrixIndicator.w}px`,
                  transform: `translate3d(${matrixIndicator.x}px, 0, 0)`,
                }}
              />
            )}
            {STUDIO_MATRIX_TABS.map((tab) => {
              const active = matrixTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    if (node) matrixTabRefs.current.set(tab.id, node);
                    else matrixTabRefs.current.delete(tab.id);
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMatrixTab(tab.id)}
                  className={`relative z-[1] px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap tabular-nums border transition-colors ${
                    active
                      ? `border-transparent ${
                          matrixIndicator.ready
                            ? 'text-white dark:text-zinc-950'
                            : 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950 dark:border-white shadow-sm'
                        }`
                      : 'ios-glass-pill text-content-secondary hover:text-content'
                  }`}
                >
                  {tab.label} <span className="opacity-65 ml-1">{tab.count}</span>
                </button>
              );
            })}
          </div>

          <Link
            href="/all-tools"
            className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>All {ALL_STUDIO_TOOLS.length} tools</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {matrixTools.map((tool) => {
            const Icon = getToolIcon(tool.href);
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="ios-glass-card rounded-[20px] p-4 flex items-center justify-between gap-3 group hover:-translate-y-0.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl border border-line bg-surface-elevated flex items-center justify-center shrink-0 text-content-secondary group-hover:text-brand transition-colors">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-content truncate">{tool.title}</div>
                    <div className="text-[11px] text-content-tertiary font-mono truncate inline-flex items-center gap-1.5">
                      <Cpu className="w-3 h-3" aria-hidden="true" />
                      <span>{tool.tag}</span>
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-content-tertiary group-hover:text-brand group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0 transition-[color,transform] duration-150" aria-hidden="true" />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
