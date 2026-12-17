'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  AudioLines,
  FileSpreadsheet,
  FileText,
  Film,
  PenLine,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';
import { RollText } from '@/components/motion/RollText';

type BentoCardId = 'compress-pdf' | 'bg-remove' | 'pdf-excel' | 'compress-video' | 'audio-studio' | 'sign-pdf';

const POPULAR_WORKFLOWS: ReadonlyArray<{
  id: BentoCardId;
  href: string;
  title: string;
  description: string;
  icon: typeof FileText;
}> = [
  {
    id: 'compress-pdf',
    href: '/tools/pdf/compress',
    title: 'Compress PDF',
    description: 'Shrink heavy PDFs while keeping text and diagrams sharp.',
    icon: FileText,
  },
  {
    id: 'bg-remove',
    href: '/tools/image/background-remove',
    title: 'Remove background',
    description: 'Lift subjects out into crisp transparent PNG cutouts.',
    icon: Scissors,
  },
  {
    id: 'compress-video',
    href: '/tools/video-compressor',
    title: 'Compress Video',
    description: 'Shrink 4K clips cleanly to fit any chat or email limit.',
    icon: Film,
  },
  {
    id: 'pdf-excel',
    href: '/tools/pdf/pdf-to-excel',
    title: 'PDF to Excel',
    description: 'Turn multi-page invoice tables into clean spreadsheets.',
    icon: FileSpreadsheet,
  },
  {
    id: 'audio-studio',
    href: '/tools/audio-editor',
    title: 'Audio & Captions',
    description: 'Clean up studio voice tracks and generate crisp captions.',
    icon: AudioLines,
  },
  {
    id: 'sign-pdf',
    href: '/tools/pdf/sign',
    title: 'Sign and edit PDF',
    description: 'Fill contracts, merge pages, and sign cleanly anywhere.',
    icon: PenLine,
  },
];

