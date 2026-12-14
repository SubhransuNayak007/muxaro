import { NextRequest, NextResponse } from 'next/server';
import { PUBLIC_FILE_INSPECTOR_MAX_BYTES, PUBLIC_TOOL_CATALOG } from '@/lib/tools/public-tools-api';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'MUXARO Tools API',
      version: '1.0.0',
      description: 'Discover the MUXARO tool catalog and invoke the File Inspector remotely. Most file-transforming tools run client-side in the MUXARO browser app and are not exposed as server operations.',
    },
    servers: [{ url: req.nextUrl.origin }],
    paths: {
      '/api/v1/tools': {
        get: {
          operationId: 'listTools',
          summary: 'Search MUXARO tools',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Search titles, descriptions, categories and keywords.' },
            { name: 'domain', in: 'query', schema: { type: 'string' }, description: 'Optional suite/domain filter.' },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
          ],
          responses: { '200': { description: `Tool catalog response. Current catalog size: ${PUBLIC_TOOL_CATALOG.length}.` } },
        },
        post: {
          operationId: 'executeTool',
          summary: 'Invoke an API-enabled tool',
          description: 'Currently supports dev/file-inspector only. The request is held in memory and discarded after execution. Max file payload: 8 MiB before base64 encoding.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['toolId', 'args'],
                  properties: {
                    toolId: { type: 'string', enum: ['dev/file-inspector'] },
                    args: {
                      type: 'object',
                      required: ['fileName', 'contentBase64'],
                      properties: {
                        fileName: { type: 'string', maxLength: 255 },
                        mimeType: { type: 'string' },
                        contentBase64: { type: 'string', contentEncoding: 'base64', contentMediaType: 'application/octet-stream', maxLength: Math.ceil(PUBLIC_FILE_INSPECTOR_MAX_BYTES / 3) * 4 + 4 },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Tool result.' }, '400': { description: 'Invalid request or inspection error.' }, '413': { description: 'Payload too large.' }, '501': { description: 'Tool has no API execution adapter.' } },
        },
      },
      '/api/v1/mcp': {
        post: {
          operationId: 'mcpStreamableHttp',
          summary: 'MUXARO MCP server (JSON-RPC over HTTP)',
          description: 'Stateless JSON responses using MCP protocol 2025-11-25. Supports initialize, ping, tools/list, tools/call, resources/list and resources/read.',
          parameters: [{ name: 'MCP-Protocol-Version', in: 'header', required: false, schema: { type: 'string', default: '2025-11-25' } }],
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['jsonrpc', 'method'], properties: { jsonrpc: { const: '2.0' }, id: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'null' }] }, method: { type: 'string' }, params: { type: 'object' } } } } } },
          responses: { '200': { description: 'JSON-RPC result.' }, '202': { description: 'Notification accepted.' }, '400': { description: 'Malformed JSON-RPC request.' }, '413': { description: 'Request too large.' } },
        },
      },
    },
  };
  return NextResponse.json(spec, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
}
