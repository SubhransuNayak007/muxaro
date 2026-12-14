import { NextRequest, NextResponse } from 'next/server';
import { jobManager } from '@/lib/job-manager';
import { proxyToBackend } from '@/lib/backend-proxy';
import { readVerifiedWebJobOwner } from '@/lib/jobs-owner';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await proxyToBackend(req, `jobs/${encodeURIComponent(id)}`);
  if (proxied) return proxied;

  const job = jobManager.getJob(id);
  const callerOwnerId = readVerifiedWebJobOwner(req);
  if (!job || !job.ownerId || !callerOwnerId || job.ownerId !== callerOwnerId) {
    return NextResponse.json({ success: false, error: { code: 'JOB_NOT_FOUND', message: 'Job not found.' } }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: job });
}

