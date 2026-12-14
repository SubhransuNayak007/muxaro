/**
 * MUXARO Multi-Platform Direct Media Extractor
 *
 * Direct stream resolution without yt-dlp dependencies for serverless (Vercel) & edge runtimes.
 * Supports:
 * - Pinterest: parses v.pinimg.com/videos/...mp4 and og:video:secure_url
 * - Twitter/X: parses video.twimg.com MP4 URLs via syndicate API, fxtwitter, & HTML
 * - Reddit: parses v.redd.it fallback_url (DASH_1080.mp4 / DASH_720.mp4) via JSON and HTML
 * - TikTok: parses playAddr / direct CDN video URLs and TikWM API
 * - Vimeo: parses player config progressive CDN links (1080p, 720p, etc.)
 * - Facebook & Instagram: parses og:video meta tags and direct CDN links
 * - Direct Media: probes direct MP4/WebM/MKV links for accurate Content-Length & Content-Type
 *
 * Guarantees NO 23-byte placeholder stubs are ever returned or marked ready.
 */

import type {
  SupportedPlatform,
  VideoFormatOption,
  AudioFormatOption,
  TargetContainer,
} from './contracts.ts';
import type { MediaStream } from './types.ts';
import type { ExtractorResult } from './extractor-ytdlp.ts';
import { sanitizeFilename, validateMediaUrl } from './security-validator.ts';

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export type PlatformFetchFn = (url: string, init?: RequestInit) => Promise<Response>;

let registeredServerFetcher: PlatformFetchFn | null = null;
let allowLoopbackForTestHarness = false;

export function registerPlatformServerFetcher(fn: PlatformFetchFn | null): void {
  registeredServerFetcher = fn;
}

export function setPlatformTestLoopbackAllowed(allow: boolean): void {
  allowLoopbackForTestHarness = allow;
}

const EDGE_ALLOWED_ORIGINS: Record<string, string> = {
  'pinterest.com': 'https://www.pinterest.com',
  'www.pinterest.com': 'https://www.pinterest.com',
  'in.pinterest.com': 'https://in.pinterest.com',
  'pin.it': 'https://pin.it',
  'v.pinimg.com': 'https://v.pinimg.com',
  'i.pinimg.com': 'https://i.pinimg.com',
  'x.com': 'https://x.com',
  'twitter.com': 'https://twitter.com',
  'www.twitter.com': 'https://twitter.com',
  'cdn.syndication.twimg.com': 'https://cdn.syndication.twimg.com',
  'api.fxtwitter.com': 'https://api.fxtwitter.com',
  'api.vxtwitter.com': 'https://api.vxtwitter.com',
  'video.twimg.com': 'https://video.twimg.com',
  'pbs.twimg.com': 'https://pbs.twimg.com',
  'reddit.com': 'https://www.reddit.com',
  'www.reddit.com': 'https://www.reddit.com',
  'old.reddit.com': 'https://old.reddit.com',
  'redd.it': 'https://redd.it',
  'v.redd.it': 'https://v.redd.it',
  'tiktok.com': 'https://www.tiktok.com',
  'www.tiktok.com': 'https://www.tiktok.com',
  'vm.tiktok.com': 'https://vm.tiktok.com',
  'vt.tiktok.com': 'https://vt.tiktok.com',
  'www.tikwm.com': 'https://www.tikwm.com',
  'tikwm.com': 'https://www.tikwm.com',
  'vimeo.com': 'https://vimeo.com',
  'player.vimeo.com': 'https://player.vimeo.com',
  'snapchat.com': 'https://www.snapchat.com',
  'www.snapchat.com': 'https://www.snapchat.com',
  'instagram.com': 'https://www.instagram.com',
  'www.instagram.com': 'https://www.instagram.com',
  'facebook.com': 'https://www.facebook.com',
  'www.facebook.com': 'https://www.facebook.com',
  'm.facebook.com': 'https://m.facebook.com',
  'fb.watch': 'https://fb.watch',
  'dailymotion.com': 'https://www.dailymotion.com',
  'www.dailymotion.com': 'https://www.dailymotion.com',
  'youtube.com': 'https://www.youtube.com',
  'www.youtube.com': 'https://www.youtube.com',
  'youtu.be': 'https://youtu.be',
};

export interface ExtractedPlatformMedia {
  platform: SupportedPlatform;
  title: string;
  streamUrl: string;
  mediaUrl?: string; // Compatibility alias
  url?: string;      // Compatibility alias
  deliveryMode?: 'zero-hop' | 'tunnel';
  thumbnailUrl?: string;
  durationSeconds?: number;
  width?: number;
  height?: number;
  contentLength?: number;
  mimeType?: string;
  author?: string;
  container?: string;
  videoFormats?: VideoFormatOption[];
  audioFormats?: AudioFormatOption[];
  videoStreams?: MediaStream[];
  audioStreams?: MediaStream[];
}

export interface StreamProbeResult {
  contentLength?: number;
  mimeType?: string;
  isPlayable: boolean;
  statusCode: number;
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const BOT_USER_AGENT =
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

const MOBILE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1';

export interface PlatformExtractOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  skipHeadProbe?: boolean;
}

async function readBoundedText(res: Response, maxBytes = 1_500_000): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(merged);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 4200,
  parentSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  try {
    let currentUrl = url;
    for (let hop = 0; hop <= 3; hop += 1) {
      const isHarnessLoopback =
        allowLoopbackForTestHarness &&
        /^https?:\/\/127\.0\.0\.1:\d+\//i.test(currentUrl);
      if (!isHarnessLoopback) {
        const urlCheck = validateMediaUrl(currentUrl);
        if (!urlCheck.valid) {
          throw new Error(urlCheck.error || 'Blocked unsafe URL');
        }
        currentUrl = urlCheck.normalizedUrl;
      }

      if (registeredServerFetcher && !isHarnessLoopback) {
        return await registeredServerFetcher(currentUrl, {
          ...init,
          signal: controller.signal,
        });
      }

      let targetHref = currentUrl;
      if (!isHarnessLoopback && typeof window === 'undefined') {
        const parsed = new URL(currentUrl);
        const safeOrigin = EDGE_ALLOWED_ORIGINS[parsed.hostname.toLowerCase()];
        if (!safeOrigin) {
          throw new Error(`Unsupported unproxied upstream host: ${parsed.hostname}`);
        }
        targetHref = `${safeOrigin}${parsed.pathname}${parsed.search}`;
      }

      const res = await fetch(targetHref, {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel().catch(() => {});
        const loc = res.headers.get('location');
        if (!loc || hop >= 3) {
          throw new Error('Redirect limit exceeded or missing Location header');
        }
        currentUrl = new URL(loc, targetHref).toString();
        continue;
      }
      return res;
    }
    throw new Error('Redirect limit exceeded');
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

function unescapeMediaUrl(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\\//g, '/')
    .trim();
}

function inferHeightFromUrlOrBitrate(url: string, bitrate = 0, fallback = 720): { width: number; height: number } {
  const dimMatch = url.match(/\/(\d{3,4})x(\d{3,4})\//i);
  if (dimMatch) {
    const w = parseInt(dimMatch[1], 10);
    const h = parseInt(dimMatch[2], 10);
    if (w > 0 && h > 0) return { width: w, height: h };
  }
  if (bitrate >= 4000000) return { width: 1920, height: 1080 };
  if (bitrate >= 1800000) return { width: 1280, height: 720 };
  if (bitrate >= 700000) return { width: 854, height: 480 };
  if (bitrate > 0) return { width: 640, height: 360 };
  const wFallback = fallback === 1080 ? 1920 : fallback === 720 ? 1280 : fallback === 480 ? 854 : 640;
  return { width: wFallback, height: fallback };
}

/**
 * Checks if a string looks like an HTML URL rather than a direct media stream
 */
export function isHtmlPageUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    // If it has a media extension, it's not an HTML page
    if (/\.(mp4|m4v|webm|mkv|mov|avi|flv|mp3|wav|flac|m4a|opus)($|\?)/i.test(pathname)) {
      return false;
    }

    // Known media CDN hosts
    if (
      host.includes('v.pinimg.com') ||
      host.includes('video.twimg.com') ||
      host.includes('v.redd.it') ||
      host.includes('akamaized.net') ||
      host.includes('vimeocdn.com') ||
      host.includes('googlevideo.com') ||
      host.includes('tiktokcdn.com') ||
      host.includes('byteoversea.com') ||
      host.includes('fbcdn.net') ||
      host.includes('cdninstagram.com') ||
      host.includes('sc-cdn.net') ||
      host.includes('dmcdn.net') ||
      host.includes('piped.private.coffee') ||
      host.includes('odycdn.com')
    ) {
      return false;
    }

    // Social website domains with page paths
    if (
      host.includes('pinterest.com') ||
      host.includes('pin.it') ||
      host.includes('twitter.com') ||
      host.includes('x.com') ||
      host.includes('reddit.com') ||
      host.includes('tiktok.com') ||
      host.includes('snapchat.com') ||
      host.includes('facebook.com') ||
      host.includes('instagram.com') ||
      host.includes('threads.net') ||
      host.includes('threads.com') ||
      host.includes('bsky.app') ||
      host.includes('dailymotion.com') ||
      host.includes('dai.ly') ||
      host.includes('streamable.com') ||
      host.includes('vimeo.com')
    ) {
      return true;
    }
  } catch {}
  return false;
}

/**
 * Probes a stream URL with HEAD / Range requests to determine exact size and content type.
 */
export async function probeStreamDetails(
  streamUrl: string,
  timeoutMs = 2500
): Promise<StreamProbeResult> {
  const result: StreamProbeResult = {
    isPlayable: false,
    statusCode: 0,
  };

  if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) {
    return result;
  }

  try {
    // 1. Try HEAD request first (manual SSRF-validated redirects)
    let res = await fetchWithTimeout(
      streamUrl,
      {
        method: 'HEAD',
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          Accept: '*/*',
        },
      },
      timeoutMs
    );

    result.statusCode = res.status;

    // Some CDNs reject HEAD with 403 or 405; fallback to GET with Range: bytes=0-1024
    if (!res.ok || res.status === 405 || res.status === 403) {
      await res.body?.cancel().catch(() => {});
      res = await fetchWithTimeout(
        streamUrl,
        {
          method: 'GET',
          headers: {
            'User-Agent': DEFAULT_USER_AGENT,
            Range: 'bytes=0-1024',
            Accept: '*/*',
          },
        },
        timeoutMs
      );
      result.statusCode = res.status;
    }

    const contentType = res.headers.get('content-type') || '';
    result.mimeType = contentType;

    // Check for Content-Range (e.g., "bytes 0-1024/25482910")
    const contentRange = res.headers.get('content-range');
    if (contentRange) {
      const totalMatch = contentRange.match(/\/(\d+)$/);
      if (totalMatch) {
        result.contentLength = parseInt(totalMatch[1], 10);
      }
    }

    // If not found in Content-Range, check Content-Length
    if (!result.contentLength) {
      const cl = res.headers.get('content-length');
      if (cl) {
        result.contentLength = parseInt(cl, 10);
      }
    }

    // A valid media stream is status 200 or 206, not text/html, and either > 1000 bytes or media content-type
    const isHtml = contentType.toLowerCase().includes('text/html');
    const isMediaMime =
      contentType.toLowerCase().startsWith('video/') ||
      contentType.toLowerCase().startsWith('audio/') ||
      contentType.toLowerCase().includes('application/octet-stream') ||
      contentType.toLowerCase().includes('application/vnd.apple.mpegurl') ||
      contentType.toLowerCase().includes('application/dash+xml');

    if ((res.ok || res.status === 206) && !isHtml && (isMediaMime || (result.contentLength && result.contentLength > 1000))) {
      result.isPlayable = true;
    }
  } catch {
    // Network / abort error
  }

  return result;
}

