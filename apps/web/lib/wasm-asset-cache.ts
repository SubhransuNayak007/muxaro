'use client';

/**
 * Persistent Cache API wrapper for heavy WebAssembly binaries & traineddata weights.
 * Keeps Vercel deployments tiny (offloading 48+ MB of immutable WASM/lang blobs to CORS CDNs)
 * while still persisting assets locally inside the user's browser Cache Storage for offline reuse.
 */

const WASM_CACHE_NAME = 'muxaro-wasm-runtime-v1';

export async function fetchWithPersistentCache(
  urls: string[],
  expectedMime: string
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
            return URL.createObjectURL(new Blob([buf], { type: expectedMime }));
          }
        }
      } catch {
        // Ignore individual cache lookup failure
      }
    }
  }

  // 2. Fetch cleanly from first available source (local first, CDN fallback second)
  let lastError: unknown = null;
  for (const url of cleanUrls) {
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status} for ${url}`);
        continue;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0) {
        lastError = new Error(`Empty response for ${url}`);
        continue;
      }

      if (cache) {
        // Store clean CORS response asynchronously for future offline visits
        const cacheResp = new Response(buf.slice(0), {
          status: 200,
          headers: { 'Content-Type': expectedMime },
        });
        cache.put(url, cacheResp).catch(() => {});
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
