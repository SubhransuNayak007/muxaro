'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Check,
  Cpu,
  FolderDown,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Search,
  Settings,
  Sliders,
  Sparkles,
  Sun,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassTabs,
} from '@/components/liquid-glass';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu';
import { MuxaroLogo } from '@/components/brand/MuxaroLogo';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getToolIcon } from '@/lib/tool-icons';
import { getPinnedToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { triggerHapticTap } from '@/lib/native-bridge';

export interface StudioDestination<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badgeCount?: number;
}

export interface StudioAppFrameProps<T extends string> {
  surface: 'mobile' | 'desktop';
  destinations: ReadonlyArray<StudioDestination<T>>;
  activeDestination: T;
  onSelectDestination: (next: T) => void;
  onOpenCommandPalette: () => void;
  onQuickCameraScan: () => void;
  onCaptureScreen?: () => void;
  onOpenDownloads?: () => void;
  onNavigateHref: (href: string) => void;
  isDark: boolean;
  onToggleTheme: (event?: React.MouseEvent<HTMLElement>) => void;
  lightweightGpu: boolean;
  onToggleLightweight: () => void;
  glassTempoMode: 'quick' | 'default';
  onToggleGlassTempo: () => void;
  engineLabel: string;
  isNativeDesktop: boolean;
  hasCustomTitleBar: boolean;
  desktopDiag?: {
    hasFfmpeg: boolean;
    hasYtdlp: boolean;
    cpus: number;
  } | null;
  busyState: { busy: boolean; label: string };
  hideMobileBottomNav?: boolean;
  children: React.ReactNode;
}

/**
 * Dedicated App-Division Shell for Muxaro Desktop (.exe) & Mobile (.apk).
 * Combines our website's WebGL2 Liquid Glass optics + refraction bands with
 * native workstation & mobile patterns (60fps.design, Mobbin, Refero).
 */
