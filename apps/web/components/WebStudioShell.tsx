'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AudioLines,
  Bookmark,
  ChevronRight,
  Clock,
  Code2,
  Database,
  Download,
  FileText,
  Film,
  Grid2x2,
  Home,
  Image as ImageIcon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Type,
  Wrench,
  BookOpen,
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
import { getRecentToolHrefs, getPinnedToolHrefs } from '@/lib/recent-tools';
import { useLocale } from '@/components/LocaleContext';

interface SuiteEntry {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tools: StudioToolMeta[];
  accentClass: string;
}

const RAIL_COLLAPSED_KEY = 'muxaro.web.rail.collapsed';

export function useWorkspaceCounts() {
  const [recentCount, setRecentCount] = useState(0);
  const [favoriteCount, setFavoriteCount] = useState(0);

  useEffect(() => {
    const sync = () => {
      setRecentCount(getRecentToolHrefs().length);
      setFavoriteCount(getPinnedToolHrefs().length);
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

  return { recentCount, favoriteCount };
}

export function WebStudioSidebar() {
  const pathname = usePathname() || '/';
  const { t } = useLocale();
  const [collapsed, setCollapsed] = useState(false);
  const [expandedSuiteId, setExpandedSuiteId] = useState<string | null>(null);
  const { recentCount, favoriteCount } = useWorkspaceCounts();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(RAIL_COLLAPSED_KEY);
      if (saved === '1') setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(RAIL_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const suites = useMemo<SuiteEntry[]>(
    () => [
      {
        id: 'video',
        label: 'Video & Motion',
        href: '/tools?section=video',
        icon: Film,
        tools: CREATOR_TOOLS_CATALOG,
        accentClass: 'text-brand',
      },
      {
        id: 'pdf',
        label: 'PDF Documents',
        href: '/tools/pdf',
        icon: FileText,
        tools: [...PDF_TOOLS_CATALOG, ...PDF_EXTRA_CATALOG],
        accentClass: 'text-amber-700 dark:text-amber-400',
      },
      {
        id: 'audio',
        label: 'Audio & Signals',
        href: '/tools?section=audio',
        icon: AudioLines,
        tools: [...AUDIO_TOOLS_CATALOG, ...AUDIO_SIGNALS_CATALOG],
        accentClass: 'text-emerald-700 dark:text-emerald-400',
      },
      {
        id: 'image',
        label: 'Image Studio',
        href: '/tools/image',
        icon: ImageIcon,
        tools: [...IMAGE_TOOLS_CATALOG, ...IMAGE_EXTRA_CATALOG],
        accentClass: 'text-emerald-800 dark:text-emerald-300',
      },
      {
        id: 'data',
        label: 'Data & Tables',
        href: '/tools/data/json-studio',
        icon: Database,
        tools: DATA_TOOLS_CATALOG,
        accentClass: 'text-amber-800 dark:text-amber-300',
      },
      {
        id: 'dev',
        label: 'Developer Suite',
        href: '/tools/utilities/dev-suite',
        icon: Code2,
        tools: DEV_TOOLS_CATALOG,
        accentClass: 'text-content',
      },
      {
        id: 'design',
        label: 'Design & Color',
        href: '/tools/design/contrast-checker',
        icon: Palette,
        tools: DESIGN_TOOLS_CATALOG,
        accentClass: 'text-brand',
      },
      {
        id: 'text',
        label: 'Text & Social',
        href: '/tools/utilities/text-suite',
        icon: Type,
        tools: [...TEXT_TOOLS_CATALOG, ...SOCIAL_TOOLS_CATALOG],
        accentClass: 'text-content-secondary',
      },
      {
        id: 'utilities',
        label: 'Utilities & Math',
        href: '/tools/utilities',
        icon: Wrench,
        tools: [...UTILITIES_TOOLS_CATALOG, ...UTILITY_EXTRA_CATALOG, ...CALC_TOOLS_CATALOG],
        accentClass: 'text-content-secondary',
      },
    ],
    []
  );

  // Automatically expand matching suite when viewing a sub-tool route
  useEffect(() => {
    if (pathname.startsWith('/tools/pdf')) setExpandedSuiteId('pdf');
    else if (pathname.startsWith('/tools/image')) setExpandedSuiteId('image');
    else if (pathname.startsWith('/tools/utilities/dev-suite')) setExpandedSuiteId('dev');
    else if (pathname.startsWith('/tools/data')) setExpandedSuiteId('data');
    else if (pathname.startsWith('/tools/design')) setExpandedSuiteId('design');
    else if (pathname.startsWith('/tools/utilities/text-suite')) setExpandedSuiteId('text');
    else if (pathname.startsWith('/tools/audio')) setExpandedSuiteId('audio');
  }, [pathname]);

  const primaryLinks = [
    { href: '/', label: t.navStudio, icon: Home, count: null as number | null },
    { href: '/ai', label: t.navAi, icon: Sparkles, count: null as number | null },
    { href: '/tools', label: t.navTools, icon: Grid2x2, count: ALL_STUDIO_TOOLS.length },
    { href: '/recent', label: 'Recent', icon: Clock, count: recentCount > 0 ? recentCount : null },
    {
      href: '/favorites',
      label: 'Favorites',
      icon: Bookmark,
      count: favoriteCount > 0 ? favoriteCount : null,
    },
  ];

  const isNavActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/tools') return pathname === '/tools';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside
      aria-label="Workspace studio navigation"
      className={`muxaro-web-only-chrome hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-[100dvh] lg:shrink-0 border-r border-line bg-surface-elevated/60 select-none ${
        collapsed ? 'w-[68px]' : 'w-[248px]'
      }`}
    >
      {/* Top Rail Brand Header (exact h-14 aligned with top bar) */}
      <div
        className={`h-14 shrink-0 border-b border-line flex items-center ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        {!collapsed && (
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg py-1 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            aria-label="MUXARO Studio Home"
          >
            <svg
              viewBox="0 0 32 32"
              fill="none"
              className="w-5 h-5 text-brand shrink-0"
              aria-hidden="true"
            >
              <rect x="3" y="6" width="3" height="20" fill="currentColor" />
              <rect x="26" y="6" width="3" height="20" fill="currentColor" />
              <polygon points="3,6 16,20 29,6 29,10 16,26 3,10" fill="currentColor" />
              <line x1="3" y1="29" x2="29" y2="29" stroke="currentColor" strokeWidth="1" />
            </svg>
            <span className="font-display font-medium text-lg tracking-[-0.02em] text-content">
              MUXARO
            </span>
          </Link>
        )}

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar navigation' : 'Collapse sidebar navigation'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="w-8 h-8 rounded-lg border border-transparent hover:border-line hover:bg-surface flex items-center justify-center text-content-secondary hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Instant Command Search Trigger */}
      <div className="p-2.5 shrink-0">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('muxaro:open-command'))}
          title={`Search all ${ALL_STUDIO_TOOLS.length} tools (Ctrl/Cmd + K)`}
          aria-label="Search tools and commands"
          className={`w-full rounded-xl border border-line bg-surface hover:border-line-hover text-xs text-content-secondary hover:text-content transition-colors flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
            collapsed ? 'justify-center h-9 px-0' : 'justify-between h-9 px-2.5'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Search className="w-3.5 h-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
            {!collapsed && <span className="truncate">{t.searchPlaceholder}…</span>}
          </span>
          {!collapsed && (
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-elevated border border-line text-content-tertiary shrink-0">
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      {/* Scrollable Workbench Links & Suites */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-5">
        <nav aria-label="Primary workbench views" className="space-y-0.5">
          {primaryLinks.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`group flex items-center rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  collapsed ? 'justify-center h-9 px-0' : 'justify-between px-2.5 py-2'
                } ${
                  active
                    ? 'bg-surface border border-line text-content font-semibold shadow-sm'
                    : 'border border-transparent text-content-secondary hover:text-content hover:bg-surface/70'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-brand' : 'text-content-tertiary group-hover:text-content'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.count !== null && (
                  <span className="font-mono text-[11px] tabular-nums text-content-tertiary shrink-0">
                    {item.count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Suites Accordion (hidden subitems cleanly when collapsed) */}
        <div className="space-y-1">
          {!collapsed && (
            <div className="px-2.5 pb-1 flex items-center justify-between text-xs font-medium text-content-tertiary">
              <span>Studios</span>
              <span className="font-mono text-[11px] tabular-nums">{suites.length}</span>
            </div>
          )}

          <nav aria-label="Tool suites" className="space-y-0.5">
            {suites.map((suite) => {
              const Icon = suite.icon;
              const isExpanded = !collapsed && expandedSuiteId === suite.id;
              const suiteActive =
                suite.id === 'pdf'
                  ? pathname.startsWith('/tools/pdf')
                  : suite.id === 'image'
                    ? pathname.startsWith('/tools/image')
                    : suite.href !== '/tools/utilities' && pathname.startsWith(suite.href);

              return (
                <div key={suite.id} className="space-y-0.5">
                  <div
                    className={`flex items-center rounded-xl border transition-colors ${
                      suiteActive
                        ? 'bg-surface border-line text-content'
                        : 'border-transparent text-content-secondary hover:bg-surface/65 hover:text-content'
                    }`}
                  >
                    <Link
                      href={suite.href}
                      title={collapsed ? `${suite.label} (${suite.tools.length})` : undefined}
                      className={`flex-1 min-w-0 flex items-center gap-2.5 text-xs font-medium rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        collapsed ? 'justify-center h-9 px-0' : 'py-1.5 pl-2.5 pr-1'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${suite.accentClass}`} aria-hidden="true" />
                      {!collapsed && <span className="truncate">{suite.label}</span>}
                    </Link>

                    {!collapsed && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSuiteId((prev) => (prev === suite.id ? null : suite.id))
                        }
                        aria-expanded={isExpanded}
                        aria-label={`Toggle ${suite.label} tool shortcuts`}
                        className="shrink-0 inline-flex items-center gap-1 pr-2 py-1.5 pl-1 text-[11px] font-mono tabular-nums text-content-tertiary hover:text-content rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        <span>{suite.tools.length}</span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isExpanded ? 'rotate-90 text-content' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>

                  {/* Expanded Top 5 Tools for Quick Launch */}
                  {isExpanded && (
                    <div className="ml-4 pl-2.5 border-l border-line space-y-0.5 py-1">
                      {suite.tools.slice(0, 5).map((tool) => {
                        const toolActive = pathname === tool.href;
                        return (
                          <Link
                            key={tool.href}
                            href={tool.href}
                            className={`block truncate rounded-lg px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                              toolActive
                                ? 'bg-surface border border-line text-content font-semibold'
                                : 'text-content-secondary hover:text-content hover:bg-surface/70'
                            }`}
                          >
                            {tool.title}
                          </Link>
                        );
                      })}
                      <Link
                        href={suite.href}
                        className="block rounded-lg px-2 py-1 text-xs font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        All {suite.tools.length} tools
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Rail Footer */}
      <div className="shrink-0 border-t border-line p-2.5 space-y-1.5">
        <div className={collapsed ? 'flex flex-col items-center gap-1' : 'grid grid-cols-3 gap-1'}>
          <Link
            href="/downloads"
            title="Downloads"
            className={`flex items-center justify-center gap-1.5 rounded-lg text-xs text-content-secondary hover:text-content hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              collapsed ? 'w-9 h-8' : 'py-1.5 px-2'
            }`}
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">Apps</span>}
          </Link>
          <Link
            href="/docs"
            title="Documentation"
            className={`flex items-center justify-center gap-1.5 rounded-lg text-xs text-content-secondary hover:text-content hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              collapsed ? 'w-9 h-8' : 'py-1.5 px-2'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">Docs</span>}
          </Link>
          <Link
            href="/settings"
            title="Settings"
            className={`flex items-center justify-center gap-1.5 rounded-lg text-xs text-content-secondary hover:text-content hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              collapsed ? 'w-9 h-8' : 'py-1.5 px-2'
            }`}
          >
            <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">Prefs</span>}
          </Link>
        </div>

        {!collapsed && (
          <div className="px-2 py-1.5 rounded-lg bg-surface border border-line flex items-center gap-2 text-xs text-content-secondary">
            <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
            <span className="truncate">{t.zeroUploadPill}</span>
          </div>
        )}
      </div>
    </aside>
  );
}
