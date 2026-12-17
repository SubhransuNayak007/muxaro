import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend } from '@/lib/backend-proxy';

export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ path?: string[] }> };

async function buildSubpath(context: RouteContext): Promise<{ subpath: string; segments: string[] }> {
  const resolved = await context.params;
  const segments = Array.isArray(resolved?.path) ? resolved.path.filter(Boolean) : [];
  const subpath = ['copilot', ...segments.map((s) => encodeURIComponent(s))].join('/');
  return { subpath, segments };
}

function isCollectionGet(segments: string[]): boolean {
  if (segments.length === 0) return true;
  const last = segments[segments.length - 1]?.toLowerCase() || '';
  return last === 'conversations' || last === 'messages' || last === 'memories' || last === 'artifacts' || last === 'tasks';
}

async function handleProxyOrLocalSync(
  req: NextRequest,
  context: RouteContext,
  fallbackBody: (segments: string[]) => Record<string, unknown>
): Promise<NextResponse> {
  const { subpath, segments } = await buildSubpath(context);
  const proxied = await proxyToBackend(req, subpath);
  if (proxied) return proxied;

  return NextResponse.json(fallbackBody(segments), {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      Allow: 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleProxyOrLocalSync(req, context, (segments) => ({
    ok: true,
    success: true,
    localOnly: true,
    data: isCollectionGet(segments) ? [] : null,
  }));
}

export async function POST(req: NextRequest, context: RouteContext) {
  return handleProxyOrLocalSync(req, context, () => ({
    ok: true,
    success: true,
    synced: false,
    localOnly: true,
  }));
}

export async function PUT(req: NextRequest, context: RouteContext) {
  return handleProxyOrLocalSync(req, context, () => ({
    ok: true,
    success: true,
    synced: false,
    localOnly: true,
  }));
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return handleProxyOrLocalSync(req, context, () => ({
    ok: true,
    success: true,
    synced: false,
    localOnly: true,
  }));
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleProxyOrLocalSync(req, context, () => ({
    ok: true,
    success: true,
    synced: false,
    localOnly: true,
  }));
}
