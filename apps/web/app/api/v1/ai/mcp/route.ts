import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { safePublicFetch } from '@/lib/ai/server/ssrf-guard';
import { checkPublicInspectionRateLimit } from '@/lib/tools/public-tools-api';

export const runtime = 'nodejs';
export const maxDuration = 30;

const McpReqSchema = z.object({
  serverUrl: z.string().url().max(1024),
  method: z.enum(['tools/list', 'tools/call', 'resources/list', 'resources/read']),
  params: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkPublicInspectionRateLimit(req);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many MCP requests. Please wait and retry.' },
      { status: 429, headers: { 'Retry-After': String(rl.resetAfterSec) } }
    );
  }
  const body = await req.json().catch(() => null);
  const parsed = McpReqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid MCP request.' }, { status: 400 });
  }

  try {
    const bearer = (req.headers.get('x-muxaro-mcp-auth') || '').trim();
    const upstreamHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (bearer) {
      upstreamHeaders.Authorization = bearer.startsWith('Bearer ') ? bearer : `Bearer ${bearer}`;
    }

    const upstream = await safePublicFetch(parsed.data.serverUrl, {
      method: 'POST',
      headers: upstreamHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: parsed.data.method,
        params: parsed.data.params || {},
      }),
      timeoutMs: 15000,
      maxBytes: 1_500_000,
      maxRedirects: 2,
    });

    const text = upstream.text;
    if (upstream.status < 200 || upstream.status >= 300) {
      return NextResponse.json(
        { ok: false, error: `MCP server returned HTTP ${upstream.status}` },
        { status: upstream.status >= 400 ? upstream.status : 502 }
      );
    }

    // Parse JSON or SSE single-message MCP response
    let rpcResult: unknown = null;
    try {
      rpcResult = JSON.parse(text);
    } catch {
      const dataLines = text
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .filter((l) => l && l !== '[DONE]');
      const last = dataLines[dataLines.length - 1];
      if (last) {
        try {
          rpcResult = JSON.parse(last);
        } catch {
          return NextResponse.json(
            { ok: false, error: 'MCP server returned malformed JSON-RPC payload.' },
            { status: 502 }
          );
        }
      }
    }

    return NextResponse.json({ ok: true, rpc: rpcResult });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'MCP relay failed.' },
      { status: 400 }
    );
  }
}
