'use client';

import { useEffect } from 'react';
import { isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';

/**
 * Registers the browser offline app-shell Service Worker on production builds.
 * In development mode, unregisters any prior dev SW and clears cached app-shell chunks
 * so HMR and fresh builds are never shadowed by stale `/_next/static/` bundles.
 */
export default function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (isCapacitorApp() || isDesktopApp()) return;

    if (process.env.NODE_ENV !== 'production') {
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

    if (
      window.location.protocol !== 'https:' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      return;
    }

    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  }, []);

  return null;
}