export default function StudioAppFrame<T extends string>({
  surface,
  destinations,
  activeDestination,
  onSelectDestination,
  onOpenCommandPalette,
  onQuickCameraScan,
  onCaptureScreen,
  onOpenDownloads,
  onNavigateHref,
  isDark,
  onToggleTheme,
  lightweightGpu,
  onToggleLightweight,
  glassTempoMode,
  onToggleGlassTempo,
  engineLabel,
  isNativeDesktop,
  hasCustomTitleBar,
  desktopDiag,
  busyState,
  hideMobileBottomNav = false,
  children,
}: StudioAppFrameProps<T>) {
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [pinnedTools, setPinnedTools] = useState<StudioToolMeta[]>([]);

  useEffect(() => {
    const syncPinned = () => {
      const hrefs = getPinnedToolHrefs().slice(0, 5);
      const map = new Map(ALL_STUDIO_TOOLS.map((t) => [t.href, t]));
      setPinnedTools(hrefs.map((h) => map.get(h)).filter((t): t is StudioToolMeta => Boolean(t)));
    };
    syncPinned();
    window.addEventListener('storage', syncPinned);
    window.addEventListener('muxaro:prefs-updated', syncPinned);
    return () => {
      window.removeEventListener('storage', syncPinned);
      window.removeEventListener('muxaro:prefs-updated', syncPinned);
    };
  }, []);

  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-main text-content flex overflow-hidden app-refraction-canvas">
      {/* Desktop / Tablet Frosted Workstation Rail (Plain structural panel + Glass controls) */}
      <aside
        aria-label="Primary studio rail"
        className={`hidden md:flex flex-col shrink-0 border-r border-line app-rail-surface transition-[transform,opacity] duration-200 motion-reduce:transition-none ${
          railCollapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        <div className="h-[var(--v2-topbar-h)] px-3 border-b border-line flex items-center justify-between gap-2 shrink-0 muxaro-refraction-band app-desktop-drag">
          {!railCollapsed && (
            <div className="flex items-center gap-2 min-w-0 flex-1 app-desktop-no-drag">
              <span className="w-7 h-7 rounded-xl bg-brand/12 border border-brand/25 flex items-center justify-center shrink-0 text-brand">
                <MuxaroLogo size={16} />
              </span>
              <span className="text-sm font-display font-semibold tracking-tight text-content truncate">
                Muxaro
              </span>
              <GlassBadge className="bg-brand text-white text-[10px]">Local</GlassBadge>
            </div>
          )}
          <div className="app-desktop-no-drag shrink-0 mx-auto">
            <GlassButton
              size="sm"
              material="clear"
              onClick={() => setRailCollapsed((c) => !c)}
              aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="w-8 !px-0"
            >
              {railCollapsed ? (
                <PanelLeftOpen aria-hidden="true" />
              ) : (
                <PanelLeftClose aria-hidden="true" />
              )}
            </GlassButton>
          </div>
        </div>

        {/* Raycast-style Quick Launcher Trigger */}
        <div className="p-2.5 shrink-0">
          <GlassButton
            size="md"
            material="clear"
            onClick={onOpenCommandPalette}
            aria-label="Open command launcher"
            className={`w-full ${railCollapsed ? '!px-0 justify-center' : '!px-3 justify-between'} text-xs font-medium text-content-secondary`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Search className="w-4 h-4 shrink-0 text-content-tertiary" aria-hidden="true" />
              {!railCollapsed && <span className="truncate">Quick jump…</span>}
            </span>
            {!railCollapsed && (
              <kbd className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.10] text-[10px] font-mono text-content-tertiary">
                Ctrl+K
              </kbd>
            )}
          </GlassButton>
        </div>

        {/* Primary Destinations + Pinned Tools Quick-Launch */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-1.5 space-y-5">
          <nav aria-label="Studio destinations" className="space-y-1">
            {destinations.map((dest) => {
              const Icon = dest.icon;
              const active = dest.id === activeDestination;
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => {
                    void triggerHapticTap();
                    onSelectDestination(dest.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  title={railCollapsed ? dest.label : undefined}
                  className={`relative w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center ${
                    railCollapsed ? 'justify-center' : 'justify-between gap-2.5'
                  } text-xs transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    active
                      ? 'bg-surface border border-line text-content font-semibold shadow-sm'
                      : 'border border-transparent text-content-secondary hover:text-content hover:bg-surface/65 font-medium'
                  }`}
                >
                  {active && !railCollapsed && (
                    <span aria-hidden="true" className="w-1 h-4 rounded-full bg-brand shrink-0" />
                  )}
                  <span className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : ''}`} aria-hidden="true" />
                    {!railCollapsed && <span className="truncate">{dest.label}</span>}
                  </span>
                  {!railCollapsed && typeof dest.badgeCount === 'number' && dest.badgeCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-brand text-brand-fg text-[10px] font-semibold tabular-nums">
                      {dest.badgeCount > 99 ? '99+' : dest.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {!railCollapsed && pinnedTools.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-line-subtle">
              <div className="px-2 flex items-center justify-between text-[11px] font-medium text-content-tertiary">
                <span className="inline-flex items-center gap-1.5">
                  <Pin className="w-3 h-3 text-brand" aria-hidden="true" />
                  <span>Pinned Tools</span>
                </span>
              </div>
              <div className="space-y-0.5">
                {pinnedTools.map((tool) => {
                  const Icon = getToolIcon(tool.href);
                  return (
                    <button
                      key={tool.href}
                      type="button"
                      onClick={() => {
                        recordRecentTool(tool.href);
                        onNavigateHref(tool.href);
                      }}
                      className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl flex items-center gap-2 text-left text-xs text-content-secondary hover:text-content hover:bg-surface/70 transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <Icon className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                      <span className="truncate">{tool.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Workstation Status & Settings */}
        <div className="p-2.5 border-t border-line space-y-2 shrink-0">
          {!railCollapsed && (
            <div className="rounded-xl bg-surface/80 border border-line px-2.5 py-2 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-content truncate">
                  <Cpu className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                  <span className="truncate">{engineLabel}</span>
                </span>
                <span className="text-[10px] font-mono text-success shrink-0">
                  {isNativeDesktop ? 'Native' : surface === 'desktop' ? 'Web' : 'App'}
                </span>
              </div>
              {desktopDiag && (
                <div className="flex items-center gap-2 text-[10px] text-content-tertiary tabular-nums">
                  <span>{desktopDiag.hasFfmpeg ? 'FFmpeg ready' : 'WASM'}</span>
                  <span>{desktopDiag.hasYtdlp ? 'yt-dlp ready' : ''}</span>
                  <span>{desktopDiag.cpus} cores</span>
                </div>
              )}
            </div>
          )}

          {isNativeDesktop && onOpenDownloads && !railCollapsed && (
            <GlassButton
              size="sm"
              material="clear"
              onClick={onOpenDownloads}
              className="w-full justify-start !px-2.5 text-xs font-medium text-content-secondary hover:text-content"
            >
              <FolderDown className="w-3.5 h-3.5 shrink-0 text-brand" aria-hidden="true" />
              <span>Downloads Folder</span>
            </GlassButton>
          )}

          <GlassButton
            asChild
            size="sm"
            material="clear"
            className={`w-full ${railCollapsed ? '!px-0 justify-center' : 'justify-start !px-2.5'} text-xs font-medium text-content-secondary hover:text-content`}
          >
            <Link href="/settings" aria-label="Engine Settings">
              <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!railCollapsed && <span>Engine Settings</span>}
            </Link>
          </GlassButton>
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
        {/* Top App Bar (44px-52px single axis, draggable in Desktop Electron, Gemini Top-Edge Luminescence when busy) */}
        <header
          className={`sticky top-0 z-30 w-full muxaro-refraction-band border-b border-black/[0.07] dark:border-white/[0.10] bg-main/85 backdrop-blur-xl shrink-0 overflow-hidden ${
            hasCustomTitleBar ? 'app-desktop-drag' : ''
          }`}
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          {busyState.busy && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-14 overflow-hidden v2-bezel-wash"
            >
              <div className="h-[2.5px] v2-bezel-beam" />
            </div>
          )}

          <div
            className={`relative z-10 h-[var(--v2-topbar-h)] px-3 sm:px-5 max-w-6xl mx-auto flex items-center justify-between gap-2 ${
              hasCustomTitleBar ? 'md:pr-[144px]' : ''
            }`}
          >
            {/* Left Identity + Live Status Pill */}
            <div className="flex items-center gap-2 min-w-0 shrink app-desktop-no-drag">
              <span className="md:hidden w-8 h-8 rounded-xl bg-brand/12 border border-brand/25 flex items-center justify-center shrink-0 text-brand">
                <MuxaroLogo size={17} />
              </span>
              <span className="text-sm sm:text-base font-display font-semibold tracking-tight text-content leading-none whitespace-nowrap shrink-0">
                Muxaro
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                  busyState.busy
                    ? 'bg-brand/12 border-brand/25 text-brand'
                    : 'bg-success-bg border-success/20 text-success'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    busyState.busy ? 'bg-brand motion-safe:animate-pulse' : 'bg-success'
                  }`}
                />
                {busyState.busy ? (
                  <span className="truncate max-w-[110px] sm:max-w-[180px]">
                    {busyState.label || 'Crafting…'}
                  </span>
                ) : (
                  <span>
                    <span className="sm:hidden">Ready</span>
                    <span className="hidden sm:inline">{engineLabel}</span>
                  </span>
                )}
              </span>
            </div>

            {/* Right Uniform 40px Liquid Glass Action Group + Overflow GlassDropdownMenu */}
            <div className="flex items-center gap-2 shrink-0 app-desktop-no-drag">
              <GlassDropdownMenu>
                <GlassButtonGroup
                  size="md"
                  material="clear"
                  aria-label="Studio toolbar actions"
                >
                  <GlassButtonGroupItem
                    onClick={onQuickCameraScan}
                    aria-label="Scan paper to PDF"
                    title="Scan paper to PDF"
                    className="text-emerald-600 dark:text-emerald-400"
                  >
                    <Camera aria-hidden="true" />
                  </GlassButtonGroupItem>

                  {onCaptureScreen && (
                    <GlassButtonGroupItem
                      onClick={onCaptureScreen}
                      aria-label="Capture screen"
                      title="Capture desktop screen"
                      className="hidden sm:inline-flex"
                    >
                      <Monitor aria-hidden="true" />
                    </GlassButtonGroupItem>
                  )}

                  <GlassButtonGroupItem
                    onClick={onOpenCommandPalette}
                    aria-label="Search all studio tools"
                    title="Quick jump (Ctrl+K)"
                  >
                    <Search aria-hidden="true" />
                  </GlassButtonGroupItem>

                  <GlassButtonGroupSeparator />

                  <GlassButtonGroupItem
                    onClick={(e) => onToggleTheme(e)}
                    aria-label="Toggle color theme"
                    title="Toggle color theme"
                  >
                    {isDark ? (
                      <Sun className="text-amber-400" aria-hidden="true" />
                    ) : (
                      <Moon aria-hidden="true" />
                    )}
                  </GlassButtonGroupItem>

                  <GlassDropdownMenuTrigger asChild>
                    <GlassButtonGroupItem
                      aria-label="Studio quick preferences"
                      title="Studio quick preferences"
                    >
                      <MoreHorizontal aria-hidden="true" />
                    </GlassButtonGroupItem>
                  </GlassDropdownMenuTrigger>
                </GlassButtonGroup>

                <GlassDropdownMenuContent align="end" side="bottom">
                  <GlassDropdownMenuItem onSelect={onToggleLightweight}>
                    <Zap className="w-4 h-4 mr-2 text-brand" aria-hidden="true" />
                    <span className="flex-1">Eco GPU Mode</span>
                    {lightweightGpu && <Check className="w-3.5 h-3.5 ml-2 text-brand" aria-hidden="true" />}
                  </GlassDropdownMenuItem>
                  <GlassDropdownMenuItem onSelect={onToggleGlassTempo}>
                    <Sparkles className="w-4 h-4 mr-2 text-brand" aria-hidden="true" />
                    <span className="flex-1">
                      Motion: {glassTempoMode === 'quick' ? 'Snappy' : 'Fluid'}
                    </span>
                  </GlassDropdownMenuItem>
                  {isNativeDesktop && onOpenDownloads && (
                    <GlassDropdownMenuItem onSelect={onOpenDownloads}>
                      <FolderDown className="w-4 h-4 mr-2 text-brand" aria-hidden="true" />
                      <span>Open Downloads Folder</span>
                    </GlassDropdownMenuItem>
                  )}
                  <GlassDropdownMenuSeparator />
                  <GlassDropdownMenuItem onSelect={() => onNavigateHref('/settings')}>
                    <Sliders className="w-4 h-4 mr-2" aria-hidden="true" />
                    <span>All Engine Settings</span>
                  </GlassDropdownMenuItem>
                </GlassDropdownMenuContent>
              </GlassDropdownMenu>
            </div>
          </div>
        </header>

        {/* Active Stage */}
        <div
          className={`flex-1 min-h-0 flex flex-col ${
            hideMobileBottomNav ? '' : 'pb-[calc(4.9rem+env(safe-area-inset-bottom,0px))] md:pb-0'
          }`}
        >
          {children}
        </div>

        {/* Mobile Floating Liquid Glass Bottom Dock + Detached Search Orb (60fps.design / iOS 26 pattern) */}
        {!hideMobileBottomNav && (
          <nav
            aria-label="Mobile studio navigation"
            className="md:hidden fixed left-3 right-3 z-[var(--v2-z-nav)] max-w-md mx-auto pointer-events-none flex items-center justify-center gap-2.5"
            style={{ bottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="pointer-events-auto app-floating-dock-pill rounded-full">
              <GlassTabs<T>
                aria-label="Mobile studio destinations"
                size="lg"
                value={activeDestination}
                onValueChange={(nextId) => {
                  void triggerHapticTap();
                  onSelectDestination(nextId);
                }}
                className="bg-white/80 dark:bg-[#131620]/86 border border-black/[0.08] dark:border-white/[0.14]"
                highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.08] dark:ring-white/[0.14]"
                options={destinations.map((dest) => {
                  const Icon = dest.icon;
                  return {
                    value: dest.id,
                    'aria-label': dest.label,
                    label: (
                      <span className="inline-flex items-center gap-1.5 relative">
                        <Icon aria-hidden="true" />
                        <span className="text-xs font-semibold">{dest.label}</span>
                        {typeof dest.badgeCount === 'number' && dest.badgeCount > 0 && (
                          <span
                            className="min-w-[15px] h-[15px] px-1 rounded-full bg-brand text-brand-fg text-[9px] font-bold inline-flex items-center justify-center tabular-nums"
                            aria-label={`${dest.badgeCount} items`}
                          >
                            {dest.badgeCount > 9 ? '9+' : dest.badgeCount}
                          </span>
                        )}
                      </span>
                    ),
                  };
                })}
              />
            </div>

            <div className="pointer-events-auto shrink-0 app-floating-dock-pill rounded-full">
              <GlassButton
                size="lg"
                material="clear"
                onClick={() => {
                  void triggerHapticTap();
                  onOpenCommandPalette();
                }}
                aria-label="Search tools"
                className="w-12 !px-0 bg-surface/85 border border-line"
              >
                <Search aria-hidden="true" />
              </GlassButton>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
