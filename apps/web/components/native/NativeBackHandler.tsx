'use client';

import { useCallback, useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';
import {
  closeTopBackOverlay,
  getNativeRuntimeModeSync,
  getReturnHrefForPath,
  getSavedMobileTab,
  popMobileTabHistory,
  popVisitedAppRoute,
  recordVisitedAppRoute,
  setSavedMobileTab,
} from '@/lib/native-navigation';

function syncNativeStatusBarTheme(): void {
  if (!isCapacitorApp()) return;
  try {
    const sb = window.Capacitor?.Plugins?.StatusBar;
    if (!sb) return;
    const isDark = document.documentElement.classList.contains('dark');
    void sb.setStyle?.({ style: isDark ? 'DARK' : 'LIGHT' });
    void sb.setBackgroundColor?.({ color: isDark ? '#0B0C0F' : '#F5F6F8' });
  } catch {
    // Ignore status bar plugin errors on unsupported devices
  }
}

export default function NativeBackHandler() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const keyboardVisibleRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const fullPath = searchParams?.toString() ? `${pathname}?${searchParams.toString()}` : pathname;

  useEffect(() => {
    const mode = isDesktopApp() ? 'exe' : isCapacitorApp() ? 'apk' : getNativeRuntimeModeSync();
    if (mode) {
      document.documentElement.setAttribute('data-native-app', mode);
      try {
        sessionStorage.setItem('muxaro_native_mode', mode);
      } catch {}
    }
    syncNativeStatusBarTheme();

    const observer = new MutationObserver(() => syncNativeStatusBarTheme());
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!getNativeRuntimeModeSync()) return;
    // Never allow native APK root route to silently linger on website marketing home
    if (isCapacitorApp() && (pathname === '/' || pathname === '/index.html')) {
      router.replace('/m');
      return;
    }
    recordVisitedAppRoute(fullPath);
  }, [fullPath, pathname, router]);

  const handleBackAction = useCallback(async () => {
    // Priority 1: Dismiss visible keyboard or focused input first
    const active = document.activeElement as HTMLElement | null;
    const isEditableFocused = Boolean(
      active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
    );

    if (keyboardVisibleRef.current || isEditableFocused) {
      active?.blur?.();
      try {
        await window.Capacitor?.Plugins?.Keyboard?.hide?.();
      } catch {}
      keyboardVisibleRef.current = false;
      return;
    }

    // Priority 2: Dismiss topmost modal, drawer, bottom sheet, or voice overlay
    if (closeTopBackOverlay()) {
      return;
    }

    // Priority 3: Inside /m shell, restore previous internal tab / subview before exiting
    if (pathname.startsWith('/m')) {
      const currentTab = getSavedMobileTab();
      const prevTab = popMobileTabHistory(currentTab);
      if (prevTab) {
        setSavedMobileTab(prevTab);
        window.dispatchEvent(new CustomEvent('muxaro-mobile-set-tab', { detail: { tab: prevTab } }));
        return;
      }
      // At /m root ('studio' tab) with no overlays -> allow Android exit
      if (isCapacitorApp()) {
        try {
          await window.Capacitor?.Plugins?.App?.exitApp?.();
        } catch {}
      }
      return;
    }

    // Priority 4: On any nested route (/tools/*, /downloads, /settings, /ai), step back inside the app
    const prevRoute = popVisitedAppRoute(fullPath);
    if (prevRoute && prevRoute !== fullPath && prevRoute !== '/' && prevRoute !== '/index.html') {
      router.push(prevRoute);
      return;
    }
    router.replace(getReturnHrefForPath(pathname));
  }, [fullPath, pathname, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (closeTopBackOverlay()) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const onTriggerBack = () => {
      void handleBackAction();
    };
    window.addEventListener('muxaro-app-back', onTriggerBack);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('muxaro-app-back', onTriggerBack);
    };
  }, [handleBackAction]);

  // Capacitor @capacitor/app + @capacitor/keyboard native listeners
  useEffect(() => {
    if (!isCapacitorApp()) return;
    const capPlugins = window.Capacitor?.Plugins;
    let backHandle: { remove?: () => Promise<void> } | null = null;
    let kbShowHandle: { remove?: () => Promise<void> } | null = null;
    let kbHideHandle: { remove?: () => Promise<void> } | null = null;

    let cancelled = false;
    (async () => {
      try {
        if (capPlugins?.Keyboard?.addListener) {
          kbShowHandle = await capPlugins.Keyboard.addListener('keyboardDidShow', () => {
            keyboardVisibleRef.current = true;
            document.documentElement.setAttribute('data-keyboard-open', 'true');
          });
          kbHideHandle = await capPlugins.Keyboard.addListener('keyboardDidHide', () => {
            keyboardVisibleRef.current = false;
            document.documentElement.removeAttribute('data-keyboard-open');
          });
        }
        if (capPlugins?.App?.addListener) {
          backHandle = await capPlugins.App.addListener('backButton', () => {
            if (!cancelled) {
              void handleBackAction();
            }
          });
        }
      } catch {
        // Ignore Capacitor plugin registration failures
      }
    })();

    return () => {
      cancelled = true;
      void backHandle?.remove?.();
      void kbShowHandle?.remove?.();
      void kbHideHandle?.remove?.();
    };
  }, [handleBackAction]);

  // Left-edge swipe back for internal nested sub-pages (/tools/*, /downloads, /settings) without breaking horizontal scrollers
  useEffect(() => {
    if (getNativeRuntimeModeSync() !== 'apk') return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX <= 26) {
        swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
      } else {
        swipeStartRef.current = null;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const start = swipeStartRef.current;
      swipeStartRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = Math.abs(t.clientY - start.y);
      const elapsed = Date.now() - start.time;
      if (dx > 78 && dy < 48 && elapsed < 500 && !pathname.startsWith('/m')) {
        void handleBackAction();
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [handleBackAction, pathname]);

  return null;
}
