import { execFileSync } from 'node:child_process';

let cachedFfmpegBinary: string | null | undefined;

export function sanitizeDownloadFilename(raw: string, fallback = 'muxaro-media.mp4'): string {
  const cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|\r\n\0]+/g, '_')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

export function resolveUpstreamUserAgent(targetUrl: string): string {
  if (/[?&]c=IOS(?:&|$)/i.test(targetUrl)) {
    return 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X;)';
  }
  if (/[?&]c=ANDROID_VR(?:&|$)/i.test(targetUrl)) {
    return 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
  }
  if (/[?&]c=ANDROID(?:&|$)/i.test(targetUrl)) {
    return 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
  }
  if (/[?&]c=TVHTML5(?:_SIMPLY_EMBEDDED)?(?:&|$)/i.test(targetUrl)) {
    return 'Mozilla/5.0 (SMART-TV; Linux; Tizen 5.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/5.0 TV Safari/538.1';
  }
  return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';
}

export function isYouTubeMediaUrl(targetUrl: string): boolean {
  try {
    const host = new URL(targetUrl).hostname.toLowerCase();
    return host.includes('googlevideo.com') || host.includes('youtube.com');
  } catch {
    return false;
  }
}

export function resolveUpstreamRequestHeaders(targetUrl: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': resolveUpstreamUserAgent(targetUrl),
    Accept: '*/*',
  };
  if (isYouTubeMediaUrl(targetUrl)) {
    headers.Referer = 'https://www.youtube.com/';
    headers.Origin = 'https://www.youtube.com';
  }
  return headers;
}

/**
 * Checks once per Node worker lifetime whether a native ffmpeg binary is available
 * on PATH or via FFMPEG_PATH (always false on serverless platforms like Vercel unless bundled).
 */
export function resolveFfmpegBinary(): string | null {
  if (cachedFfmpegBinary !== undefined) {
    return cachedFfmpegBinary;
  }
  if (process.env.VERCEL && !process.env.FFMPEG_PATH) {
    cachedFfmpegBinary = null;
    return null;
  }

  const candidate = (process.env.FFMPEG_PATH || '').trim() || 'ffmpeg';
  try {
    execFileSync(candidate, ['-version'], {
      timeout: 1500,
      stdio: 'ignore',
      windowsHide: true,
    });
    cachedFfmpegBinary = candidate;
  } catch {
    cachedFfmpegBinary = null;
  }
  return cachedFfmpegBinary;
}

export function hasNativeFfmpegBinary(): boolean {
  return resolveFfmpegBinary() !== null;
}

export function resetFfmpegBinaryCacheForTests(): void {
  cachedFfmpegBinary = undefined;
}
