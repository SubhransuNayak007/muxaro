import { NextRequest, NextResponse } from 'next/server';
import { extractCleanMediaUrl, validateMediaUrl } from '@/lib/security-validator';
import {
  extractPlatformMedia,
  buildExtractorResultFromPlatformMedia,
} from '@/lib/platform-extractors';
import { extractMediaMetadata } from '@/lib/extractor-ytdlp';

export const runtime = 'nodejs';
export const maxDuration = 15;

function withCorsHeaders(extra?: Record<string, string>) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-guest-id, x-muxaro-csrf, x-turnstile-token',
    'Cache-Control': 'no-store',
    ...(extra || {}),
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: withCorsHeaders() });
}

async function handleProbe(rawInput: string, reqSignal?: AbortSignal) {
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

  const targetUrl = check.normalizedUrl;

  // Optional Fastify upstream proxy (if running multi-container stack)
  const upstream = (process.env.API_INTERNAL_URL || process.env.UPSTREAM_API_URL || '').trim().replace(/\/+$/, '');
  if (upstream && !upstream.includes('api.muxaro.app')) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const upstreamRes = await fetch(`${upstream}/api/v1/probe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (upstreamRes.ok) {
        const json = await upstreamRes.json();
        return NextResponse.json(json, { status: 200, headers: withCorsHeaders() });
      }
    } catch {
      // Fall through cleanly to local extraction
    }
  }

  const fastEdgeExtract = async () => {
    const media = await extractPlatformMedia(targetUrl, { signal: reqSignal, timeoutMs: 4500, skipHeadProbe: true });
    if (!media) throw new Error('No direct stream found by fast extractor');
    return buildExtractorResultFromPlatformMedia(media, targetUrl);
  };

  try {
    // Race ultra-fast social/InnerTube extractors with yt-dlp (capped under 6s)
    const result = await Promise.any([fastEdgeExtract(), extractMediaMetadata(targetUrl)]);
    return NextResponse.json(
      {
        ok: true,
        success: true,
        data: result,
      },
      { status: 200, headers: withCorsHeaders() }
    );
  } catch (err: any) {
    const innerErr = Array.isArray(err?.errors)
      ? err.errors.find((e: any) => e?.code === 'HOST_BLOCKED') || err.errors[err.errors.length - 1]
      : err;
    const msg = innerErr?.message || 'Could not extract a playable video stream from this link.';
    const code = String(innerErr?.code || 'ERR_EXTRACTION_FAILED');
    const status = code === 'HOST_BLOCKED' ? 403 : 422;
    return NextResponse.json(
      {
        ok: false,
        success: false,
        code,
        error: { code, message: msg },
      },
      { status, headers: withCorsHeaders() }
    );
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const rawUrl = String(body?.url || '').trim();
  return handleProbe(rawUrl, req.signal);
}

export async function GET(req: NextRequest) {
  const rawUrl = String(req.nextUrl.searchParams.get('url') || '').trim();
  if (!rawUrl) {
    return NextResponse.json(
      { ok: true, success: true, endpoint: '/api/v1/probe', methods: ['GET', 'POST', 'OPTIONS'] },
      { status: 200, headers: withCorsHeaders() }
    );
  }
  return handleProbe(rawUrl, req.signal);
}