function collectRegexMatches(regex: RegExp, text: string): RegExpExecArray[] {
  const matches: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
  while ((m = re.exec(text)) !== null) {
    matches.push(m);
  }
  return matches;
}

/**
 * 1. PINTEREST EXTRACTOR
 * Fetches the pin page, follows short links (pin.it), and extracts:
 * - Direct video stream from v.pinimg.com/videos/...mp4
 * - og:video / og:video:secure_url
 * - JSON video_list payload inside __PWS_DATA__ or __initialData
 */
export async function extractPinterest(
  rawUrl: string,
  options?: { signal?: AbortSignal }
): Promise<ExtractedPlatformMedia | null> {
  try {
    const res = await fetchWithTimeout(
      rawUrl,
      {
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      },
      8000,
      options?.signal
    );

    if (!res.ok) return null;
    const html = await readBoundedText(res);

    let streamUrl = '';
    const candidateUrls: string[] = [];

    // A. Parse og:video / og:video:secure_url meta tags
    const ogVideoMatches = [
      ...collectRegexMatches(/<meta\s+[^>]*property=["']og:video(?::secure_url)?["'][^>]*content=["']([^"']+)["']/gi, html),
      ...collectRegexMatches(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*property=["']og:video(?::secure_url)?["']/gi, html),
    ];
    for (const m of ogVideoMatches) {
      if (m[1] && /^https?:\/\//i.test(m[1]) && !isHtmlPageUrl(m[1])) {
        candidateUrls.push(m[1]);
      }
    }

    // B. Direct regex search for v.pinimg.com/videos/...mp4
    const pinimgMatches = html.match(/https?:\\?\/\\?\/[a-zA-Z0-9_\-\.]*pinimg\.com\\?\/videos\\?\/[a-zA-Z0-9_\-\.\/]+\.mp4/gi) || [];
    for (const rawMatch of pinimgMatches) {
      const cleanMatch = rawMatch.replace(/\\\//g, '/');
      if (!candidateUrls.includes(cleanMatch)) {
        candidateUrls.push(cleanMatch);
      }
    }

    // C. Deep JSON inspection for video_list (V_720P, V_EXP7, V_HLSV4)
    const jsonMatches = collectRegexMatches(/"url":\s*"(https?:[^\"]+pinimg\.com\/videos[^\"]+\.mp4)"/gi, html);
    for (const jm of jsonMatches) {
      const clean = jm[1].replace(/\\\//g, '/');
      if (!candidateUrls.includes(clean)) {
        candidateUrls.push(clean);
      }
    }

    // Prioritize 720p or highest resolution MP4
    if (candidateUrls.length > 0) {
      const p720 = candidateUrls.find((u) => u.includes('720p') || u.includes('V_720P'));
      const expMp4 = candidateUrls.find((u) => u.includes('expMp4'));
      streamUrl = p720 || expMp4 || candidateUrls[0];
    }

    if (!streamUrl) {
      return null;
    }

    // Extract Title
    let title = 'Pinterest Video';
    const ogTitle = html.match(/<meta\s+[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
                    html.match(/<title>([^<]+)<\/title>/i)?.[1];
    if (ogTitle) {
      title = ogTitle
        .replace(/\s*\|\s*Pinterest.*$/i, '')
        .replace(/\s*-\s*Pinterest.*$/i, '')
        .replace(/\s*on\s*Pinterest.*$/i, '')
        .trim();
    }

    // Extract Thumbnail
    const thumbnailUrl = html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] || '';

    // Probe stream for real byte size
    const probe = await probeStreamDetails(streamUrl);

    return {
      platform: 'pinterest',
      title: title || 'Pinterest Video',
      streamUrl,
      mediaUrl: streamUrl,
      url: streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl,
      contentLength: probe.contentLength || 15000000,
      mimeType: probe.mimeType || 'video/mp4',
      width: 720,
      height: 1280,
      container: 'mp4',
    };
  } catch (err) {
    console.warn('[PlatformExtractors] Pinterest extraction error:', err);
    return null;
  }
}

function buildMultiQualityVideoList(
  variants: Array<{ url: string; width?: number; height?: number; bitrateKbps?: number; label?: string }>,
  defaultSize = 10000000
): { videoFormats: VideoFormatOption[]; videoStreams: MediaStream[] } {
  const seen = new Set<string>();
  const sorted = [...variants]
    .filter((v) => v.url && /^https?:\/\//i.test(v.url))
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bitrateKbps || 0) - (a.bitrateKbps || 0));

  const videoFormats: VideoFormatOption[] = [];
  const videoStreams: MediaStream[] = [];

  for (const v of sorted) {
    const height = v.height || 720;
    const width = v.width || (height >= 1080 ? 1920 : height >= 720 ? 1280 : height >= 480 ? 854 : 640);
    const key = `${height}p_${v.url}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const idx = videoStreams.length;
    const kbps = Math.max(250, Math.round(v.bitrateKbps || (height >= 1080 ? 4500 : height >= 720 ? 2200 : 900)));
    const label = v.label || (height >= 4320 ? '8K Ultra HD' : height >= 2160 ? '4K Ultra HD' : `${height}p`);
    const estBytes = idx === 0 ? defaultSize : Math.round((defaultSize * height) / (sorted[0]?.height || height));

    videoFormats.push({
      id: `v_${height}p_${idx}`,
      videoFormatId: `${height}p`,
      label,
      resolutionHeight: height,
      width,
      fps: 30,
      vcodec: 'h264',
      acodec: 'aac',
      container: 'mp4',
      targetContainer: 'mp4',
      isHdr: false,
      requiresMerge: false,
      estimatedBytes: estBytes,
      bitrateKbps: kbps,
      badge: height >= 4320 ? '8K' : height >= 2160 ? '4K' : height >= 1080 ? 'Full HD' : 'HD',
    });

    videoStreams.push({
      streamIndex: idx,
      streamType: 'video',
      codec: 'h264',
      bitrateKbps: kbps,
      formatId: `${height}p`,
      width,
      height,
      resolutionLabel: label,
      frameRate: 30,
      fps: 30,
      hdr: false,
      estimatedSizeBytes: estBytes,
      sizeIsEstimate: true,
      recommended: idx === 0,
      isNativeLossless: true,
      isStreamCopyCandidate: true,
      transcodeRequired: false,
      notes: 'muxed',
      url: v.url,
    });
  }

  return { videoFormats, videoStreams };
}

/**
 * 2. TWITTER / X EXTRACTOR
 * Races Syndicate API, FxTwitter, and VxTwitter in parallel (<4.2s) and extracts all MP4 quality variants.
 */
export async function extractTwitter(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const tweetIdMatch = rawUrl.match(/(?:status|statuses)\/(\d+)/i);
    const tweetId = tweetIdMatch ? tweetIdMatch[1] : '';
    if (!tweetId) return null;

    const timeoutMs = Math.min(options?.timeoutMs ?? 4200, 5000);
    const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');

    interface TwitterCandidate {
      streamUrl: string;
      variants: Array<{ url: string; width: number; height: number; bitrateKbps: number }>;
      title: string;
      thumbnailUrl: string;
      durationSeconds?: number;
      width: number;
      height: number;
      author?: string;
    }

    const fromSyndicate = async (): Promise<TwitterCandidate> => {
      const syndicateUrl = `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en&token=${token}`;
      const synRes = await fetchWithTimeout(
        syndicateUrl,
        { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'application/json' } },
        timeoutMs,
        options?.signal
      );
      if (!synRes.ok) throw new Error(`Syndicate ${synRes.status}`);
      const data = await synRes.json();
      const rawVariants = data.video?.variants || data.mediaDetails?.[0]?.video_info?.variants || [];
      const mp4s = rawVariants
        .filter((v: any) => (v.content_type === 'video/mp4' || String(v.src || v.url || '').includes('.mp4')) && (v.src || v.url))
        .map((v: any) => {
          const vUrl = String(v.src || v.url);
          const br = Number(v.bitrate || 0);
          const dims = inferHeightFromUrlOrBitrate(vUrl, br, 720);
          return {
            url: vUrl,
            width: dims.width,
            height: dims.height,
            bitrateKbps: Math.round(br / 1000) || 2000,
          };
        })
        .sort((a: any, b: any) => b.height - a.height || b.bitrateKbps - a.bitrateKbps);
      if (mp4s.length === 0) throw new Error('Syndicate empty variants');
      return {
        streamUrl: mp4s[0].url,
        variants: mp4s,
        title: data.text ? String(data.text).slice(0, 80).replace(/\n/g, ' ').trim() : 'X / Twitter Video',
        thumbnailUrl: data.video?.poster || data.mediaDetails?.[0]?.media_url_https || '',
        durationSeconds: typeof data.video?.durationMs === 'number' ? Math.round(data.video.durationMs / 1000) : undefined,
        width: mp4s[0].width,
        height: mp4s[0].height,
        author: data.user?.name,
      };
    };

    const fromFxTwitter = async (): Promise<TwitterCandidate> => {
      const fxRes = await fetchWithTimeout(
        `https://api.fxtwitter.com/status/${tweetId}`,
        { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'application/json' } },
        timeoutMs,
        options?.signal
      );
      if (!fxRes.ok) throw new Error(`FxTwitter ${fxRes.status}`);
      const fxData = await fxRes.json();
      const video = fxData.tweet?.media?.videos?.[0] || fxData.tweet?.video;
      if (!video?.url) throw new Error('FxTwitter empty video');
      const formatsList = Array.isArray(video.formats) ? video.formats : [];
      const variants = [
        {
          url: String(video.url),
          width: Number(video.width || 1280),
          height: Number(video.height || 720),
          bitrateKbps: 3200,
        },
        ...formatsList
          .filter((f: any) => f?.url && (!f.container || f.container === 'mp4'))
          .map((f: any) => {
            const br = Number(f.bitrate || 0);
            const dims = inferHeightFromUrlOrBitrate(String(f.url), br, Number(video.height || 720));
            return {
              url: String(f.url),
              width: dims.width,
              height: dims.height,
              bitrateKbps: Math.round(br / 1000) || 1800,
            };
          }),
      ];
      return {
        streamUrl: String(video.url),
        variants,
        title: fxData.tweet?.text ? String(fxData.tweet.text).slice(0, 80).replace(/\n/g, ' ').trim() : 'X / Twitter Video',
        thumbnailUrl: video.thumbnail_url || video.poster || '',
        durationSeconds: typeof video.duration === 'number' ? Math.round(video.duration) : undefined,
        width: Number(video.width || 1280),
        height: Number(video.height || 720),
        author: fxData.tweet?.author?.name || fxData.tweet?.author?.screen_name,
      };
    };

    const fromVxTwitter = async (): Promise<TwitterCandidate> => {
      const vxRes = await fetchWithTimeout(
        `https://api.vxtwitter.com/Twitter/status/${tweetId}`,
        { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'application/json' } },
        timeoutMs,
        options?.signal
      );
      if (!vxRes.ok) throw new Error(`VxTwitter ${vxRes.status}`);
      const vxData = await vxRes.json();
      const mediaExt = Array.isArray(vxData.media_extended)
        ? vxData.media_extended.find((m: any) => m?.url && (m.type === 'video' || m.type === 'gif' || String(m.url).includes('.mp4')))
        : null;
      const vidUrl = mediaExt?.url || vxData.mediaURLs?.find((u: string) => u.includes('.mp4'));
      if (!vidUrl) throw new Error('VxTwitter empty video');
      const dims = inferHeightFromUrlOrBitrate(String(vidUrl), 0, Number(mediaExt?.size?.height || 720));
      return {
        streamUrl: String(vidUrl),
        variants: [
          {
            url: String(vidUrl),
            width: Number(mediaExt?.size?.width || dims.width),
            height: Number(mediaExt?.size?.height || dims.height),
            bitrateKbps: 2800,
          },
        ],
        title: vxData.text ? String(vxData.text).slice(0, 80).replace(/\n/g, ' ').trim() : 'X / Twitter Video',
        thumbnailUrl: mediaExt?.thumbnail_url || '',
        durationSeconds: typeof mediaExt?.duration_millis === 'number' ? Math.round(mediaExt.duration_millis / 1000) : undefined,
        width: Number(mediaExt?.size?.width || dims.width),
        height: Number(mediaExt?.size?.height || dims.height),
        author: vxData.user_name || vxData.user_screen_name,
      };
    };

    let winner: TwitterCandidate | null = null;
    try {
      winner = await Promise.any([fromSyndicate(), fromFxTwitter(), fromVxTwitter()]);
    } catch {
      winner = null;
    }
    if (!winner || !winner.streamUrl) return null;

    const probe = options?.skipHeadProbe ? { contentLength: 0, mimeType: 'video/mp4' } : await probeStreamDetails(winner.streamUrl, 1600);
    const contentLength = probe.contentLength || 10000000;
    const built = buildMultiQualityVideoList(winner.variants, contentLength);

    return {
      platform: 'x',
      title: winner.title || 'X / Twitter Video',
      streamUrl: winner.streamUrl,
      mediaUrl: winner.streamUrl,
      url: winner.streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl: winner.thumbnailUrl,
      durationSeconds: winner.durationSeconds,
      width: winner.width || 1280,
      height: winner.height || 720,
      contentLength,
      mimeType: 'video/mp4',
      author: winner.author,
      container: 'mp4',
      videoFormats: built.videoFormats,
      videoStreams: built.videoStreams,
    };
  } catch (err) {
    console.warn('[PlatformExtractors] Twitter/X extraction error:', err);
    return null;
  }
}

/**
 * 3. REDDIT EXTRACTOR
 * Resolves direct v.redd.it video stream + companion DASH/CMAF audio track when available.
 */
export async function extractReddit(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    let cleanUrl = rawUrl.split('?')[0].replace(/\/+$/, '');
    if (cleanUrl.includes('redd.it/') && !cleanUrl.includes('v.redd.it/')) {
      cleanUrl = cleanUrl.replace('redd.it/', 'reddit.com/comments/');
    }

    const timeoutMs = Math.min(options?.timeoutMs ?? 4200, 5000);
    let streamUrl = '';
    let title = 'Reddit Video';
    let thumbnailUrl = '';
    let durationSeconds: number | undefined;
    let width: number | undefined;
    let height: number | undefined;
    let author: string | undefined;

    // A. Reddit JSON API + B. HTML Scrape Fallback
    const fromJson = async (): Promise<boolean> => {
      const jsonRes = await fetchWithTimeout(
        `${cleanUrl}.json?raw_json=1`,
        { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'application/json' } },
        timeoutMs,
        options?.signal
      );
      if (!jsonRes.ok) return false;
      const data = await jsonRes.json();
      const post = data?.[0]?.data?.children?.[0]?.data;
      if (!post) return false;
      title = post.title || title;
      author = post.author;
      thumbnailUrl = post.thumbnail || post.preview?.images?.[0]?.source?.url || '';

      const rv =
        post.secure_media?.reddit_video ||
        post.media?.reddit_video ||
        post.crosspost_parent_list?.[0]?.secure_media?.reddit_video ||
        post.crosspost_parent_list?.[0]?.media?.reddit_video ||
        post.preview?.reddit_video_preview;

      if (rv?.fallback_url) {
        streamUrl = unescapeMediaUrl(String(rv.fallback_url));
        durationSeconds = rv.duration;
        width = rv.width;
        height = rv.height;
        return true;
      }
      if (post.url_overridden_by_dest && post.url_overridden_by_dest.includes('v.redd.it/')) {
        const vidId = post.url_overridden_by_dest.split('v.redd.it/')[1]?.split('/')[0];
        if (vidId) {
          streamUrl = `https://v.redd.it/${vidId}/DASH_1080.mp4`;
          return true;
        }
      }
      return false;
    };

    const gotJson = await fromJson().catch(() => false);
    if (!gotJson || !streamUrl) {
      try {
        const pageRes = await fetchWithTimeout(
          cleanUrl,
          { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'text/html,application/xhtml+xml' } },
          timeoutMs,
          options?.signal
        );
        if (pageRes.ok) {
          const html = await pageRes.text();
          const matchVRedd = html.match(/https?:\/\/v\.redd\.it\/[a-zA-Z0-9_\-]+\/(?:DASH_\d+\.mp4|HLSPlaylist\.m3u8)/i);
          if (matchVRedd) streamUrl = matchVRedd[0];
          const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
          if (titleMatch) title = titleMatch[1].replace(/\s*:\s*r\/.*$/i, '').trim();
        }
      } catch {}
    }

    if (!streamUrl) return null;

    const probe = options?.skipHeadProbe ? { contentLength: 0, mimeType: 'video/mp4' } : await probeStreamDetails(streamUrl, 1600);
    const finalWidth = width || 1920;
    const finalHeight = height || 1080;

    // Best-effort quick check for companion v.redd.it audio track (keeps video audio when available)
    let audioStreams: MediaStream[] | undefined;
    const vReddBaseMatch = streamUrl.match(/^(https?:\/\/v\.redd\.it\/[a-zA-Z0-9_-]+)/i);
    if (vReddBaseMatch) {
      const base = vReddBaseMatch[1];
      const audioCandidates = [`${base}/DASH_AUDIO_128.mp4`, `${base}/CMAF_AUDIO_128.mp4`, `${base}/DASH_audio.mp4`];
      try {
        const matchedAudio = await Promise.any(
          audioCandidates.map(async (au) => {
            const pr = await probeStreamDetails(au, 1200);
            if (!pr.isPlayable) throw new Error('no audio');
            return { url: au, size: pr.contentLength || 1500000 };
          })
        );
        audioStreams = [
          {
            streamIndex: 1,
            streamType: 'audio',
            codec: 'aac',
            bitrateKbps: 128,
            formatId: 'reddit_audio_128',
            sampleRateHz: 48000,
            channels: 2,
            channelLayout: 'stereo',
            estimatedSizeBytes: matchedAudio.size,
            sizeIsEstimate: !matchedAudio.size,
            recommended: true,
            isNativeLossless: false,
            isStreamCopyCandidate: true,
            transcodeRequired: false,
            notes: 'm4a',
            url: matchedAudio.url,
          },
        ];
      } catch {
        // GIF-style muted clip or audio absent
      }
    }

    return {
      platform: 'reddit',
      title: title || 'Reddit Video',
      streamUrl,
      mediaUrl: streamUrl,
      url: streamUrl,
      deliveryMode: 'tunnel',
      thumbnailUrl,
      durationSeconds,
      width: finalWidth,
      height: finalHeight,
      contentLength: probe.contentLength || 20000000,
      mimeType: 'video/mp4',
      author,
      container: 'mp4',
      ...(audioStreams ? { audioStreams } : {}),
    };
  } catch (err) {
    console.warn('[PlatformExtractors] Reddit extraction error:', err);
    return null;
  }
}

