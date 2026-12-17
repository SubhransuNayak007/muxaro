import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  '169.254.169.254',
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return -1;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n < 0) return true;
  const inCidr = (base: string, bits: number) => {
    const b = ipv4ToInt(base);
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (b & mask);
  };
  return (
    inCidr('0.0.0.0', 8) ||
    inCidr('10.0.0.0', 8) ||
    inCidr('100.64.0.0', 10) || // CGNAT / carrier-grade NAT
    inCidr('127.0.0.0', 8) ||
    inCidr('169.254.0.0', 16) || // Link-local & cloud metadata
    inCidr('172.16.0.0', 12) ||
    inCidr('192.0.0.0', 24) ||
    inCidr('192.0.2.0', 24) ||
    inCidr('192.168.0.0', 16) ||
    inCidr('198.18.0.0', 15) ||
    inCidr('198.51.100.0', 24) ||
    inCidr('203.0.113.0', 24) ||
    inCidr('224.0.0.0', 4) || // Multicast / reserved
    inCidr('240.0.0.0', 4)
  );
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().replace(/^\[|\]$/g, '').split('%')[0];
  const ver = net.isIP(trimmed);
  if (ver === 4) return isPrivateOrReservedIpv4(trimmed);
  if (ver === 6) {
    const lower = trimmed.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    // IPv4-mapped IPv6 ::ffff:a.b.c.d or hex ::ffff:7f00:0001
    if (lower.startsWith('::ffff:')) {
      const rest = lower.slice(7);
      if (net.isIP(rest) === 4) return isPrivateOrReservedIpv4(rest);
      const hexParts = rest.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIpv4(ipv4);
        }
      }
    }
    // Unique local (fc00::/7 -> fc.. or fd..), link-local (fe80::/10), multicast (ff..)
    if (/^(fc|fd|fe8|fe9|fea|feb|ff)/i.test(lower)) return true;
    return false;
  }
  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned || cleaned.length > 2048 || /[\u0000-\u001F\u007F]/.test(cleaned)) {
    throw new Error('URL is invalid or contains control characters.');
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked URL scheme "${parsed.protocol}" — only http and https are allowed.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are blocked.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    throw new Error('Missing URL hostname.');
  }
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error(`Blocked internal/reserved hostname "${host}".`);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`Blocked private/loopback IP "${host}".`);
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (!records.length) {
    throw new Error(`DNS lookup returned no addresses for "${host}".`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Blocked DNS resolution to private address for "${host}".`);
    }
  }
  return parsed;
}

export interface PinnedPublicTarget {
  url: URL;
  address: string;
  family: 4 | 6;
}

export async function resolveSafePublicTarget(rawUrl: string): Promise<PinnedPublicTarget> {
  const parsed = await assertSafePublicUrl(rawUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    return { url: parsed, address: host, family: net.isIPv6(host) ? 6 : 4 };
  }
  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (!records || records.length === 0) {
    throw new Error(`Unable to resolve DNS for "${host}".`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Blocked DNS resolution to private address for "${host}".`);
    }
  }
  const first = records[0];
  return { url: parsed, address: first.address, family: first.family === 6 ? 6 : 4 };
}

