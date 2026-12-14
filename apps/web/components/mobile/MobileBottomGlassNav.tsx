'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Clock,
  Home,
  LayoutGrid,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { useGlassAppearance } from '@/lib/glass-mode';
import { triggerHapticTap } from '@/lib/native-bridge';

type DockSlot = 0 | 1 | 3 | 4;
type LiquidGlassExports = typeof import('@/components/liquid-glass');

interface TabItem {
  slot: DockSlot;
  href: string;
  label: string;
  Icon: typeof Home;
}

const TAB_ITEMS: readonly TabItem[] = [
  { slot: 0, href: '/', label: 'Home', Icon: Home },
  { slot: 1, href: '/tools', label: 'Browse', Icon: LayoutGrid },
  { slot: 3, href: '/recent', label: 'Recent', Icon: Clock },
  { slot: 4, href: '/settings', label: 'Settings', Icon: Settings },
];

const PREFETCH_ROUTES = ['/', '/tools', '/recent', '/settings', '/ai'] as const;

let cachedLiquidMod: LiquidGlassExports | null = null;
let liquidModPromise: Promise<LiquidGlassExports> | null = null;

function ensureLiquidModule(): Promise<LiquidGlassExports> {
  if (!liquidModPromise) {
    liquidModPromise = import('@/components/liquid-glass').then((mod) => {
      cachedLiquidMod = mod;
      return mod;
    });
  }
  return liquidModPromise;
}

function resolveActiveSlot(pathname: string): DockSlot | null {
  if (pathname === '/') return 0;
  if (pathname === '/tools' || pathname === '/all-tools' || pathname.startsWith('/tools/')) {
    return 1;
  }
  if (pathname === '/recent' || pathname === '/favorites') return 3;
  if (pathname === '/settings') return 4;
  return null;
}

function slotFromRatio(ratio: number): DockSlot | null {
  const col = Math.max(0, Math.min(4, Math.floor(ratio * 5)));
  if (col === 0 || col === 1 || col === 3 || col === 4) return col;
  return null;
}

/**
 * Mode-aware Mobile Bottom Navigation Dock + Floating Copilot Orb above Settings (< lg).
 * - 'off':    Flat edge-to-edge grounded bar, no floating glass pill, no active sliding pill.
 * - 'frost':  Fast GPU-composited frosted pill dock + frosted sliding pill + touch scrub.
 * - 'liquid': Real WebGL2 GlassLens optical refractive capsule + circular GlassButton Copilot orb,
 *             backed by optimisticSlot locking so the lens never snaps back to Home mid-navigation.
 */
