'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Sun, Moon } from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { applyThemeWithSweep } from '@/lib/theme-sweep';

export interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
  minimal?: boolean;
  darkSurface?: boolean;
  segmented?: boolean;
}

export function ThemeToggle({
  className = '',
  showLabel = false,
  minimal = false,
  darkSurface = false,
  segmented = false,
}: ThemeToggleProps) {
  const [isDark, setIsDark] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    const stored = typeof window !== 'undefined' ? localStorage.getItem('theme') : null;
    const isDarkMode =
      stored === 'dark' ||
      root.classList.contains('dark') ||
      root.getAttribute('data-theme') === 'dark';

    setIsDark(isDarkMode);
    setMounted(true);

    const handleThemeChange = (e?: Event) => {
      const customEvent = e as CustomEvent<{ theme?: string }> | undefined;
      const themeVal = customEvent?.detail?.theme || localStorage.getItem('theme');
      if (themeVal === 'dark') {
        setIsDark(true);
      } else if (themeVal === 'light') {
        setIsDark(false);
      } else {
        setIsDark(root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark');
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'theme') {
        handleThemeChange();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('muxaro-theme-changed', handleThemeChange);
    window.addEventListener('muxaro-settings-changed', handleThemeChange);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('muxaro-theme-changed', handleThemeChange);
      window.removeEventListener('muxaro-settings-changed', handleThemeChange);
    };
  }, []);

  const btnRef = useRef<HTMLSpanElement | null>(null);

  const toggleTheme = useCallback((event?: React.MouseEvent<HTMLElement>) => {
    const root = document.documentElement;
    const currentlyDark =
      root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark';
    const next = !currentlyDark;
    const originEl = event?.currentTarget ?? btnRef.current;
    applyThemeWithSweep(next, originEl, setIsDark);
  }, []);

  const setExplicitTheme = useCallback(
    (targetDark: boolean, event?: React.MouseEvent<HTMLElement>) => {
      const root = document.documentElement;
      const currentlyDark =
        root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark';
      if (currentlyDark === targetDark) return;
      const originEl = event?.currentTarget ?? btnRef.current;
      applyThemeWithSweep(targetDark, originEl, setIsDark);
    },
    []
  );

  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  if (segmented) {
    const lightSelected = !mounted || !isDark;
    const darkSelected = mounted && isDark;
    return (
      <span
        ref={btnRef}
        role="group"
        aria-label="Color theme"
        className={`inline-flex items-center p-0.5 rounded-full border shrink-0 ${
          darkSurface
            ? 'border-cinema-border bg-cinema-elevated'
            : 'border-line bg-surface-elevated'
        } ${className}`}
      >
        <button
          type="button"
          onClick={(e) => setExplicitTheme(false, e)}
          aria-pressed={lightSelected}
          aria-label="Light theme"
          className={`h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
            lightSelected
              ? darkSurface
                ? 'bg-cinema-ink text-cinema shadow-sm'
                : 'bg-surface text-content shadow-sm'
              : darkSurface
              ? 'text-cinema-muted hover:text-cinema-ink'
              : 'text-content-secondary hover:text-content'
          }`}
        >
          <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Light</span>
        </button>
        <button
          type="button"
          onClick={(e) => setExplicitTheme(true, e)}
          aria-pressed={darkSelected}
          aria-label="Dark theme"
          className={`h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
            darkSelected
              ? darkSurface
                ? 'bg-cinema-ink text-cinema shadow-sm'
                : 'bg-surface text-content shadow-sm'
              : darkSurface
              ? 'text-cinema-muted hover:text-cinema-ink'
              : 'text-content-secondary hover:text-content'
          }`}
        >
          <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Dark</span>
        </button>
      </span>
    );
  }

  const modeText = mounted && isDark ? 'Dark' : 'Light';

  if (minimal) {
    return (
      <span ref={btnRef} className="inline-flex shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          title={label}
          aria-label={label}
          aria-pressed={isDark}
          className={`inline-flex items-center justify-center gap-2 rounded-full border text-xs font-medium transition-[border-color,background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
            darkSurface
              ? 'border-cinema-border bg-cinema-elevated hover:border-line-hover text-cinema-ink'
              : 'border-line bg-main hover:bg-surface-elevated hover:border-line-hover text-content'
          } ${
            showLabel ? (darkSurface ? 'h-9 px-3.5' : 'h-8 px-3.5') : 'h-8 w-8'
          } ${className}`}
        >
          {mounted && isDark ? (
            <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className={`w-3.5 h-3.5 shrink-0 ${darkSurface ? 'text-cinema-muted' : 'text-content-secondary'}`} aria-hidden="true" />
          )}
          {showLabel && <span>{modeText}</span>}
        </button>
      </span>
    );
  }

  return (
    <span ref={btnRef} className="inline-flex shrink-0">
      <AdaptiveGlassButton
        size="md"
        material="clear"
        onClick={toggleTheme}
        title={label}
        aria-label={label}
        aria-pressed={isDark}
        className={`${showLabel ? 'h-9 px-3.5 gap-2 text-xs font-medium text-content' : 'w-10 !px-0'} ${className}`}
      >
        {mounted && isDark ? (
          <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        {showLabel && <span>{modeText}</span>}
      </AdaptiveGlassButton>
    </span>
  );
}

export default ThemeToggle;
