'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  ArrowUpRight,
  Cpu,
  Cloud,
  Search,
  History,
  LayoutGrid,
  List,
  Pin,
  Clock,
  Sliders,
  Maximize2,
  Minimize2,
  ShieldCheck,
} from 'lucide-react';
import {
  ALL_STUDIO_TOOLS,
  AUDIO_SIGNALS_CATALOG,
  AUDIO_TOOLS_CATALOG,
  CALC_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  DATA_TOOLS_CATALOG,
  DESIGN_TOOLS_CATALOG,
  DEV_TOOLS_CATALOG,
  IMAGE_EXTRA_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_EXTRA_CATALOG,
  PDF_TOOLS_CATALOG,
  SOCIAL_TOOLS_CATALOG,
  TEXT_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
  UTILITY_EXTRA_CATALOG,
  type StudioToolMeta,
} from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import { getPinnedToolHrefs, getRecentToolHrefs, recordRecentTool, togglePinnedTool } from '@/lib/recent-tools';
import { useWorkspacePrefs, type WorkspaceSortMode } from '@/lib/workspace-prefs';
import { useLocale } from '@/components/LocaleContext';

type SectionFilter = 'all' | 'video' | 'pdf' | 'audio' | 'image' | 'utilities' | 'data' | 'dev' | 'design' | 'social' | 'text' | 'calculators';
type InputFacet = 'all' | 'pdf' | 'video' | 'audio' | 'image' | 'text' | 'zip';

const VIDEO_CATEGORIES = ['All', 'Core', 'Compress & Trim', 'Creator & Audio', 'Inspect & Batch'] as const;
const PDF_CATEGORIES = ['All', 'Create', 'Edit', 'Optimize', 'Convert', 'Secure'] as const;
const AUDIO_CATEGORIES = ['All', 'Waveform & Stems', 'Restoration & Master', 'Speech & Voice'] as const;
const IMAGE_CATEGORIES = ['All', 'Optimize', 'Transform', 'Privacy & Color'] as const;
const UTILITY_CATEGORIES = ['All', 'Text & Data', 'Developer Tools', 'Archives & Privacy', 'Workflow & Batch', 'Barcodes & QR'] as const;

const INPUT_FACETS: ReadonlyArray<{ id: InputFacet; label: string }> = [
  { id: 'all', label: 'All files' },
  { id: 'pdf', label: 'PDF / Docs' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'image', label: 'Image / SVG' },
  { id: 'text', label: 'Text & JSON' },
  { id: 'zip', label: 'Archives' },
];

function matchesInputFacet(tool: StudioToolMeta, facet: InputFacet): boolean {
  if (facet === 'all') return true;
  if (facet === 'pdf') return tool.domain === 'pdf' || tool.href.includes('pdf');
  if (facet === 'video') return tool.domain === 'video';
  if (facet === 'audio') return tool.domain === 'audio' || Boolean(tool.audioCapable);
  if (facet === 'image') {
    return (
      tool.domain === 'image' ||
      tool.domain === 'design' ||
      tool.domain === 'social' ||
      tool.href.includes('image') ||
      tool.href.includes('svg') ||
      tool.keywords.some((k) => k === 'jpg' || k === 'png' || k === 'image to pdf')
    );
  }
  if (facet === 'text') {
    return (
      tool.domain === 'data' ||
      tool.domain === 'text' ||
      tool.href.includes('text-suite') ||
      tool.href.includes('dev-suite') ||
      tool.href.includes('productivity-suite') ||
      tool.href.includes('html-to-pdf')
    );
  }
  if (facet === 'zip') {
    return (
      tool.href.includes('archive-suite') ||
      tool.href.includes('batch') ||
      tool.href.includes('folder-inspector') ||
      tool.href.includes('file-compare') ||
      tool.keywords.includes('zip')
    );
  }
  return true;
}

