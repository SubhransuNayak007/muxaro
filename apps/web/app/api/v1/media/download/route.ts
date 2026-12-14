import { NextRequest, NextResponse } from 'next/server';
import { validateMediaUrl } from '@/lib/security-validator';
import { assertSafePublicUrl } from '@/lib/ai/server/ssrf-guard';
import { checkTrialRateLimit } from '@/lib/ai/server/provider-adapters';
import { getSiteUrl } from '@/lib/seo';
import {
  sanitizeDownloadFilename,
  resolveUpstreamUserAgent,
} from '@/lib/media/upstream-headers';

export const runtime = 'nodejs';
export const maxDuration = 60;

function resolveCorsOrigin(req?: NextRequest): string | null {
  const reqOrigin = req?.headers.get('origin');
  if (!reqOrigin) return null;
  const siteOrigin = new URL(getSiteUrl()).origin;
  if (reqOrigin === siteOrigin || reqOrigin.startsWith('http://localhost:') || reqOrigin.startsWith('http://127.0.0.1:')) {
    return reqOrigin;
  }
  return null;
}

function withDownloadHeaders(req?: NextRequest, extra?: Record<string, string>) {
  const origin = resolveCorsOrigin(req);
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(extra || {}),
  };
}

export async function GET(req: NextRequest) {
  const clientIp = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || 'anonymous';
  const rl = checkTrialRateLimit(`media-download:${clientIp}`, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Rate limit exceeded. Retry in ${rl.resetAfterSec}s.` },
      { status: 429, headers: withDownloadHeaders(req, { 'Retry-After': String(rl.resetAfterSec) }) }
    );
  }

  const rawUrl = req.nextUrl.searchParams.get('url')?.trim() || '';
  const requestedName = req.nextUrl.searchParams.get('filename') || 'muxaro-media.mp4';
  const safeName = sanitizeDownloadFilename(requestedName);

  const check = validateMediaUrl(rawUrl);
  if (!check.valid || !/^https?:\/\//i.test(check.normalizedUrl)) {
    return NextResponse.json(
      { ok: false, error: check.error || 'Invalid download URL' },
      { status: 400, headers: withDownloadHeaders(req) }
    );
  }

  const upstreamHeaders: Record<string, string> = {
    'User-Agent': resolveUpstreamUserAgent(check.normalizedUrl),
    Accept: '*/*',
    'Accept-Encoding': 'identity',
  };
  const range = req.headers.get('range');
  if (range) upstreamHeaders['Range'] = range;

  try {
    const currentUrl = (await assertSafePublicUrl(check.normalizedUrl)).toString();
    const fetchWithSafeRedirects = async (urlToFetch: string, extraHeaders?: Record<string, string>) => {
      let target = urlToFetch;
      for (let hop = 0; hop <= 5; hop += 1) {
        const hopSignal = AbortSignal.any([req.signal, AbortSignal.timeout(20_000)]);
        const res = await fetch(target, {
          method: 'GET',
          headers: extraHeaders ? { ...upstreamHeaders, ...extraHeaders } : upstreamHeaders,
          redirect: 'manual',
          signal: hopSignal,
        });
        if (res.status >= 300 && res.status < 400) {
          await res.body?.cancel().catch(() => {});
          const location = res.headers.get('location');
          if (!location || hop >= 5) {
            throw new Error('Too many redirects or missing redirect target.');
          }
          const nextUrl = new URL(location, target).toString();
          target = (await assertSafePublicUrl(nextUrl)).toString();
          continue;
        }
        return { res, finalUrl: target };
      }
      throw new Error('Redirect limit exceeded.');
    };

    let { res: upstream, finalUrl } = await fetchWithSafeRedirects(currentUrl);

    if (upstream.status === 403 && !range && /googlevideo\.com/i.test(finalUrl)) {
      await upstream.body?.cancel().catch(() => {});
      const retry = await fetchWithSafeRedirects(finalUrl, { Range: 'bytes=0-' });
      upstream = retry.res;
    }

    if (!upstream.ok || !upstream.body) {
      await upstream.body?.cancel().catch(() => {});
      return NextResponse.json(
        { ok: false, error: `Upstream media stream returned HTTP ${upstream.status}` },
        { status: upstream.status >= 400 ? upstream.status : 502, headers: withDownloadHeaders(req) }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    const acceptRanges = upstream.headers.get('accept-ranges');

    const headers: Record<string, string> = {
      ...withDownloadHeaders(req),
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${safeName}"`,
    };
    if (contentLength) headers['Content-Length'] = contentLength;
    if (contentRange) headers['Content-Range'] = contentRange;
    if (acceptRanges) headers['Accept-Ranges'] = acceptRanges;

    // For bounded <= 6MB Range chunks, read buffer cleanly so Node HTTP chunked framing never truncates
    const lenNum = Number(contentLength || 0);
    if (range && lenNum > 0 && lenNum <= 6 * 1024 * 1024) {
      const buf = await upstream.arrayBuffer();
      return new NextResponse(buf, {
        status: upstream.status,
        headers,
      });
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unable to proxy media download' },
      { status: 502, headers: withDownloadHeaders(req) }
    );
  }
}