function sendPinnedHttpRequest(
  target: PinnedPublicTarget,
  opts: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  }
): Promise<Response> {
  const isHttps = target.url.protocol === 'https:';
  const port = target.url.port ? Number(target.url.port) : isHttps ? 443 : 80;
  const reqPath = `${target.url.pathname || '/'}${target.url.search || ''}`;
  const rawHost = target.url.hostname.replace(/^\[|\]$/g, '');
  const sniServername = net.isIP(rawHost) ? undefined : rawHost;

  return new Promise<Response>((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(opts.signal.reason instanceof Error ? opts.signal.reason : new Error('Request aborted'));
      return;
    }

    let settled = false;
    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      opts.signal?.removeEventListener('abort', onAbort);
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const transport = isHttps ? https : http;
    const headers: Record<string, string> = {
      ...opts.headers,
      Host: target.url.host,
    };
    if (opts.body !== undefined && !('Content-Length' in headers) && !('content-length' in headers)) {
      headers['Content-Length'] = String(Buffer.byteLength(opts.body));
    }

    const req = transport.request(
      {
        host: target.address,
        port,
        path: reqPath,
        method: opts.method,
        headers,
        ...(isHttps && sniServername ? { servername: sniServername } : {}),
        lookup: ((_hostname: string, lookupOpts: unknown, cb?: unknown) => {
          if (typeof lookupOpts === 'function') {
            (lookupOpts as (err: null, addr: string, fam: number) => void)(null, target.address, target.family);
            return;
          }
          const fn = cb as (err: null, addr: string | Array<{ address: string; family: number }>, fam?: number) => void;
          if (lookupOpts && typeof lookupOpts === 'object' && (lookupOpts as { all?: boolean }).all) {
            fn(null, [{ address: target.address, family: target.family }]);
            return;
          }
          fn(null, target.address, target.family);
        }) as unknown as net.LookupFunction,
      },
      (inRes) => {
        if (settled) {
          inRes.resume();
          return;
        }
        settled = true;
        opts.signal?.removeEventListener('abort', onAbort);

        const status = inRes.statusCode ?? 502;
        const statusText = inRes.statusMessage ?? '';
        const outHeaders = new Headers();
        for (const [k, v] of Object.entries(inRes.headers)) {
          if (v === undefined) continue;
          if (Array.isArray(v)) {
            for (const item of v) outHeaders.append(k, item);
          } else {
            outHeaders.set(k, v);
          }
        }

        const isNullBody =
          opts.method.toUpperCase() === 'HEAD' ||
          status === 101 ||
          status === 204 ||
          status === 205 ||
          status === 304 ||
          (status >= 300 && status < 400);

        if (isNullBody) {
          inRes.resume();
          resolve(new Response(null, { status, statusText, headers: outHeaders }));
          return;
        }

        const webStream = Readable.toWeb(inRes) as unknown as ReadableStream<Uint8Array>;
        resolve(new Response(webStream, { status, statusText, headers: outHeaders }));
      }
    );

    const onAbort = () => {
      const reason = opts.signal?.reason instanceof Error ? opts.signal.reason : new Error('Request aborted');
      req.destroy(reason);
      finishReject(reason);
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    req.on('error', finishReject);
    if (opts.body !== undefined) {
      req.write(opts.body);
    }
    req.end();
  });
}

export interface SsrfNodeRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxRedirects?: number;
  signal?: AbortSignal;
}

/**
 * Node-only SSRF-safe and DNS-rebinding-safe HTTP requester that validates every hop
 * and connects directly to the pinned validated IP address while preserving Host/SNI.
 */
export async function ssrfSafeNodeRequest(
  rawUrl: string,
  options: SsrfNodeRequestOptions = {}
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = options.maxRedirects ?? 5;
  const timeoutMs = options.timeoutMs ?? 20_000;
  let method = (options.method || 'GET').toUpperCase();
  let body = method === 'POST' || method === 'PUT' || method === 'PATCH' ? options.body : undefined;
  let current = await resolveSafePublicTarget(rawUrl);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const hopSignal = options.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs);

    const resp = await sendPinnedHttpRequest(current, {
      method,
      headers: options.headers || {},
      body,
      signal: hopSignal,
    });

    if (resp.status >= 300 && resp.status < 400) {
      await resp.body?.cancel().catch(() => {});
      const location = resp.headers.get('location');
      if (!location || hop >= maxRedirects) {
        throw new Error(`Too many redirects or missing redirect target from ${current.url.toString()}.`);
      }
      if ((resp.status === 301 || resp.status === 302 || resp.status === 303) && method === 'POST') {
        method = 'GET';
        body = undefined;
      }
      const nextUrl = new URL(location, current.url).toString();
      current = await resolveSafePublicTarget(nextUrl);
      continue;
    }

    return { response: resp, finalUrl: current.url.toString() };
  }

  throw new Error('Too many upstream redirects.');
}

export async function ssrfSafeNodeFetch(
  rawUrl: string,
  options: SsrfNodeRequestOptions = {}
): Promise<Response> {
  const { response } = await ssrfSafeNodeRequest(rawUrl, options);
  return response;
}

