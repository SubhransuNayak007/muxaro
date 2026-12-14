import { NextRequest, NextResponse } from 'next/server';
import { extractCleanMediaUrl, validateMediaUrl } from '@/lib/security-validator';
import { assertSafePublicUrl, ssrfSafeNodeFetch } from '@/lib/ai/server/ssrf-guard';
import { checkTrialRateLimit } from '@/lib/ai/server/provider-adapters';
import { getSiteUrl } from '@/lib/seo';
import {
  extractPlatformMedia,
  buildExtractorResultFromPlatformMedia,
  registerPlatformServerFetcher,
} from '@/lib/platform-extractors';
import { extractMediaMetadata, detectMediaPlatform } from '@/lib/extractor-ytdlp';
import { hasNativeFfmpegBinary } from '@/lib/media/upstream-headers';

registerPlatformServerFetcher((url, init) =>
  ssrfSafeNodeFetch(url, {
    method: init?.method,
    headers: init?.headers as Record<string, string> | undefined,
    body: typeof init?.body === 'string' ? init.body : undefined,
    signal: init?.signal ?? undefined,
  })
);

export const runtime = 'nodejs';
export const maxDuration = 25;

function hasDirectStreamUrls(data: any): boolean {
  if (!data || typeof data !== 'object') return false;
  if (typeof data.directStreamUrl === 'string' && /^https?:\/\//i.test(data.directStreamUrl)) {
    return true;
  }
  const checkArr = (arr: unknown) =>
    Array.isArray(arr) && arr.some((s: any) => typeof s?.url === 'string' && /^https?:\/\//i.test(s.url));
  return checkArr(data.videoStreams) || checkArr(data.audioStreams) || checkArr(data.streams);
}

function withCorsHeaders(extra?: Record<string, string>, req?: NextRequest) {
  const origin = req?.headers.get('origin');
  const siteOrigin = new URL(getSiteUrl()).origin;
  const allowedOrigin =
    origin && (origin === siteOrigin || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
      ? origin
      : siteOrigin;
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-guest-id, x-muxaro-csrf, x-turnstile-token',
    'Cache-Control': 'no-store',
    ...(extra || {}),
  };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: withCorsHeaders(undefined, req) });
}

