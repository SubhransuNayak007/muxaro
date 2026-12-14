import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMuxaroApiKey } from '@/lib/tools/api-key-auth';
import { checkPublicInspectionRateLimit, inspectExternalFile, PUBLIC_FILE_INSPECTOR_MAX_BYTES, PUBLIC_TOOL_CATALOG, readRequestBodyWithLimit, searchPublicTools } from '@/lib/tools/public-tools-api';

export const runtime = 'nodejs';
export const maxDuration = 20;

const MCP_VERSION = '2025-11-25';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, x-api-key, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'MCP-Protocol-Version',
  'MCP-Protocol-Version': MCP_VERSION,
  'Cache-Control': 'no-store',
  Vary: 'Origin',
};

const RpcSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1).max(100),
  params: z.record(z.string(), z.unknown()).optional(),
}).strict();

const MCP_TOOLS = [
  {
    name: 'muxaro_search_tools',
    description: 'Search MUXARO’s full tool catalog. Returns exact tool IDs, descriptions, categories, routes, and whether each currently has a remote execution adapter.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Words or phrases to find in titles, descriptions, and keywords.' }, domain: { type: 'string', description: 'Optional suite such as pdf, image, dev, data, social, or calculators.' }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
      additionalProperties: false,
    },
  },
  {
    name: 'muxaro_get_tool',
    description: 'Get one tool’s metadata by its ID (for example dev/file-inspector or pdf/compress).',
    inputSchema: { type: 'object', properties: { toolId: { type: 'string' } }, required: ['toolId'], additionalProperties: false },
  },
  {
    name: 'muxaro_inspect_file',
    description: 'Inspect a file in request memory: detect common file signatures, compare the extension, report MIME and size, preview up to 512 bytes in hex/ASCII, and calculate SHA-256. No file is persisted. Maximum file size: 8 MiB.',
    inputSchema: {
      type: 'object',
      properties: { fileName: { type: 'string', maxLength: 255 }, mimeType: { type: 'string' }, contentBase64: { type: 'string', description: 'Base64-encoded file bytes; maximum decoded size 8 MiB.' } },
      required: ['fileName', 'contentBase64'],
      additionalProperties: false,
    },
  },
];

function jsonRpc(id: string | number | null, result: unknown, status = 200) {
  return NextResponse.json({ jsonrpc: '2.0', id, result }, { status, headers: CORS });
}

function jsonRpcError(id: string | number | null, code: number, message: string, data?: unknown) {
  return NextResponse.json({ jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } }, { status: 200, headers: CORS });
}

function textToolResult(value: unknown, structuredContent?: unknown) {
  return {
    content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
    ...(structuredContent === undefined ? {} : { structuredContent }),
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest) {
  const auth = checkMuxaroApiKey(req);
  if (!auth.authorized) return jsonRpcError(null, -32001, 'Unauthorized. Send a valid MUXARO API key using Authorization: Bearer <key> or x-api-key.');
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > 12 * 1024 * 1024) return jsonRpcError(null, -32600, 'Request is too large. File inspection is limited to 8 MiB.');
  const raw = await readRequestBodyWithLimit(req, 12 * 1024 * 1024);
  if (raw === null) return jsonRpcError(null, -32600, 'Request is too large. File inspection is limited to 8 MiB.');
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return jsonRpcError(null, -32700, 'Parse error.'); }
  const parsed = RpcSchema.safeParse(body);
  if (!parsed.success) return jsonRpcError(null, -32600, 'Invalid JSON-RPC request.', parsed.error.issues);

  const { id, method, params = {} } = parsed.data;
  if (id === undefined || method === 'notifications/initialized') {
    return new NextResponse(null, { status: 202, headers: CORS });
  }

  if (method === 'initialize') {
    const requested = params.protocolVersion;
    const supported = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
    return jsonRpc(id, {
      protocolVersion: typeof requested === 'string' && supported.includes(requested) ? requested : MCP_VERSION,
      capabilities: { tools: { listChanged: false }, resources: {} },
      serverInfo: { name: 'muxaro-tools', version: '1.0.0' },
      instructions: 'Search tools before use. Only muxaro_inspect_file currently executes a file tool remotely; other catalog tools run in the MUXARO browser app. File input is base64 and limited to 8 MiB.',
    });
  }
  if (method === 'ping') return jsonRpc(id, {});
  if (method === 'tools/list') return jsonRpc(id, { tools: MCP_TOOLS });
  if (method === 'resources/list') {
    return jsonRpc(id, { resources: [{ uri: 'muxaro://tools/catalog', name: 'MUXARO tool catalog', description: 'Tool metadata and execution availability.', mimeType: 'application/json' }] });
  }
  if (method === 'resources/read') {
    if (params.uri !== 'muxaro://tools/catalog') return jsonRpcError(id, -32602, 'Unknown resource URI.');
    return jsonRpc(id, { contents: [{ uri: 'muxaro://tools/catalog', mimeType: 'application/json', text: JSON.stringify({ total: PUBLIC_TOOL_CATALOG.length, tools: PUBLIC_TOOL_CATALOG }) }] });
  }
  if (method !== 'tools/call') return jsonRpcError(id, -32601, `Method not found: ${method}`);

  const name = String(params.name || '');
  const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
    ? params.arguments as Record<string, unknown>
    : {};

  try {
    if (name === 'muxaro_search_tools') {
      const result = searchPublicTools(String(args.query || ''), String(args.domain || ''), Number(args.limit) || 20);
      return jsonRpc(id, textToolResult({ count: result.length, tools: result }, { count: result.length, tools: result }));
    }
    if (name === 'muxaro_get_tool') {
      const requestedId = String(args.toolId || '').replace(/^\/tools\//, '').replace(/^\//, '');
      const tool = PUBLIC_TOOL_CATALOG.find((item) => item.id === requestedId || item.href.replace(/^\/tools\//, '') === requestedId);
      return tool
        ? jsonRpc(id, textToolResult(tool, tool))
        : jsonRpc(id, { ...textToolResult({ error: 'Tool not found.' }), isError: true });
    }
    if (name === 'muxaro_inspect_file') {
      const schema = z.object({ fileName: z.string().min(1).max(255), mimeType: z.string().max(160).optional(), contentBase64: z.string().min(1) }).strict();
      const input = schema.safeParse(args);
      if (!input.success) return jsonRpc(id, { ...textToolResult({ error: 'fileName and contentBase64 are required.' }), isError: true });
      if (input.data.contentBase64.length > Math.ceil(PUBLIC_FILE_INSPECTOR_MAX_BYTES / 3) * 4 + 4) {
        return jsonRpc(id, { ...textToolResult({ error: 'Maximum file size is 8 MiB.' }), isError: true });
      }
      const rate = checkPublicInspectionRateLimit(req);
      if (!rate.allowed) {
        return jsonRpc(id, { ...textToolResult({ error: 'Inspection limit reached. Try again later.', retryAfterSeconds: rate.resetAfterSec }), isError: true });
      }
      const result = await inspectExternalFile(input.data);
      return jsonRpc(id, textToolResult(result, result));
    }
    return jsonRpc(id, { ...textToolResult({ error: `Unknown MUXARO tool: ${name}` }), isError: true });
  } catch (error) {
    return jsonRpc(id, { ...textToolResult({ error: error instanceof Error ? error.message : 'Tool execution failed.' }), isError: true });
  }
}
