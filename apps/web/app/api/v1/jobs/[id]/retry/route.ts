import { NextRequest, NextResponse } from 'next/server';
import { jobManager } from '@/lib/job-manager';
import { proxyToBackend } from '@/lib/backend-proxy';
import { readVerifiedWebJobOwner } from '@/lib/jobs-owner';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await proxyToBackend(req, `jobs/${encodeURIComponent(id)}/retry`);
  if (proxied) return proxied;

  const previous = jobManager.getJob(id);
  const callerOwnerId = readVerifiedWebJobOwner(req);
  if (!previous?.sourceUrl || !previous.ownerId || !callerOwnerId || previous.ownerId !== callerOwnerId) {
    return NextResponse.json({ success: false, error: { code: 'JOB_NOT_RETRYABLE', message: 'The original media source is unavailable.' } }, { status: 409 });
  }
  const job = await jobManager.createJob({
    ownerId: previous.ownerId,
    sourceUrl: previous.sourceUrl,
    targetFormat: previous.targetFormat,
    targetResolution: previous.targetResolution,
    title: previous.title,
    operation: previous.operation,
  });
  return NextResponse.json({ success: job.status !== 'failed', data: job }, { status: 200 });
}