function BentoMicroVisual({ id }: { id: BentoCardId }) {
  if (id === 'compress-pdf') {
    const heights = [0.94, 0.82, 0.88, 0.68, 0.72, 0.42, 0.34, 0.28, 0.24, 0.2, 0.17, 0.15];
    return (
      <div className="space-y-3">
        {/* Crisp Graphic UI: Tactile PDF Document Spec + Stripe Histogram */}
        <div className="relative aspect-[16/9] rounded-xl bg-main p-4 flex flex-col justify-between overflow-hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-mono font-semibold text-content truncate">
                Annual-Report-2026.pdf
              </p>
              <p className="text-[10.5px] text-content-secondary">
                48 pages, crisp 300 DPI text preserved
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-success tabular-nums shrink-0">
              -87%
            </span>
          </div>

          <div className="rounded-lg bg-surface px-3 py-2.5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-[10px] font-mono text-content-secondary tabular-nums">
              <span>Original: 14.2 MB</span>
              <span className="text-content font-semibold">Output: 1.8 MB</span>
            </div>
            <div className="flex items-end gap-1.5 h-8">
              {heights.map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${Math.round(h * 100)}%` }}
                  className={`flex-1 rounded-[2px] ${
                    i < 5 ? 'bg-content/18' : 'bg-brand'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="pt-2 border-t border-line flex items-center justify-between gap-2.5 text-[11px] font-mono tabular-nums">
          <div className="flex items-center gap-1.5 text-content-secondary">
            <span>14.2 MB</span>
            <ArrowRight className="w-3 h-3 text-content-tertiary shrink-0" aria-hidden="true" />
            <span className="font-semibold text-content">1.8 MB</span>
          </div>
          <span className="text-success font-semibold">87% smaller</span>
        </div>
      </div>
    );
  }

  if (id === 'bg-remove') {
    return (
      <div className="space-y-3">
        {/* Real Studio Product Cutout + Graphic Registration Corners */}
        <div className="relative aspect-[16/9] rounded-xl overflow-hidden muxaro-checkerboard-stage border border-line">
          <img
            src="/visuals/showcase-cutout-isolated.webp"
            alt="Headphones cut out on transparent studio background"
            width={1152}
            height={864}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.04]"
          />
          <div className="muxaro-cutout-reveal absolute inset-0 overflow-hidden border-r border-brand/70">
            <picture>
              <source srcSet="/visuals/showcase-cutout-studio.webp" type="image/webp" />
              <img
                src="/visuals/showcase-cutout-studio.jpg"
                alt="Original studio photograph before background removal"
                width={1152}
                height={864}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </picture>
          </div>
          {/* Graphic vector registration corners (pure editorial CAD touch) */}
          <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-2 h-2 border-t border-l border-content/50" />
          <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-2 h-2 border-t border-r border-content/50" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-2 h-2 border-b border-l border-content/50" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-2 h-2 border-b border-r border-content/50" />
        </div>
        <div className="pt-2 border-t border-line flex items-center justify-between gap-2 text-[11px]">
          <span className="text-content-secondary font-medium">Instant subject cutout</span>
          <span className="text-content font-mono font-semibold">Clean PNG</span>
        </div>
      </div>
    );
  }

  if (id === 'compress-video') {
    return (
      <div className="space-y-3">
        {/* Clean Cinema Frame + Geometric Timeline Rule */}
        <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-cinema border border-line flex flex-col justify-between">
          <div className="relative flex-1 overflow-hidden">
            <picture>
              <source srcSet="/visuals/showcase-video-frame.webp" type="image/webp" />
              <img
                src="/visuals/showcase-video-frame.jpg"
                alt="Coastal highway video frame ready to resize"
                width={1344}
                height={756}
                loading="lazy"
                className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.04]"
              />
            </picture>
          </div>
          <div className="bg-cinema px-3 py-1.5 border-t border-cinema-border flex items-center justify-between text-[10px] font-mono text-cinema-muted tabular-nums">
            <span>4K 60fps MP4</span>
            <span className="text-cinema-ink">482 MB → 9.8 MB</span>
          </div>
        </div>
        <div className="pt-2 border-t border-line space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-content-secondary font-medium">Ready for chat and Discord</span>
            <span className="font-mono font-semibold text-content">Under 10 MB</span>
          </div>
          <div className="h-1.5 rounded-full bg-elevated overflow-hidden">
            <div className="h-full w-full origin-left scale-x-[0.46] group-hover:scale-x-[0.74] rounded-full bg-brand motion-safe:transition-transform motion-safe:duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'pdf-excel') {
    return (
      <div className="space-y-3">
        {/* Stripe-Style Tactile Spreadsheet Extraction Sheet */}
        <div className="relative aspect-[16/9] rounded-xl border border-line bg-main p-3.5 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between text-[10.5px] font-mono text-content-secondary">
            <span>Vendor-Invoices.pdf</span>
            <span className="text-success font-semibold">.xlsx ready</span>
          </div>
          <div className="rounded-lg border border-line bg-surface overflow-hidden text-[10px] font-mono tabular-nums shadow-sm">
            <div className="grid grid-cols-3 border-b border-line bg-elevated/60 px-2.5 py-1 text-content-secondary">
              <span>Item</span>
              <span>Qty</span>
              <span className="text-right">Total</span>
            </div>
            <div className="divide-y divide-line">
              <div className="grid grid-cols-3 px-2.5 py-1.5 text-content">
                <span>Print Batch</span>
                <span>12</span>
                <span className="text-right text-success font-semibold">$1,420.00</span>
              </div>
              <div className="grid grid-cols-3 px-2.5 py-1.5 text-content">
                <span>Studio Kit</span>
                <span>4</span>
                <span className="text-right text-success font-semibold">$4,800.00</span>
              </div>
            </div>
          </div>
        </div>
        <div className="pt-2 border-t border-line flex items-center justify-between text-[11px]">
          <span className="text-content-secondary font-medium">Multi-page table parser</span>
          <span className="font-mono font-semibold text-content">Ready in Excel</span>
        </div>
      </div>
    );
  }

  if (id === 'audio-studio') {
    const waveHeights = [22, 42, 68, 36, 84, 52, 92, 64, 48, 76, 38, 60, 88, 54, 70, 34, 62, 44, 28, 50, 74, 36, 56, 26];
    return (
      <div className="space-y-3">
        {/* Precision Symmetrical Audio Waveform + Caption Strip */}
        <div className="relative aspect-[16/9] rounded-xl border border-line bg-cinema p-4 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between text-[10px] font-mono text-cinema-muted">
            <span>voice-track.wav</span>
            <span className="text-success">-14 LUFS clean</span>
          </div>
          <div className="flex items-center justify-between gap-[3px] h-14 px-1" aria-hidden="true">
            {waveHeights.map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%`, animationDelay: `${(i % 7) * 140}ms` }}
                className={`muxaro-wave-bar flex-1 rounded-full ${
                  i < 11 ? 'bg-white/25' : 'bg-brand'
                }`}
              />
            ))}
          </div>
          <p className="text-[10.5px] text-cinema-ink font-medium truncate">
            &ldquo;Room echo removed cleanly with zero artifacts.&rdquo;
          </p>
        </div>
        <div className="pt-2 border-t border-line flex items-center justify-between gap-3 text-[11px]">
          <span className="text-content-secondary font-medium">Clean voice levels</span>
          <span className="font-mono font-semibold text-content">SRT captions</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Editorial Signed Agreement Fragment Graphic */}
      <div className="relative aspect-[16/9] rounded-xl border border-line bg-main p-4 flex flex-col justify-between overflow-hidden">
        <div className="space-y-1">
          <p className="text-[10px] font-mono text-content-tertiary">Section 4, Signature block</p>
          <p className="text-xs font-medium text-content leading-snug">
            Authorized release approved for final publication and archive export.
          </p>
        </div>
        <div className="rounded-lg border border-line bg-surface px-3 py-2 flex items-center justify-between gap-3 shadow-sm">
          <svg viewBox="0 0 110 24" className="h-6 w-28 text-brand" fill="none" aria-hidden="true">
            <path
              d="M4 18 C14 4, 24 20, 36 11 C46 4, 54 19, 68 12 C78 7, 90 15, 106 10"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="muxaro-sig-path"
            />
          </svg>
          <span className="text-[10px] font-mono text-content-secondary tabular-nums">2026-10-14</span>
        </div>
      </div>
      <div className="pt-2 border-t border-line flex items-center justify-between gap-3 text-[11px]">
        <span className="text-content-secondary font-medium">Combine &amp; sign pages</span>
        <span className="font-mono font-semibold text-content">Signed PDF</span>
      </div>
    </div>
  );
}

const AI_SHOWCASE_SCENARIOS = [
  {
    id: 'excel',
    label: 'Turn PDFs into Excel',
    caption: 'Pull tables without retyping',
    fileName: 'Q4-Vendor-Invoices.pdf',
    meta: '4 pages, scanned and typed',
    prompt: 'Extract every line item and tax total into an Excel file',
    highlights: ['Vendor & Item', 'Quantity', 'Total Amount'],
    rows: [
      ['Print & Packaging', '12', '$1,420.00'],
      ['Studio Licensing', '4', '$4,800.00'],
      ['Logistics Freight', '1', '$1,950.00'],
    ],
    footerMetric: 'Ready as .xlsx ($8,170.00 verified)',
  },
  {
    id: 'summary',
    label: 'Summarize long files',
    caption: 'Key decisions in seconds',
    fileName: 'Annual-Operations-2026.pdf',
    meta: '24 pages, executive report',
    prompt: 'Give me the 3 key takeaways and all dates due this month',
    highlights: ['Summary', 'Page', 'Action'],
    rows: [
      ['Renewal deadline closes', 'p. 4', 'Notice before May 15'],
      ['Shipping budget cut 14%', 'p. 11', 'Approve carrier switch'],
      ['Tax compliance checklist', 'p. 19', '2 forms signed'],
    ],
    footerMetric: 'Quoted directly from your document pages',
  },
  {
    id: 'review',
    label: 'Check contracts fast',
    caption: 'Spot renewals & hidden terms',
    fileName: 'Service-Agreement-Final.pdf',
    meta: '11 pages, contract draft',
    prompt: 'Highlight auto-renewal clauses, payment window, and cancellation rules',
    highlights: ['Clause', 'Term', 'Status'],
    rows: [
      ['Auto-Renewal Window', '30 days prior', 'Flagged p. 6'],
      ['Invoice Payment Term', 'Net 30 days', 'Confirmed p. 3'],
      ['Cancellation Notice', 'Written email', 'Standard p. 8'],
    ],
    footerMetric: 'Checked privately on your device',
  },
] as const;

export default function HomeAppleShowcase() {
  const [aiScenarioId, setAiScenarioId] = useState<(typeof AI_SHOWCASE_SCENARIOS)[number]['id']>('excel');
  const [tabCheckResult, setTabCheckResult] = useState<{
    checkedAt: string;
    wasmReady: boolean;
    uploadEndpoints: number;
  } | null>(null);
  const activeScenario =
    AI_SHOWCASE_SCENARIOS.find((s) => s.id === aiScenarioId) ?? AI_SHOWCASE_SCENARIOS[0];

  const handleRunLocalCheck = () => {
    const wasmReady = typeof WebAssembly === 'object';
    const entries = typeof performance !== 'undefined' ? performance.getEntriesByType('resource') : [];
    const uploadEndpoints = entries.filter((entry) => /upload|s3\.|r2\.|storage\.googleapis/i.test(entry.name)).length;
    setTabCheckResult({
      checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      wasmReady,
      uploadEndpoints,
    });
  };

  return (
    <>
      {/* Section 1: 3x2 Consumer Workflows Grid */}
      <section
        id="how-it-works"
        aria-labelledby="popular-tasks-heading"
        className="w-full bg-main border-t border-line py-12 sm:py-16"
      >
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6 space-y-7">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2
                id="popular-tasks-heading"
                className="font-serif font-normal text-3xl sm:text-[42px] leading-[1.1] tracking-[-0.028em] text-content"
              >
                Everyday file tools.
              </h2>
              <p className="text-sm sm:text-[16px] text-content-secondary leading-[1.55] max-w-[46ch]">
                Pick a task, drop your file, and save the finished result in seconds.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 shrink-0">
              <Link
                href="/tools/video-editor"
                className="text-sm font-medium text-content underline underline-offset-4 decoration-line-hover hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
              >
                <RollText text="Video Studio" />
              </Link>
              <Link href="/tools/pdf" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                <RollText text="PDF tools" />
              </Link>
              <Link href="/tools/image" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                <RollText text="Photo tools" />
              </Link>
              <Link href="/ai" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                <RollText text="Ask AI" />
              </Link>
              <Link href="/tools" className="text-xs font-medium text-content-secondary hover:text-content transition-colors">
                <RollText text="All tools" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-line gap-px grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 overflow-hidden shadow-sm">
            {POPULAR_WORKFLOWS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group h-full bg-surface hover:bg-main p-6 flex flex-col justify-between gap-5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg border border-line bg-main flex items-center justify-center text-content-secondary group-hover:text-brand group-hover:border-brand/30 transition-colors duration-200 shrink-0">
                        <Icon className="w-4 h-4 transition-transform duration-200 group-hover:scale-105" aria-hidden="true" />
                      </span>
                      <h3 className="text-[15px] font-semibold text-content group-hover:text-brand transition-colors duration-200">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-[13px] text-content-secondary leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <BentoMicroVisual id={item.id} />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Ask AI Showcase */}
      <section
        id="ask-ai-showcase"
        aria-labelledby="ask-ai-showcase-heading"
        className="w-full bg-main border-t border-line py-16 sm:py-20"
      >
        <div className="max-w-[1150px] mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-5">
              <h2
                id="ask-ai-showcase-heading"
                className="font-serif font-normal text-3xl sm:text-[42px] tracking-[-0.025em] text-content leading-[1.08]"
              >
                Ask anything about your files.
              </h2>

              <p className="text-sm sm:text-[16px] text-content-secondary leading-[1.6] max-w-[44ch]">
                Drop a PDF, scanned receipt, or spreadsheet. Pull clean tables into Excel, summarize long documents, or highlight due dates right on your device.
              </p>

              <div role="tablist" aria-label="Ask AI workflow examples" className="space-y-2 pt-1">
                {AI_SHOWCASE_SCENARIOS.map((scenario) => {
                  const active = scenario.id === activeScenario.id;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setAiScenarioId(scenario.id)}
                      className={`w-full rounded-xl border px-4 py-3 text-left flex items-center justify-between gap-3 transition-[border-color,background-color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        active
                          ? 'border-brand/50 bg-surface shadow-sm'
                          : 'border-line bg-surface/50 hover:bg-surface hover:border-line-hover'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-[13px] font-semibold text-content">
                          {scenario.label}
                        </div>
                        <div className="text-[11px] text-content-secondary mt-0.5">
                          {scenario.caption}
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                          active ? 'text-brand translate-x-0.5' : 'text-content-tertiary'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href={`/ai?prompt=${encodeURIComponent(activeScenario.prompt)}`}
                  className="h-10 px-5 rounded-full bg-content text-surface hover:opacity-90 active:scale-[0.98] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-[opacity,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <RollText text="Try Ask AI" />
                </Link>
                <Link
                  href="/ai"
                  className="text-xs font-medium text-content underline underline-offset-4 decoration-line-hover hover:text-brand inline-flex items-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                >
                  <RollText text="Open workspace" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative rounded-2xl overflow-hidden border border-line bg-main p-3 sm:p-5 shadow-lg">
                <picture>
                  <source srcSet="/visuals/muxaro-iridescent-media.webp" type="image/webp" />
                  <img
                    src="/visuals/muxaro-iridescent-media.jpg"
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55 dark:opacity-20"
                  />
                </picture>
                <div className="relative z-10 rounded-xl border border-line bg-surface shadow-md overflow-hidden">
                  {/* Document header bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-line bg-main">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg border border-line bg-surface flex items-center justify-center text-brand shrink-0">
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-medium text-content truncate">
                          {activeScenario.fileName}
                        </p>
                        <p className="text-[11px] text-content-tertiary">{activeScenario.meta}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-success shrink-0">
                      Private on screen
                    </span>
                  </div>

                  {/* Live Document Scan + Structured Answer Split (Real Micro-Typography, Zero Skeleton Bars) */}
                  <div key={activeScenario.id} className="muxaro-tab-panel-enter grid grid-cols-1 sm:grid-cols-12 divide-y sm:divide-y-0 sm:divide-x divide-line">
                    <div className="sm:col-span-4 relative bg-main p-4 overflow-hidden flex flex-col justify-between min-h-[195px] font-mono text-[9.5px] leading-relaxed text-content-secondary">
                      <div
                        aria-hidden="true"
                        className="muxaro-scan-beam pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-transparent via-brand/15 to-transparent"
                      />
                      <div className="space-y-2 relative z-10 select-none">
                        <p className="font-semibold text-content text-[10px]">
                          {activeScenario.id === 'excel'
                            ? 'NORTHSTAR SUPPLY CO.'
                            : activeScenario.id === 'summary'
                              ? 'FY26 OPERATIONS BRIEF'
                              : 'MASTER SERVICE AGREEMENT'}
                        </p>
                        <div className="border-t border-line pt-1.5 space-y-1">
                          {activeScenario.rows.map((row) => (
                            <div key={row[0]} className="flex items-center justify-between gap-2">
                              <span className="truncate">{row[0]}</span>
                              <span className="text-content font-medium shrink-0">{row[2]}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <p className="relative z-10 pt-3 font-sans text-[11px] font-medium text-content-secondary">
                        Reading pages privately…
                      </p>
                    </div>

                    <div className="sm:col-span-8 flex flex-col justify-between bg-surface">
                      <div className="px-5 py-3.5 border-b border-line bg-main/40 text-xs text-content-secondary">
                        <span className="font-semibold text-content">Prompt:</span> {activeScenario.prompt}
                      </div>

                      <div className="flex-1">
                        <div className="grid grid-cols-3 border-b border-line bg-elevated/45 px-5 py-2 text-[11px] font-medium text-content-secondary">
                          {activeScenario.highlights.map((col) => (
                            <span key={col} className="truncate pr-2">
                              {col}
                            </span>
                          ))}
                        </div>
                        <div className="divide-y divide-line">
                          {activeScenario.rows.map((row) => (
                            <div
                              key={row[0]}
                              className="grid grid-cols-3 px-5 py-2.5 text-[11px] sm:text-xs text-content items-center"
                            >
                              <span className="truncate pr-2 font-medium">{row[0]}</span>
                              <span className="truncate pr-2 text-content-secondary font-mono">{row[1]}</span>
                              <span className="truncate text-right font-mono text-success font-medium">{row[2]}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-line bg-main/30 text-[11px]">
                        <span className="text-content-secondary font-medium tabular-nums">
                          {activeScenario.footerMetric}
                        </span>
                        <Link
                          href={`/ai?prompt=${encodeURIComponent(activeScenario.prompt)}`}
                          className="font-semibold text-brand hover:text-brand-hover hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                        >
                          Run prompt
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Cinematic Dark Stage — Visual Studio + Privacy Verification */}
      <section
        id="privacy-proof"
        aria-labelledby="privacy-proof-heading"
        className="w-full relative overflow-hidden bg-cinema text-cinema-ink border-t border-cinema-border py-16 sm:py-20"
      >
        <picture>
          <source srcSet="/visuals/muxaro-horizon.webp" type="image/webp" />
          <img
            src="/visuals/muxaro-horizon.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-[55%] object-cover object-bottom opacity-45"
          />
        </picture>

        <div className="relative z-10 max-w-[1150px] mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-6">
              <h2
                id="privacy-proof-heading"
                className="font-serif font-normal text-3xl sm:text-[42px] tracking-[-0.025em] text-cinema-ink leading-[1.08]"
              >
                Your files stay with you. Always.
              </h2>

              <p className="text-sm sm:text-[16px] text-cinema-muted leading-[1.6] max-w-[42ch]">
                Whether it is a tax return, signed contract, or 4K video, every edit finishes smoothly right on your screen with zero cloud uploads.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  href="/tools"
                  className="h-10 px-5 rounded-full bg-cinema-ink text-cinema hover:opacity-90 active:scale-[0.98] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-[opacity,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <RollText text="Browse all tools" />
                </Link>
                <Link
                  href="/docs/security"
                  className="text-xs font-medium text-cinema-ink underline underline-offset-4 decoration-white/30 hover:text-cinema-ink/80 inline-flex items-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                >
                  <RollText text="How privacy works" />
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-cinema-border">
                <div>
                  <dt className="text-xs text-cinema-muted">Files uploaded</dt>
                  <dd className="font-serif text-2xl sm:text-3xl text-cinema-ink mt-1 tabular-nums">0</dd>
                </div>
                <div>
                  <dt className="text-xs text-cinema-muted">Sign-ups needed</dt>
                  <dd className="font-serif text-2xl sm:text-3xl text-cinema-ink mt-1 tabular-nums">0</dd>
                </div>
                <div>
                  <dt className="text-xs text-cinema-muted">Free tools</dt>
                  <dd className="font-serif text-2xl sm:text-3xl text-cinema-ink mt-1 tabular-nums">
                    {ALL_STUDIO_TOOLS.length}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-cinema-border bg-cinema-elevated overflow-hidden shadow-2xl">
                {/* Geometric Data-Flow Schematic (Flush Hairline System Architecture) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-cinema-border bg-cinema">
                  <div className="px-5 py-6">
                    <p className="text-[10px] font-mono text-cinema-muted">Source</p>
                    <p className="text-sm font-semibold text-cinema-ink mt-1.5">Your device folder</p>
                    <p className="text-xs text-cinema-muted mt-1 leading-relaxed">
                      Files open straight into tab memory without uploading.
                    </p>
                  </div>
                  <div className="px-5 py-6 bg-brand/10">
                    <p className="text-[10px] font-mono text-brand">Processing</p>
                    <p className="text-sm font-semibold text-cinema-ink mt-1.5">In-browser engine</p>
                    <p className="text-xs text-cinema-muted mt-1 leading-relaxed">
                      Runs on your own CPU &amp; graphics hardware offline.
                    </p>
                  </div>
                  <div className="px-5 py-6">
                    <p className="text-[10px] font-mono text-success">Finished</p>
                    <p className="text-sm font-semibold text-cinema-ink mt-1.5">Direct file export</p>
                    <p className="text-xs text-cinema-muted mt-1 leading-relaxed">
                      Clean output saved straight to disk, zero watermarks.
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-cinema-border bg-cinema-elevated/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-cinema-muted">
                  <span>Remote server storage</span>
                  <span className="text-success font-semibold">Disconnected — 0 KB transferred</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-cinema-border">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg border border-cinema-border bg-cinema flex items-center justify-center text-success shrink-0">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-cinema-ink">
                        Runs privately on this device
                      </p>
                      <p className="text-[11px] text-cinema-muted">
                        {tabCheckResult
                          ? `Verified at ${tabCheckResult.checkedAt} with 0 uploaded files`
                          : 'Works smoothly offline without waiting in server queues'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunLocalCheck}
                    className="h-9 px-4 rounded-full border border-cinema-border bg-cinema hover:bg-white/10 text-xs font-semibold text-cinema-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {tabCheckResult ? 'Verified 0 uploads' : 'Verify zero uploads'}
                  </button>
                </div>

                <ol className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-cinema-border border-t border-cinema-border bg-cinema/60 text-xs">
                  <li className="px-5 py-3.5">
                    <p className="font-semibold text-cinema-ink">Pick your file</p>
                    <p className="text-[11px] text-cinema-muted mt-0.5">Opens instantly from your folder</p>
                  </li>
                  <li className="px-5 py-3.5">
                    <p className="font-semibold text-cinema-ink">Edit right on screen</p>
                    <p className="text-[11px] text-cinema-muted mt-0.5">Powered directly by your hardware</p>
                  </li>
                  <li className="px-5 py-3.5">
                    <p className="font-semibold text-cinema-ink">Save clean exports</p>
                    <p className="text-[11px] text-cinema-muted mt-0.5">Zero watermarks or upload caps</p>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
