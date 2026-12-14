'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  FileText,
  Film,
  History,
  Maximize2,
  Minimize2,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Search,
  ShieldCheck,
  X,
  Zap,
  Cloud,
} from 'lucide-react';
import {
  ALL_STUDIO_TOOLS,
  CREATOR_TOOLS_CATALOG,
  PDF_EXTRA_CATALOG,
  PDF_TOOLS_CATALOG,
  STUDIO_COUNTS,
  type StudioToolMeta,
} from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import { formatBytes } from '@/lib/formatters';
import { isCapacitorApp, isDesktopApp, isNativeAppRuntime } from '@/lib/native-bridge';
import { getNativeRuntimeModeSync } from '@/lib/native-navigation';
import { useOpenedArtifact, type OpenedArtifact } from '@/lib/opened-artifact';
import {
  getPinnedToolHrefs,
  getRecentToolHrefs,
  recordRecentTool,
  togglePinnedTool,
} from '@/lib/recent-tools';
import { useWorkspacePrefs } from '@/lib/workspace-prefs';

export interface UnifiedToolWorkspaceProps {
  suite: 'pdf' | 'video';
  currentHref: string;
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  historyHref?: string;
  historyLabel?: string;
  badgeText?: string;
  statusLabel: string;
  statusTone?: 'local' | 'hybrid' | 'cloud';
  activeLoadedNames?: string[];
  onSelectSessionArtifact?: (artifact: OpenedArtifact) => void;
  children: React.ReactNode;
}

/**
 * ONE Reusable Studio Workspace Shell across PDF, Video, and Audio tools:
 * - Stirling-inspired collapsible left-hand searchable tool switcher with Pinned/Recent quick access
 * - Session File Shelf keeping loaded files ready across tool transitions (0 server uploads)
 * - BentoPDF-inspired Full-Width Mode toggle (Alt+W) & clean keyboard shortcuts
 */
