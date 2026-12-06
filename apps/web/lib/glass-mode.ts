'use client';

import { useCallback, useEffect, useState } from 'react';

export type GlassMode = 'off' | 'frost' | 'liquid';

export const DEFAULT_GLASS_MODE: GlassMode = 'frost';
export const DEFAULT_FROST_INTENSITY = 65;
export const DEFAULT_LIQUID_INTENSITY = 75;

const MODE_KEY = 'muxaro-glass-mode';
const FROST_KEY = 'muxaro-frost-intensity';
const LIQUID_KEY = 'muxaro-liquid-intensity';
const LAST_ACTIVE_KEY = 'muxaro-glass-last-active';
const LIGHTWEIGHT_KEY = 'muxaro-lightweight';
export const GLASS_CHANGE_EVENT = 'muxaro-glass-changed';

export interface GlassAppearanceState {
  mode: GlassMode;
  frostIntensity: number;
  liquidIntensity: number;
}

function clampPct(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function normalizeGlassMode(val: unknown): GlassMode {
  if (val === 'off' || val === 'frost' || val === 'liquid') return val;
  return DEFAULT_GLASS_MODE;
}

export function getStoredGlassAppearance(): GlassAppearanceState {
  if (typeof window === 'undefined') {
    return {
      mode: DEFAULT_GLASS_MODE,
      frostIntensity: DEFAULT_FROST_INTENSITY,
      liquidIntensity: DEFAULT_LIQUID_INTENSITY,
    };
  }
  try {
    const rawMode = window.localStorage.getItem(MODE_KEY);
    const lw = window.localStorage.getItem(LIGHTWEIGHT_KEY) === 'true';
    const mode = rawMode ? normalizeGlassMode(rawMode) : lw ? 'off' : DEFAULT_GLASS_MODE;
    const frostIntensity = clampPct(window.localStorage.getItem(FROST_KEY), DEFAULT_FROST_INTENSITY);
    const liquidIntensity = clampPct(window.localStorage.getItem(LIQUID_KEY), DEFAULT_LIQUID_INTENSITY);
    return { mode, frostIntensity, liquidIntensity };
  } catch {
    return {
      mode: DEFAULT_GLASS_MODE,
      frostIntensity: DEFAULT_FROST_INTENSITY,
      liquidIntensity: DEFAULT_LIQUID_INTENSITY,
    };
  }
}

export function applyGlassDomAttributes(state: GlassAppearanceState): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isNative = Boolean(root.getAttribute('data-native-app'));
  const frostScale = clampPct(state.frostIntensity, DEFAULT_FROST_INTENSITY) / 100;
  const liquidScale = clampPct(state.liquidIntensity, DEFAULT_LIQUID_INTENSITY) / 100;

  if (!isNative) {
    root.setAttribute('data-glass-mode', state.mode);
    if (state.mode === 'off') {
      root.setAttribute('data-lightweight', 'true');
    } else {
      root.removeAttribute('data-lightweight');
    }
  }

  // Smooth CSS custom properties for Frost (0-24px blur, crisp translucent card fill)
  const blurPx = Math.round(frostScale * 24);
  const satPct = Math.round(108 + frostScale * 76);
  const lightAlpha = (0.94 - frostScale * 0.34).toFixed(3); // 0.94 -> 0.60
  const darkAlpha = (0.92 - frostScale * 0.38).toFixed(3); // 0.92 -> 0.54
  const pillAlpha = (0.92 - frostScale * 0.32).toFixed(3);
  const darkPillAlpha = (0.9 - frostScale * 0.38).toFixed(3);
  const borderAlpha = (0.07 + frostScale * 0.08).toFixed(3);
  const darkBorderAlpha = (0.09 + frostScale * 0.1).toFixed(3);

  root.style.setProperty('--muxaro-frost-intensity', frostScale.toFixed(2));
  root.style.setProperty('--muxaro-frost-blur', `${blurPx}px`);
  root.style.setProperty('--muxaro-frost-sat', `${satPct}%`);
  root.style.setProperty('--muxaro-frost-alpha', lightAlpha);
  root.style.setProperty('--muxaro-frost-alpha-dark', darkAlpha);
  root.style.setProperty('--muxaro-frost-pill-alpha', pillAlpha);
  root.style.setProperty('--muxaro-frost-pill-alpha-dark', darkPillAlpha);
  root.style.setProperty('--muxaro-frost-border-alpha', borderAlpha);
  root.style.setProperty('--muxaro-frost-border-alpha-dark', darkBorderAlpha);

  // Scale Liquid Glass properties safely
  const liquidBlurPx = Math.round(2 + liquidScale * 16);
  root.style.setProperty('--muxaro-liquid-intensity', liquidScale.toFixed(2));
  root.style.setProperty('--glass-frost-blur', `${liquidBlurPx}px`);
  root.style.setProperty('--muxaro-liquid-tint-alpha', (0.35 + liquidScale * 0.38).toFixed(3));
}

