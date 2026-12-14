'use client';

import { useEffect } from 'react';
import { isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';

/**
 * Registers the browser offline app-shell Service Worker on HTTPS production hosts.
 * On localhost, 127.0.0.1, or development mode, unregisters any prior SW and clears
 * app-shell caches so local previews and fresh builds never serve stale HTML with missing assets.
 */
export default function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (isCapacitorApp() || isDesktopApp()) return;

    const isLocalHost =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '[::1]';

    if (process.env.NODE_ENV !== 'production' || isLocalHost) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys.filter((k) => k.startsWith('muxaro-app-shell-')).map((k) => caches.delete(k))
            )
          )
          .catch(() => undefined);
      }
      return;
    }

    if (window.location.protocol !== 'https:') {
      return;
    }

    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  }, []);

  return null;
}
