'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AudioWaveform,
  Bookmark,
  Camera,
  ChevronRight,
  Clock,
  Cloud,
  Film,
  GitBranch,
  Image as ImageIcon,
  Link2,
  Monitor,
  Pin,
  Search,
} from 'lucide-react';
import {
  GlassActionButton,
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassTabs,
} from '@/components/liquid-glass';
import { toast } from '@/components/liquid-glass/glass-toast';
import { detectPlatform, PlatformIcon } from '@/components/HeroOmnibox';
import {
  ALL_STUDIO_TOOLS,
  AUDIO_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  IMAGE_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
  type StudioToolMeta,
} from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import {
  getPinnedToolHrefs,
  getRecentToolHrefs,
  recordRecentTool,
  togglePinnedTool,
} from '@/lib/recent-tools';
import { isDesktopApp, triggerHapticTap } from '@/lib/native-bridge';

type StudioSuiteKey = 'all' | 'video' | 'audio' | 'image' | 'utilities';

export interface StudioSuiteBrowserProps {
  onOpenCommandPalette: () => void;
  onOpenDrive: () => void;
  onQuickCameraScan?: () => void;
  onCaptureScreen?: () => void;
}

const FLAGSHIP_WORKSTATIONS = [
  {
    href: '/tools/video-editor',
    title: 'Video Timeline Studio',
    subtitle: 'Trim clips, add subtitles & resize cleanly for mobile',
    icon: Film,
    tone: 'text-warning bg-warning-bg border-warning/25',
    badge: '60fps',
  },
  {
    href: '/tools/audio-editor',
    title: 'Audio Studio',
    subtitle: 'Trim waveforms, clean voice noise & isolate vocals',
    icon: AudioWaveform,
    tone: 'text-success bg-success-bg border-success/20',
    badge: 'Audio',
  },
  {
    href: '/tools/image',
    title: 'Photo Studio',
    subtitle: 'Remove backgrounds, shrink size & clean photo details',
    icon: ImageIcon,
    tone: 'text-brand bg-brand/12 border-brand/20',
    badge: 'Local',
  },
  {
    href: '/tools/workflows',
    title: 'Workflows & Batch',
    subtitle: 'Chain multiple steps to process a folder in one go',
    icon: GitBranch,
    tone: 'text-content bg-surface-elevated border-line',
    badge: 'Batch',
  },
] as const;

const SUITE_TAB_OPTIONS: Array<{ value: StudioSuiteKey; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'image', label: 'Images' },
  { value: 'utilities', label: 'Utils' },
];

