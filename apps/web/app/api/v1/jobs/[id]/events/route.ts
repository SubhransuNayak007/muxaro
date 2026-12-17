import { NextRequest } from 'next/server';
import { jobManager, type JobRecord } from '@/lib/job-manager';
import { proxyToBackend } from '@/lib/backend-proxy';
import { readVerifiedWebJobOwner } from '@/lib/jobs-owner';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const proxied = await proxyToBackend(req, `jobs/${encodeURIComponent(id)}/events`, { streaming: true });
  if (proxied) return proxied;

  const callerOwnerId = readVerifiedWebJobOwner(req);
  const encoder = new TextEncoder();
  let closed = false;
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        if (timer) clearInterval(timer);
        unsubscribe?.();
        try { controller.close(); } catch {}
      };
      const push = (job: JobRecord | undefined) => {
        if (!job || closed) return;
        const isDone = ['ready', 'failed', 'cancelled'].includes(job.status);
        const eventName = isDone ? 'done' : 'progress';
        controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(job)}\n\n`));
        if (isDone) close();
      };
      const initial = jobManager.getJob(id);
      if (!initial || !initial.ownerId || !callerOwnerId || initial.ownerId !== callerOwnerId) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'failed', stage: 'FAILED', stageMessage: 'Job not found.' })}\n\n`));
        close();
        return;
      }
      unsubscribe = jobManager.subscribe(id, push);
      push(initial);
      timer = setInterval(() => push(jobManager.getJob(id)), 1000);
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
  });
}

