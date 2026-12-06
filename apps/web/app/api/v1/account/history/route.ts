import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

/**
 * Fallback session job history endpoint so `/downloads` loads with 0 404 console errors
 * when no external Fastify worker backend is attached.
 */
export async function GET() {
  return NextResponse.json({ ok: true, success: true, data: [] }, { status: 200 });
}
