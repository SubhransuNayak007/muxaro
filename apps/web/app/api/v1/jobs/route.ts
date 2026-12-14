import { NextRequest, NextResponse } from 'next/server';
import { jobManager } from '@/lib/job-manager';
import { proxyToBackend } from '@/lib/backend-proxy';
import { validateMediaUrl } from '@/lib/security-validator';
import { assertSafePublicUrl } from '@/lib/ai/server/ssrf-guard';
import { checkTrialRateLimit } from '@/lib/ai/server/provider-adapters';
import {
  attachWebJobOwnerCookie,
  readVerifiedWebJobOwner,
  resolveWebJobOwner,
} from '@/lib/jobs-owner';

export const runtime = 'nodejs';
export const maxDuration = 300;

function toJobParams(body: any, ownerId: string) {
  return {
    ownerId,
    sourceUrl: String(body?.mediaUrl || body?.sourceUrl || '').trim(),
    targetFormat: body?.targetFormat || body?.format || 'mp4',
    targetResolution: body?.targetResolution || '1080p',
    formatId: body?.formatId || body?.videoFormatId,
    videoFormatId: body?.videoFormatId || body?.formatId,
    audioFormatId: body?.audioFormatId,
    title: body?.title || 'media_download',
    operation: body?.operation,
    executionMode: body?.executionMode || 'auto',
    allowCloudFallback: Boolean(body?.allowCloudFallback),
    directStreamUrl: body?.directStreamUrl,
    directMimeType: body?.directMimeType,
    fileSizeBytes: Number(body?.fileSizeBytes || 0) || undefined,
  } as const;
}

export async function GET(req: NextRequest) {
  const proxied = await proxyToBackend(req, 'jobs');
  if (proxied) return proxied;
  const ownerId = readVerifiedWebJobOwner(req);
  return NextResponse.json({ success: true, data: jobManager.listJobs(ownerId) });
}

export async function POST(req: NextRequest) {
  const proxied = await proxyToBackend(req, 'jobs');
  if (proxied) return proxied;

  const clientIp = req.headers.get('x-real-ip') || req.headers.get('cf-connecting-ip') || 'anonymous';
  const rl = checkTrialRateLimit(`jobs-create:${clientIp}`, 30);
  if (!rl.allowed) {
    return NextResponse.json(
      { success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: `Too many requests. Retry in ${rl.resetAfterSec}s.` } },
      { status: 429, headers: { 'Retry-After': String(rl.resetAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const { ownerId, setCookieValue } = resolveWebJobOwner(req);
  const params = toJobParams(body, ownerId);

  const srcCheck = validateMediaUrl(params.sourceUrl);
  if (!params.sourceUrl || !srcCheck.valid) {
    return NextResponse.json(
      { success: false, error: { code: 'ERR_INVALID_SOURCE', message: srcCheck.error || 'A valid public HTTP(S) media URL is required.' } },
      { status: 400 }
    );
  }
  try {
    await assertSafePublicUrl(srcCheck.normalizedUrl);
    if (params.directStreamUrl) {
      const directCheck = validateMediaUrl(String(params.directStreamUrl));
      if (!directCheck.valid) {
        return NextResponse.json(
          { success: false, error: { code: 'SSRF_BLOCKED', message: 'Disallowed directStreamUrl target.' } },
          { status: 403 }
        );
      }
      await assertSafePublicUrl(directCheck.normalizedUrl);
    }
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'SSRF_BLOCKED', message: 'Target URL is blocked for security reasons.' } },
      { status: 403 }
    );
  }

  const job = await jobManager.createJob({ ...params, sourceUrl: srcCheck.normalizedUrl });
  const res = NextResponse.json({ success: job.status !== 'failed', data: job }, { status: 200 });
  return attachWebJobOwnerCookie(res, setCookieValue);
}

