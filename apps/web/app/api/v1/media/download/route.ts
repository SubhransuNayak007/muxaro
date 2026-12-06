import { NextRequest, NextResponse } from 'next/server';
import { validateMediaUrl } from '@/lib/security-validator';

export const runtime = 'nodejs';
export const maxDuration = 60;

function sanitizeDownloadFilename(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\r\n\0]+/g, '_')
    .trim()
    .slice(0, 120);
  return cleaned || 'muxaro-media.mp4';
}

function withDownloadHeaders(extra?: Record<string, string>) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(extra || {}),
  };
}

function resolveUpstreamUserAgent(targetUrl: string): string {
  if (/[?&]c=IOS(?:&|$)/i.test(targetUrl)) {
    return 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X;)';
  }
  if (/[?&]c=ANDROID_VR(?:&|$)/i.test(targetUrl)) {
    return 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
  }
  if (/[?&]c=ANDROID(?:&|$)/i.test(targetUrl)) {
    return 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
  }
  return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url')?.trim() || '';
  const requestedName = req.nextUrl.searchParams.get('filename') || 'muxaro-media.mp4';
  const safeName = sanitizeDownloadFilename(requestedName);

  const check = validateMediaUrl(rawUrl);
  if (!check.valid || !/^https?:\/\//i.test(check.normalizedUrl)) {
    return NextResponse.json(
      { ok: false, error: check.error || 'Invalid download URL' },
      { status: 400, headers: withDownloadHeaders() }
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
    let upstream = await fetch(check.normalizedUrl, {
      method: 'GET',
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: req.signal,
    });

    if (upstream.status === 403 && !range && /googlevideo\.com/i.test(check.normalizedUrl)) {
      upstream = await fetch(check.normalizedUrl, {
        method: 'GET',
        headers: { ...upstreamHeaders, Range: 'bytes=0-' },
        redirect: 'follow',
        signal: req.signal,
      });
    }

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { ok: false, error: `Upstream media stream returned HTTP ${upstream.status}` },
        { status: upstream.status >= 400 ? upstream.status : 502, headers: withDownloadHeaders() }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    const acceptRanges = upstream.headers.get('accept-ranges');

    const headers: Record<string, string> = {
      ...withDownloadHeaders(),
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
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Unable to proxy media download' },
      { status: 502, headers: withDownloadHeaders() }
    );
  }
}
