import { NextRequest, NextResponse } from 'next/server';
import { jobManager } from '@/lib/job-manager';
import { proxyToBackend } from '@/lib/backend-proxy';
import { readVerifiedWebJobOwner } from '@/lib/jobs-owner';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await proxyToBackend(req, `jobs/${encodeURIComponent(id)}/cancel`);
  if (proxied) return proxied;

  const existing = jobManager.getJob(id);
  const callerOwnerId = readVerifiedWebJobOwner(req);
  if (!existing || !existing.ownerId || !callerOwnerId || existing.ownerId !== callerOwnerId) {
    return NextResponse.json(
      { success: false, error: { code: 'JOB_NOT_FOUND', message: 'Job not found.' } },
      { status: 404 }
    );
  }
  const ok = jobManager.cancelJob(id);
  return NextResponse.json(
    ok
      ? { success: true, data: { id, cancelled: true } }
      : { success: false, error: { code: 'JOB_NOT_CANCELLABLE', message: 'Job is missing or already terminal.' } },
    { status: ok ? 200 : 409 }
  );
}