export async function safePublicFetch(
  rawUrl: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    maxBytes?: number;
    maxRedirects?: number;
  } = {}
): Promise<{ finalUrl: string; status: number; contentType: string; text: string }> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxBytes = options.maxBytes ?? 1_500_000;
  const maxRedirects = options.maxRedirects ?? 3;

  const { response: resp, finalUrl } = await ssrfSafeNodeRequest(rawUrl, {
    method: options.method || 'GET',
    headers: {
      'User-Agent': 'MUXARO-Research/3.0 (+https://muxaro.vercel.app)',
      Accept: 'text/html,application/xhtml+xml,application/json,text/plain;q=0.9,*/*;q=0.5',
      ...(options.headers || {}),
    },
    body: options.method === 'POST' ? options.body : undefined,
    timeoutMs,
    maxRedirects,
  });

  const contentType = resp.headers.get('content-type') || 'text/plain';
  if (!resp.body) {
    return { finalUrl, status: resp.status, contentType, text: '' };
  }

  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
  }

  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return {
    finalUrl,
    status: resp.status,
    contentType,
    text: merged.toString('utf8'),
  };
}

export interface NodeSsrfRelayTarget {
  url: string;
  headers?: Record<string, string>;
}

export interface NodeSsrfRelayHandle {
  inputUrls: string[];
  close: () => Promise<void>;
}

/**
 * Starts an ephemeral loopback HTTP relay backed by `ssrfSafeNodeRequest` so native
 * binaries like FFmpeg never resolve DNS or follow HTTP redirects on GET requests.
 */
export async function startNodeSsrfStreamRelay(
  targets: NodeSsrfRelayTarget[],
  options: { timeoutMs?: number; maxRedirects?: number } = {}
): Promise<NodeSsrfRelayHandle> {
  const token = crypto.randomBytes(16).toString('hex');
  const maxRedirects = options.maxRedirects ?? 5;
  const timeoutMs = options.timeoutMs ?? 25_000;
  const activeControllers = new Set<AbortController>();

  const server = http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('Method Not Allowed');
      return;
    }
    const rawPath = (req.url || '/').split('?')[0];
    const parts = rawPath.split('/').filter(Boolean);
    if (parts.length !== 2 || parts[0] !== token) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    const idx = Number.parseInt(parts[1], 10);
    const slot = Number.isInteger(idx) && idx >= 0 && idx < targets.length ? targets[idx] : undefined;
    if (!slot) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const controller = new AbortController();
    activeControllers.add(controller);
    const cleanup = () => {
      activeControllers.delete(controller);
      if (!controller.signal.aborted) controller.abort();
    };
    req.once('close', cleanup);
    res.once('close', cleanup);

    try {
      const headers: Record<string, string> = {
        'Accept-Encoding': 'identity',
        ...(slot.headers || {}),
      };
      if (typeof req.headers.range === 'string' && req.headers.range) {
        headers.Range = req.headers.range;
      }
      const { response: upstream } = await ssrfSafeNodeRequest(slot.url, {
        method,
        headers,
        maxRedirects,
        timeoutMs,
        signal: controller.signal,
      });
      const resHeaders: Record<string, string> = {};
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = upstream.headers.get(h);
        if (val) resHeaders[h] = val;
      }
      res.writeHead(upstream.status, resHeaders);
      if (method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel().catch(() => {});
        res.end();
        return;
      }
      const readable = Readable.fromWeb(upstream.body as any);
      readable.on('error', () => {
        if (!res.destroyed) res.destroy();
      });
      readable.pipe(res);
    } catch (err: any) {
      if (!res.headersSent) {
        const isSsrf = /Blocked|private|loopback|protocol|Invalid URL/i.test(String(err?.message || ''));
        res.writeHead(isSsrf ? 403 : 502, { 'Content-Type': 'text/plain' });
        res.end(isSsrf ? 'SSRF_BLOCKED' : 'Bad Gateway');
      } else if (!res.destroyed) {
        res.destroy();
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as net.AddressInfo;
  const inputUrls = targets.map((_, idx) => `http://127.0.0.1:${addr.port}/${token}/${idx}`);

  return {
    inputUrls,
    close: async () => {
      for (const c of activeControllers) {
        try { c.abort(); } catch {}
      }
      activeControllers.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