export default function StudioSuiteBrowser({
  onOpenCommandPalette,
  onOpenDrive,
  onQuickCameraScan,
  onCaptureScreen,
}: StudioSuiteBrowserProps) {
  const router = useRouter();
  const [suite, setSuite] = useState<StudioSuiteKey>('all');
  const [filterText, setFilterText] = useState('');
  const deferredFilterText = useDeferredValue(filterText);
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);
  const [recentHrefs, setRecentHrefs] = useState<string[]>([]);
  const [linkDraft, setLinkDraft] = useState('');
  const [showAllCards, setShowAllCards] = useState(false);

  useEffect(() => {
    const sync = () => {
      setPinnedHrefs(getPinnedToolHrefs());
      setRecentHrefs(getRecentToolHrefs());
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('muxaro:prefs-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('muxaro:prefs-updated', sync);
    };
  }, []);

  useEffect(() => {
    setShowAllCards(false);
  }, [suite, filterText]);

  const detectedPlatform = useMemo(() => detectPlatform(linkDraft), [linkDraft]);

  const quickStripTools = useMemo(() => {
    const map = new Map(ALL_STUDIO_TOOLS.map((t) => [t.href, t]));
    const pinned = pinnedHrefs.map((h) => ({ tool: map.get(h), kind: 'pinned' as const }));
    const recent = recentHrefs
      .filter((h) => !pinnedHrefs.includes(h))
      .map((h) => ({ tool: map.get(h), kind: 'recent' as const }));
    return [...pinned, ...recent]
      .filter((x): x is { tool: StudioToolMeta; kind: 'pinned' | 'recent' } => Boolean(x.tool))
      .slice(0, 8);
  }, [pinnedHrefs, recentHrefs]);

  const combinedTools = useMemo<StudioToolMeta[]>(() => {
    const base =
      suite === 'video'
        ? CREATOR_TOOLS_CATALOG.filter((t) => !t.href.startsWith('/tools/audio'))
        : suite === 'audio'
          ? AUDIO_TOOLS_CATALOG
          : suite === 'image'
            ? IMAGE_TOOLS_CATALOG
            : suite === 'utilities'
              ? UTILITIES_TOOLS_CATALOG
              : [
                  ...CREATOR_TOOLS_CATALOG,
                  ...AUDIO_TOOLS_CATALOG,
                  ...IMAGE_TOOLS_CATALOG,
                  ...UTILITIES_TOOLS_CATALOG,
                ];
    const q = deferredFilterText.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) => `${t.title} ${t.description} ${t.tag}`.toLowerCase().includes(q));
  }, [suite, deferredFilterText]);

  const visibleTools =
    showAllCards || filterText.trim().length > 0 ? combinedTools : combinedTools.slice(0, 24);

  const handleOpen = (href: string) => {
    void triggerHapticTap();
    recordRecentTool(href);
    const normalized = href.includes('?') ? href : href.endsWith('/') ? href : `${href}/`;
    router.push(normalized);
  };

  const handleInspectLink = async () => {
    const target = linkDraft.trim();
    if (!target) {
      toast.warning('Paste a media URL first');
      return;
    }
    void triggerHapticTap();
    if (isDesktopApp() && window.muxaroDesktop?.probeUrl) {
      try {
        const res = await window.muxaroDesktop.probeUrl(target);
        if (res.ok) {
          toast.success(res.title || 'Stream inspected', {
            description: `${res.formats?.length ?? 0} quality tracks ready`,
          });
        }
      } catch {
        // Fallback smoothly to media workbench route
      }
    }
    router.push(`/?url=${encodeURIComponent(target)}`);
  };

  const renderWorkstationCard = (ws: (typeof FLAGSHIP_WORKSTATIONS)[number], mobileCarousel = false) => {
    const Icon = ws.icon;
    return (
      <button
        key={ws.href}
        type="button"
        onClick={() => handleOpen(ws.href)}
        className={`${
          mobileCarousel ? 'app-snap-item w-[68%] min-[420px]:w-[48%] shrink-0' : ''
        } app-card-tactile rounded-[22px] p-3.5 text-left flex flex-col justify-between gap-2.5 motion-safe:transition-[transform,border-color] motion-safe:duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${ws.tone}`}>
            <Icon className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="px-2 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] text-[10px] font-mono font-medium text-content-secondary">
            {ws.badge}
          </span>
        </div>
        <div>
          <div className="text-[13px] font-semibold text-content leading-tight flex items-center justify-between gap-1">
            <span className="truncate">{ws.title}</span>
            <ChevronRight className="w-3.5 h-3.5 text-content-tertiary shrink-0" aria-hidden="true" />
          </div>
          <div className="text-[11px] text-content-secondary mt-1 leading-snug line-clamp-2">
            {ws.subtitle}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4">
      <div className="max-w-4xl mx-auto space-y-6 pb-8">
        {/* Hero Liquid Glass Media & Quick-Launch Deck (sits over optical refraction stage) */}
        <section className="muxaro-glass-stage rounded-[28px] p-2 sm:p-3 border border-line/70">
          <GlassCard className="w-full p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-serif font-normal tracking-[-0.02em] text-content">
                    Media &amp; Tool Studio
                  </h1>
                  <GlassBadge className="bg-brand text-white text-[10px]">Private</GlassBadge>
                </div>
                <p className="text-xs text-content-secondary">
                  {ALL_STUDIO_TOOLS.length} free tools for video, audio, photos, and PDFs right on your device.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onQuickCameraScan && (
                  <GlassButton
                    size="md"
                    material="clear"
                    onClick={onQuickCameraScan}
                    icon={<Camera className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                    iconPosition="start"
                  >
                    <span>Scan</span>
                  </GlassButton>
                )}
                {onCaptureScreen && (
                  <GlassButton
                    size="md"
                    material="clear"
                    onClick={onCaptureScreen}
                    icon={<Monitor aria-hidden="true" />}
                    iconPosition="start"
                    className="hidden sm:inline-flex"
                  >
                    <span>Screen</span>
                  </GlassButton>
                )}
                <GlassButton
                  size="md"
                  material="tinted"
                  onClick={onOpenDrive}
                  icon={<Cloud aria-hidden="true" />}
                  iconPosition="start"
                  className="bg-brand text-white"
                >
                  <span>Drive</span>
                </GlassButton>
              </div>
            </div>

            {/* Uniform 40px Search Launcher + Smart Stream Link Bar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <GlassButton
                size="md"
                material="clear"
                onClick={onOpenCommandPalette}
                className="w-full justify-between !px-3.5 text-xs font-medium text-content-secondary"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Search className="w-4 h-4 shrink-0 text-brand" aria-hidden="true" />
                  <span className="truncate">Search all {ALL_STUDIO_TOOLS.length} tools…</span>
                </span>
                <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.12] text-[10px] font-mono ml-2">
                  Ctrl+K
                </kbd>
              </GlassButton>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleInspectLink();
                }}
                className="h-10 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white/75 dark:bg-black/30 pl-3 pr-1 flex items-center gap-2"
              >
                {detectedPlatform ? (
                  <PlatformIcon platform={detectedPlatform} className="w-4 h-4 text-brand shrink-0" />
                ) : (
                  <Link2 className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
                )}
                <input
                  type="url"
                  value={linkDraft}
                  onChange={(e) => setLinkDraft(e.target.value)}
                  placeholder="Paste video or audio URL…"
                  aria-label="Inspect remote media URL"
                  className="flex-1 min-w-0 bg-transparent text-xs text-content placeholder:text-content-tertiary focus:outline-none"
                />
                <GlassActionButton
                  size="sm"
                  material="tinted"
                  pendingLabel="Checking"
                  successLabel="Opened"
                  onAction={handleInspectLink}
                  className="bg-brand text-white shrink-0"
                >
                  Open link
                </GlassActionButton>
              </form>
            </div>
          </GlassCard>
        </section>

        {/* Pinned & Recent Horizontal Glass Pill Strip (Mobbin / LiveWorkspace pattern) */}
        {quickStripTools.length > 0 && (
          <section aria-label="Pinned and recent tools" className="space-y-2">
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1">
              {quickStripTools.map(({ tool, kind }) => {
                const Icon = getToolIcon(tool.href);
                return (
                  <button
                    key={`${kind}-${tool.href}`}
                    type="button"
                    onClick={() => handleOpen(tool.href)}
                    className="ios-glass-pill h-8 px-3 rounded-full text-xs font-medium text-content inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {kind === 'pinned' ? (
                      <Bookmark className="w-3 h-3 text-brand shrink-0" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3 h-3 text-content-tertiary shrink-0" aria-hidden="true" />
                    )}
                    <Icon className="w-3.5 h-3.5 text-content-secondary shrink-0" aria-hidden="true" />
                    <span>{tool.title}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Flagship Workstations: Mobile Snap Carousel / Desktop 4-Up Bento */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-semibold text-content-secondary">Creative Workstations</h2>
            <span className="md:hidden text-[11px] text-content-tertiary">Swipe</span>
          </div>

          <div className="md:hidden app-snap-carousel gap-2.5 pb-1">
            {FLAGSHIP_WORKSTATIONS.map((ws) => renderWorkstationCard(ws, true))}
          </div>

          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            {FLAGSHIP_WORKSTATIONS.map((ws) => renderWorkstationCard(ws, false))}
          </div>
        </section>

        {/* Suite Filter Lens & Tactile Tool Grid */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <GlassTabs<StudioSuiteKey>
              aria-label="Filter studio suite tools"
              size="sm"
              value={suite}
              onValueChange={(next) => {
                void triggerHapticTap();
                setSuite(next);
              }}
              options={SUITE_TAB_OPTIONS}
              className="bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.10] max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/[0.12]"
            />

            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter current suite…"
              aria-label="Filter tools in active suite"
              className="w-full sm:w-56 h-9 px-3.5 rounded-full border border-line bg-surface text-xs text-content placeholder:text-content-tertiary focus:outline-none focus:border-brand"
            />
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleTools.map((tool) => {
              const Icon = getToolIcon(tool.href);
              const tone = TOOL_ICON_TONE[tool.accentKind];
              const isPinned = pinnedHrefs.includes(tool.href);
              return (
                <div
                  key={tool.href}
                  className="app-card-tactile rounded-[20px] p-3.5 flex flex-col justify-between gap-2.5 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpen(tool.href)}
                      aria-label={`Open ${tool.title}`}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${tone}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void triggerHapticTap();
                        const next = togglePinnedTool(tool.href);
                        setPinnedHrefs(next);
                        toast(next.includes(tool.href) ? `Pinned ${tool.title}` : `Unpinned ${tool.title}`);
                      }}
                      aria-label={isPinned ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                        isPinned ? 'text-brand bg-brand/12' : 'text-content-tertiary hover:text-content'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpen(tool.href)}
                    className="text-left block w-full min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
                  >
                    <span className="block text-[13px] font-semibold text-content leading-tight line-clamp-1">
                      {tool.title}
                    </span>
                    <span className="block text-[11px] text-content-secondary mt-1 leading-snug line-clamp-2">
                      {tool.description}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpen(tool.href)}
                    className="flex items-center justify-between gap-1.5 pt-2 border-t border-line-subtle text-[11px] text-content-secondary hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded min-w-0"
                  >
                    <span className="font-medium truncate">{tool.tag}</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          {!showAllCards && filterText.trim().length === 0 && combinedTools.length > visibleTools.length && (
            <div className="flex justify-center pt-1">
              <GlassButton
                size="md"
                material="clear"
                onClick={() => setShowAllCards(true)}
              >
                Show all {combinedTools.length} tools in suite
              </GlassButton>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