export function setStoredGlassAppearance(partial: Partial<GlassAppearanceState>): GlassAppearanceState {
  const prev = getStoredGlassAppearance();
  const next: GlassAppearanceState = {
    mode: partial.mode !== undefined ? normalizeGlassMode(partial.mode) : prev.mode,
    frostIntensity:
      partial.frostIntensity !== undefined
        ? clampPct(partial.frostIntensity, DEFAULT_FROST_INTENSITY)
        : prev.frostIntensity,
    liquidIntensity:
      partial.liquidIntensity !== undefined
        ? clampPct(partial.liquidIntensity, DEFAULT_LIQUID_INTENSITY)
        : prev.liquidIntensity,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MODE_KEY, next.mode);
      window.localStorage.setItem(FROST_KEY, String(next.frostIntensity));
      window.localStorage.setItem(LIQUID_KEY, String(next.liquidIntensity));
      if (next.mode !== 'off') {
        window.localStorage.setItem(LAST_ACTIVE_KEY, next.mode);
      }
      window.localStorage.setItem(LIGHTWEIGHT_KEY, next.mode === 'off' ? 'true' : 'false');
    } catch {}
  }

  applyGlassDomAttributes(next);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<GlassAppearanceState>(GLASS_CHANGE_EVENT, { detail: next }));
    window.dispatchEvent(
      new CustomEvent('muxaro-device-mode', { detail: { lightweight: next.mode === 'off' } })
    );
  }

  return next;
}

export function toggleOffVsGlass(): GlassAppearanceState {
  const cur = getStoredGlassAppearance();
  if (cur.mode === 'off') {
    let restore: GlassMode = 'frost';
    try {
      const saved = window.localStorage.getItem(LAST_ACTIVE_KEY);
      if (saved === 'frost' || saved === 'liquid') restore = saved;
    } catch {}
    return setStoredGlassAppearance({ mode: restore });
  }
  return setStoredGlassAppearance({ mode: 'off' });
}

export function useGlassAppearance() {
  const [state, setState] = useState<GlassAppearanceState>({
    mode: DEFAULT_GLASS_MODE,
    frostIntensity: DEFAULT_FROST_INTENSITY,
    liquidIntensity: DEFAULT_LIQUID_INTENSITY,
  });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = getStoredGlassAppearance();
    setState(initial);
    applyGlassDomAttributes(initial);
    setMounted(true);

    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<GlassAppearanceState>).detail;
      if (detail && detail.mode) {
        setState(detail);
      } else {
        setState(getStoredGlassAppearance());
      }
    };

    window.addEventListener(GLASS_CHANGE_EVENT, onSync);
    window.addEventListener('storage', onSync);
    return () => {
      window.removeEventListener(GLASS_CHANGE_EVENT, onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  const setMode = useCallback((mode: GlassMode) => {
    setState(setStoredGlassAppearance({ mode }));
  }, []);

  const setFrostIntensity = useCallback((frostIntensity: number) => {
    setState(setStoredGlassAppearance({ frostIntensity }));
  }, []);

  const setLiquidIntensity = useCallback((liquidIntensity: number) => {
    setState(setStoredGlassAppearance({ liquidIntensity }));
  }, []);

  return {
    ...state,
    mounted,
    setMode,
    setFrostIntensity,
    setLiquidIntensity,
    toggleOffVsGlass: useCallback(() => setState(toggleOffVsGlass()), []),
  };
}