/**
 * 4. TIKTOK EXTRACTOR
 * Races TikWM HD API and direct TikTok HTML SSR hydration in parallel (<4.2s).
 */
export async function extractTikTok(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const timeoutMs = Math.min(options?.timeoutMs ?? 4200, 5000);

    interface TikCandidate {
      streamUrl: string;
      hdUrl?: string;
      audioUrl?: string;
      title: string;
      thumbnailUrl: string;
      durationSeconds?: number;
      author?: string;
      contentLength?: number;
    }

    const fromTikWm = async (): Promise<TikCandidate> => {
      const tikRes = await fetchWithTimeout(
        `https://www.tikwm.com/api/?url=${encodeURIComponent(rawUrl)}&hd=1`,
        { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'application/json' } },
        timeoutMs,
        options?.signal
      );
      if (!tikRes.ok) throw new Error(`TikWM ${tikRes.status}`);
      const tikData = await tikRes.json();
      if (tikData.code !== 0 || !tikData.data) throw new Error('TikWM empty');
      let best = tikData.data.hdplay || tikData.data.play || tikData.data.wmplay || '';
      if (best && best.startsWith('/')) best = `https://www.tikwm.com${best}`;
      if (!best) throw new Error('TikWM no video url');
      let music = tikData.data.music || '';
      if (music && music.startsWith('/')) music = `https://www.tikwm.com${music}`;
      return {
        streamUrl: best,
        hdUrl: tikData.data.hdplay ? (tikData.data.hdplay.startsWith('/') ? `https://www.tikwm.com${tikData.data.hdplay}` : tikData.data.hdplay) : undefined,
        audioUrl: music || undefined,
        title: tikData.data.title || 'TikTok Video',
        thumbnailUrl: tikData.data.cover || tikData.data.origin_cover || '',
        durationSeconds: tikData.data.duration,
        author: tikData.data.author?.nickname || tikData.data.author?.unique_id,
        contentLength: Number(tikData.data.hd_size || tikData.data.size || 0) || undefined,
      };
    };

    const fromHtml = async (): Promise<TikCandidate> => {
      const pageRes = await fetchWithTimeout(
        rawUrl,
        {
          headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
          redirect: 'follow',
        },
        timeoutMs,
        options?.signal
      );
      if (!pageRes.ok) throw new Error(`TikTok HTML ${pageRes.status}`);
      const html = await readBoundedText(pageRes);
      const playAddrMatch =
        html.match(/"playAddr":\s*"([^"]+)"/i) ||
        html.match(/"downloadAddr":\s*"([^"]+)"/i);
      if (!playAddrMatch) throw new Error('TikTok HTML missing playAddr');
      const streamUrl = unescapeMediaUrl(playAddrMatch[1]);
      if (!/^https?:\/\//i.test(streamUrl)) throw new Error('TikTok invalid url');
      const ogTitle = html.match(/<meta\s+[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
      const ogImg = html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
      return {
        streamUrl,
        title: ogTitle ? unescapeMediaUrl(ogTitle[1]) : 'TikTok Video',
        thumbnailUrl: ogImg ? unescapeMediaUrl(ogImg[1]) : '',
      };
    };

    let winner: TikCandidate | null = null;
    try {
      winner = await Promise.any([fromTikWm(), fromHtml()]);
    } catch {
      winner = null;
    }

    if (!winner || !winner.streamUrl) return null;

    const probe =
      winner.contentLength || options?.skipHeadProbe
        ? { contentLength: winner.contentLength || 0, mimeType: 'video/mp4' }
        : await probeStreamDetails(winner.streamUrl, 1600);

    return {
      platform: 'tiktok',
      title: winner.title || 'TikTok Video',
      streamUrl: winner.streamUrl,
      mediaUrl: winner.streamUrl,
      url: winner.streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl: winner.thumbnailUrl,
      durationSeconds: winner.durationSeconds,
      width: 1080,
      height: 1920,
      contentLength: probe.contentLength || 18000000,
      mimeType: 'video/mp4',
      author: winner.author,
      container: 'mp4',
      ...(winner.audioUrl
        ? {
            audioStreams: [
              {
                streamIndex: 1,
                streamType: 'audio',
                codec: 'mp3',
                bitrateKbps: 192,
                formatId: 'tiktok_audio',
                sampleRateHz: 44100,
                channels: 2,
                channelLayout: 'stereo',
                estimatedSizeBytes: 3000000,
                sizeIsEstimate: true,
                recommended: true,
                isNativeLossless: false,
                isStreamCopyCandidate: true,
                transcodeRequired: false,
                notes: 'mp3',
                url: winner.audioUrl,
              },
            ],
          }
        : {}),
    };
  } catch (err) {
    console.warn('[PlatformExtractors] TikTok extraction error:', err);
    return null;
  }
}

