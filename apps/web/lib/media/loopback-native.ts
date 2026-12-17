export interface LoopbackMediaResult {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  command: string;
}

export function isLoopbackOrigin(): boolean {
  return (
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  );
}

/**
 * Streams a Blob/File to the loopback native FFmpeg endpoint (`/api/v1/media/local-compress`)
 * when running on localhost / 127.0.0.1, tracking live NDJSON progress.
 * Returns null cleanly on remote origins or when native FFmpeg is unavailable.
 */
export async function tryLoopbackNativeMedia(
  source: Blob,
  fileName: string,
  queryParams: Record<string, string>,
  fallbackExt: string,
  fallbackMime: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<LoopbackMediaResult | null> {
  if (!isLoopbackOrigin() || typeof fetch !== 'function') return null;

  try {
    const qs = new URLSearchParams({ ...queryParams, fileName });
    const resp = await fetch(`/api/v1/media/local-compress?${qs.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: source,
      signal,
    });
    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let doneEvent: {
      token: string;
      fileName: string;
      mimeType: string;
      command: string;
    } | null = null;
    let streamErr: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const evt = JSON.parse(trimmed);
          if (evt.type === 'progress' && typeof evt.percent === 'number') {
            onProgress?.(evt.percent);
          } else if (evt.type === 'error') {
            streamErr = evt.error || 'Native FFmpeg task failed.';
          } else if (evt.type === 'done' && evt.token) {
            doneEvent = evt;
          }
        } catch {}
      }
    }
    if (streamErr) throw new Error(streamErr);
    if (!doneEvent) return null;

    const dlResp = await fetch(
      `/api/v1/media/local-compress?token=${encodeURIComponent(doneEvent.token)}`,
      { signal }
    );
    if (!dlResp.ok) return null;
    const blob = await dlResp.blob();
    onProgress?.(100);
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: doneEvent.fileName || `${fileName.replace(/\.[^.]+$/, '')}.${fallbackExt}`,
      mimeType: doneEvent.mimeType || fallbackMime,
      sizeBytes: blob.size,
      command: doneEvent.command || `ffmpeg -i ${fileName} ${doneEvent.fileName}`,
    };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    return null;
  }
}
