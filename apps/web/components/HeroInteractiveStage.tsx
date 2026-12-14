'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AudioLines,
  Check,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Film,
  Layers,
  Mic,
  Moon,
  MoveHorizontal,
  Scissors,
  Sparkles,
  Sun,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import { useOpenedArtifact } from '@/lib/opened-artifact';

type DemoTabId = 'video_edit' | 'cutout' | 'pdf' | 'video' | 'audio' | 'excel';

const PDF_PRESETS = [
  { id: 'light', label: 'Light', result: '18.4 MB', savings: '57% smaller', note: 'Best for printing' },
  { id: 'balanced', label: 'Balanced', result: '3.1 MB', savings: '93% smaller', note: 'Sharp text, compact photos' },
  { id: 'max', label: 'Email limit', result: '1.4 MB', savings: '97% smaller', note: 'Fits tight portal uploads' },
] as const;

const CUTOUT_BACKDROPS = [
  { id: 'checker', label: 'Transparent', bgClass: 'muxaro-checkerboard-stage' },
  { id: 'white', label: 'Clean paper', bgClass: 'bg-white' },
  { id: 'sand', label: 'Warm stone', bgClass: 'bg-[#E5DFD3]' },
  { id: 'slate', label: 'Deep graphite', bgClass: 'bg-[#0B0D12]' },
] as const;

const VIDEO_PRESETS = [
  { id: 'discord', label: 'Discord', limit: '10 MB', target: '9.8 MB', bitrate: '1.8 Mbps H.264', note: 'Ready for chat' },
  { id: 'whatsapp', label: 'WhatsApp', limit: '16 MB', target: '15.2 MB', bitrate: '2.9 Mbps H.264', note: 'Smooth mobile playback' },
  { id: 'email', label: 'Email', limit: '25 MB', target: '23.6 MB', bitrate: '4.4 Mbps H.264', note: 'Crisp full-length clip' },
] as const;

const AUDIO_QUOTES = [
  { sec: 1.2, text: 'Trim dead air automatically across multi-track timelines.' },
  { sec: 5.4, text: 'Export lossless transparent cutouts or crisp H.264 locally.' },
] as const;

const INVOICE_ROWS = [
  { item: 'Office supplies', cat: 'Operations', amount: 1420 },
  { item: 'Design retainer', cat: 'Creative', amount: 4800 },
  { item: 'Studio hosting', cat: 'Infrastructure', amount: 1950 },
] as const;

const SIDEBAR_QUICK_LINKS = [
  { href: '/tools/pdf/merge', label: 'Merge & split PDF', icon: Layers },
  { href: '/tools/video-trimmer', label: 'Trim a video', icon: Scissors },
  { href: '/tools/audio-editor', label: 'Clean audio', icon: AudioLines },
] as const;

