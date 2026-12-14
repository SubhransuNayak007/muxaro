import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { jobManager, OUTPUTS_DIR } from '@/lib/job-manager';
import { sanitizeDownloadFilename } from '@/lib/media/upstream-headers';
import { proxyToBackend } from '@/lib/backend-proxy';
import { readVerifiedWebJobOwner } from '@/lib/jobs-owner';
import { validateMediaUrl } from '@/lib/security-validator';
import { assertSafePublicUrl } from '@/lib/ai/server/ssrf-guard';

export const runtime = 'nodejs';
export const maxDuration = 300;

function safeHeaders(filename: string, size?: number): Record<string, string> {
  return {
    'Content-Disposition': `attachment; filename="${sanitizeDownloadFilename(filename)}"`,
    'Cache-Control': 'no-store',
    'Accept-Ranges': 'bytes',
    ...(typeof size === 'number' ? { 'Content-Length': String(size) } : {}),
  };
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await proxyToBackend(req, `jobs/${encodeURIComponent(id)}/download`, { streaming: true });
  if (proxied) return proxied;

  const job = jobManager.getJob(id);
  const callerOwnerId = readVerifiedWebJobOwner(req);
  if (!job || !job.ownerId || !callerOwnerId || job.ownerId !== callerOwnerId) {
    return NextResponse.json({ success: false, error: { code: 'JOB_NOT_FOUND', message: 'Job not found.' } }, { status: 404 });
  }

  if (job.directStreamUrl && /^https?:\/\//i.test(job.directStreamUrl)) {
    const check = validateMediaUrl(job.directStreamUrl);
    if (!check.valid) {
      return NextResponse.json({ success: false, error: { code: 'SSRF_BLOCKED', message: 'Disallowed download URL.' } }, { status: 403 });
    }
    try {
      await assertSafePublicUrl(check.normalizedUrl);
    } catch {
      return NextResponse.json({ success: false, error: { code: 'SSRF_BLOCKED', message: 'Disallowed download URL.' } }, { status: 403 });
    }
    return NextResponse.redirect(check.normalizedUrl, { status: 302 });
  }
  if (!job.filePath) {
    return NextResponse.json({ success: false, error: { code: 'JOB_NOT_READY', message: 'The media is still processing.' } }, { status: 409 });
  }

  const outputRoot = path.resolve(OUTPUTS_DIR);
  const filePath = path.resolve(job.filePath);
  if (!filePath.startsWith(`${outputRoot}${path.sep}`) || !fs.existsSync(filePath)) {
    return NextResponse.json({ success: false, error: { code: 'ARTIFACT_NOT_FOUND', message: 'The media artifact has expired.' } }, { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const headers = safeHeaders(job.filename, stat.size);
  if (stat.size === 0) {
    return new NextResponse(new Uint8Array(0), {
      status: 200,
      headers: { ...headers, 'Content-Type': job.directMimeType || 'application/octet-stream' },
    });
  }

  const range = req.headers.get('range');
  let start = 0;
  let end = stat.size - 1;
  let status = 200;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
    if (!match || (!match[1] && !match[2])) {
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
    }
    if (match[1]) start = Number(match[1]);
    if (match[2]) end = Number(match[2]);
    if (!match[1] && match[2]) start = Math.max(0, stat.size - Number(match[2]));
    end = Math.min(end, stat.size - 1);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= stat.size || start > end) {
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
    }
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    headers['Content-Length'] = String(end - start + 1);
  }

  return new NextResponse(Readable.toWeb(fs.createReadStream(filePath, { start, end })) as ReadableStream, {
    status,
    headers: { ...headers, 'Content-Type': job.directMimeType || 'application/octet-stream' },
  });
}

