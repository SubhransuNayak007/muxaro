import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

interface LocalEngineProbe {
  reachable: boolean;
  url: string;
  models: string[];
  latencyMs: number;
}

async function probeTarget(url: string, path: string, kind: 'ollama' | 'lm-studio'): Promise<LocalEngineProbe> {
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 850);
  try {
    const res = await fetch(`${url}${path}`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { reachable: false, url, models: [], latencyMs: 0 };
    }
    const json: any = await res.json().catch(() => null);
    const models: string[] =
      kind === 'ollama' && Array.isArray(json?.models)
        ? json.models.map((m: any) => String(m?.name || m?.model || '')).filter(Boolean)
        : kind === 'lm-studio' && Array.isArray(json?.data)
          ? json.data.map((m: any) => String(m?.id || '')).filter(Boolean)
          : [];
    return {
      reachable: true,
      url,
      models,
      latencyMs: Math.max(1, Date.now() - t0),
    };
  } catch {
    clearTimeout(timer);
    return { reachable: false, url, models: [], latencyMs: 0 };
  }
}

/**
 * Server-side local LLM loopback probe so browser clients avoid red DevTools
 * ERR_CONNECTION_REFUSED console logs when Ollama (:11434) or LM Studio (:1234)
 * is stopped. Disabled on serverless hosts (Vercel/Lambda).
 */
export async function GET() {
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY === 'true') {
    return NextResponse.json(
      {
        ok: true,
        ollama: { reachable: false, url: 'http://127.0.0.1:11434', models: [], latencyMs: 0 },
        lmStudio: { reachable: false, url: 'http://127.0.0.1:1234', models: [], latencyMs: 0 },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const [ollama, lmStudio] = await Promise.all([
    probeTarget('http://127.0.0.1:11434', '/api/tags', 'ollama'),
    probeTarget('http://127.0.0.1:1234', '/v1/models', 'lm-studio'),
  ]);

  return NextResponse.json(
    { ok: true, ollama, lmStudio },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
