import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend } from '@/lib/backend-proxy';

export const runtime = 'nodejs';

/**
 * Proxies to Fastify backend when API_INTERNAL_URL is set, otherwise returns empty guest history.
 */
export async function GET(req: NextRequest) {
  const proxied = await proxyToBackend(req, 'account/history');
  if (proxied) return proxied;
  return NextResponse.json({ ok: true, success: true, data: [] }, { status: 200 });
}