export default function ToolsCatalogGrid({
  initialSection = 'all',
}: {
  initialSection?: SectionFilter;
}) {
  const { prefs, updatePrefs } = useWorkspacePrefs();
  const { t } = useLocale();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [section, setSection] = useState<SectionFilter>(initialSection);
  const [category, setCategory] = useState<string>('All');
  const [inputFacet, setInputFacet] = useState<InputFacet>('all');
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [localOnly, setLocalOnly] = useState<boolean>(false);
  const [recentHrefs, setRecentHrefs] = useState<string[]>([]);
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);

  const applySectionFilter = (nextSection: SectionFilter) => {
    setSection(nextSection);
    setCategory('All');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextSection === 'all') url.searchParams.delete('section');
      else url.searchParams.set('section', nextSection);
      window.history.replaceState(null, '', url.toString());
    }
  };

  useEffect(() => {
    setRecentHrefs(getRecentToolHrefs());
    setPinnedHrefs(getPinnedToolHrefs());
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      const sec = sp.get('section');
      if (
        sec === 'video' ||
        sec === 'pdf' ||
        sec === 'audio' ||
        sec === 'image' ||
        sec === 'utilities' ||
        sec === 'data' ||
        sec === 'dev' ||
        sec === 'design' ||
        sec === 'social' ||
        sec === 'text' ||
        sec === 'calculators' ||
        sec === 'all'
      ) {
        setSection(sec);
        setCategory('All');
      }
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  // Super ToolKit / BentoPDF style keyboard shortcuts: '/' focuses search, Alt+W toggles full width
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === '/' && !isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      } else if (e.altKey && e.key.toLowerCase() === 'w' && !isInput) {
        e.preventDefault();
        updatePrefs((prev) => ({ ...prev, fullWidth: !prev.fullWidth }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [updatePrefs]);

  const availableCategories = useMemo(() => {
    if (section === 'video') return [...VIDEO_CATEGORIES];
    if (section === 'pdf') return [...PDF_CATEGORIES];
    if (section === 'audio') return [...AUDIO_CATEGORIES];
    if (section === 'image') return [...IMAGE_CATEGORIES];
    if (section === 'utilities') return [...UTILITY_CATEGORIES];
    return ['All'];
  }, [section]);

  const filterList = (list: StudioToolMeta[]) => {
    const tokens = deferredSearchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = list.filter((tool) => {
      if (category !== 'All' && tool.category !== category) return false;
      if (!matchesInputFacet(tool, inputFacet)) return false;
      if (localOnly && tool.tierBadge !== 'Local Instant' && tool.tierBadge !== 'Hybrid') {
        return false;
      }
      if (tokens.length > 0) {
        const haystack = [
          tool.title,
          tool.description,
          tool.category,
          tool.tag,
          tool.href,
          ...tool.keywords,
        ]
          .join(' ')
          .toLowerCase();
        if (!tokens.every((tok) => haystack.includes(tok))) return false;
      }
      return true;
    });
    if (prefs.sortMode === 'az') {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (prefs.sortMode === 'recent') {
      const rank = new Map<string, number>();
      pinnedHrefs.forEach((h, i) => rank.set(h, i));
      recentHrefs.forEach((h, i) => {
        if (!rank.has(h)) rank.set(h, 100 + i);
      });
      return [...filtered].sort((a, b) => (rank.get(a.href) ?? 999) - (rank.get(b.href) ?? 999));
    }
    return filtered;
  };

  const videoTools = useMemo(
    () =>
      section === 'all' || section === 'video'
        ? filterList([
            ...CREATOR_TOOLS_CATALOG,
            ...AUDIO_SIGNALS_CATALOG.filter((t) => t.domain === 'video'),
          ])
        : [],
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const pdfTools = useMemo(
    () => (section === 'all' || section === 'pdf' ? filterList([...PDF_TOOLS_CATALOG, ...PDF_EXTRA_CATALOG]) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const audioStudioTools = useMemo(
    () =>
      section === 'all' || section === 'audio'
        ? filterList([
            ...AUDIO_TOOLS_CATALOG,
            ...AUDIO_SIGNALS_CATALOG.filter((t) => t.domain === 'audio'),
            ...CREATOR_TOOLS_CATALOG.filter((t) => Boolean(t.audioCapable)),
          ])
        : [],
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const imageTools = useMemo(
    () => (section === 'all' || section === 'image' ? filterList([...IMAGE_TOOLS_CATALOG, ...IMAGE_EXTRA_CATALOG]) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const utilityTools = useMemo(
    () =>
      section === 'all' || section === 'utilities'
        ? filterList([...UTILITIES_TOOLS_CATALOG, ...UTILITY_EXTRA_CATALOG])
        : [],
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const dataTools = useMemo(
    () => (section === 'all' || section === 'data' ? filterList(DATA_TOOLS_CATALOG) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const devTools = useMemo(
    () => (section === 'all' || section === 'dev' ? filterList(DEV_TOOLS_CATALOG) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const designTools = useMemo(
    () => (section === 'all' || section === 'design' ? filterList(DESIGN_TOOLS_CATALOG) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const socialTools = useMemo(
    () => (section === 'all' || section === 'social' ? filterList(SOCIAL_TOOLS_CATALOG) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const textTools = useMemo(
    () => (section === 'all' || section === 'text' ? filterList(TEXT_TOOLS_CATALOG) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const calcTools = useMemo(
    () => (section === 'all' || section === 'calculators' ? filterList(CALC_TOOLS_CATALOG) : []),
    [section, category, inputFacet, localOnly, deferredSearchQuery, prefs.sortMode, pinnedHrefs, recentHrefs] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const filteredTools = useMemo(() => {
    const unique = new Map<string, StudioToolMeta>();
    for (const tool of [
      ...videoTools,
      ...pdfTools,
      ...audioStudioTools,
      ...imageTools,
      ...utilityTools,
      ...dataTools,
      ...devTools,
      ...designTools,
      ...socialTools,
      ...textTools,
      ...calcTools,
    ]) {
      unique.set(tool.href, tool);
    }
    return [...unique.values()];
  }, [videoTools, pdfTools, audioStudioTools, imageTools, utilityTools, dataTools, devTools, designTools, socialTools, textTools, calcTools]);

  const hasActiveFilters = Boolean(searchQuery.trim()) || inputFacet !== 'all' || localOnly || category !== 'All' || section !== 'all';

  const quickAccessTools = useMemo(() => {
    const combined = [...new Set([...pinnedHrefs, ...recentHrefs])];
    return combined
      .map((href) => ALL_STUDIO_TOOLS.find((t) => t.href === href))
      .filter((t): t is StudioToolMeta => Boolean(t))
      .slice(0, 6);
  }, [pinnedHrefs, recentHrefs]);

  const handleTogglePin = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    e.stopPropagation();
    setPinnedHrefs(togglePinnedTool(href));
  };

  const renderToolRow = (tool: StudioToolMeta) => {
    const Icon = getToolIcon(tool.href) || RefreshCw;
    const isLocal = tool.tierBadge === 'Local Instant' || tool.domain === 'pdf';
    const isPinned = pinnedHrefs.includes(tool.href);

    return (
      <div
        key={tool.href}
        className="tools-list-row px-4 py-3 flex items-center justify-between gap-4 hover:bg-black/[0.025] dark:hover:bg-white/[0.04] transition-colors group"
      >
        <Link
          href={tool.href}
          onClick={() => recordRecentTool(tool.href)}
          className="flex items-center gap-3.5 min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-xl"
        >
          <span
            className={`tools-list-icon w-8 h-8 rounded-md border flex items-center justify-center shrink-0 ${TOOL_ICON_TONE[tool.accentKind]}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-content group-hover:text-brand truncate tracking-[-0.01em]">
                {tool.title}
              </span>
              {tool.beta && (
                <span className="px-1.5 py-0.5 rounded-full bg-surface-elevated text-[10px] font-medium text-content-secondary">
                  Beta
                </span>
              )}
            </div>
            <p className="text-xs text-content-secondary truncate">{tool.description}</p>
          </div>
        </Link>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline font-mono text-[11px] text-content-tertiary">
            {tool.tag}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-content-secondary">
            {isLocal ? (
              <ShieldCheck className="w-3 h-3 text-success shrink-0" aria-hidden="true" />
            ) : (
              <Cloud className="w-3 h-3 text-brand" aria-hidden="true" />
            )}
            <span className="hidden md:inline font-medium">
              {tool.domain === 'pdf' || tool.tierBadge === 'Local Instant'
                ? 'On device'
                : tool.tierBadge === 'Hybrid'
                  ? 'Device / Cloud'
                  : 'Fast Cloud'}
            </span>
          </span>
          <button
            type="button"
            onClick={(e) => handleTogglePin(e, tool.href)}
            aria-label={isPinned ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
            className={`p-1.5 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              isPinned ? 'text-brand bg-brand/10' : 'text-content-tertiary hover:text-content hover:bg-surface-elevated'
            }`}
          >
            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <Link
            href={tool.href}
            onClick={() => recordRecentTool(tool.href)}
            aria-label={`Open ${tool.title}`}
            className="text-content-tertiary group-hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
          >
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  };

  const renderCard = (tool: StudioToolMeta) => {
    const Icon = getToolIcon(tool.href) || RefreshCw;
    const isLocal = tool.tierBadge === 'Local Instant' || tool.domain === 'pdf';
    const isPinned = pinnedHrefs.includes(tool.href);

    return (
      <div
        key={tool.href}
        className="group relative flex min-h-[144px] sm:min-h-[164px] flex-col justify-between rounded-2xl border border-line bg-surface p-4 sm:p-5 transition-[border-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-line-hover motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <div className="flex items-start justify-between gap-3 mb-3.5 relative z-10">
          <div
            className="w-9 h-9 rounded-xl border border-line bg-main text-content-secondary group-hover:text-brand flex items-center justify-center shrink-0 transition-colors"
          >
            <Icon className="w-[17px] h-[17px]" aria-hidden={true} />
          </div>
          <div className="flex items-center gap-1.5">
            {tool.beta && (
              <span className="px-2 py-0.5 rounded-full bg-surface-elevated text-[10px] font-semibold text-content-secondary">
                Beta
              </span>
            )}
            <span className="rounded-full border border-line-subtle bg-surface-elevated/80 px-2 py-1 font-mono text-[10px] font-medium text-content-tertiary">
              {tool.tag}
            </span>
            <button
              type="button"
              onClick={(e) => handleTogglePin(e, tool.href)}
              aria-label={isPinned ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
              className={`relative z-20 p-1.5 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                isPinned
                  ? 'text-brand bg-brand/10'
                  : 'text-content-tertiary opacity-70 group-hover:opacity-100 hover:text-content hover:bg-surface-elevated'
              }`}
            >
              <Pin className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <Link
          href={tool.href}
          onClick={() => recordRecentTool(tool.href)}
          className="flex-1 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-xl after:content-[''] after:absolute after:inset-0"
        >
          <div>
            <p className="mb-1 text-[11px] font-medium text-content-tertiary">
              {tool.category}
            </p>
            <h3 className="text-[15px] leading-snug font-display font-semibold text-content mb-1 tracking-[-0.015em] group-hover:text-brand transition-colors">
              {tool.title}
            </h3>
            <p className="text-xs text-content-secondary leading-snug line-clamp-1 mb-3">
              {tool.description}
            </p>
          </div>

          <div className="pt-3 border-t border-line-subtle flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-content-secondary">
              {isLocal ? (
                <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
              )}
              <span>
                {tool.domain === 'pdf' || tool.tierBadge === 'Local Instant'
                  ? 'On device'
                  : tool.tierBadge === 'Hybrid'
                    ? 'Device / Cloud'
                    : 'Fast Cloud'}
              </span>
            </span>
            <ArrowUpRight
              className="w-4 h-4 text-content-tertiary group-hover:text-brand motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-safe:transition-transform"
              aria-hidden="true"
            />
          </div>
        </Link>
      </div>
    );
  };

  return (
    <div className={`space-y-5 sm:space-y-6 min-w-0 max-w-full ${prefs.fullWidth ? 'w-full' : ''}`}>
      {/* Primary Search + Quick Workspace Controls */}
      <div className="space-y-3 min-w-0 max-w-full rounded-[24px] border border-line bg-surface/80 p-3 sm:p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="w-4 h-4 text-content-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${ALL_STUDIO_TOOLS.length} tools…`}
              aria-label="Search tools"
              className="w-full h-10 pl-10 pr-12 rounded-xl border border-line bg-surface text-sm sm:text-xs text-content placeholder:text-content-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-surface-elevated text-[11px] font-medium text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                Clear
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-surface-elevated border border-line font-mono text-[10px] text-content-tertiary pointer-events-none"
              >
                /
              </kbd>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLocalOnly((v) => !v)}
                aria-pressed={localOnly}
                className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  localOnly
                    ? 'bg-brand/10 border-brand/35 text-brand'
                    : 'bg-surface border-line text-content-secondary hover:text-content'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.filterLocalHybrid}</span>
              </button>

              <label className="h-9 inline-flex items-center gap-1.5 px-2.5 rounded-xl border border-line bg-surface text-xs text-content-secondary focus-within:border-line-focus">
                <Sliders className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Sort tools</span>
                <select
                  value={prefs.sortMode}
                  onChange={(e) => updatePrefs({ sortMode: e.target.value as WorkspaceSortMode })}
                  aria-label="Sort tools"
                  className="bg-transparent text-xs font-medium text-content focus:outline-none"
                >
                  <option value="category">By suite</option>
                  <option value="az">A to Z</option>
                  <option value="recent">Recent</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updatePrefs((prev) => ({ ...prev, fullWidth: !prev.fullWidth }))}
                aria-pressed={prefs.fullWidth}
                title="Toggle full-width mode (Alt+W)"
                className={`hidden lg:inline-flex h-9 items-center gap-1.5 px-2.5 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  prefs.fullWidth
                    ? 'bg-brand/10 border-brand/35 text-brand'
                    : 'bg-surface border-line text-content-secondary hover:text-content'
                }`}
              >
                {prefs.fullWidth ? (
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <div
                role="group"
                aria-label="Layout density"
                className="h-9 inline-flex items-center p-0.5 rounded-xl border border-line bg-surface"
              >
                <button
                  type="button"
                  onClick={() => updatePrefs({ viewMode: 'cards' })}
                  aria-pressed={prefs.viewMode === 'cards'}
                  aria-label="Bento card grid"
                  className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    prefs.viewMode === 'cards' ? 'bg-surface-elevated text-content' : 'text-content-secondary hover:text-content'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ viewMode: 'compact' })}
                  aria-pressed={prefs.viewMode === 'compact'}
                  aria-label="Compact list view"
                  className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    prefs.viewMode === 'compact' ? 'bg-surface-elevated text-content' : 'text-content-secondary hover:text-content'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-0.5 text-[11px] text-content-tertiary" aria-live="polite">
          <span className="font-medium text-content-secondary">
            {filteredTools.length} {filteredTools.length === 1 ? 'tool' : 'tools'} shown
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            Runs on your device
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            Uses cloud helper for large files
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategory('All');
                setInputFacet('all');
                setLocalOnly(false);
                applySectionFilter('all');
              }}
              className="text-brand font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Single-Row Scrollable Suite Rail on Mobile (wraps cleanly on desktop) */}
        <div
          role="tablist"
          aria-label="Switch tool suite"
          className="w-full min-w-0 max-w-full flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5"
        >
          {[
            { id: 'all' as const, name: 'All', count: ALL_STUDIO_TOOLS.length },
            { id: 'video' as const, name: 'Video', count: CREATOR_TOOLS_CATALOG.length + AUDIO_SIGNALS_CATALOG.filter((item) => item.domain === 'video').length },
            { id: 'pdf' as const, name: 'PDF', count: PDF_TOOLS_CATALOG.length + PDF_EXTRA_CATALOG.length },
            { id: 'audio' as const, name: 'Audio', count: AUDIO_TOOLS_CATALOG.length + AUDIO_SIGNALS_CATALOG.filter((item) => item.domain === 'audio').length },
            { id: 'image' as const, name: 'Images', count: IMAGE_TOOLS_CATALOG.length + IMAGE_EXTRA_CATALOG.length },
            { id: 'data' as const, name: 'Data', count: DATA_TOOLS_CATALOG.length },
            { id: 'dev' as const, name: 'Dev', count: DEV_TOOLS_CATALOG.length },
            { id: 'design' as const, name: 'Design', count: DESIGN_TOOLS_CATALOG.length },
            { id: 'social' as const, name: 'Social', count: SOCIAL_TOOLS_CATALOG.length },
            { id: 'text' as const, name: 'Text', count: TEXT_TOOLS_CATALOG.length },
            { id: 'calculators' as const, name: 'Calculators', count: CALC_TOOLS_CATALOG.length },
            { id: 'utilities' as const, name: 'Utilities', count: UTILITIES_TOOLS_CATALOG.length + UTILITY_EXTRA_CATALOG.length },
          ].map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => applySectionFilter(tab.id)}
                className={`px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-medium whitespace-nowrap tabular-nums border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  active
                    ? 'bg-brand text-brand-fg border-brand shadow-sm'
                    : 'bg-surface border-line text-content-secondary hover:text-content hover:border-line-hover'
                }`}
              >
                <span>{tab.name}</span>
                <span className={`ml-1.5 text-[10px] ${active ? 'opacity-75' : 'text-content-tertiary'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <details
          className="catalog-advanced-filters"
          open={advancedFiltersOpen || inputFacet !== 'all' || category !== 'All'}
          onToggle={(event) => setAdvancedFiltersOpen(event.currentTarget.open)}
        >
          <summary className="catalog-advanced-summary">
            <Sliders aria-hidden="true" />
            <span>More filters</span>
            {(inputFacet !== 'all' || category !== 'All') && (
              <span className="catalog-active-filter-count" aria-label="Filters active">•</span>
            )}
          </summary>
          <div className="catalog-advanced-content">
            <div
              role="group"
              aria-label="Filter by input file type"
              className="catalog-filter-row"
            >
              <span className="catalog-filter-label">{t.worksWithLabel}</span>
              {INPUT_FACETS.map((facet) => {
                const active = inputFacet === facet.id;
                return (
                  <button
                    key={facet.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setInputFacet(facet.id)}
                    className={`catalog-filter-option ${active ? 'is-active' : ''}`}
                  >
                    {facet.label}
                  </button>
                );
              })}
            </div>

            {availableCategories.length > 1 && (
              <div
                role="tablist"
                aria-label="Filter by category"
                className="catalog-filter-row"
              >
                <span className="catalog-filter-label">Category</span>
                {availableCategories.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategory(cat)}
                      className={`catalog-filter-option ${active ? 'is-active' : ''}`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </details>
      </div>

      {/* Recently Used / Pinned Compact Strip */}
      {quickAccessTools.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary">
              <Clock className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Pinned and recent</span>
            </span>
            <span className="text-[11px] text-content-tertiary">
              Saved on device
            </span>
          </div>
          <div className="w-full min-w-0 max-w-full flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
            {quickAccessTools.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="ios-glass-pill shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {pinnedHrefs.includes(tool.href) && (
                  <Pin className="w-3 h-3 text-brand" aria-hidden="true" />
                )}
                <span>{tool.title}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Video Section */}
      {videoTools.length > 0 && (
        <section id="video-section" aria-labelledby="video-section-heading" className="muxaro-cv-section space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
            <h2 id="video-section-heading" className="text-xl sm:text-[24px] font-serif font-normal text-content tracking-[-0.02em]">
              Video &amp; Audio ({videoTools.length})
            </h2>
            {section === 'all' && (
              <button
                type="button"
                onClick={() => applySectionFilter('video')}
                className="text-xs font-semibold text-brand hover:underline whitespace-nowrap"
              >
                Filter Video only
              </button>
            )}
          </div>

          {prefs.viewMode === 'compact' ? (
            <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
              {videoTools.map((tool) => renderToolRow(tool))}
            </div>
          ) : (
            <div className="muxaro-stage-enter grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {videoTools.map((tool) => renderCard(tool))}
            </div>
          )}
        </section>
      )}

      {/* PDF Section */}
      {pdfTools.length > 0 && (
        <section id="pdf-section" aria-labelledby="pdf-section-heading" className="muxaro-cv-section space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
            <h2 id="pdf-section-heading" className="text-xl sm:text-[24px] font-serif font-normal text-content tracking-[-0.02em]">
              PDF ({pdfTools.length})
            </h2>

            <div className="flex items-center gap-3">
              <Link
                href="/tools/pdf/recent"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>History</span>
              </Link>
              <Link
                href="/tools/pdf"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline whitespace-nowrap"
              >
                <span>Open PDF</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {prefs.viewMode === 'compact' ? (
            <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
              {pdfTools.map((tool) => renderToolRow(tool))}
            </div>
          ) : (
            <div className="muxaro-stage-enter grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {pdfTools.map((tool) => renderCard(tool))}
            </div>
          )}
        </section>
      )}

      {/* Audio & Speech Studio */}
      {audioStudioTools.length > 0 && (section === 'audio' || section === 'all') && (
        <section id="audio-section" aria-labelledby="audio-section-heading" className="muxaro-cv-section space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
            <h2 id="audio-section-heading" className="text-xl sm:text-[24px] font-serif font-normal text-content tracking-[-0.02em]">
              Audio &amp; Speech ({audioStudioTools.length})
            </h2>
            <Link
              href="/tools/audio-editor"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline whitespace-nowrap"
            >
              <span>Audio Editor</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {prefs.viewMode === 'compact' ? (
            <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
              {audioStudioTools.map((tool) => renderToolRow(tool))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {audioStudioTools.map((tool) => renderCard(tool))}
            </div>
          )}
        </section>
      )}

      {/* Image Studio */}
      {imageTools.length > 0 && (
        <section id="image-section" aria-labelledby="image-section-heading" className="muxaro-cv-section space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
            <h2 id="image-section-heading" className="text-xl sm:text-[24px] font-serif font-normal text-content tracking-[-0.02em]">
              Images ({imageTools.length})
            </h2>
            <Link
              href="/tools/image"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline whitespace-nowrap"
            >
              <span>Open Images</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {prefs.viewMode === 'compact' ? (
            <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
              {imageTools.map((tool) => renderToolRow(tool))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {imageTools.map((tool) => renderCard(tool))}
            </div>
          )}
        </section>
      )}

      {/* Utilities, Batch & Workflows */}
      {utilityTools.length > 0 && (
        <section id="utilities-section" aria-labelledby="utilities-section-heading" className="muxaro-cv-section space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
            <h2 id="utilities-section-heading" className="text-xl sm:text-[24px] font-serif font-normal text-content tracking-[-0.02em]">
              Utilities &amp; Workflows ({utilityTools.length})
            </h2>
            <Link
              href="/tools/workflows"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline whitespace-nowrap"
            >
              <span>Workflows</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {prefs.viewMode === 'compact' ? (
            <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
              {utilityTools.map((tool) => renderToolRow(tool))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {utilityTools.map((tool) => renderCard(tool))}
            </div>
          )}
        </section>
      )}

      {(
        [
          { id: 'data', heading: `Data & Spreadsheets (${dataTools.length})`, list: dataTools },
          { id: 'dev', heading: `Developer Tools (${devTools.length})`, list: devTools },
          { id: 'design', heading: `Design & Colors (${designTools.length})`, list: designTools },
          { id: 'social', heading: `Social (${socialTools.length})`, list: socialTools },
          { id: 'text', heading: `Text & Markdown (${textTools.length})`, list: textTools },
          { id: 'calculators', heading: `Calculators (${calcTools.length})`, list: calcTools },
        ] as const
      ).map(
        (grp) =>
          grp.list.length > 0 && (
            <section key={grp.id} id={`${grp.id}-section`} aria-labelledby={`${grp.id}-heading`} className="muxaro-cv-section space-y-4 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
                <h2 id={`${grp.id}-heading`} className="text-xl sm:text-[24px] font-serif font-normal text-content tracking-[-0.02em]">
                  {grp.heading}
                </h2>
              </div>
              {prefs.viewMode === 'compact' ? (
                <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
                  {grp.list.map((tool) => renderToolRow(tool))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {grp.list.map((tool) => renderCard(tool))}
                </div>
              )}
            </section>
          )
      )}

      {videoTools.length === 0 &&
        pdfTools.length === 0 &&
        audioStudioTools.length === 0 &&
        imageTools.length === 0 &&
        utilityTools.length === 0 &&
        dataTools.length === 0 &&
        devTools.length === 0 &&
        designTools.length === 0 &&
        socialTools.length === 0 &&
        textTools.length === 0 &&
        calcTools.length === 0 && (
        <div className="p-10 rounded-2xl border border-line bg-surface text-center space-y-3">
          <p className="text-sm font-semibold text-content">{t.noToolsMatch}</p>
          <p className="text-xs text-content-secondary">Try “compress video”, “sign PDF”, “CSV chart”, or “remove metadata”.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCategory('All');
              setInputFacet('all');
              setLocalOnly(false);
            }}
            className="px-4 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-line-hover"
          >
            {t.resetFilters}
          </button>
        </div>
      )}
    </div>
  );
}
