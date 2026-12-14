import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { checkTrialRateLimit } from '@/lib/ai/server/provider-adapters';
import { inspectFileHeader, sha256Hex } from './file-inspector-core';

export const PUBLIC_FILE_INSPECTOR_MAX_BYTES = 8 * 1024 * 1024;

/** Best-effort per-process limit for public CPU-bound file inspections. */
export function checkPublicInspectionRateLimit(request: Request) {
  const clientKey = request.headers.get('cf-connecting-ip')
    || request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'anonymous';
  return checkTrialRateLimit(`public-file-inspection:${clientKey}`, 30);
}

export async function readRequestBodyWithLimit(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export type PublicToolRecord = {
  id: string;
  title: string;
  description: string;
  category: string;
  domain: string;
  href: string;
  execution: 'api' | 'browser';
  processing: string;
  keywords: string[];
};

export function toPublicToolRecord(tool: StudioToolMeta): PublicToolRecord {
  const apiEnabled = tool.href === '/tools/dev/file-inspector';
  return {
    id: tool.href.replace(/^\/tools\//, ''),
    title: tool.title,
    description: tool.description,
    category: tool.category,
    domain: tool.domain,
    href: tool.href,
    execution: apiEnabled ? 'api' : 'browser',
    processing: apiEnabled ? 'Request bytes are processed in memory and immediately discarded.' : 'Runs in the MUXARO browser workspace; no remote execution adapter is published yet.',
    keywords: tool.keywords,
  };
}

export const PUBLIC_TOOL_CATALOG = [...ALL_STUDIO_TOOLS]
  .map(toPublicToolRecord)
  .sort((a, b) => a.domain.localeCompare(b.domain) || a.title.localeCompare(b.title));

export function searchPublicTools(query = '', domain = '', limit = 50): PublicToolRecord[] {
  const q = query.trim().toLowerCase();
  const d = domain.trim().toLowerCase();
  return PUBLIC_TOOL_CATALOG.filter((tool) => {
    const domainMatch = !d || tool.domain.toLowerCase() === d || tool.category.toLowerCase() === d;
    const textMatch = !q || [tool.id, tool.title, tool.description, tool.category, tool.domain, ...tool.keywords]
      .join(' ')
      .toLowerCase()
      .includes(q);
    return domainMatch && textMatch;
  }).slice(0, Math.max(1, Math.min(100, limit)));
}

export async function inspectExternalFile(input: {
  fileName: string;
  mimeType?: string;
  contentBase64: string;
}) {
  const encoded = input.contentBase64.trim();
  if (!encoded || encoded.length > Math.ceil(PUBLIC_FILE_INSPECTOR_MAX_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error('contentBase64 must contain a valid file of 1 byte to 8 MiB.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length < 1 || bytes.length > PUBLIC_FILE_INSPECTOR_MAX_BYTES) {
    throw new Error('File size must be between 1 byte and 8 MiB for API/MCP inspection.');
  }
  if (bytes.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')) {
    throw new Error('contentBase64 is not valid canonical base64.');
  }
  const header = inspectFileHeader(input.fileName.slice(0, 255) || 'unnamed-file', input.mimeType || '', new Uint8Array(bytes.subarray(0, 4096)));
  return {
    ...header,
    sizeBytes: bytes.length,
    sha256: await sha256Hex(new Uint8Array(bytes)),
    processing: 'Processed in request memory. The file was not written to disk or retained after the response.',
  };
}
