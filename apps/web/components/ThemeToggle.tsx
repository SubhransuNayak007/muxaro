'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Sun, Moon } from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { applyThemeWithSweep } from '@/lib/theme-sweep';

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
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

  return (
    <span ref={btnRef} className="inline-flex shrink-0">
      <AdaptiveGlassButton
        size="md"
        material="clear"
        onClick={toggleTheme}
        title={label}
        aria-label={label}
        aria-pressed={isDark}
        className={`w-10 !px-0 ${className}`}
      >
        {mounted && isDark ? (
          <Sun className="text-amber-400" aria-hidden="true" />
        ) : (
          <Moon aria-hidden="true" />
        )}
      </AdaptiveGlassButton>
    </span>
  );
}

export default ThemeToggle;
