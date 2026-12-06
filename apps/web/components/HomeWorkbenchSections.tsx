'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Bookmark,
  Clock,
  Cpu,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Star,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getPinnedToolHrefs, getRecentToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { getToolIcon } from '@/lib/tool-icons';
import {
  DooAiBrainIcon,
  DooAudioBarsIcon,
  DooCloudDownloadIcon,
  DooDownloadIcon,
  DooFilmIcon,
  DooFolderIcon,
  DooPdfIcon,
} from '@/components/icons/DooIcons';

function resolveTools(hrefs: string[]): StudioToolMeta[] {
  const map = new Map(ALL_STUDIO_TOOLS.map((t) => [t.href, t]));
  return hrefs.map((href) => map.get(href)).filter((t): t is StudioToolMeta => Boolean(t));
}

export function LiveWorkspaceStrip() {
  const [recentTools, setRecentTools] = useState<StudioToolMeta[]>([]);
  const [favoriteTools, setFavoriteTools] = useState<StudioToolMeta[]>([]);

  useEffect(() => {
    const sync = () => {
      setRecentTools(resolveTools(getRecentToolHrefs()).slice(0, 4));
      setFavoriteTools(resolveTools(getPinnedToolHrefs()).slice(0, 4));
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('muxaro:prefs-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('muxaro:prefs-updated', sync);
    };
  }, []);

  if (recentTools.length === 0 && favoriteTools.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Recent and pinned workspace tools"
      className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-8"
    >
      <div className="rounded-2xl border border-line bg-surface p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto min-w-0 flex-1 py-0.5">
          {favoriteTools.length > 0 && (
            <>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary shrink-0 mr-1">
                <Bookmark className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>Pinned</span>
              </span>
              {favoriteTools.map((tool) => {
                const Icon = getToolIcon(tool.href);
                return (
                  <Link
                    key={`pin-${tool.href}`}
                    href={tool.href}
                    onClick={() => recordRecentTool(tool.href)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-brand/25 bg-brand/8 text-xs font-medium text-content hover:border-brand transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Icon className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    <span>{tool.title}</span>
                  </Link>
                );
              })}
            </>
          )}

          {recentTools.length > 0 && (
            <>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary shrink-0 ml-1 mr-1">
                <Clock className="w-3.5 h-3.5 text-content-tertiary" aria-hidden="true" />
                <span>Recent</span>
              </span>
              {recentTools.map((tool) => (
                <Link
                  key={`rec-${tool.href}`}
                  href={tool.href}
                  onClick={() => recordRecentTool(tool.href)}
                  className="px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs text-content hover:border-line-hover transition-colors shrink-0 whitespace-nowrap"
                >
                  {tool.title}
                </Link>
              ))}
            </>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs shrink-0 whitespace-nowrap">
          <Link href="/recent" className="text-content-secondary hover:text-brand font-medium">
            History
          </Link>
          <Link href="/favorites" className="text-content-secondary hover:text-brand font-medium">
            Pinned
          </Link>
        </div>
      </div>
    </section>
  );
}

type LauncherItem = {
  id: string;
  title: string;
  blurb?: string;
  href: string;
  shortcut?: string;
  star?: boolean;
  icon: React.ComponentType<{ className?: string }>;
};

const LAUNCHER_CATEGORIES: LauncherItem[] = [
  { id: 'cat-video', title: 'Video', blurb: 'Download 8K, compress, trim, captions', href: '/tools?section=video', shortcut: '⌘1', icon: DooFilmIcon },
  { id: 'cat-audio', title: 'Audio', blurb: '10-band EQ, de-noise, stem splitter', href: '/tools?section=audio', shortcut: '⌘2', icon: DooAudioBarsIcon },
  { id: 'cat-images', title: 'Images', blurb: 'AVIF, cutout, EXIF scrub, vector', href: '/tools/image', shortcut: '⌘3', icon: ImageIcon },
  { id: 'cat-pdf', title: 'PDF', blurb: 'Merge, compress, OCR, Excel, sign', href: '/tools/pdf', shortcut: '⌘4', icon: DooPdfIcon },
  { id: 'cat-ai', title: 'Copilot & AI', blurb: 'Offline Excel, Python sandbox, models', href: '/ai', shortcut: '⌘5', icon: DooAiBrainIcon },
  { id: 'cat-files', title: 'Files & Utilities', blurb: 'CSV SQL, JSON, ZIP inspector, QR', href: '/tools/utilities', shortcut: '⌘6', icon: DooFolderIcon },
];

const LAUNCHER_FAVORITES: LauncherItem[] = [
  { id: 'fav-dl', title: 'Download Video', blurb: 'YouTube, X, TikTok, Instagram & more', href: '/#main-workspace', star: true, icon: DooDownloadIcon },
  { id: 'fav-compress', title: 'Compress Video', blurb: 'Target 10 MB or 16 MB for Discord & chat', href: '/tools/video-compressor', star: true, icon: DooFilmIcon },
  { id: 'fav-shotreel', title: '3D Shotreel Motion', blurb: 'Animate UI screenshots to WebM video', href: '/tools/design/shotreel-studio', star: true, icon: DooCloudDownloadIcon },
  { id: 'fav-secrets', title: 'API Secret Scanner', blurb: 'Detect keys & audit .env locally', href: '/tools/dev/secret-scanner', star: true, icon: ShieldCheck },
  { id: 'fav-merge', title: 'Merge PDF', blurb: 'Combine & reorder pages privately', href: '/tools/pdf/merge', star: true, icon: DooPdfIcon },
  { id: 'fav-excel', title: 'PDF to Excel', blurb: 'Extract clean spreadsheets locally', href: '/tools/pdf/pdf-to-excel', star: true, icon: Wrench },
  { id: 'fav-cutout', title: 'Background Cutout', blurb: 'One-click transparent PNG cutout', href: '/tools/image/background-remove', star: true, icon: ImageIcon },
];

export function StudioCraftShowcases() {
  const router = useRouter();
  const [filter, setFilter] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const visibleItems = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const combined = [...LAUNCHER_CATEGORIES, ...LAUNCHER_FAVORITES];
    if (!q) return combined;
    return combined.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.blurb && item.blurb.toLowerCase().includes(q))
    );
  }, [filter]);

  const visibleIndexById = useMemo(
    () => new Map(visibleItems.map((item, idx) => [item.id, idx])),
    [visibleItems]
  );

  useEffect(() => {
    setSelectedIdx(0);
  }, [filter]);

  const filteredCats = useMemo(() => visibleItems.filter((i) => i.id.startsWith('cat-')), [visibleItems]);
  const filteredFavs = useMemo(() => visibleItems.filter((i) => i.id.startsWith('fav-')), [visibleItems]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (visibleItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (i + 1) % visibleItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (i - 1 + visibleItems.length) % visibleItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visibleItems[selectedIdx];
      if (target) {
        recordRecentTool(target.href);
        router.push(target.href);
      }
    }
  };

  return (
    <section
      aria-labelledby="studio-showcases-heading"
      className="muxaro-cv-section max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-12"
    >
      <div className="max-w-3xl mx-auto">
        <div className="flex items-baseline justify-between gap-4 mb-3 px-1">
          <h2
            id="studio-showcases-heading"
            className="text-sm font-semibold text-content tracking-[-0.01em]"
          >
            Quick Studio Box
          </h2>
          <Link
            href="/tools"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
          >
            <span>Browse tools</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Interactive macOS Spotlight-style Frosted Launcher */}
        <div className="space-y-2.5">
          <div className="mac-glass-box rounded-[18px] px-4 py-2.5 flex items-center gap-3">
            <Search className="w-4 h-4 text-content-secondary shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Jump to Video, PDF compress, Audio DAW, Copilot…"
              aria-label="Filter quick studio actions"
              className="flex-1 bg-transparent text-sm text-content placeholder:text-content-tertiary focus:outline-none"
            />
            <div className="hidden sm:flex items-center gap-1 text-[11px] font-mono text-content-tertiary shrink-0">
              <kbd className="min-w-[20px] h-5 px-1.5 rounded bg-black/[0.06] dark:bg-white/[0.12] inline-grid place-items-center text-content-secondary">↑</kbd>
              <kbd className="min-w-[20px] h-5 px-1.5 rounded bg-black/[0.06] dark:bg-white/[0.12] inline-grid place-items-center text-content-secondary">↓</kbd>
              <kbd className="min-w-[20px] h-5 px-1.5 rounded bg-black/[0.06] dark:bg-white/[0.12] inline-grid place-items-center text-content-secondary">↵</kbd>
            </div>
          </div>

          <div className="mac-glass-box rounded-[20px] p-2 space-y-2">
            {visibleItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-content-secondary">
                No quick action matched. Press{' '}
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command', { detail: { query: filter } }))}
                  className="text-brand font-semibold hover:underline"
                >
                  ⌘K
                </button>{' '}
                to search the full catalog.
              </div>
            ) : (
              <>
                {filteredCats.length > 0 && (
                  <div>
                    {filteredCats.map((item) => {
                      const idx = visibleIndexById.get(item.id) ?? 0;
                      const active = idx === selectedIdx;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIdx(idx)}
                          onClick={() => {
                            recordRecentTool(item.href);
                            router.push(item.href);
                          }}
                          className={`w-full px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors ${
                            active
                              ? 'bg-black/[0.06] dark:bg-white/[0.12] text-content'
                              : 'text-content-secondary hover:text-content'
                          }`}
                        >
                          <Icon className="w-[18px] h-[18px] shrink-0 text-brand" />
                          <span className="text-[13px] font-semibold text-content shrink-0">
                            {item.title}
                          </span>
                          {item.blurb && (
                            <span className="text-xs text-content-tertiary truncate hidden sm:inline">
                              {item.blurb}
                            </span>
                          )}
                          <span className="flex-1" />
                          {item.shortcut && (
                            <kbd className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.10] font-mono text-[10px] text-content-tertiary">
                              {item.shortcut}
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {filteredFavs.length > 0 && (
                  <div className={filteredCats.length > 0 ? 'pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]' : ''}>
                    <div className="px-3 py-1 text-[11px] font-medium text-content-tertiary">
                      Favorites
                    </div>
                    {filteredFavs.map((item) => {
                      const idx = visibleIndexById.get(item.id) ?? 0;
                      const active = idx === selectedIdx;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIdx(idx)}
                          onClick={() => {
                            recordRecentTool(item.href);
                            router.push(item.href);
                          }}
                          className={`w-full px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors ${
                            active
                              ? 'bg-black/[0.06] dark:bg-white/[0.12] text-content'
                              : 'text-content-secondary hover:text-content'
                          }`}
                        >
                          <Icon className="w-[18px] h-[18px] shrink-0 text-content-secondary" />
                          <span className="text-[13px] font-semibold text-content shrink-0">
                            {item.title}
                          </span>
                          {item.blurb && (
                            <span className="text-xs text-content-tertiary truncate">
                              {item.blurb}
                            </span>
                          )}
                          <span className="flex-1" />
                          {item.star && (
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function LocalArchitectureBand() {
  const pillars = [
    { icon: Lock, title: 'Zero uploads', body: 'WASM execution in browser tab.' },
    { icon: Cpu, title: 'Local WebGPU', body: 'Open models and Pyodide offline.' },
    { icon: WifiOff, title: 'No accounts', body: 'Open studio without credit gates.' },
    { icon: HardDrive, title: 'Companion apps', body: 'Optional Windows & Android builds.' },
  ];

  return (
    <section
      aria-labelledby="privacy-architecture-heading"
      className="muxaro-cv-section max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-line"
    >
      <div className="ios-glass-card rounded-[24px] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-brand">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Privacy architecture</span>
            </div>
            <h2
              id="privacy-architecture-heading"
              className="text-xl sm:text-2xl font-display font-semibold tracking-[-0.025em] text-content"
            >
              Files stay on your device.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <Link
              href="/downloads"
              className="h-9 px-4 rounded-full bg-brand text-white font-semibold inline-flex items-center gap-1.5 hover:bg-brand-hover transition-colors shadow-sm"
            >
              <DooCloudDownloadIcon className="w-3.5 h-3.5" />
              <span>Desktop App</span>
            </Link>
            <Link
              href="/settings?tab=ai"
              className="ios-glass-pill h-9 px-3.5 rounded-full font-medium text-content inline-flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5 text-content-secondary" aria-hidden="true" />
              <span>API &amp; Models</span>
            </Link>
            <Link
              href="/docs/security"
              className="ios-glass-pill h-9 px-3.5 rounded-full font-medium text-content inline-flex items-center"
            >
              Security
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] p-3.5 space-y-2"
              >
                <span className="w-8 h-8 rounded-lg border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-white/[0.06] inline-flex items-center justify-center text-brand">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <h3 className="text-sm font-semibold text-content">{item.title}</h3>
                <p className="text-xs text-content-secondary">{item.body}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Asymmetric Showcase Spotlight Bento (cta.gallery & modulify.ai craft) */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/ai"
          className="md:col-span-2 ios-glass-card rounded-[22px] p-5 sm:p-6 flex flex-col justify-between gap-4 group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-brand">
              <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden="true" />
              <span>Agent Harness v4</span>
            </span>
            <ArrowUpRight className="w-4 h-4 text-content-tertiary group-hover:text-brand transition-colors" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-display font-semibold text-content tracking-[-0.02em]">
              Plan, Execute, Verify — right inside Copilot.
            </h3>
            <p className="text-xs sm:text-sm text-content-secondary max-w-xl">
              Autonomous subgoal checklists, Python WASM plotting, PDF table extraction, and slash commands with deterministic postcondition checks.
            </p>
          </div>
        </Link>

        <Link
          href="/tools/video-compressor"
          className="ios-glass-card rounded-[22px] p-5 sm:p-6 flex flex-col justify-between gap-4 group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-content-secondary">FFmpeg Media Engine</span>
            <ArrowUpRight className="w-4 h-4 text-content-tertiary group-hover:text-brand transition-colors" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-display font-semibold text-content tracking-[-0.02em]">
              Target-Size Video Compressor
            </h3>
            <p className="text-xs sm:text-sm text-content-secondary">
              Compress clips to exact 10 MB Discord or 16 MB WhatsApp caps locally via WebAssembly.
            </p>
          </div>
        </Link>
      </div>
    </section>
  );
}