/**
 * 5. VIMEO EXTRACTOR
 * Resolves progressive CDN MP4 stream from Vimeo Player Config:
 * https://player.vimeo.com/video/:id/config
 */
export async function extractVimeo(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const vimeoIdMatch =
      rawUrl.match(/(?:vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/[^\/]*\/videos\/|album\/(?:\d+\/)?video\/|video\/|)(\d+))/i) ||
      rawUrl.match(/vimeo\.com\/(\d+)/i);
    const vimeoId = vimeoIdMatch ? vimeoIdMatch[1] : '';
    if (!vimeoId) return null;

    const timeoutMs = Math.min(options?.timeoutMs ?? 4200, 5000);
    const configUrl = `https://player.vimeo.com/video/${vimeoId}/config`;
    const res = await fetchWithTimeout(
      configUrl,
      {
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          Referer: 'https://vimeo.com/',
          Accept: 'application/json',
        },
      },
      timeoutMs,
      options?.signal
    );

    if (!res.ok) return null;
    const json = await res.json();

    const title = json.video?.title || 'Vimeo Video';
    const durationSeconds = json.video?.duration;
    const author = json.video?.owner?.name;
    const thumbs = json.video?.thumbs;
    const thumbnailUrl = thumbs?.['1280'] || thumbs?.base || thumbs?.['640'] || '';

    const progressive = json.request?.files?.progressive || [];
    let streamUrl = '';
    let selectedHeight = 1080;
    let selectedWidth = 1920;

    if (Array.isArray(progressive) && progressive.length > 0) {
      const sorted = [...progressive].sort((a: any, b: any) => (b.height || 0) - (a.height || 0));
      streamUrl = sorted[0].url;
      selectedHeight = sorted[0].height || 1080;
      selectedWidth = sorted[0].width || 1920;
    } else {
      const hlsCdns = json.request?.files?.hls?.cdns;
      if (hlsCdns) {
        const firstCdn = Object.values(hlsCdns)[0] as any;
        if (firstCdn?.avc_url || firstCdn?.url) {
          streamUrl = firstCdn.avc_url || firstCdn.url;
        }
      }
    }

    if (!streamUrl) return null;

    const probe = options?.skipHeadProbe ? { contentLength: 0, mimeType: 'video/mp4' } : await probeStreamDetails(streamUrl, 1600);
    const isProgressive = Array.isArray(progressive) && progressive.length > 0;
    const built = isProgressive
      ? buildMultiQualityVideoList(
          progressive.map((p: any) => ({
            url: p.url,
            width: Number(p.width || 1280),
            height: Number(p.height || 720),
            bitrateKbps: Math.round(Number(p.bitrate || 2500)),
          })),
          probe.contentLength || 35000000
        )
      : undefined;

    return {
      platform: 'vimeo',
      title,
      streamUrl,
      mediaUrl: streamUrl,
      url: streamUrl,
      deliveryMode: isProgressive ? 'zero-hop' : 'tunnel',
      thumbnailUrl,
      durationSeconds,
      width: selectedWidth,
      height: selectedHeight,
      contentLength: probe.contentLength || 35000000,
      mimeType: probe.mimeType || 'video/mp4',
      author,
      container: 'mp4',
      ...(built ? built : {}),
    };
  } catch (err) {
    console.warn('[PlatformExtractors] Vimeo extraction error:', err);
    return null;
  }
}

