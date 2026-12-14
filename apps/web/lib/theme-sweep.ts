'use client';

import { flushSync } from 'react-dom';

/**
 * Apply the selected light/dark theme to the document root, persist it to
 * localStorage, and notify listeners.
 */
export function applyThemeDom(nextDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const themeVal = nextDark ? 'dark' : 'light';

  if (nextDark) {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
  }

  try {
    localStorage.setItem('theme', themeVal);
    const raw = localStorage.getItem('muxaro_user_settings');
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.theme = themeVal;
      localStorage.setItem('muxaro_user_settings', JSON.stringify(parsed));
    }
    window.dispatchEvent(
      new CustomEvent('muxaro-theme-changed', { detail: { theme: themeVal } })
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Trigger a compositor-friendly radial theme wipe using the native View
 * Transition API (`clip-path: circle()`) where supported. The browser controls
 * the actual frame rate; reduced-motion and lightweight modes skip the wipe.
 */
export function applyThemeWithSweep(
  nextDark: boolean,
  originEl?: Element | null,
  onSync?: (isDark: boolean) => void
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const currentlyDark =
    root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark';

  if (currentlyDark === nextDark) {
    applyThemeDom(nextDark);
    onSync?.(nextDark);
    return;
  }

  const nativeMode = root.getAttribute('data-native-app');
  const glassMode = root.getAttribute('data-glass-mode');
  const lightweight = root.getAttribute('data-lightweight') === 'true';
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };

  if (
    !nativeMode &&
    !lightweight &&
    !prefersReduced &&
    glassMode !== 'off' &&
    typeof doc.startViewTransition === 'function'
  ) {
    let x = typeof window !== 'undefined' ? window.innerWidth - 36 : 0;
    let y = 28;
    if (originEl && typeof originEl.getBoundingClientRect === 'function') {
      const rect = originEl.getBoundingClientRect();
      x = Math.round(rect.left + rect.width / 2);
      y = Math.round(rect.top + rect.height / 2);
    }
    const endRadius = Math.hypot(
      Math.max(x, (typeof window !== 'undefined' ? window.innerWidth : 1280) - x),
      Math.max(y, (typeof window !== 'undefined' ? window.innerHeight : 800) - y)
    );

    root.setAttribute('data-theme-switching', 'true');
    try {
      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          applyThemeDom(nextDark);
          onSync?.(nextDark);
        });
      });

      transition.ready
        .then(() => {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 260,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {});

      transition.finished
        .catch(() => {})
        .finally(() => {
          root.removeAttribute('data-theme-switching');
        });
      return;
    } catch {
      root.removeAttribute('data-theme-switching');
    }
  }

  applyThemeDom(nextDark);
  onSync?.(nextDark);
}
