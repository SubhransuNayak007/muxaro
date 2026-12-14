/**
 * Cloudflare Pages Functions Global Middleware
 * Ensures all API responses include standard CORS headers and fast-paths OPTIONS requests.
 */

import type { PagesFunction } from './api/v1/_types';
import { corsHeaders, getCorsHeaders } from './api/v1/_utils';

function isPublicToolsEndpoint(request: Request): boolean {
  const path = new URL(request.url).pathname;
  return path === '/api/v1/tools' || path === '/api/v1/mcp' || path === '/api/v1/openapi';
}

function publicToolsCors(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, x-api-key, MCP-Protocol-Version',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export const onRequestOptions: PagesFunction = async (context) => {
  if (isPublicToolsEndpoint(context.request)) {
    return new Response(null, { status: 204, headers: publicToolsCors() });
  }
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request),
  });
};

export const onRequest: PagesFunction = async (context) => {
  if (context.request.method === 'OPTIONS') {
    if (isPublicToolsEndpoint(context.request)) {
      return new Response(null, { status: 204, headers: publicToolsCors() });
    }
    return new Response(null, {
      status: 204,
      headers: getCorsHeaders(context.request),
    });
  }

  const response = await context.next();
  const newHeaders = new Headers(response.headers);
  if (isPublicToolsEndpoint(context.request)) {
    Object.entries(publicToolsCors()).forEach(([key, val]) => newHeaders.set(key, val));
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: newHeaders });
  }
  const dynamicCors = getCorsHeaders(context.request);
  const existingOrigin = newHeaders.get('access-control-allow-origin');
  Object.entries(dynamicCors).forEach(([key, val]) => {
    const lowerKey = key.toLowerCase();
    if (lowerKey === 'access-control-allow-credentials' && existingOrigin === '*') {
      return;
    }
    if (
      lowerKey === 'access-control-allow-origin' &&
      existingOrigin &&
      existingOrigin !== '*'
    ) {
      return;
    }
    if (!newHeaders.has(key)) {
      newHeaders.set(key, val);
    }
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
};