export default function HeroInteractiveStage() {
  const router = useRouter();
  const { setArtifactFromFile } = useOpenedArtifact();
  const [windowDark, setWindowDark] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<DemoTabId>('video_edit');
  const [previewDragActive, setPreviewDragActive] = useState<boolean>(false);

  // Interactive preview controls
  const [nleRatio, setNleRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [nleMagicCut, setNleMagicCut] = useState<boolean>(true);
  const [nleCaptions, setNleCaptions] = useState<boolean>(true);
  const [nlePlayheadSec, setNlePlayheadSec] = useState<number>(4.2);

  const [pdfPreset, setPdfPreset] = useState<(typeof PDF_PRESETS)[number]['id']>('balanced');
  const [cutoutSplit, setCutoutSplit] = useState<number>(56);
  const [cutoutBg, setCutoutBg] = useState<(typeof CUTOUT_BACKDROPS)[number]['id']>('checker');
  const [cutoutZoom, setCutoutZoom] = useState<boolean>(false);
  const [cutoutShadow, setCutoutShadow] = useState<boolean>(false);

  const [videoPreset, setVideoPreset] = useState<(typeof VIDEO_PRESETS)[number]['id']>('discord');
  const [audioDenoise, setAudioDenoise] = useState<boolean>(true);
  const [audioActiveSec, setAudioActiveSec] = useState<number>(1.2);
  const [excelTaxPct, setExcelTaxPct] = useState<number>(0);

  const activePdf = PDF_PRESETS.find((p) => p.id === pdfPreset) ?? PDF_PRESETS[1];
  const activeCutoutBg = CUTOUT_BACKDROPS.find((b) => b.id === cutoutBg) ?? CUTOUT_BACKDROPS[0];
  const activeVideo = VIDEO_PRESETS.find((v) => v.id === videoPreset) ?? VIDEO_PRESETS[0];

  const tabs: Array<{
    id: DemoTabId;
    label: string;
    heading: string;
    badge: string;
    href: string;
    cta: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'video_edit',
      label: 'Video Studio',
      heading: 'Multi-Track Video Studio',
      badge: nleRatio,
      href: '/tools/video-editor',
      cta: 'Open Video Studio',
      icon: <Film className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'cutout',
      label: 'Remove Background',
      heading: 'Background Cutout',
      badge: 'Cutout',
      href: '/tools/image/background-remove',
      cta: 'Open cutout',
      icon: <Scissors className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'pdf',
      label: 'Compress PDF',
      heading: 'Compress PDF',
      badge: activePdf.result,
      href: '/tools/pdf/compress',
      cta: 'Open Compress PDF',
      icon: <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'video',
      label: 'Compress Video',
      heading: 'Compress Video',
      badge: activeVideo.limit,
      href: '/tools/video-compressor',
      cta: 'Open Compress Video',
      icon: <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'audio',
      label: 'Audio & Captions',
      heading: 'Audio Studio & Captions',
      badge: 'Clean',
      href: '/tools/audio-editor',
      cta: 'Open Audio Studio',
      icon: <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'excel',
      label: 'PDF to Excel',
      heading: 'PDF to Excel',
      badge: '.xlsx',
      href: '/tools/pdf/pdf-to-excel',
      cta: 'Open PDF to Excel',
      icon: <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  const currentTab = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  // Tokens resolve deterministically from [data-studio-appearance="light"|"dark"]
  const primaryText = 'text-content';
  const mutedCopy = 'text-content-secondary';
  const frameShell = 'bg-surface text-content border-line-hover';
  const toolbarBar = 'bg-elevated border-line text-content-secondary';
  const searchPill = 'bg-surface border-line text-content-secondary hover:text-content';
  const sidebarBg = 'bg-main border-line';
  const sidebarActive = 'bg-surface text-content border-line shadow-sm';
  const sidebarIdle = 'text-content-secondary hover:text-content hover:bg-surface/80 border-transparent';
  const stageCard = 'bg-elevated border-line text-content';
  const selectedPresetCls = 'border-brand bg-brand/15 text-content';
  const hairlineBorder = 'border-line';
  const primaryCta = 'bg-content text-surface hover:opacity-90';

  const subtotal = INVOICE_ROWS.reduce((s, r) => s + r.amount, 0);
  const grandTotal = subtotal * (1 + excelTaxPct / 100);

  const handlePreviewDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setPreviewDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const domainMap: Record<DemoTabId, 'video' | 'image' | 'pdf' | 'audio'> = {
      video_edit: 'video',
      cutout: 'image',
      pdf: 'pdf',
      video: 'video',
      audio: 'audio',
      excel: 'pdf',
    };
    setArtifactFromFile(file, domainMap[activeTab], currentTab.href);
    router.push(currentTab.href);
  };

  return (
    <div
      aria-label="Interactive workspace preview — drop a file here to launch tool"
      data-studio-appearance={windowDark ? 'dark' : 'light'}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setPreviewDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPreviewDragActive(false);
        }
      }}
      onDrop={handlePreviewDrop}
      className={`muxaro-demo-window relative w-full rounded-[14px] border overflow-hidden ${
        previewDragActive ? 'ring-2 ring-brand border-brand' : frameShell
      }`}
    >
      {previewDragActive && (
        <div className="absolute inset-0 z-30 bg-surface/95 flex flex-col items-center justify-center gap-2 px-4 text-center pointer-events-none">
          <Upload className="w-6 h-6 text-brand" aria-hidden="true" />
          <p className={`text-sm font-semibold ${primaryText}`}>
            Drop file to launch {currentTab.label}
          </p>
        </div>
      )}
      {/* Top Studio Bar */}
      <div className={`h-11 px-3.5 sm:px-4 border-b flex items-center justify-between gap-3 ${toolbarBar}`}>
        <div className="flex items-center gap-2 shrink-0">
          <MuxaroLogo size={16} className={primaryText} />
          <span className={`text-xs font-medium ${primaryText}`}>Studio preview</span>
        </div>

        <span className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium ${mutedCopy}`}>
          <span>Interactive demo — drop a file here to launch {currentTab.label}</span>
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setWindowDark((prev) => !prev)}
            aria-label={windowDark ? 'Switch preview frame to light appearance' : 'Switch preview frame to dark appearance'}
            className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${searchPill}`}
          >
            {windowDark ? <Sun className="w-3.5 h-3.5" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5" aria-hidden="true" />}
            <span className="hidden sm:inline">{windowDark ? 'Preview light' : 'Preview dark'}</span>
          </button>
        </div>
      </div>

      {/* Interactive 2-Pane Studio Layout */}
      <div className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left Navigation Sidebar */}
        <aside className={`p-3 sm:p-4 border-b md:border-b-0 md:border-r flex flex-col justify-between gap-4 ${sidebarBg}`}>
          <div className="space-y-4">
            <div>
              <p className={`px-2.5 pb-2 text-xs font-medium ${mutedCopy}`}>Core studios</p>
              <div
                role="tablist"
                aria-label="Interactive tool previews"
                className="grid grid-cols-2 md:grid-cols-1 gap-1.5 md:gap-1"
              >
                {tabs.map((tab) => {
                  const active = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`shrink-0 md:w-full h-9 px-2.5 rounded-lg border text-left text-xs font-medium flex items-center justify-between gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        active ? sidebarActive : sidebarIdle
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {tab.icon}
                        <span className="truncate">{tab.label}</span>
                      </span>
                      <span className={`hidden md:inline text-[11px] font-mono tabular-nums shrink-0 ${mutedCopy}`}>
                        {tab.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`hidden md:block pt-3 border-t ${hairlineBorder}`}>
              <p className={`px-2.5 pb-1.5 text-xs font-medium ${mutedCopy}`}>Quick launch</p>
              <div className="space-y-0.5">
                {SIDEBAR_QUICK_LINKS.map((ql) => {
                  const Icon = ql.icon;
                  return (
                    <Link
                      key={ql.href}
                      href={ql.href}
                      className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${sidebarIdle}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ql.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          <div className={`hidden md:flex items-center justify-between px-2.5 pt-3 border-t text-[11px] ${hairlineBorder} ${mutedCopy}`}>
            <span>Runs locally in browser</span>
            <Link href="/tools" className="hover:underline">
              All tools
            </Link>
          </div>
        </aside>

        {/* Right Interactive Canvas (explicit primaryText guarantees high contrast in Dark & Light modes) */}
        <div className="p-4 sm:p-6 lg:p-7 flex flex-col justify-between gap-4 min-h-[450px] lg:h-[445px] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <h2 className={`font-serif text-xl sm:text-[26px] font-normal tracking-[-0.02em] leading-[1.15] ${primaryText}`}>
              {currentTab.heading}
            </h2>
            <Link
              href={currentTab.href}
              className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${primaryCta}`}
            >
              <span>{currentTab.cta}</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Interactive Tab Panels */}
          <div key={activeTab} className="muxaro-tab-panel-enter flex-1 min-h-0 flex items-center">
            {activeTab === 'video_edit' && (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
                <div className={`lg:col-span-7 rounded-xl border p-3 space-y-2.5 ${stageCard}`}>
                  {/* Interactive Mini Program Monitor */}
                  <div className="relative rounded-lg bg-[#0B0D12] h-[165px] sm:h-[195px] flex items-center justify-center overflow-hidden border border-white/10">
                    <div
                      className={`relative h-full overflow-hidden flex items-center justify-center transition-opacity duration-200 ${
                        nleRatio === '9:16'
                          ? 'aspect-[9/16] border-x border-brand/60'
                          : nleRatio === '1:1'
                            ? 'aspect-square border-x border-brand/60'
                            : 'w-full'
                      }`}
                    >
                      <picture>
                        <source srcSet="/visuals/showcase-video-frame.webp" type="image/webp" />
                        <img
                          src="/visuals/showcase-video-frame.jpg"
                          alt="Coastal highway frame inside video studio preview"
                          className="w-full h-full object-cover"
                        />
                      </picture>
                      {nleCaptions && (
                        <div className="absolute bottom-2.5 inset-x-2 flex justify-center pointer-events-none">
                          <span className="px-2.5 py-1 rounded-md bg-black/85 border border-brand/50 text-white text-[11px] font-semibold">
                            {nlePlayheadSec < 5 ? 'Magic Cut trims dead air cleanly.' : 'Export 1080p MP4 — zero watermarks.'}
                          </span>
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-brand text-white text-[10px] font-mono">
                        {nleRatio}
                      </span>
                    </div>
                  </div>

                  {/* Interactive Magnetic Mini Timeline */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      {(nleMagicCut
                        ? [
                            { id: 'c1', label: 'Hook 0–4s', flex: 'flex-[3]' },
                            { id: 'c2', label: 'Demo 4–9s', flex: 'flex-[4]' },
                            { id: 'c3', label: 'CTA 9–12s', flex: 'flex-[2.4]' },
                          ]
                        : [
                            { id: 'c1', label: 'Hook', flex: 'flex-[3]' },
                            { id: 'gap', label: 'Gap', flex: 'flex-[1] opacity-40 border-dashed' },
                            { id: 'c2', label: 'Demo', flex: 'flex-[4]' },
                            { id: 'c3', label: 'CTA', flex: 'flex-[2]' },
                          ]
                      ).map((c) => (
                        <div
                          key={c.id}
                          className={`h-6 min-w-0 px-2 rounded border border-brand/40 bg-brand/15 text-[10px] font-mono flex items-center truncate ${primaryText} ${c.flex}`}
                        >
                          <span className="truncate">{c.label}</span>
                        </div>
                      ))}
                    </div>
                    <label className={`flex items-center gap-2 text-[11px] font-mono ${mutedCopy}`}>
                      <span>{nlePlayheadSec.toFixed(1)}s</span>
                      <input
                        type="range"
                        aria-label="Scrub preview playhead"
                        min={0}
                        max={12}
                        step={0.2}
                        value={nlePlayheadSec}
                        onChange={(e) => setNlePlayheadSec(Number(e.target.value))}
                        className="flex-1 accent-brand"
                      />
                      <span>12.0s</span>
                    </label>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className={`text-xs font-medium ${mutedCopy}`}>Try live studio controls</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['16:9', '9:16', '1:1'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setNleRatio(r)}
                        className={`h-9 rounded-xl border text-xs font-mono font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                          nleRatio === r ? selectedPresetCls : `${stageCard} hover:border-line-hover`
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setNleMagicCut((v) => !v)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        nleMagicCut ? selectedPresetCls : stageCard
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                        <span>AI Magic Cut (Strip Pauses)</span>
                      </span>
                      <span className="font-mono text-[11px]">{nleMagicCut ? 'ON' : 'OFF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNleCaptions((v) => !v)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        nleCaptions ? selectedPresetCls : stageCard
                      }`}
                    >
                      <span>Auto Captions Overlay</span>
                      <span className="font-mono text-[11px]">{nleCaptions ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>
                  <p className={`text-[11px] ${mutedCopy}`}>
                    Full studio includes Chrome/Webcam Teleprompter, Chroma Key, 5-Band EQ &amp; 4K export.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'cutout' && (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
                <div className="lg:col-span-7">
                  <div
                    className={`relative rounded-xl overflow-hidden border h-[220px] sm:h-[268px] select-none ${hairlineBorder} ${activeCutoutBg.bgClass}`}
                  >
                    <img
                      src="/visuals/showcase-cutout-isolated.webp"
                      alt="Studio headphones with background removed"
                      width={1152}
                      height={864}
                      style={{
                        transform: cutoutZoom ? 'scale(1.55)' : undefined,
                        filter: cutoutShadow ? 'drop-shadow(0 12px 18px rgba(0,0,0,0.45))' : undefined,
                      }}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-200"
                    />

                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - cutoutSplit}% 0 0)` }}
                    >
                      <picture>
                        <source srcSet="/visuals/showcase-cutout-studio.webp" type="image/webp" />
                        <img
                          src="/visuals/showcase-cutout-studio.jpg"
                          alt="Original studio headphones photograph on plinth"
                          width={1152}
                          height={864}
                          style={{ transform: cutoutZoom ? 'scale(1.55)' : undefined }}
                          className="w-full h-full object-cover transition-transform duration-200"
                        />
                      </picture>
                    </div>

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-surface shadow-md"
                      style={{ left: `${cutoutSplit}%` }}
                    >
                      <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface border border-line text-content shadow-md flex items-center justify-center">
                        <MoveHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md bg-cinema/85 text-cinema-ink text-[11px] font-medium">
                      Original
                    </div>
                    <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-md bg-surface/95 border border-line text-content text-[11px] font-medium">
                      PNG Cutout
                    </div>

                    <input
                      type="range"
                      min={8}
                      max={92}
                      value={cutoutSplit}
                      onChange={(e) => setCutoutSplit(Number(e.target.value))}
                      aria-label="Compare original photo and background cutout"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize touch-none"
                    />
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className={`text-xs font-medium ${mutedCopy}`}>Test backdrop &amp; edge matte</p>
                  <div className="grid grid-cols-2 gap-2">
                    {CUTOUT_BACKDROPS.map((bg) => {
                      const selected = bg.id === cutoutBg;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => {
                            setCutoutBg(bg.id);
                            if (cutoutSplit > 45) setCutoutSplit(26);
                          }}
                          className={`h-9 px-3 rounded-xl border text-xs font-medium text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                            selected ? `${selectedPresetCls} font-semibold` : `${stageCard} hover:border-line-hover`
                          }`}
                        >
                          {bg.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCutoutZoom((z) => !z)}
                      className={`h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                        cutoutZoom ? selectedPresetCls : stageCard
                      }`}
                    >
                      <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{cutoutZoom ? '2x Edge On' : '1.5x Edge Lens'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCutoutShadow((s) => !s)}
                      className={`h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center ${
                        cutoutShadow ? selectedPresetCls : stageCard
                      }`}
                    >
                      <span>{cutoutShadow ? 'Shadow On' : 'Drop Shadow'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'pdf' && (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
                <div className={`lg:col-span-7 rounded-xl overflow-hidden border relative h-[210px] sm:h-[268px] ${hairlineBorder}`}>
                  <picture>
                    <source srcSet="/visuals/showcase-pdf-studio.webp" type="image/webp" />
                    <img
                      src="/visuals/showcase-pdf-studio.jpg"
                      alt="Printed report sheets and pen arranged on a desk"
                      width={1344}
                      height={756}
                      className="w-full h-full object-cover"
                    />
                  </picture>
                  <div className="absolute inset-x-3 bottom-3 rounded-xl bg-cinema border border-cinema-border px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-lg">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-cinema-ink truncate">quarterly-report.pdf</p>
                      <p className="text-[11px] text-cinema-ink/80">38 pages, {activePdf.note.toLowerCase()}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-cinema-ink/75 line-through tabular-nums">42.8 MB</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-success-bg border border-success/40 text-xs font-semibold text-success tabular-nums">
                        {activePdf.result}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className={`text-xs font-medium ${mutedCopy}`}>Choose compression preset</p>
                  <div className="grid grid-cols-3 lg:grid-cols-1 gap-2">
                    {PDF_PRESETS.map((preset) => {
                      const selected = preset.id === pdfPreset;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setPdfPreset(preset.id)}
                          className={`p-3 rounded-xl border text-left flex flex-col lg:flex-row lg:items-center justify-between gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                            selected ? selectedPresetCls : `${stageCard} hover:border-line-hover`
                          }`}
                        >
                          <div>
                            <span className="block text-xs font-semibold">{preset.label}</span>
                            <span className={`hidden lg:block text-[11px] ${mutedCopy}`}>{preset.note}</span>
                          </div>
                          <span className="text-xs font-semibold text-success tabular-nums">{preset.result}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success tabular-nums">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{activePdf.savings}</span>
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'video' && (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
                <div className={`lg:col-span-7 rounded-xl overflow-hidden border bg-cinema relative h-[210px] sm:h-[268px] ${hairlineBorder}`}>
                  <picture>
                    <source srcSet="/visuals/showcase-video-frame.webp" type="image/webp" />
                    <img
                      src="/visuals/showcase-video-frame.jpg"
                      alt="Coastal road video frame at golden hour"
                      width={1344}
                      height={756}
                      className="w-full h-full object-cover"
                    />
                  </picture>
                  <div className="absolute inset-x-3 bottom-3 rounded-xl bg-cinema/95 backdrop-blur-md border border-cinema-border px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-cinema-ink truncate">coastal-drive-clip.mp4</p>
                      <p className="text-[11px] text-cinema-muted">
                        {activeVideo.limit} limit / {activeVideo.bitrate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-cinema-muted line-through tabular-nums">482 MB</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-success-bg border border-success/30 text-xs font-semibold text-success tabular-nums">
                        {activeVideo.target}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className={`text-xs font-medium ${mutedCopy}`}>Pick upload limit</p>
                  <div className="grid grid-cols-3 lg:grid-cols-1 gap-2">
                    {VIDEO_PRESETS.map((preset) => {
                      const selected = preset.id === videoPreset;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setVideoPreset(preset.id)}
                          className={`p-3 rounded-xl border text-left flex flex-col lg:flex-row lg:items-center justify-between gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                            selected ? selectedPresetCls : `${stageCard} hover:border-line-hover`
                          }`}
                        >
                          <div>
                            <span className="block text-xs font-semibold">{preset.label}</span>
                            <span className={`hidden lg:block text-[11px] ${mutedCopy}`}>{preset.note}</span>
                          </div>
                          <span className="text-xs font-semibold text-success tabular-nums">{preset.target}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className={`text-xs ${mutedCopy}`}>Two-pass bitrate target keeps audio in exact sync.</p>
                </div>
              </div>
            )}

            {activeTab === 'audio' && (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
                <div className={`lg:col-span-7 rounded-xl border p-4 space-y-3 ${stageCard}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold">interview-stem.wav</span>
                    <span className="px-2 py-0.5 rounded bg-brand/15 text-brand font-mono text-[10px]">
                      {audioDenoise ? 'afftdn -25dB + Loudnorm' : 'Raw Mic Signal'}
                    </span>
                  </div>
                  <div className="h-16 px-2 rounded-lg bg-[#0B0D12] border border-white/10 flex items-center gap-1 overflow-hidden">
                    {[0.3, 0.7, 0.45, 0.85, 0.25, 0.9, 0.6, 0.35, 0.8, 0.55, 0.2, 0.75, 0.92, 0.4, 0.65, 0.3, 0.88, 0.5].map(
                      (amp, i) => {
                        const hPct = audioDenoise && amp < 0.36 ? 12 : Math.round(amp * 82);
                        return (
                          <span
                            key={i}
                            className="flex-1 rounded-full transition-[height,background-color] duration-200"
                            style={{
                              height: `${hPct}%`,
                              backgroundColor: amp > 0.6 ? '#1E4ED0' : 'rgba(250,252,255,0.45)',
                            }}
                          />
                        );
                      }
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {AUDIO_QUOTES.map((q) => (
                      <button
                        key={q.sec}
                        type="button"
                        onClick={() => setAudioActiveSec(q.sec)}
                        className={`w-full p-2 rounded-lg border text-left text-xs flex items-center gap-2 transition-colors ${
                          audioActiveSec === q.sec ? selectedPresetCls : `${stageCard}`
                        }`}
                      >
                        <span className="font-mono text-[11px] text-brand shrink-0">[{q.sec.toFixed(1)}s]</span>
                        <span className="truncate">{q.text}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className={`text-xs font-medium ${mutedCopy}`}>Studio Audio Processing</p>
                  <button
                    type="button"
                    onClick={() => setAudioDenoise((d) => !d)}
                    className={`w-full p-3 rounded-xl border text-left text-xs font-semibold flex items-center justify-between ${
                      audioDenoise ? selectedPresetCls : stageCard
                    }`}
                  >
                    <span>AI Noise Suppress (FFT)</span>
                    <span className="font-mono">{audioDenoise ? 'ON' : 'OFF'}</span>
                  </button>
                  <p className={`text-xs leading-relaxed ${mutedCopy}`}>
                    Automatic captions, noise cleanup, 10-band EQ, loudness normalization &amp; WAV/MP3 stem export.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'excel' && (
              <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
                <div className={`lg:col-span-7 rounded-xl border p-4 sm:p-5 space-y-3 min-h-[220px] flex flex-col justify-center ${stageCard}`}>
                  <div className={`flex items-center justify-between gap-2 pb-2.5 border-b ${hairlineBorder}`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                      <span className={`text-xs font-medium truncate font-mono ${primaryText}`}>
                        quarterly-invoices.xlsx
                      </span>
                    </div>
                    <span className="text-xs font-medium text-success">Ready to edit</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className={`w-full text-left text-xs border-collapse ${primaryText}`}>
                      <thead>
                        <tr className={`border-b ${hairlineBorder} ${mutedCopy}`}>
                          <th className="py-1.5 pr-3 font-medium">Item</th>
                          <th className="py-1.5 px-3 font-medium">Category</th>
                          <th className="py-1.5 pl-3 font-medium text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${hairlineBorder}`}>
                        {INVOICE_ROWS.map((row) => (
                          <tr key={row.item}>
                            <td className="py-2 pr-3">{row.item}</td>
                            <td className={`py-2 px-3 ${mutedCopy}`}>{row.cat}</td>
                            <td className="py-2 pl-3 text-right font-mono tabular-nums">${row.amount.toLocaleString()}.00</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className={`border-t font-semibold ${hairlineBorder}`}>
                          <td className="pt-2 pr-3">Total ({excelTaxPct}% tax)</td>
                          <td className="pt-2 px-3" />
                          <td className="pt-2 pl-3 text-right font-mono tabular-nums text-success">
                            ${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className={`text-xs font-medium ${mutedCopy}`}>Clean tables from any PDF</p>
                  <div className="flex gap-1.5">
                    {[0, 8, 18].map((tax) => (
                      <button
                        key={tax}
                        type="button"
                        onClick={() => setExcelTaxPct(tax)}
                        className={`flex-1 py-2 rounded-xl border text-xs font-mono font-semibold ${
                          excelTaxPct === tax ? selectedPresetCls : stageCard
                        }`}
                      >
                        {tax === 0 ? 'Net 0%' : `+${tax}% Tax`}
                      </button>
                    ))}
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCopy}`}>
                    Extracts invoice rows, dates, and currency columns directly into Excel without retyping.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
