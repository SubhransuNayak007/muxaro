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
}

export function ThemeToggle({
  className = '',
  showLabel = false,
  minimal = false,
  darkSurface = false,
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

  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  const modeText = mounted && isDark ? 'Obsidian' : 'Daylight';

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
              ? 'border-cinema-border bg-cinema-elevated hover:border-line-hover text-cinema-ink rounded-lg'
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
