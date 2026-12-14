import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMuxaroApiKey } from '@/lib/tools/api-key-auth';
import { checkPublicInspectionRateLimit, inspectExternalFile, PUBLIC_FILE_INSPECTOR_MAX_BYTES, PUBLIC_TOOL_CATALOG, readRequestBodyWithLimit, searchPublicTools } from '@/lib/tools/public-tools-api';

export const runtime = 'nodejs';
export const maxDuration = 20;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
};

const ExecuteSchema = z.object({
  toolId: z.string().min(1).max(120),
  args: z.object({
    fileName: z.string().min(1).max(255),
    mimeType: z.string().max(160).optional(),
    contentBase64: z.string().min(1),
  }).passthrough(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: cors });
}

export async function GET(req: NextRequest) {
  const auth = checkMuxaroApiKey(req);
  if (!auth.authorized) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Send a valid MUXARO API key using Authorization: Bearer <key> or x-api-key.' } }, { status: 401, headers: cors });
  const { searchParams } = req.nextUrl;
  const rawLimit = Number(searchParams.get('limit') || 50);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 50;
  const tools = searchPublicTools(searchParams.get('q') || '', searchParams.get('domain') || '', limit);
  return NextResponse.json({
    ok: true,
    count: tools.length,
    total: PUBLIC_TOOL_CATALOG.length,
    tools,
    execution: { remotelyCallable: ['dev/file-inspector'], default: 'browser-local' },
    links: { openapi: '/api/v1/openapi', mcp: '/api/v1/mcp', execute: '/api/v1/tools' },
  }, { headers: { ...cors, 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}

export async function POST(req: NextRequest) {
  const auth = checkMuxaroApiKey(req);
  if (!auth.authorized) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Send a valid MUXARO API key using Authorization: Bearer <key> or x-api-key.' } }, { status: 401, headers: cors });
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > 12 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: { code: 'REQUEST_TOO_LARGE', message: 'API/MCP inspection accepts files up to 8 MiB (base64 request up to 12 MiB).' } }, { status: 413, headers: cors });
  }
  const raw = await readRequestBodyWithLimit(req, 12 * 1024 * 1024);
  if (raw === null) {
    return NextResponse.json({ ok: false, error: { code: 'REQUEST_TOO_LARGE', message: 'API/MCP inspection accepts files up to 8 MiB.' } }, { status: 413, headers: cors });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Send a JSON request body.' } }, { status: 400, headers: cors });
  }
  const parsed = ExecuteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_REQUEST', message: 'Expected toolId and file inspector arguments.', details: parsed.error.issues } }, { status: 400, headers: cors });
  }
  if (parsed.data.toolId !== 'dev/file-inspector' && parsed.data.toolId !== 'file-inspector') {
    return NextResponse.json({ ok: false, error: { code: 'TOOL_NOT_API_ENABLED', message: 'This tool runs in the MUXARO browser workspace and has no remote execution adapter yet. Discover tools with GET /api/v1/tools.', toolId: parsed.data.toolId } }, { status: 501, headers: cors });
  }
  if (parsed.data.args.contentBase64.length > Math.ceil(PUBLIC_FILE_INSPECTOR_MAX_BYTES / 3) * 4 + 4) {
    return NextResponse.json({ ok: false, error: { code: 'FILE_TOO_LARGE', message: 'The API/MCP file limit is 8 MiB.' } }, { status: 413, headers: cors });
  }
  const rate = checkPublicInspectionRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Inspection limit reached. Try again later.' } }, { status: 429, headers: { ...cors, 'Retry-After': String(rate.resetAfterSec) } });
  }
  try {
    const result = await inspectExternalFile(parsed.data.args);
    return NextResponse.json({ ok: true, toolId: 'dev/file-inspector', result }, { headers: cors });
  } catch (error) {
    return NextResponse.json({ ok: false, error: { code: 'TOOL_FAILED', message: error instanceof Error ? error.message : 'File inspection failed.' } }, { status: 400, headers: cors });
  }
}
