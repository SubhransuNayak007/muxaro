import { NextRequest, NextResponse } from 'next/server';
import { validateMediaUrl } from '@/lib/security-validator';
import { assertSafePublicUrl } from '@/lib/ai/server/ssrf-guard';
import { fetchSocialPostByUrl } from '@/lib/social/post-fetch';
import { checkPublicInspectionRateLimit } from '@/lib/tools/public-tools-api';

export const runtime = 'nodejs';
export const maxDuration = 20;

const MAX_BATCH_URLS = 6;

function withCorsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: withCorsHeaders() });
}

export async function POST(req: NextRequest) {
  const rl = checkPublicInspectionRateLimit(req);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Please wait a moment.' },
      { status: 429, headers: { ...withCorsHeaders(), 'Retry-After': String(rl.resetAfterSec) } }
    );
  }
  const body = await req.json().catch(() => null);
  const rawList: string[] = Array.isArray(body?.urls)
    ? body.urls.map((u: unknown) => String(u || '').trim()).filter(Boolean)
    : body?.url
      ? [String(body.url).trim()]
      : [];

  if (rawList.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Provide at least one public post URL.' },
      { status: 400, headers: withCorsHeaders() }
    );
  }

  const capped = rawList.slice(0, MAX_BATCH_URLS);

  const settled = await Promise.all(
    capped.map(async (rawUrl) => {
      const check = validateMediaUrl(rawUrl);
      if (!check.valid) {
        return { url: rawUrl, ok: false, blocked: true, error: check.error || 'Invalid URL' };
      }
      try {
        await assertSafePublicUrl(check.normalizedUrl);
      } catch (err) {
        return {
          url: rawUrl,
          ok: false,
          blocked: true,
          error: err instanceof Error ? err.message : 'Blocked by SSRF security guard',
        };
      }

      try {
        const post = await fetchSocialPostByUrl(check.normalizedUrl, req.signal);
        return { url: rawUrl, ok: true, post };
      } catch (err) {
        return {
          url: rawUrl,
          ok: false,
          error: err instanceof Error ? err.message : 'Could not fetch post metadata',
        };
      }
    })
  );

  const allBlocked = settled.every((r) => !r.ok && Boolean((r as { blocked?: boolean }).blocked));
  return NextResponse.json(
    {
      ok: !allBlocked,
      results: settled,
      maxBatch: MAX_BATCH_URLS,
    },
    { status: allBlocked ? 400 : 200, headers: withCorsHeaders() }
  );
}
