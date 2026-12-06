'use client';

/**
 * Safe Client Storage Hygiene & Quota Manager
 * Prevents QuotaExceededError crashes across localStorage & caches when users run long sessions.
 */

export interface StorageHealthReport {
  localStorageBytes: number;
  estimatedQuotaBytes?: number;
  estimatedUsageBytes?: number;
  wasmCacheActive: boolean;
}

const EVICTABLE_PREFIXES = [
  'muxaro_ai_traces_v1',
  'muxaro_recent_tools',
  'muxaro_chat_draft_',
];

export function safeLocalStorageSet(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Evict lowest-priority telemetry/draft keys cleanly before retrying once
    try {
      for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
        const k = window.localStorage.key(i);
        if (!k || k === key) continue;
        if (EVICTABLE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
          window.localStorage.removeItem(k);
        }
      }
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

export async function inspectClientStorageHealth(): Promise<StorageHealthReport> {
  let localBytes = 0;
  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i) || '';
        const v = window.localStorage.getItem(k) || '';
        localBytes += (k.length + v.length) * 2;
      }
    } catch {}
  }

  let estimatedQuotaBytes: number | undefined;
  let estimatedUsageBytes: number | undefined;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      estimatedQuotaBytes = est.quota;
      estimatedUsageBytes = est.usage;
    } catch {}
  }

  let wasmCacheActive = false;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await caches.keys();
      wasmCacheActive = keys.some((k) => k.startsWith('muxaro-wasm-'));
    } catch {}
  }

  return {
    localStorageBytes: localBytes,
    estimatedQuotaBytes,
    estimatedUsageBytes,
    wasmCacheActive,
  };
}

export async function clearWasmOfflineCaches(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  let removed = 0;
  try {
    const keys = await caches.keys();
    for (const k of keys) {
      if (k.startsWith('muxaro-wasm-')) {
        if (await caches.delete(k)) removed += 1;
      }
    }
  } catch {}
  return removed;
}