/**
 * 6. FACEBOOK & INSTAGRAM EXTRACTOR
 * Races captioned embed endpoints + Open Graph HTML metadata in parallel (<4.2s).
 */
export async function extractFacebookAndInstagram(
  rawUrl: string,
  platform: 'facebook' | 'instagram',
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const timeoutMs = Math.min(options?.timeoutMs ?? 4200, 5000);
    interface SocialCandidate {
      streamUrl: string;
      title: string;
      thumbnailUrl: string;
      author?: string;
      width?: number;
      height?: number;
    }

    const tasks: Array<Promise<SocialCandidate>> = [];

    if (platform === 'instagram') {
      const shortcodeMatch = rawUrl.match(/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
      const shortcode = shortcodeMatch ? shortcodeMatch[1] : '';
      if (shortcode) {
        for (const kind of ['reel', 'p']) {
          tasks.push(
            (async () => {
              const embedRes = await fetchWithTimeout(
                `https://www.instagram.com/${kind}/${shortcode}/embed/captioned/`,
                { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'text/html,application/xhtml+xml' } },
                timeoutMs,
                options?.signal
              );
              if (!embedRes.ok) throw new Error(`IG embed ${embedRes.status}`);
              const embedHtml = await embedRes.text();
              const videoSrc =
                embedHtml.match(/<video[^>]*src=["']([^"']+)["']/i)?.[1] ||
                embedHtml.match(/"video_url":\s*"(https?:[^"]+)"/i)?.[1];
              if (!videoSrc) throw new Error('IG embed no video_url');
              const clean = unescapeMediaUrl(videoSrc);
              const ogImg =
                embedHtml.match(/<img[^>]+class="[^"]*EmbeddedMediaImage[^"]*"[^>]+src=["']([^"']+)["']/i)?.[1] ||
                embedHtml.match(/"thumbnail_url":\s*"(https?:[^"]+)"/i)?.[1] ||
                '';
              const caption = embedHtml.match(/<div[^>]+class="Caption"[^>]*>([\s\S]*?)<\/div>/i)?.[1]?.replace(/<[^>]+>/g, ' ').trim();
              return {
                streamUrl: clean,
                title: (caption || 'Instagram Reel').slice(0, 80),
                thumbnailUrl: ogImg ? unescapeMediaUrl(ogImg) : '',
                width: 1080,
                height: 1920,
              };
            })()
          );
        }
      }
    }

    tasks.push(
      (async () => {
        const pageRes = await fetchWithTimeout(
          rawUrl,
          {
            headers: {
              'User-Agent': BOT_USER_AGENT,
              Accept: 'text/html,application/xhtml+xml',
            },
            redirect: 'follow',
          },
          timeoutMs,
          options?.signal
        );
        if (!pageRes.ok) throw new Error(`${platform} HTML ${pageRes.status}`);
        const html = await readBoundedText(pageRes);
        let streamUrl = '';

        const ogVideo =
          html.match(/<meta\s+[^>]*property=["']og:video(?::secure_url)?["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
          html.match(/<meta\s+[^>]*content=["']([^"']+)["'][^>]*property=["']og:video(?::secure_url)?["']/i)?.[1];
        if (ogVideo && !isHtmlPageUrl(ogVideo)) {
          streamUrl = unescapeMediaUrl(ogVideo);
        }

        if (!streamUrl && platform === 'facebook') {
          const hdMatch =
            html.match(/"browser_native_hd_url":\s*"(https?:[^"]+)"/i) ||
            html.match(/"playable_url_quality_hd":\s*"(https?:[^"]+)"/i) ||
            html.match(/"hd_src(?:_no_ratelimit)?":\s*"(https?:[^"]+)"/i) ||
            html.match(/"browser_native_sd_url":\s*"(https?:[^"]+)"/i) ||
            html.match(/"sd_src":\s*"(https?:[^"]+)"/i);
          if (hdMatch) streamUrl = unescapeMediaUrl(hdMatch[1]);
        }

        if (!streamUrl && platform === 'instagram') {
          const vMatch = html.match(/"video_url":\s*"(https?:[^"]+)"/i);
          if (vMatch) streamUrl = unescapeMediaUrl(vMatch[1]);
        }

        if (!streamUrl) throw new Error(`${platform} no video found`);

        const ogTitle = html.match(/<meta\s+[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1];
        const ogImg = html.match(/<meta\s+[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1];
        return {
          streamUrl,
          title: ogTitle ? unescapeMediaUrl(ogTitle) : platform === 'instagram' ? 'Instagram Video' : 'Facebook Video',
          thumbnailUrl: ogImg ? unescapeMediaUrl(ogImg) : '',
          width: 1080,
          height: platform === 'instagram' ? 1920 : 1080,
        };
      })()
    );

    let winner: SocialCandidate | null = null;
    try {
      winner = await Promise.any(tasks);
    } catch {
      winner = null;
    }

    if (!winner || !winner.streamUrl) return null;

    const probe = options?.skipHeadProbe ? { contentLength: 0, mimeType: 'video/mp4' } : await probeStreamDetails(winner.streamUrl, 1600);

    return {
      platform,
      title: winner.title || (platform === 'instagram' ? 'Instagram Video' : 'Facebook Video'),
      streamUrl: winner.streamUrl,
      mediaUrl: winner.streamUrl,
      url: winner.streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl: winner.thumbnailUrl,
      width: winner.width || 1080,
      height: winner.height || 1080,
      contentLength: probe.contentLength || 20000000,
      mimeType: probe.mimeType || 'video/mp4',
      author: winner.author,
      container: 'mp4',
    };
  } catch (err) {
    console.warn('[PlatformExtractors] FB/IG extraction error:', err);
    return null;
  }
}

/**
 * 7. SNAPCHAT EXTRACTOR
 * Supports snapchat.com/spotlight/*, snapchat.com/add/*, story.snapchat.com/*, t.snapchat.com/*
 * Extracts sc-cdn.net / bolt-gcdn.sc-cdn.net MP4 streams via __NEXT_DATA__, JSON-LD contentUrl, and og:video.
 */
export async function extractSnapchat(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const timeoutMs = Math.min(options?.timeoutMs ?? 4200, 5000);
    const parseHtml = (html: string): { streamUrl: string; title: string; thumbnailUrl: string; author?: string } | null => {
      const candidates: string[] = [];
      const pushUrl = (u?: string) => {
        if (!u) return;
        const clean = unescapeMediaUrl(u);
        if (/^https?:\/\//i.test(clean) && !isHtmlPageUrl(clean) && !/\.(js|css|svg|png|jpe?g|webp)(\?|$)/i.test(clean)) {
          if (!candidates.includes(clean)) candidates.push(clean);
        }
      };

      // A. __NEXT_DATA__ JSON (Spotlight / Stories)
      const nextDataMatch = html.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
      if (nextDataMatch?.[1]) {
        try {
          const nextJson = JSON.parse(nextDataMatch[1]);
          const jsonStr = JSON.stringify(nextJson);
          const scMatches = jsonStr.match(/https:\/\/[^"'\s\\]*sc-cdn\.net\/[^"'\s\\]+/gi) || [];
          for (const u of scMatches) {
            if (!u.includes('thumbnail') && !u.includes('.jpg') && !u.includes('.webp')) {
              pushUrl(u);
            }
          }
          const mediaUrls = jsonStr.match(/"(?:mediaUrl|contentUrl|videoUrl|snapUrls?)"\s*:\s*"(https?:[^"]+)"/gi) || [];
          for (const m of mediaUrls) {
            const val = m.match(/"(https?:[^"]+)"/i)?.[1];
            if (val) pushUrl(val);
          }
        } catch {}
      }

      // B. JSON-LD contentUrl
      const ldMatches = collectRegexMatches(/"contentUrl"\s*:\s*"(https?:[^"]+)"/gi, html);
      for (const m of ldMatches) pushUrl(m[1]);

      // C. og:video meta tags & <video src>
      const ogMatches = [
        ...collectRegexMatches(/<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/gi, html),
        ...collectRegexMatches(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/gi, html),
        ...collectRegexMatches(/<video[^>]+src=["']([^"']+)["']/gi, html),
      ];
      for (const m of ogMatches) pushUrl(m[1]);

      // D. Direct sc-cdn.net MP4 regex
      const rawScCdn = html.match(/https?:\\?\/\\?\/[^"'\s<>\\]*sc-cdn\.net[^"'\s<>\\]*\.mp4[^"'\s<>\\]*/gi) || [];
      for (const u of rawScCdn) pushUrl(u);

      if (candidates.length === 0) return null;
      const best = candidates.find((u) => /\.mp4/i.test(u)) || candidates[0];
      const titleMatch =
        html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
        html.match(/<title>([^<]+)<\/title>/i)?.[1];
      const thumbMatch = html.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i)?.[1];
      return {
        streamUrl: best,
        title: titleMatch ? unescapeMediaUrl(titleMatch).replace(/\s*\|\s*Snapchat.*$/i, '').trim() : 'Snapchat Spotlight Video',
        thumbnailUrl: thumbMatch ? unescapeMediaUrl(thumbMatch) : '',
      };
    };

    const fetchWithUa = async (ua: string) => {
      const res = await fetchWithTimeout(
        rawUrl,
        {
          headers: {
            'User-Agent': ua,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          redirect: 'follow',
        },
        timeoutMs,
        options?.signal
      );
      if (!res.ok) throw new Error(`Snapchat HTTP ${res.status}`);
      const html = await readBoundedText(res);
      const parsed = parseHtml(html);
      if (!parsed) throw new Error('Snapchat stream not found in HTML');
      return parsed;
    };

    let winner: { streamUrl: string; title: string; thumbnailUrl: string; author?: string } | null = null;
    try {
      winner = await Promise.any([fetchWithUa(MOBILE_SAFARI_UA), fetchWithUa(DEFAULT_USER_AGENT)]);
    } catch {
      winner = null;
    }

    if (!winner) return null;
    const probe = options?.skipHeadProbe ? { contentLength: 0, mimeType: 'video/mp4' } : await probeStreamDetails(winner.streamUrl, 1600);

    return {
      platform: 'other',
      title: winner.title || 'Snapchat Spotlight Video',
      streamUrl: winner.streamUrl,
      mediaUrl: winner.streamUrl,
      url: winner.streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl: winner.thumbnailUrl,
      width: 1080,
      height: 1920,
      contentLength: probe.contentLength || 15000000,
      mimeType: probe.mimeType || 'video/mp4',
      author: 'Snapchat',
      container: 'mp4',
    };
  } catch (err) {
    console.warn('[PlatformExtractors] Snapchat extraction error:', err);
    return null;
  }
}

