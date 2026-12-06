'use client';

import React, { useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Search, type LucideIcon } from 'lucide-react';
import { AdaptiveGlassButton, AdaptiveGlassTabs } from '@/components/glass/AdaptiveGlass';
import { triggerHapticTap } from '@/lib/native-bridge';

export interface ShellDestination<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badgeCount?: number;
}

export interface AppShellProps<T extends string> {
  destinations: ReadonlyArray<ShellDestination<T>>;
  activeDestination: T;
  onSelectDestination: (next: T) => void;
  brandSlot?: React.ReactNode;
  railFooterSlot?: React.ReactNode;
  onOpenCommandPalette?: () => void;
  hideMobileBottomNav?: boolean;
  children: React.ReactNode;
}

/**
 * Native App Shell (60fps.design / Refero / Mobbin pattern):
 * - Glass on the controls, plain panels: desktop sidebar stays clean warm paper / obsidian;
 *   floating mobile bottom tab dock uses WebGL2 Liquid Glass sliding optical lens + detached quick launcher.
 */
export default function AppShell<T extends string>({
  destinations,
  activeDestination,
  onSelectDestination,
  brandSlot,
  railFooterSlot,
  onOpenCommandPalette,
  hideMobileBottomNav = false,
  children,
}: AppShellProps<T>) {
  const [railCollapsed, setRailCollapsed] = useState(false);

  return (
    <div className="min-h-[100dvh] h-[100dvh] w-full bg-main text-content flex overflow-hidden">
      {/* Desktop / Tablet Plain Tactile Navigation Rail */}
      <aside
        aria-label="Primary studio rail"
        className={`hidden md:flex flex-col shrink-0 border-r border-line bg-surface-elevated/90 ${
          railCollapsed ? 'w-[68px]' : 'w-[var(--v2-rail-w)]'
        }`}
      >
        <div className="h-[var(--v2-topbar-h)] px-3 border-b border-line flex items-center justify-between gap-2 shrink-0 muxaro-refraction-band">
          {!railCollapsed && <div className="min-w-0 flex-1">{brandSlot}</div>}
          <AdaptiveGlassButton
            size="sm"
            material="clear"
            onClick={() => setRailCollapsed((c) => !c)}
            aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
            className="w-8 !px-0 shrink-0 mx-auto"
          >
            {railCollapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
          </AdaptiveGlassButton>
        </div>

        {onOpenCommandPalette && (
          <div className="p-2.5 shrink-0">
            <AdaptiveGlassButton
              size="sm"
              material="clear"
              onClick={onOpenCommandPalette}
              aria-label="Open command launcher"
              className={`w-full ${railCollapsed ? '!px-0 justify-center' : '!px-2.5 justify-between'} font-medium text-content-secondary`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
                {!railCollapsed && <span className="truncate text-xs">Quick jump…</span>}
              </span>
              {!railCollapsed && (
                <kbd className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.10] text-[10px] font-mono text-content-tertiary">
                  Ctrl+K
                </kbd>
              )}
            </AdaptiveGlassButton>
          </div>
        )}

        <nav aria-label="Studio destinations" className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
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
                } text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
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

        {railFooterSlot && !railCollapsed && (
          <div className="p-2.5 border-t border-line shrink-0">{railFooterSlot}</div>
        )}
      </aside>

      {/* Main Content Stage */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
        <div
          className={`flex-1 min-h-0 flex flex-col ${
            hideMobileBottomNav ? '' : 'pb-[calc(4.85rem+env(safe-area-inset-bottom,0px))] md:pb-0'
          }`}
        >
          {children}
        </div>

        {/* Floating Liquid Glass Mobile Bottom Dock + Detached Search Orb */}
        {!hideMobileBottomNav && (
          <nav
            aria-label="Mobile studio navigation"
            className="md:hidden fixed left-3 right-3 z-[var(--v2-z-nav)] max-w-md mx-auto pointer-events-none flex items-center justify-center gap-2.5"
            style={{ bottom: 'calc(0.6rem + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="pointer-events-auto shadow-[0_14px_34px_-12px_rgba(18,16,12,0.28)] rounded-full">
              <AdaptiveGlassTabs<T>
                aria-label="Mobile studio destinations"
                size="lg"
                value={activeDestination}
                onValueChange={(nextId) => {
                  void triggerHapticTap();
                  onSelectDestination(nextId);
                }}
                className="bg-white/78 dark:bg-[#131620]/84 border border-black/[0.08] dark:border-white/[0.14]"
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

            {onOpenCommandPalette && (
              <div className="pointer-events-auto shrink-0 shadow-[0_14px_34px_-12px_rgba(18,16,12,0.28)] rounded-full">
                <AdaptiveGlassButton
                  size="lg"
                  material="clear"
                  onClick={() => {
                    void triggerHapticTap();
                    onOpenCommandPalette();
                  }}
                  aria-label="Search tools"
                  className="w-12 !px-0 bg-white/78 dark:bg-[#131620]/84 border border-black/[0.08] dark:border-white/[0.14]"
                >
                  <Search aria-hidden="true" />
                </AdaptiveGlassButton>
              </div>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
