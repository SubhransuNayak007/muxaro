'use client';

import { useEffect, useRef } from 'react';
import { isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';

export type MobileAppTab = 'studio' | 'pdf' | 'media' | 'saved';

type OverlayEntry = {
  id: string;
  onClose: () => void;
};

const overlayStack: OverlayEntry[] = [];
const ROUTE_STACK_KEY = 'muxaro_nav_route_stack_v1';
const TAB_STACK_KEY = 'muxaro_mobile_tab_stack_v1';
const LAST_TAB_KEY = 'muxaro_mobile_active_tab_v1';

export function getNativeRuntimeModeSync(): 'apk' | 'exe' | null {
  if (typeof window === 'undefined') return null;
  try {
    if (isDesktopApp()) return 'exe';
    if (isCapacitorApp()) return 'apk';
    const attr = document.documentElement.getAttribute('data-native-app');
    if (attr === 'apk' || attr === 'exe') return attr;
    const saved = sessionStorage.getItem('muxaro_native_mode');
    if (saved === 'apk' || saved === 'exe') return saved;
  } catch {
    // Ignore storage access failures
  }
  return null;
}

export function pushBackOverlay(id: string, onClose: () => void): void {
  const existingIdx = overlayStack.findIndex((item) => item.id === id);
  if (existingIdx !== -1) {
    overlayStack.splice(existingIdx, 1);
  }
  overlayStack.push({ id, onClose });
}

export function removeBackOverlay(id: string): void {
  for (let i = overlayStack.length - 1; i >= 0; i -= 1) {
    if (overlayStack[i].id === id) {
      overlayStack.splice(i, 1);
    }
  }
}

export function closeTopBackOverlay(): boolean {
  const top = overlayStack.pop();
  if (!top) return false;
  try {
    top.onClose();
  } catch {
    // Ignore close errors
  }
  return true;
}

export function hasOpenBackOverlay(): boolean {
  return overlayStack.length > 0;
}

/**
 * Registers an active modal, drawer, bottom sheet, or voice overlay in LIFO order
 * so Android system back / edge swipe and desktop Escape close the topmost surface first.
 */
export function useBackOverlay(active: boolean, id: string, onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) {
      removeBackOverlay(id);
      return;
    }
    const handler = () => closeRef.current();
    pushBackOverlay(id, handler);
    return () => {
      removeBackOverlay(id);
    };
  }, [active, id]);
}

export function recordVisitedAppRoute(pathWithSearch: string): void {
  if (typeof window === 'undefined' || !pathWithSearch) return;
  try {
    const raw = sessionStorage.getItem(ROUTE_STACK_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    if (safeList[safeList.length - 1] !== pathWithSearch) {
      safeList.push(pathWithSearch);
      if (safeList.length > 24) safeList.shift();
      sessionStorage.setItem(ROUTE_STACK_KEY, JSON.stringify(safeList));
    }
  } catch {
    // Ignore
  }
}

export function popVisitedAppRoute(currentPath: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ROUTE_STACK_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list) || list.length === 0) return null;
    while (list.length > 0 && list[list.length - 1] === currentPath) {
      list.pop();
    }
    const prev = list.pop() || null;
    sessionStorage.setItem(ROUTE_STACK_KEY, JSON.stringify(list));
    return prev;
  } catch {
    return null;
  }
}

export function getSavedMobileTab(): MobileAppTab {
  if (typeof window === 'undefined') return 'studio';
  try {
    const t = sessionStorage.getItem(LAST_TAB_KEY);
    if (t === 'studio' || t === 'pdf' || t === 'media' || t === 'saved') {
      return t;
    }
  } catch {}
  return 'studio';
}

export function setSavedMobileTab(tab: MobileAppTab): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(LAST_TAB_KEY, tab);
  } catch {}
}

export function pushMobileTabHistory(tab: MobileAppTab): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(TAB_STACK_KEY);
    const stack: MobileAppTab[] = raw ? JSON.parse(raw) : [];
    const safe = Array.isArray(stack) ? stack : [];
    if (safe[safe.length - 1] !== tab) {
      safe.push(tab);
      if (safe.length > 12) safe.shift();
      sessionStorage.setItem(TAB_STACK_KEY, JSON.stringify(safe));
    }
  } catch {}
}

export function popMobileTabHistory(currentTab: MobileAppTab): MobileAppTab | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(TAB_STACK_KEY);
    const stack: MobileAppTab[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(stack) || stack.length === 0) {
      return currentTab !== 'studio' ? 'studio' : null;
    }
    while (stack.length > 0 && stack[stack.length - 1] === currentTab) {
      stack.pop();
    }
    const prev = stack.pop() || (currentTab !== 'studio' ? 'studio' : null);
    sessionStorage.setItem(TAB_STACK_KEY, JSON.stringify(stack));
    return prev;
  } catch {
    return currentTab !== 'studio' ? 'studio' : null;
  }
}

export function getActiveTabForPathname(pathname: string | null | undefined): MobileAppTab {
  const p = pathname || '';
  if (p.startsWith('/tools/pdf')) return 'pdf';
  if (p.startsWith('/tools') || p.startsWith('/convert')) return 'media';
  if (p.startsWith('/downloads')) return 'saved';
  return 'studio';
}

export function getReturnHrefForPath(pathname: string | null | undefined): string {
  const tab = getActiveTabForPathname(pathname);
  return `/m?tab=${tab}`;
}

export function getMobileHeaderTitle(pathname: string | null | undefined): string {
  const p = pathname || '';
  if (p === '/downloads') return 'Files & Downloads';
  if (p === '/settings') return 'AI & App Settings';
  if (p === '/ai') return 'AI Studio';
  if (p === '/tools/pdf/recent') return 'Recent Files';
  if (p === '/tools/pdf/view') return 'PDF Reader';
  if (p === '/tools/pdf') return 'PDF Tools';
  if (p === '/tools') return 'All Tools';
  const last = p.split('/').filter(Boolean).pop() || 'MUXARO';
  return last
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