/**
 * 8. DAILYMOTION / STREAMABLE / BLUESKY / GENERIC HTML5 EXTRACTOR
 */
export async function extractDailymotion(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const idMatch = rawUrl.match(/(?:dailymotion\.com\/(?:video|embed\/video)\/|dai\.ly\/)([a-zA-Z0-9]+)/i);
    const id = idMatch?.[1];
    if (!id) return null;
    const res = await fetchWithTimeout(
      `https://www.dailymotion.com/player/metadata/video/${id}`,
      { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'application/json' } },
      Math.min(options?.timeoutMs ?? 4200, 5000),
      options?.signal
    );
    if (!res.ok) return null;
    const data = await res.json();
    const qualities = data?.qualities || {};
    const autoList = Array.isArray(qualities?.auto) ? qualities.auto : [];
    const flatQualities = Object.values(qualities).flat() as Array<{ url?: string }>;
    const streamUrl = autoList[0]?.url || flatQualities.find((q) => q?.url)?.url;
    if (!streamUrl) return null;
    return {
      platform: 'other',
      title: data.title || 'Dailymotion Video',
      streamUrl,
      mediaUrl: streamUrl,
      url: streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl: data.posters?.['720'] || data.posters?.['480'] || '',
      durationSeconds: Number(data.duration || 0),
      width: 1920,
      height: 1080,
      mimeType: streamUrl.includes('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp4',
      author: data.owner?.screenname || 'Dailymotion',
      container: 'mp4',
    };
  } catch {
    return null;
  }
}

