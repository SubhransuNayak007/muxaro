'use client';

/**
 * Persistent Cache API wrapper for heavy WebAssembly binaries & traineddata weights.
 * Keeps Vercel deployments tiny (offloading 48+ MB of immutable WASM/lang blobs to CORS CDNs)
 * while still persisting assets locally inside the user's browser Cache Storage for offline reuse.
 */

const WASM_CACHE_NAME = 'muxaro-wasm-runtime-v1';
const MAX_CACHE_ENTRIES = 12;
const inflightFetches = new Map<string, Promise<ArrayBuffer>>();

async function enforceCacheEntryBudget(cache: Cache): Promise<void> {
  try {
    const keys = await cache.keys();
    if (keys.length >= MAX_CACHE_ENTRIES) {
      const excess = keys.length - MAX_CACHE_ENTRIES + 1;
      for (let i = 0; i < excess; i += 1) {
        await cache.delete(keys[i]);
      }
    }
  } catch {
    // Non-fatal quota cleanup failure
  }
}

async function fetchBufferDeduped(
  url: string,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void
): Promise<ArrayBuffer> {
  if (!onProgress) {
    const existing = inflightFetches.get(url);
    if (existing) return existing;
  }

  const run = (async () => {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }

    const contentLengthHeader = res.headers.get('content-length');
    const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : null;
    const validTotal = totalBytes && Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : null;

    let buf: ArrayBuffer;
    if (onProgress && res.body) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          loaded += value.byteLength;
          onProgress(loaded, validTotal);
        }
      }
      const merged = new Uint8Array(loaded);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      buf = merged.buffer;
      onProgress(loaded, validTotal ?? loaded);
    } else {
      buf = await res.arrayBuffer();
      onProgress?.(buf.byteLength, buf.byteLength);
    }

    if (buf.byteLength === 0) {
      throw new Error(`Empty response for ${url}`);
    }
    return buf;
  })();

  if (!onProgress) {
    inflightFetches.set(url, run);
  }
  try {
    return await run;
  } finally {
    if (!onProgress) {
      inflightFetches.delete(url);
    }
  }
}

export async function fetchWithPersistentCache(
  urls: string[],
  expectedMime: string,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void
): Promise<string> {
  const cleanUrls = urls.map((u) => u.trim()).filter(Boolean);
  if (cleanUrls.length === 0) {
    throw new Error('No candidate URLs provided for WASM asset fetch.');
  }

  const canCache = typeof window !== 'undefined' && 'caches' in window;
  const cache = canCache ? await caches.open(WASM_CACHE_NAME).catch(() => null) : null;

  // 1. Check Cache Storage across candidate URLs first (instant offline hit)
  if (cache) {
    for (const url of cleanUrls) {
      try {
        const hit = await cache.match(url);
        if (hit && hit.ok) {
          const buf = await hit.arrayBuffer();
          if (buf.byteLength > 0) {
            onProgress?.(buf.byteLength, buf.byteLength);
            return URL.createObjectURL(new Blob([buf], { type: expectedMime }));
          }
        }
      } catch {
        // Ignore individual cache lookup failure
      }
    }
  }

  // 2. Fetch cleanly from first available source with ReadableStream byte telemetry
  let lastError: unknown = null;
  for (const url of cleanUrls) {
    try {
      const buf = await fetchBufferDeduped(url, onProgress);

      if (cache) {
        // Enforce bounded cache entry budget before storing
        void enforceCacheEntryBudget(cache).then(() => {
          const cacheResp = new Response(buf.slice(0), {
            status: 200,
            headers: { 'Content-Type': expectedMime },
          });
          return cache.put(url, cacheResp);
        }).catch(() => {});
      }

      return URL.createObjectURL(new Blob([buf], { type: expectedMime }));
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Unable to load WebAssembly runtime asset from local or CDN sources: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}

/**
 * Checks whether a local runtime asset exists without forcing a full body download.
 */
export async function probeAssetReachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'force-cache' });
    return res.ok;
  } catch {
    return false;
  }
}