async function handleProbe(rawInput: string, req?: NextRequest) {
  const clientIp = req?.headers.get('cf-connecting-ip') || req?.headers.get('x-real-ip') || 'anonymous';
  const rl = checkTrialRateLimit(`probe:${clientIp}`, 45);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, success: false, code: 'RATE_LIMIT_EXCEEDED', error: { code: 'RATE_LIMIT_EXCEEDED', message: `Too many requests. Retry in ${rl.resetAfterSec}s.` } },
      { status: 429, headers: withCorsHeaders({ 'Retry-After': String(rl.resetAfterSec) }, req) }
    );
  }
  const reqSignal = req?.signal;
  const cleaned = extractCleanMediaUrl(rawInput);
  const check = validateMediaUrl(cleaned);
  if (!check.valid) {
    return NextResponse.json(
      {
        ok: false,
        success: false,
        code: 'INVALID_URL',
        error: { code: 'INVALID_URL', message: check.error || 'Please provide a valid public media link.' },
      },
      { status: 400, headers: withCorsHeaders() }
    );
  }

  let targetUrl: string;
  try {
    targetUrl = (await assertSafePublicUrl(check.normalizedUrl)).toString();
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        success: false,
        code: 'INVALID_URL',
        error: { code: 'INVALID_URL', message: err instanceof Error ? err.message : 'Target URL blocked by SSRF guard.' },
      },
      { status: 400, headers: withCorsHeaders() }
    );
  }

  const nativeMux = hasNativeFfmpegBinary();
  const isServerless = Boolean(process.env.VERCEL && !process.env.FFMPEG_PATH);
  const cobalt = Boolean((process.env.COBALT_API_URL || '').trim());
  const withCapabilities = (data: any) =>
    data && typeof data === 'object'
      ? { ...data, capabilities: { nativeMux, isServerless, cobalt, ...(data.capabilities || {}) } }
      : data;

  // Optional Fastify upstream proxy (only accept on serverless if it responds quickly WITH playable direct stream URLs;
  // never stall 10s or accept URL-less stubs from a degraded worker when nativeMux is unavailable)
  const upstream = (process.env.API_INTERNAL_URL || process.env.UPSTREAM_API_URL || '').trim().replace(/\/+$/, '');
  const fetchUpstreamIfHealthy = async () => {
    if (!upstream || upstream.includes('api.muxaro.app')) {
      throw new Error('No upstream worker configured');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isServerless ? 4000 : 10000);
    const upstreamRes = await fetch(`${upstream}/api/v1/probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ url: targetUrl }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!upstreamRes.ok) {
      throw new Error(`Upstream probe HTTP ${upstreamRes.status}`);
    }
    const json = await upstreamRes.json();
    const payload = json?.data ?? json;
    if (isServerless && !hasDirectStreamUrls(payload)) {
      throw new Error('Upstream returned URL-less streams in serverless mode');
    }
    return payload;
  };

  const fastEdgeExtract = async () => {
    const media = await extractPlatformMedia(targetUrl, { signal: reqSignal, timeoutMs: 3600, skipHeadProbe: true });
    if (!media) throw new Error('No direct stream found by fast extractor');
    return buildExtractorResultFromPlatformMedia(media, targetUrl);
  };

  try {
    const platform = detectMediaPlatform(targetUrl);
    let result: any;

    if (platform === 'youtube' && !isServerless) {
      // On real Node servers with yt-dlp available, prefer deciphered yt-dlp output over
      // un-deciphered InnerTube edge extraction so 4K/8K signatures & poToken stay intact.
      try {
        result = await extractMediaMetadata(targetUrl);
      } catch (ytDlpErr) {
        try {
          result = await fastEdgeExtract();
        } catch {
          throw ytDlpErr;
        }
      }
    } else if (!isServerless && upstream && !upstream.includes('api.muxaro.app')) {
      try {
        result = await fetchUpstreamIfHealthy();
      } catch {
        result = await Promise.any([fastEdgeExtract(), extractMediaMetadata(targetUrl)]);
      }
    } else {
      // Serverless / edge: race zero-cost direct YouTube/social extractors + ytdl fallback in parallel
      // (and only accept upstream if it beats local race AND includes real direct stream URLs)
      const candidates = [fastEdgeExtract(), extractMediaMetadata(targetUrl)];
      if (upstream && !upstream.includes('api.muxaro.app')) {
        candidates.push(fetchUpstreamIfHealthy());
      }
      result = await Promise.any(candidates);
    }

    return NextResponse.json(
      {
        ok: true,
        success: true,
        data: withCapabilities(result),
      },
      { status: 200, headers: withCorsHeaders() }
    );
  } catch (err: any) {
    const innerErr = Array.isArray(err?.errors)
      ? err.errors.find((e: any) => e?.code === 'HOST_BLOCKED') || err.errors[err.errors.length - 1]
      : err;
    const code = String(innerErr?.code || 'ERR_EXTRACTION_FAILED');
    const status = code === 'HOST_BLOCKED' ? 403 : 422;
    const msg =
      code === 'HOST_BLOCKED'
        ? 'Host denied automated access for this link.'
        : 'Could not extract a playable video stream from this link.';
    return NextResponse.json(
      {
        ok: false,
        success: false,
        code,
        error: { code, message: msg },
      },
      { status, headers: withCorsHeaders(undefined, req) }
    );
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const rawUrl = String(body?.url || '').trim();
  return handleProbe(rawUrl, req);
}

export async function GET(req: NextRequest) {
  const rawUrl = String(req.nextUrl.searchParams.get('url') || '').trim();
  if (!rawUrl) {
    return NextResponse.json(
      { ok: true, success: true, endpoint: '/api/v1/probe', methods: ['GET', 'POST', 'OPTIONS'] },
      { status: 200, headers: withCorsHeaders(undefined, req) }
    );
  }
  return handleProbe(rawUrl, req);
}