export default function MobileBottomGlassNav() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { mode, mounted: glassMounted } = useGlassAppearance();

  const [mounted, setMounted] = useState(false);
  const [liquidMod, setLiquidMod] = useState<LiquidGlassExports | null>(cachedLiquidMod);
  const [optimisticSlot, setOptimisticSlot] = useState<DockSlot | null>(null);
  const [dragSlot, setDragSlot] = useState<DockSlot | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number>(-1);
  const startXRef = useRef<number>(0);
  const movedRef = useRef<boolean>(false);
  const resetTimerRef = useRef<number | null>(null);

  const resolvedSlot = resolveActiveSlot(pathname);
  const isOff = glassMounted && mode === 'off';
  const wantsLiquid = mounted && glassMounted && mode === 'liquid';
  const activeLiquid = wantsLiquid ? liquidMod : null;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load WebGL2 liquid lens engine ONLY when 'liquid' glass mode is selected
  useEffect(() => {
    if (!wantsLiquid || liquidMod) return;
    let active = true;
    void ensureLiquidModule().then((loaded) => {
      if (active) setLiquidMod(loaded);
    });
    return () => {
      active = false;
    };
  }, [wantsLiquid, liquidMod]);

  // Pre-warm primary mobile routes right after mount so tab switches happen immediately
  useEffect(() => {
    if (!mounted) return;
    const timer = window.setTimeout(() => {
      for (const route of PREFETCH_ROUTES) {
        if (route !== pathname) {
          router.prefetch(route);
        }
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [mounted, router, pathname]);

  // Clear optimistic lock once Next.js pathname settles on the destination
  useEffect(() => {
    if (optimisticSlot !== null && resolvedSlot === optimisticSlot) {
      setOptimisticSlot(null);
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    }
  }, [resolvedSlot, optimisticSlot]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const commitSlotNavigation = useCallback(
    (item: TabItem, viaRouterPush: boolean) => {
      setOptimisticSlot(item.slot);
      void triggerHapticTap();
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = window.setTimeout(() => {
        setOptimisticSlot(null);
      }, 6000);

      if (viaRouterPush && item.href !== pathname) {
        router.push(item.href);
      }
    },
    [pathname, router]
  );

  // Touch scrub only needed in Frost mode; Liquid mode uses GlassLens's built-in drag lens
  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isOff || activeLiquid) return;
    if (e.button !== 0 || pointerIdRef.current !== -1) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('[data-dock-search="true"]')) return;

    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    movedRef.current = false;

    const slot = slotFromRatio((e.clientX - rect.left) / rect.width);
    if (slot !== null) {
      setDragSlot(slot);
      const item = TAB_ITEMS.find((t) => t.slot === slot);
      if (item && item.href !== pathname) {
        router.prefetch(item.href);
      }
    }
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;

    if (Math.abs(e.clientX - startXRef.current) > 8) {
      movedRef.current = true;
      setIsScrubbing(true);
    }
    if (!movedRef.current) return;

    const slot = slotFromRatio((e.clientX - rect.left) / rect.width);
    if (slot !== null && slot !== dragSlot) {
      setDragSlot(slot);
      void triggerHapticTap();
    }
  };

  const finishScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    const wasDragged = movedRef.current;
    const landingSlot = dragSlot;

    pointerIdRef.current = -1;
    movedRef.current = false;
    setIsScrubbing(false);
    setDragSlot(null);

    if (wasDragged && landingSlot !== null) {
      const targetItem = TAB_ITEMS.find((t) => t.slot === landingSlot);
      if (targetItem) {
        commitSlotNavigation(targetItem, true);
      }
    }
  };

  const activeSlot = dragSlot ?? optimisticSlot ?? resolvedSlot;
  const isAiRoute = pathname === '/ai' || pathname.startsWith('/ai/');

  const renderTab = (item: TabItem) => {
    const isActive = activeSlot === item.slot;
    const { Icon } = item;
    return (
      <Link
        key={item.slot}
        href={item.href}
        prefetch
        role="tab"
        aria-selected={isActive}
        aria-current={resolvedSlot === item.slot ? 'page' : undefined}
        onPointerEnter={() => router.prefetch(item.href)}
        onFocus={() => router.prefetch(item.href)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          commitSlotNavigation(item, false);
        }}
        className={`relative z-10 h-12 rounded-[20px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
          isActive
            ? 'text-content font-semibold [[data-glass-traveling]_&]:text-content-secondary'
            : 'text-content-secondary hover:text-content'
        }`}
      >
        {!isOff && isActive && (
          <span
            aria-hidden="true"
            data-glass-highlight=""
            className={`muxaro-glass-active-pill pointer-events-none absolute inset-0.5 rounded-[20px] ${
              activeLiquid ? '[[data-glass-moving]_&]:opacity-0' : 'opacity-0'
            }`}
          />
        )}
        <span className="relative z-20 inline-flex items-center justify-center">
          <Icon
            className={`w-[18px] h-[18px] transition-colors duration-150 ${
              isActive ? 'text-brand' : ''
            }`}
            aria-hidden="true"
          />
        </span>
        <span className="relative z-20 text-[10px] leading-none">{item.label}</span>
      </Link>
    );
  };

  const dock = (
    <nav
      aria-label="Mobile quick navigation"
      className={`muxaro-web-only-chrome lg:hidden fixed z-40 pointer-events-none ${
        isOff ? 'left-0 right-0 bottom-0' : 'left-3 right-3 max-w-md mx-auto'
      }`}
      style={
        isOff
          ? { bottom: 0 }
          : { bottom: 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' }
      }
    >
      {/* Floating Round AI Shortcut Bubble directly above Settings (hidden when already on /ai) */}
      {!isAiRoute && (
        <div
          className={`pointer-events-none absolute flex justify-center ${
            isOff
              ? 'bottom-[calc(100%+0.55rem)] right-2 w-1/5'
              : 'bottom-[calc(100%+0.45rem)] right-2 w-1/5'
          }`}
        >
          {isOff ? (
            <Link
              href="/ai"
              prefetch
              onPointerEnter={() => router.prefetch('/ai')}
              onClick={() => void triggerHapticTap()}
              aria-label="Open Ask AI"
              className="pointer-events-auto relative w-11 h-11 rounded-full bg-surface border border-line shadow-sm inline-flex items-center justify-center text-brand active:scale-95 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span className="relative inline-flex items-center justify-center">
                <Sparkles className="w-[18px] h-[18px] text-brand" aria-hidden="true" />
              </span>
            </Link>
          ) : (
            <AdaptiveGlassButton
              asChild
              size="md"
              material="clear"
              aria-label="Open Ask AI"
              className="pointer-events-auto !w-12 !h-12 !px-0 rounded-full relative inline-flex items-center justify-center"
            >
              <Link
                href="/ai"
                prefetch
                onPointerEnter={() => router.prefetch('/ai')}
                onClick={() => void triggerHapticTap()}
              >
                <span className="relative z-20 inline-flex items-center justify-center">
                  <Sparkles className="w-[19px] h-[19px] text-brand" aria-hidden="true" />
                </span>
              </Link>
            </AdaptiveGlassButton>
          )}
        </div>
      )}

      {/* Main 5-Slot Navigation Container */}
      <div
        className={`pointer-events-auto relative w-full ${
          isOff
            ? 'bg-surface border-t border-line px-2 pt-1'
            : 'muxaro-bottom-glass rounded-[28px] p-1.5'
        }`}
        style={
          isOff
            ? { paddingBottom: 'calc(0.25rem + env(safe-area-inset-bottom, 0px))' }
            : undefined
        }
      >
        <div
          ref={trackRef}
          role="tablist"
          aria-label="Primary studio destinations"
          data-glass-host={activeLiquid ? '' : undefined}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={finishScrub}
          onPointerCancel={finishScrub}
          className="relative isolate grid grid-cols-5 items-center touch-pan-y select-none"
        >
          {/* Mode 'liquid': Real WebGL2 GlassLens optical refractive capsule */}
          {activeLiquid && <activeLiquid.GlassLens value={activeSlot} />}

          {/* Mode 'frost': GPU-composited sliding frosted pill */}
          {!isOff && !activeLiquid && activeSlot !== null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-0 w-1/5 p-0.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none will-change-transform"
              style={{ transform: `translate3d(${activeSlot * 100}%, 0, 0)` }}
            >
              <div
                className={`muxaro-glass-active-pill w-full h-full rounded-[20px] transition-transform duration-150 ease-out motion-reduce:transition-none ${
                  isScrubbing ? 'scale-[1.06]' : 'scale-100'
                }`}
              />
            </div>
          )}

          {renderTab(TAB_ITEMS[0])}
          {renderTab(TAB_ITEMS[1])}

          {/* Slot 2: Focal Center Quick Search */}
          <div data-dock-search="true" className="relative z-10 flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                void triggerHapticTap();
                window.dispatchEvent(new CustomEvent('muxaro:open-command'));
              }}
              aria-label="Search all tools"
              className="w-11 h-11 rounded-[16px] bg-brand text-brand-fg shadow-md hover:bg-brand-hover active:scale-95 transition-transform duration-150 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Search className="w-[19px] h-[19px]" aria-hidden="true" />
            </button>
          </div>

          {renderTab(TAB_ITEMS[2])}
          {renderTab(TAB_ITEMS[3])}
        </div>
      </div>
    </nav>
  );

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(dock, document.body);
}