export default function UnifiedToolWorkspace({
  suite,
  currentHref,
  title,
  description,
  backHref,
  backLabel,
  historyHref,
  historyLabel = 'Local History',
  badgeText,
  statusLabel,
  statusTone = 'local',
  activeLoadedNames = [],
  onSelectSessionArtifact,
  children,
}: UnifiedToolWorkspaceProps) {
  const { prefs, updatePrefs } = useWorkspacePrefs();
  const { sessionFiles, artifact, selectSessionFile, removeSessionFile } = useOpenedArtifact();

  const [railSuite, setRailSuite] = useState<'pdf' | 'video'>(suite);
  const [railQuery, setRailQuery] = useState('');
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);
  const [recentHrefs, setRecentHrefs] = useState<string[]>([]);
  const [nativePlatform, setNativePlatform] = useState<'exe' | 'apk' | null>(null);

  useEffect(() => {
    if (isDesktopApp()) setNativePlatform('exe');
    else if (isCapacitorApp()) setNativePlatform('apk');
    else setNativePlatform(getNativeRuntimeModeSync());
  }, []);

  useEffect(() => {
    setRailSuite(suite);
  }, [suite]);

  useEffect(() => {
    setPinnedHrefs(getPinnedToolHrefs());
    setRecentHrefs(getRecentToolHrefs());
    if (currentHref) {
      recordRecentTool(currentHref);
    }
  }, [currentHref]);

  // Keyboard shortcuts: Alt+W toggles Full-Width Mode, Alt+B toggles Tool Switcher Rail
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if (e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        updatePrefs((prev) => ({ ...prev, fullWidth: !prev.fullWidth }));
      } else if (e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        updatePrefs((prev) => ({ ...prev, toolRailOpen: !prev.toolRailOpen }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [updatePrefs]);

  const railTools = useMemo(() => {
    const q = railQuery.trim().toLowerCase();
    const base =
      q.length > 0
        ? ALL_STUDIO_TOOLS
        : railSuite === 'pdf'
        ? [...PDF_TOOLS_CATALOG, ...PDF_EXTRA_CATALOG]
        : CREATOR_TOOLS_CATALOG;

    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [railSuite, railQuery]);

  const groupedRailTools = useMemo(() => {
    const map = new Map<string, StudioToolMeta[]>();
    for (const tool of railTools) {
      const key = railQuery.trim()
        ? `${tool.domain === 'pdf' ? 'PDF' : tool.domain === 'audio' ? 'Audio' : 'Video'}: ${tool.category}`
        : tool.category;
      const list = map.get(key) ?? [];
      list.push(tool);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [railTools, railQuery]);

  const quickAccessTools = useMemo(() => {
    const combined = [...new Set([...pinnedHrefs, ...recentHrefs])].filter((h) => h !== currentHref);
    return combined
      .map((href) => ALL_STUDIO_TOOLS.find((t) => t.href === href))
      .filter((t): t is StudioToolMeta => Boolean(t))
      .slice(0, 4);
  }, [pinnedHrefs, recentHrefs, currentHref]);

  const domainSessionFiles = useMemo(() => {
    return sessionFiles.filter((item) =>
      suite === 'pdf'
        ? item.domain === 'pdf' || item.domain === 'image'
        : item.domain === 'video' || item.domain === 'audio'
    );
  }, [sessionFiles, suite]);

  const handleTogglePin = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    e.stopPropagation();
    setPinnedHrefs(togglePinnedTool(href));
  };

  const isApk = nativePlatform === 'apk';
  const containerClass = isApk
    ? 'w-full max-w-2xl mx-auto px-3.5 py-3'
    : prefs.fullWidth
      ? 'w-full max-w-none mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8'
      : 'w-full max-w-[1240px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8';

  const hasSidebar = isApk ? false : prefs.toolRailOpen;
  const resolvedBackHref = nativePlatform === 'exe' ? '/app' : isApk ? '/m' : backHref;
  const resolvedBackLabel =
    nativePlatform === 'exe' ? 'Workstation' : isApk ? 'Mobile Studio' : backLabel;

  return (
    <div className={isApk ? 'w-full min-h-0 pb-24' : 'w-full min-h-[calc(100dvh-140px)] pb-28 lg:pb-10 scroll-mt-20'}>
      <div className={containerClass}>
        {/* Top Unified Breadcrumb & Workbench Controls (collapsed into a single compact strip on APK) */}
        {isApk ? (
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-line">
            <div className="flex items-center gap-2 min-w-0">
              {badgeText && (
                <span className="px-2 py-0.5 rounded-full bg-surface-elevated border border-line text-[10px] font-mono text-content-secondary whitespace-nowrap">
                  {badgeText}
                </span>
              )}
              {historyHref && (
                <Link
                  href={historyHref}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline whitespace-nowrap"
                >
                  <History className="w-3 h-3" aria-hidden="true" />
                  <span>{historyLabel}</span>
                </Link>
              )}
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-elevated border border-line text-[11px] font-medium text-content-secondary whitespace-nowrap">
              {statusTone === 'local' ? (
                <ShieldCheck className="w-3 h-3 text-success shrink-0" aria-hidden="true" />
              ) : statusTone === 'hybrid' ? (
                <Zap className="w-3 h-3 text-success shrink-0" aria-hidden="true" />
              ) : (
                <Cloud className="w-3 h-3 text-brand shrink-0" aria-hidden="true" />
              )}
              <span>{statusLabel}</span>
            </span>
          </div>
        ) : (
          <div className="unified-workspace-toolbar rounded-xl sm:rounded-2xl border border-line bg-surface/90 px-2.5 sm:px-3 py-1.5 sm:py-2 mb-3.5 sm:mb-5 shadow-sm flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => updatePrefs((prev) => ({ ...prev, toolRailOpen: !prev.toolRailOpen }))}
                aria-expanded={prefs.toolRailOpen}
                aria-label={prefs.toolRailOpen ? 'Hide tools sidebar' : 'Show tools sidebar'}
                title="Toggle tool switcher (Alt+B)"
                className="hidden lg:inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line bg-surface-elevated/80 hover:border-line-hover text-xs font-medium text-content whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {prefs.toolRailOpen ? (
                  <PanelLeftClose className="w-3.5 h-3.5 text-content-secondary" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="w-3.5 h-3.5 text-content-secondary" aria-hidden="true" />
                )}
                <span>{prefs.toolRailOpen ? 'Hide tools' : 'Switch tool'}</span>
              </button>

              <Link
                href={resolvedBackHref}
                className="inline-flex items-center gap-1.5 h-8 px-2 rounded-full text-xs font-medium text-content-secondary hover:text-content whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{resolvedBackLabel}</span>
              </Link>

              {historyHref && (
                <Link
                  href={historyHref}
                  className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-medium text-content-secondary hover:text-content whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <History className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{historyLabel}</span>
                </Link>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {badgeText && (
                <span className="hidden sm:inline-flex h-7 px-2.5 items-center rounded-full bg-surface-elevated text-[11px] font-medium text-content-secondary whitespace-nowrap">
                  {badgeText}
                </span>
              )}

              <button
                type="button"
                onClick={() => updatePrefs((prev) => ({ ...prev, fullWidth: !prev.fullWidth }))}
                aria-pressed={prefs.fullWidth}
                title="Toggle full-width canvas (Alt+W)"
                className="hidden lg:inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line bg-surface-elevated/80 hover:border-line-hover text-xs font-medium text-content whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {prefs.fullWidth ? (
                  <Minimize2 className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{prefs.fullWidth ? 'Centered' : 'Full canvas'}</span>
              </button>

              <span className="inline-flex items-center gap-1.5 h-7 sm:h-8 px-2.5 sm:px-3 rounded-full bg-surface-elevated text-[11px] sm:text-xs font-medium text-content-secondary whitespace-nowrap">
                {statusTone === 'cloud' ? (
                  <Cloud className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                )}
                <span>{statusLabel}</span>
              </span>
            </div>
          </div>
        )}

        {/* Main Two-Pane Workbench (Collapsible Frosted Rail + Architectural Canvas Stage) */}
        <div
          className={
            hasSidebar
              ? 'grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)] gap-5 items-start'
              : 'block'
          }
        >
          {hasSidebar && (
            <aside
              aria-label="Workspace tool switcher"
              className="unified-workspace-rail order-2 lg:order-1 rounded-[22px] border border-line bg-surface p-3 space-y-3 shadow-sm lg:sticky lg:top-20"
            >
              {/* Suite Tabs inside Left Rail */}
              <div className="flex items-center gap-1 p-1 rounded-full bg-surface-elevated/70 border border-line">
                <button
                  type="button"
                  onClick={() => setRailSuite('pdf')}
                  className={`flex-1 px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    railSuite === 'pdf'
                      ? 'bg-surface text-content shadow-sm'
                      : 'text-content-secondary hover:text-content'
                  }`}
                >
                  PDF ({STUDIO_COUNTS.pdf})
                </button>
                <button
                  type="button"
                  onClick={() => setRailSuite('video')}
                  className={`flex-1 px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    railSuite === 'video'
                      ? 'bg-surface text-content shadow-sm'
                      : 'text-content-secondary hover:text-content'
                  }`}
                >
                  Video ({STUDIO_COUNTS.video})
                </button>
              </div>

              {/* Search Tools */}
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-content-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={railQuery}
                  onChange={(e) => setRailQuery(e.target.value)}
                  placeholder="Filter tools…"
                  aria-label="Filter workspace tools"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs text-content placeholder:text-content-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
              </div>

              {/* Quick Access (Pinned & Recent) */}
              {!railQuery.trim() && quickAccessTools.length > 0 && (
                <div className="space-y-1">
                  <div className="px-1.5 text-[11px] font-medium text-content-tertiary">
                    Quick access
                  </div>
                  <div className="space-y-0.5">
                    {quickAccessTools.map((tool) => {
                      const Icon = getToolIcon(tool.href);
                      return (
                        <Link
                          key={`quick-${tool.href}`}
                          href={tool.domain === suite ? `${tool.href}?handoff=1` : tool.href}
                          onClick={() => recordRecentTool(tool.href)}
                          className="px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs text-content hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 text-content-secondary shrink-0" aria-hidden="true" />
                            <span className="truncate font-medium">{tool.title}</span>
                          </span>
                          {pinnedHrefs.includes(tool.href) && (
                            <Pin className="w-3 h-3 text-brand shrink-0" aria-hidden="true" />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Categorized Tool List */}
              <nav
                aria-label="Switch active tool"
                className="max-h-[320px] lg:max-h-[calc(100dvh-310px)] overflow-y-auto pr-0.5 space-y-3"
              >
                {groupedRailTools.length === 0 ? (
                  <p className="px-2 py-4 text-xs text-content-secondary text-center">
                    No matching tools.
                  </p>
                ) : (
                  groupedRailTools.map(([groupName, tools]) => (
                    <div key={groupName} className="space-y-0.5">
                      <div className="px-2 py-1 text-[11px] font-semibold text-content-tertiary">
                        {groupName}
                      </div>
                      {tools.map((tool) => {
                        const active = tool.href === currentHref;
                        const Icon = getToolIcon(tool.href);
                        const isPinned = pinnedHrefs.includes(tool.href);
                        const targetHref =
                          tool.domain === suite && domainSessionFiles.length > 0
                            ? `${tool.href}?handoff=1`
                            : tool.href;

                        return (
                          <div key={tool.href} className="group flex items-center gap-1">
                            <Link
                              href={targetHref}
                              onClick={() => recordRecentTool(tool.href)}
                              aria-current={active ? 'page' : undefined}
                              className={`flex-1 min-w-0 px-2 py-1.5 rounded-lg flex items-center gap-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                                active
                                  ? 'bg-brand/12 text-brand font-semibold'
                                  : 'text-content-secondary hover:text-content hover:bg-surface-elevated'
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                  active ? 'border-brand/30 bg-brand/10 text-brand' : TOOL_ICON_TONE[tool.accentKind]
                                }`}
                              >
                                <Icon className="w-3 h-3" aria-hidden="true" />
                              </span>
                              <span className="truncate">{tool.title}</span>
                            </Link>
                            <button
                              type="button"
                              onClick={(e) => handleTogglePin(e, tool.href)}
                              aria-label={isPinned ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
                              className={`p-1 rounded opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                                isPinned ? 'opacity-100 text-brand' : 'text-content-tertiary hover:text-content'
                              }`}
                            >
                              <Pin className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ))
                )}
              </nav>
            </aside>
          )}

          {/* Main Active Tool Canvas Viewport (renders first above tool switcher on mobile) */}
          <div
            className={
              isApk
                ? 'order-1 lg:order-2 min-w-0 space-y-5'
                : 'unified-workspace-stage order-1 lg:order-2 min-w-0 rounded-[20px] sm:rounded-[26px] border border-line bg-surface-elevated/35 p-1.5 sm:p-3'
            }
          >
            <div
              className={
                isApk
                  ? 'space-y-5'
                  : 'unified-workspace-canvas rounded-[16px] sm:rounded-[22px] border border-line bg-surface p-3.5 sm:p-7 space-y-4 sm:space-y-6 shadow-sm'
              }
            >
              {/* Persistent Session File Shelf */}
              {domainSessionFiles.length > 0 && (
                <div
                  aria-label="Open files"
                  className="px-2.5 sm:px-3.5 py-2 rounded-xl sm:rounded-2xl border border-line bg-surface-elevated/55 flex flex-wrap items-center gap-2"
                >
                  <span className="text-[11px] font-medium text-content-tertiary whitespace-nowrap">
                    Open:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {domainSessionFiles.slice(0, 4).map((item) => {
                      const isLoadedHere = activeLoadedNames.includes(item.file.name);
                      const isActive = artifact?.id === item.id;
                      const FileIcon =
                        item.domain === 'pdf' || item.domain === 'image'
                          ? FileText
                          : item.domain === 'audio'
                          ? Music
                          : Film;

                      return (
                        <div
                          key={item.id}
                          className={`inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-full border text-xs transition-colors ${
                            isLoadedHere
                              ? 'border-success/35 bg-success-bg text-content'
                              : isActive
                              ? 'border-brand/35 bg-brand/8 text-content'
                              : 'border-line bg-surface text-content-secondary'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              selectSessionFile(item.id);
                              onSelectSessionArtifact?.(item);
                            }}
                            className="inline-flex items-center gap-1.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                            title={isLoadedHere ? 'Active in current tool' : 'Load into current tool'}
                          >
                            {isLoadedHere ? (
                              <Check className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                            ) : (
                              <FileIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span className="max-w-[160px] truncate font-medium">{item.file.name}</span>
                            <span className="font-mono tabular-nums text-[10px] opacity-75">
                              {formatBytes(item.file.size)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSessionFile(item.id)}
                            aria-label={`Remove ${item.file.name} from session`}
                            className="p-0.5 rounded-full hover:bg-surface-elevated text-content-tertiary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tool Canvas Heading */}
              <header className={isApk ? 'space-y-1' : 'max-w-2xl space-y-1.5'}>
                <h1
                  className={
                    isApk
                      ? 'text-lg font-semibold font-sans text-content tracking-[-0.01em]'
                      : 'text-[clamp(1.5rem,3.2vw,2.25rem)] font-serif font-normal leading-[1.12] text-content tracking-[-0.025em] text-balance'
                  }
                >
                  {title}
                </h1>
                {description && (
                  <p className={isApk ? 'text-xs text-content-secondary leading-snug' : 'text-xs sm:text-sm text-content-secondary leading-relaxed'}>
                    {description}
                  </p>
                )}
              </header>

              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