export async function extractGenericWebVideo(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const timeoutMs = Math.min(options?.timeoutMs ?? 4000, 5000);
    const res = await fetchWithTimeout(
      rawUrl,
      {
        headers: {
          'User-Agent': BOT_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,*/*',
        },
        redirect: 'follow',
      },
      timeoutMs,
      options?.signal
    );
    if (!res.ok) return null;
    const html = await readBoundedText(res);
    const candidates = [
      html.match(/<meta[^>]+property=["']og:video(?::secure_url|:url)?["'][^>]+content=["']([^"']+)["']/i)?.[1],
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url|:url)?["']/i)?.[1],
      html.match(/"contentUrl"\s*:\s*"(https?:[^"]+)"/i)?.[1],
      html.match(/<video[^>]+src=["']([^"']+)["']/i)?.[1],
      html.match(/(https?:\/\/[^"'\s<>\\]+\.(?:mp4|m3u8|webm)[^"'\s<>\\]*)/i)?.[1],
    ]
      .filter((u): u is string => Boolean(u))
      .map(unescapeMediaUrl)
      .filter((u) => /^https?:\/\//i.test(u) && !isHtmlPageUrl(u));

    if (candidates.length === 0) return null;
    const streamUrl = candidates[0];
    const title =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<title>([^<]+)<\/title>/i)?.[1] ||
      'Web Video';
    const thumb = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';

    return {
      platform: 'other',
      title: unescapeMediaUrl(title),
      streamUrl,
      mediaUrl: streamUrl,
      url: streamUrl,
      deliveryMode: 'zero-hop',
      thumbnailUrl: thumb ? unescapeMediaUrl(thumb) : '',
      width: 1280,
      height: 720,
      mimeType: streamUrl.includes('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp4',
      container: 'mp4',
    };
  } catch {
    return null;
  }
}

/**
 * Free zero-cost Piped public stream fallback (returns direct muxed MP4 & audio streams when InnerTube fails on datacenter IPs)
 */
async function extractYouTubeViaPiped(
  videoId: string,
  timeoutMs = 3500,
  signal?: AbortSignal
): Promise<ExtractedPlatformMedia | null> {
  const pipedHosts = ['https://api.piped.private.coffee'];
  for (const base of pipedHosts) {
    try {
      const res = await fetchWithTimeout(
        `${base}/streams/${encodeURIComponent(videoId)}`,
        { headers: { Accept: 'application/json', 'User-Agent': DEFAULT_USER_AGENT } },
        timeoutMs,
        signal
      );
      if (!res.ok) continue;
      const data: any = await res.json();
      const rawVideos = Array.isArray(data?.videoStreams) ? data.videoStreams : [];
      const rawAudios = Array.isArray(data?.audioStreams) ? data.audioStreams : [];
      const videoStreams: MediaStream[] = [];
      const videoFormats: VideoFormatOption[] = [];
      const audioStreams: MediaStream[] = [];
      const audioFormats: AudioFormatOption[] = [];

      for (const a of rawAudios) {
        if (!a?.url || !/^https?:\/\//i.test(String(a.url))) continue;
        const mime = String(a.mimeType || '').toLowerCase();
        const codec = mime.includes('opus') ? 'opus' : 'aac';
        const ext = codec === 'opus' ? 'webm' : 'm4a';
        const format: AudioFormatOption['format'] = codec === 'opus' ? 'opus' : 'm4a';
        const abr = Math.max(64, Math.round(Number(a.bitrate || 128000) / 1000));
        const est = Number(a.contentLength || 0) > 0 ? Number(a.contentLength) : 0;
        audioStreams.push({
          streamIndex: audioStreams.length,
          streamType: 'audio',
          codec,
          bitrateKbps: abr,
          formatId: String(a.itag || 140),
          sampleRateHz: 48000,
          channels: 2,
          channelLayout: 'stereo',
          estimatedSizeBytes: est,
          sizeIsEstimate: est <= 0,
          recommended: codec === 'aac',
          isNativeLossless: false,
          isStreamCopyCandidate: true,
          transcodeRequired: false,
          notes: ext,
          url: String(a.url),
        });
        audioFormats.push({
          id: `yt_pa_${a.itag || audioFormats.length}`,
          sourceAudioFormatId: String(a.itag || 140),
          label: `${format.toUpperCase()} ${abr} kbps`,
          format,
          bitrateLabel: `${abr} kbps`,
          estimatedBytes: est,
        });
      }

      for (const v of rawVideos) {
        if (!v?.url || !/^https?:\/\//i.test(String(v.url))) continue;
        const mime = String(v.mimeType || 'video/mp4').toLowerCase();
        const height = Number(v.height || 0) || parseInt(String(v.quality || ''), 10) || 360;
        const width = Number(v.width || 0) || Math.round((height * 16) / 9);
        const fps = Number(v.fps || 30) || 30;
        const kbps = Math.round(Number(v.bitrate || 900000) / 1000) || 900;
        const est = Number(v.contentLength || 0) > 0 ? Number(v.contentLength) : 0;
        const container = mime.includes('webm') ? 'webm' : 'mp4';
        const vcodec = String(v.codec || (container === 'webm' ? 'vp9' : 'h264')).toLowerCase();
        const isAdaptive = Boolean(v.videoOnly);
        if (isAdaptive && audioStreams.length === 0) continue;

        const idx = videoStreams.length;
        const resLabel = height >= 2160 ? '4K Ultra HD' : `${height}p`;
        videoStreams.push({
          streamIndex: idx,
          streamType: 'video',
          codec: vcodec,
          bitrateKbps: kbps,
          formatId: String(v.itag && Number(v.itag) > 0 ? v.itag : 18),
          width,
          height,
          resolutionLabel: resLabel,
          fps,
          frameRate: fps,
          hdr: false,
          estimatedSizeBytes: est,
          sizeIsEstimate: est <= 0,
          recommended: idx === 0,
          isStreamCopyCandidate: true,
          transcodeRequired: false,
          notes: isAdaptive ? 'adaptive' : 'muxed',
          url: String(v.url),
        });
        videoFormats.push({
          id: `yt_pv_${idx}_${height}`,
          videoFormatId: String(v.itag && Number(v.itag) > 0 ? v.itag : 18),
          label: resLabel,
          resolutionHeight: height,
          width,
          fps,
          vcodec,
          acodec: container === 'webm' ? 'opus' : 'aac',
          container,
          targetContainer: container === 'webm' ? 'webm' : 'mp4',
          isHdr: false,
          requiresMerge: isAdaptive,
          estimatedBytes: est,
          bitrateKbps: kbps,
          badge: height >= 1080 ? 'Full HD' : 'HD',
        });
      }

      if (videoStreams.length === 0 && audioStreams.length === 0) continue;
      videoStreams.sort((a, b) => (b.height || 0) - (a.height || 0));
      videoFormats.sort((a, b) => (b.resolutionHeight || 0) - (a.resolutionHeight || 0));
      const top = videoStreams[0];
      return {
        platform: 'youtube',
        title: String(data?.title || 'YouTube Video'),
        streamUrl: top?.url || audioStreams[0]?.url || '',
        mediaUrl: top?.url || audioStreams[0]?.url || '',
        url: top?.url || audioStreams[0]?.url || '',
        deliveryMode: 'zero-hop',
        thumbnailUrl: String(data?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
        durationSeconds: Number(data?.duration || 0),
        width: top?.width || 640,
        height: top?.height || 360,
        contentLength: top?.estimatedSizeBytes || 0,
        mimeType: 'video/mp4',
        author: String(data?.uploader || 'YouTube Creator'),
        container: 'mp4',
        videoFormats,
        audioFormats,
        videoStreams,
        audioStreams,
      };
    } catch {
      // Try next fallback
    }
  }
  return null;
}

/**
 * 9. YOUTUBE PARALLEL INNERTUBE EXTRACTOR (Edge/Serverless, up to 8K 4320p, <3.6s + free Piped fallback)
 */
export async function extractYouTubeEdge(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  const m = rawUrl.match(/(?:v=|\/shorts\/|\/live\/|\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  const videoId = m?.[1];
  if (!videoId) return null;

  const timeoutMs = Math.min(options?.timeoutMs ?? 3200, 3800);
  const hdClients = [
    {
      name: 'ANDROID_VR',
      version: '1.60.19',
      ua: 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      clientHeaderId: '28',
      extra: { deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12L', androidSdkVersion: 32 },
    },
    {
      name: 'IOS',
      version: '20.10.4',
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X;)',
      clientHeaderId: '5',
      extra: { deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.22D63' },
    },
    {
      name: 'ANDROID',
      version: '20.10.38',
      ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
      clientHeaderId: '3',
      extra: { osName: 'Android', osVersion: '14', androidSdkVersion: 34 },
    },
  ];
  const fallbackClient = {
    name: 'TVHTML5_SIMPLY_EMBEDDED',
    version: '2.0',
    ua: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 5.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/5.0 TV Safari/538.1',
    clientHeaderId: '85',
    extra: { clientScreen: 'EMBED', platform: 'TV' },
    thirdParty: { embedUrl: 'https://www.youtube.com' },
  };

  const queryClient = async (c: typeof fallbackClient | (typeof hdClients)[number], requireHd: boolean): Promise<any> => {
    const contextObj: any = {
      client: {
        clientName: c.name,
        clientVersion: c.version,
        hl: 'en',
        gl: 'US',
        ...c.extra,
      },
    };
    if ((c as any).thirdParty) {
      contextObj.thirdParty = (c as any).thirdParty;
    }
    const res = await fetchWithTimeout(
      'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': c.ua,
          'X-YouTube-Client-Name': c.clientHeaderId,
          'X-YouTube-Client-Version': c.version,
          Origin: 'https://www.youtube.com',
        },
        body: JSON.stringify({
          videoId,
          context: contextObj,
          contentCheckOk: true,
          racyCheckOk: true,
        }),
      },
      timeoutMs,
      options?.signal
    );
    if (!res.ok) throw new Error(`InnerTube ${c.name} HTTP ${res.status}`);
    const data = await res.json();
    const sd = data?.streamingData;
    const formats = [...(sd?.formats || []), ...(sd?.adaptiveFormats || [])];
    const directCount = formats.filter((f: any) => f?.url).length;
    if (directCount === 0) throw new Error(`InnerTube ${c.name} no direct URLs`);
    // Prevent a 360p-only or video-only client response from hijacking HD 1080p/4K adaptive streams
    const hasHd = formats.some((f: any) => f?.url && Number(f?.height || 0) >= 720);
    const hasAudio = formats.some(
      (f: any) =>
        f?.url &&
        (/audio\//i.test(String(f?.mimeType || '')) || Number(f?.audioChannels || 0) > 0)
    );
    if (requireHd && (!hasHd || !hasAudio)) {
      throw new Error(`InnerTube ${c.name} incomplete (${hasHd ? 'hd' : 'sd'}, ${hasAudio ? 'audio' : 'no-audio'})`);
    }
    return data;
  };

  let player: any = null;
  try {
    player = await Promise.any(hdClients.map((c) => queryClient(c, true)));
  } catch {
    const pipedPromise = extractYouTubeViaPiped(videoId, Math.max(timeoutMs, 3500), options?.signal).then((res) => {
      if (!res) throw new Error('Piped returned empty');
      return { __pipedMedia: res };
    });
    try {
      const winner: any = await Promise.any([
        ...hdClients.map((c) => queryClient(c, false)),
        queryClient(fallbackClient, false),
        pipedPromise,
      ]);
      if (winner?.__pipedMedia) {
        return winner.__pipedMedia as ExtractedPlatformMedia;
      }
      player = winner;
    } catch {
      return null;
    }
  }

  const details = player?.videoDetails || {};
  const sd = player?.streamingData || {};
  const title = details.title || 'YouTube Video';
  const author = details.author || 'YouTube Creator';
  const durationSeconds = Number(details.lengthSeconds || 0);
  const thumbs = details?.thumbnail?.thumbnails || [];
  const thumbnailUrl = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const videoStreams: MediaStream[] = [];
  const videoFormats: VideoFormatOption[] = [];
  const audioStreams: MediaStream[] = [];
  const audioFormats: AudioFormatOption[] = [];

  for (const f of sd.formats || []) {
    if (!f?.url) continue;
    const height = Number(f.height || 360);
    const width = Number(f.width || Math.round((height * 16) / 9));
    const fps = Number(f.fps || 30);
    const kbps = Math.round(Number(f.bitrate || 1500000) / 1000);
    const est = Number(f.contentLength || 0);
    const idx = videoStreams.length;
    videoStreams.push({
      streamIndex: idx,
      streamType: 'video',
      codec: 'h264',
      bitrateKbps: kbps,
      formatId: String(f.itag || 18),
      width,
      height,
      resolutionLabel: `${height}p`,
      fps,
      frameRate: fps,
      hdr: false,
      estimatedSizeBytes: est,
      sizeIsEstimate: est <= 0,
      isStreamCopyCandidate: true,
      transcodeRequired: false,
      notes: 'muxed',
      url: f.url,
    });
    videoFormats.push({
      id: `yt_m_${f.itag || idx}`,
      videoFormatId: String(f.itag || 18),
      label: `${height}p`,
      resolutionHeight: height,
      width,
      fps,
      vcodec: 'h264',
      acodec: 'aac',
      container: 'mp4',
      targetContainer: 'mp4',
      isHdr: false,
      requiresMerge: false,
      estimatedBytes: est,
      bitrateKbps: kbps,
      badge: height >= 1080 ? 'Full HD' : 'HD',
    });
  }

  for (const f of sd.adaptiveFormats || []) {
    if (!f?.url) continue;
    const mime = String(f.mimeType || '').toLowerCase();
    const est = Number(f.contentLength || 0);
    if (mime.startsWith('audio/')) {
      const codec = mime.includes('opus') ? 'opus' : 'aac';
      const ext = codec === 'opus' ? 'webm' : 'm4a';
      const audioFormat: AudioFormatOption['format'] = codec === 'opus' ? 'opus' : 'm4a';
      const abr = Math.max(64, Math.round(Number(f.bitrate || 128000) / 1000));
      audioStreams.push({
        streamIndex: audioStreams.length,
        streamType: 'audio',
        codec,
        bitrateKbps: abr,
        formatId: String(f.itag || 140),
        sampleRateHz: Number(f.audioSampleRate || 48000),
        channels: Number(f.audioChannels || 2),
        channelLayout: 'stereo',
        estimatedSizeBytes: est,
        sizeIsEstimate: est <= 0,
        recommended: codec === 'aac',
        isNativeLossless: false,
        isStreamCopyCandidate: true,
        transcodeRequired: false,
        notes: ext,
        url: f.url,
      });
      audioFormats.push({
        id: `yt_a_${f.itag || audioFormats.length}`,
        sourceAudioFormatId: String(f.itag || 140),
        label: `${audioFormat.toUpperCase()} ${abr} kbps`,
        format: audioFormat,
        bitrateLabel: `${abr} kbps`,
        estimatedBytes: est,
      });
    } else if (mime.startsWith('video/')) {
      const height = Number(f.height || 0);
      if (height <= 0) continue;
      const width = Number(f.width || Math.round((height * 16) / 9));
      const fps = Number(f.fps || 30);
      const codec = mime.includes('av01') ? 'av1' : mime.includes('vp9') || mime.includes('vp09') ? 'vp9' : mime.includes('hev') || mime.includes('hvc') ? 'hevc' : 'h264';
      const container = mime.includes('webm') ? 'webm' : 'mp4';
      const hdr = Boolean(f.colorInfo) && (mime.includes('10') || String(f.colorInfo?.transferCharacteristics || '').includes('SMPTEST2084'));
      const kbps = Math.round(Number(f.bitrate || 2500000) / 1000);
      const resLabel = height >= 4320 ? '8K Ultra HD' : height >= 2160 ? '4K Ultra HD' : `${height}p`;
      const idx = videoStreams.length;
      videoStreams.push({
        streamIndex: idx,
        streamType: 'video',
        codec,
        bitrateKbps: kbps,
        formatId: String(f.itag || 137),
        width,
        height,
        resolutionLabel: resLabel,
        fps,
        frameRate: fps,
        hdr,
        estimatedSizeBytes: est,
        sizeIsEstimate: est <= 0,
        recommended: idx === 0,
        isStreamCopyCandidate: true,
        transcodeRequired: false,
        notes: 'adaptive',
        url: f.url,
      });
      videoFormats.push({
        id: `yt_v_${f.itag || idx}`,
        videoFormatId: String(f.itag || 137),
        label: resLabel,
        resolutionHeight: height,
        width,
        fps,
        vcodec: codec,
        acodec: container === 'webm' ? 'opus' : 'aac',
        container,
        targetContainer: container === 'webm' ? 'webm' : 'mp4',
        isHdr: hdr,
        requiresMerge: true,
        estimatedBytes: est,
        bitrateKbps: kbps,
        badge: height >= 4320 ? '8K' : height >= 2160 ? '4K' : height >= 1080 ? 'Full HD' : 'HD',
      });
    }
  }

  videoStreams.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.fps || 0) - (a.fps || 0) || (b.bitrateKbps || 0) - (a.bitrateKbps || 0));
  videoFormats.sort((a, b) => (b.resolutionHeight || 0) - (a.resolutionHeight || 0) || (b.fps || 0) - (a.fps || 0) || (b.bitrateKbps || 0) - (a.bitrateKbps || 0));

  const top = videoStreams[0];
  if (!top && audioStreams.length === 0) return null;

  return {
    platform: 'youtube',
    title,
    streamUrl: top?.url || audioStreams[0]?.url || rawUrl,
    mediaUrl: top?.url || audioStreams[0]?.url || rawUrl,
    url: top?.url || audioStreams[0]?.url || rawUrl,
    deliveryMode: 'zero-hop',
    thumbnailUrl,
    durationSeconds,
    width: top?.width || 1920,
    height: top?.height || 1080,
    contentLength: top?.estimatedSizeBytes || 0,
    mimeType: 'video/mp4',
    author,
    container: 'mp4',
    videoFormats,
    audioFormats,
    videoStreams,
    audioStreams,
  };
}

/**
 * 10. DIRECT MEDIA EXTRACTOR
 * For direct video/audio URLs (MP4, MKV, WebM, MP3, etc.).
 */
export async function extractDirectMedia(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  try {
    const isDirectExt = /\.(mp4|m4v|webm|mkv|mov|avi|flv|mp3|wav|flac|m4a|opus)($|\?)/i.test(rawUrl);
    const probe = await probeStreamDetails(rawUrl, 1800);

    if (isDirectExt || probe.isPlayable) {
      const parsed = new URL(rawUrl);
      const filename = parsed.pathname.split('/').pop() || 'media_video.mp4';
      const cleanName = filename.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ');

      return {
        platform: 'other',
        title: cleanName || 'Direct Media Stream',
        streamUrl: rawUrl,
        mediaUrl: rawUrl,
        url: rawUrl,
        deliveryMode: 'zero-hop',
        contentLength: probe.contentLength || 25000000,
        mimeType: probe.mimeType || 'video/mp4',
        width: 1920,
        height: 1080,
        container: 'mp4',
      };
    }
  } catch {}
  return null;
}

/**
 * MASTER ROUTER: Dispatches URL to the optimal platform extractor.
 */
export async function extractPlatformMedia(
  rawUrl: string,
  options?: PlatformExtractOptions
): Promise<ExtractedPlatformMedia | null> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  const check = validateMediaUrl(trimmed);
  if (!check.valid) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    if (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be')) {
      return await extractYouTubeEdge(trimmed, options);
    }
    if (hostMatches(host, 'pinterest.com') || hostMatches(host, 'pin.it')) {
      return await extractPinterest(trimmed, options);
    }
    if (hostMatches(host, 'twitter.com') || hostMatches(host, 'x.com')) {
      return await extractTwitter(trimmed, options);
    }
    if (hostMatches(host, 'reddit.com') || hostMatches(host, 'redd.it')) {
      return await extractReddit(trimmed, options);
    }
    if (hostMatches(host, 'tiktok.com')) {
      return await extractTikTok(trimmed, options);
    }
    if (hostMatches(host, 'snapchat.com')) {
      return await extractSnapchat(trimmed, options);
    }
    if (hostMatches(host, 'vimeo.com')) {
      return await extractVimeo(trimmed, options);
    }
    if (hostMatches(host, 'instagram.com')) {
      return await extractFacebookAndInstagram(trimmed, 'instagram', options);
    }
    if (hostMatches(host, 'facebook.com') || hostMatches(host, 'fb.watch')) {
      return await extractFacebookAndInstagram(trimmed, 'facebook', options);
    }
    if (hostMatches(host, 'dailymotion.com') || hostMatches(host, 'dai.ly')) {
      return await extractDailymotion(trimmed, options);
    }

    const direct = await extractDirectMedia(trimmed, options);
    if (direct) return direct;
    return await extractGenericWebVideo(trimmed, options);
  } catch (err) {
    console.warn('[PlatformExtractors] Routing error:', err);
    return null;
  }
}

/**
 * Builds a canonical ExtractorResult from extracted platform media.
 * Guarantees directStreamUrl is populated on videoStreams so the UI and downloader
 * receive genuine media links across single and multi-quality variants up to 8K.
 */
export function buildExtractorResultFromPlatformMedia(
  extracted: ExtractedPlatformMedia,
  sourceUrl: string
): ExtractorResult {
  const id = `${extracted.platform}_${Date.now()}`;
  const displayPlatform = extracted.platform.charAt(0).toUpperCase() + extracted.platform.slice(1);
  const title = extracted.title || `${displayPlatform} Media Video`;
  const streamUrl = extracted.streamUrl;
  const height = extracted.height || 1080;
  const width = extracted.width || 1920;
  const durationSeconds = extracted.durationSeconds || 60;
  const sizeBytes = extracted.contentLength || 25000000;

  const videoFormats: VideoFormatOption[] =
    Array.isArray(extracted.videoFormats) && extracted.videoFormats.length > 0
      ? extracted.videoFormats
      : [
          {
            id: `v_${height}p`,
            videoFormatId: `${height}p`,
            label: `${height}p High Quality`,
            resolutionHeight: height,
            width,
            fps: 30,
            vcodec: 'h264',
            acodec: 'aac',
            container: extracted.container || 'mp4',
            targetContainer: 'mp4',
            isHdr: false,
            requiresMerge: false,
            estimatedBytes: sizeBytes,
            bitrateKbps: 3500,
            badge: height >= 4320 ? '8K' : height >= 2160 ? '4K' : height >= 1080 ? 'Full HD' : 'HD',
          },
        ];

  const audioFormats: AudioFormatOption[] =
    Array.isArray(extracted.audioFormats) && extracted.audioFormats.length > 0
      ? extracted.audioFormats
      : [
          {
            id: 'a_mp3',
            sourceAudioFormatId: 'orig',
            label: 'MP3 High Quality',
            format: 'mp3',
            bitrateLabel: '320 kbps',
            estimatedBytes: durationSeconds > 0 ? Math.round((320 * 1000 * durationSeconds) / 8) : 5000000,
          },
        ];

  const videoStreams: MediaStream[] =
    Array.isArray(extracted.videoStreams) && extracted.videoStreams.length > 0
      ? extracted.videoStreams
      : [
          {
            streamIndex: 0,
            streamType: 'video',
            codec: 'h264',
            bitrateKbps: 3500,
            formatId: `${height}p`,
            width,
            height,
            resolutionLabel: `${height}p High Quality`,
            frameRate: 30,
            fps: 30,
            hdr: false,
            estimatedSizeBytes: sizeBytes,
            sizeIsEstimate: !extracted.contentLength,
            recommended: true,
            isNativeLossless: true,
            isStreamCopyCandidate: true,
            transcodeRequired: false,
            notes: 'Direct platform CDN media stream',
            url: streamUrl,
          },
        ];

  const audioStreams: MediaStream[] =
    Array.isArray(extracted.audioStreams) && extracted.audioStreams.length > 0
      ? extracted.audioStreams
      : [
          {
            streamIndex: 1,
            streamType: 'audio',
            codec: 'aac',
            bitrateKbps: 192,
            formatId: 'audio_orig',
            sampleRateHz: 44100,
            channels: 2,
            channelLayout: 'stereo',
            estimatedSizeBytes: 5000000,
            sizeIsEstimate: true,
            recommended: true,
            isNativeLossless: true,
            isStreamCopyCandidate: true,
            transcodeRequired: false,
            notes: 'Original audio track',
            url: streamUrl,
          },
        ];

  const maxH = videoStreams[0]?.height || height;
  const maxLabel =
    maxH >= 4320 ? '8K Ultra HD' : maxH >= 2160 ? '4K Ultra HD' : `${maxH}p High Quality`;

  return {
    id,
    assetId: id,
    platform: extracted.platform,
    mediaType: 'video',
    title,
    uploader: extracted.author || `${displayPlatform} Creator`,
    author: extracted.author || `${displayPlatform} Creator`,
    durationSeconds,
    thumbnailUrl: extracted.thumbnailUrl || '',
    sourceUrl,
    originalUrl: sourceUrl,
    container: extracted.container || 'mp4',
    fileSizeBytes: sizeBytes,
    maxResolutionLabel: maxLabel,
    videoFormats,
    audioFormats,
    videoStreams,
    audioStreams,
    streams: [...videoStreams, ...audioStreams],
    availableFormats: {
      videoResolutions: videoFormats.map((v) => v.label),
      audioCodecs: audioFormats.map((a) => a.format),
    },
    rightsCheck: {
      isPermitted: true,
      rightsBasis: 'user_attested',
    },
    permitted: true,
    rightsNote: 'Public media stream inspection',
    isCarousel: false,
    items: [],
    entries: [],
    analyzedAt: new Date().toISOString(),
    directStreamUrl: streamUrl || extracted.mediaUrl || extracted.url,
    directMimeType: extracted.mimeType || 'video/mp4',
    deliveryMode: extracted.deliveryMode || 'zero-hop',
  };
}
