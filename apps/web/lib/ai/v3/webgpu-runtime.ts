'use client';

import type { ChatToolCall, ChatToolDef, NormalizedChatMessage } from '../server/provider-adapters.ts';

export interface WebGpuAvailability {
  supported: boolean;
  reason?: string;
  adapterDescription?: string;
  deviceMemoryGb?: number;
  supportsF16?: boolean;
  cachedModels: string[];
}

export interface WebGpuProgress {
  progressPct: number;
  text: string;
}

let cachedEngine: any = null;
let loadedModelId: string | null = null;
let loadPromise: Promise<any> | null = null;
let idleUnloadTimer: ReturnType<typeof setTimeout> | null = null;

const WEBGPU_IDLE_UNLOAD_MS = 90_000;

function resetWebGpuIdleTimer() {
  if (idleUnloadTimer) clearTimeout(idleUnloadTimer);
  if (typeof window === 'undefined') return;
  idleUnloadTimer = setTimeout(() => {
    void unloadWebGpuEngine();
  }, WEBGPU_IDLE_UNLOAD_MS);
}

function isWebGpuCrashOrOomError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /device\s*lost|out\s*of\s*memory|oom|allocation|failed\s*to\s*allocate|shader|buffer\s*size|gpu|memory/i.test(
    msg
  );
}

export async function listCachedWebGpuModels(): Promise<string[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  const found = new Set<string>();
  try {
    const keys = await caches.keys();
    for (const k of keys) {
      if (!/webllm|mlc/i.test(k)) continue;
      try {
        const cache = await caches.open(k);
        const reqs = await cache.keys();
        for (const req of reqs) {
          const url = req.url || '';
          const match = url.match(/\/([A-Za-z0-9._-]+-MLC)(?:\/|$)/);
          if (match?.[1]) found.add(match[1]);
        }
      } catch {}
    }
  } catch {}
  return Array.from(found);
}

export async function probeWebGpuAvailability(): Promise<WebGpuAvailability> {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'SSR environment', cachedModels: [] };
  }
  const nav = navigator as any;
  const cachedModels = await listCachedWebGpuModels();

  if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') {
    return {
      supported: false,
      reason: 'WebGPU is not enabled in this browser (use Chromium 113+ on Desktop/Android, or Cloud BYOK).',
      deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
      cachedModels,
    };
  }

  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) {
      return {
        supported: false,
        reason: 'No compatible WebGPU hardware adapter found.',
        deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
        cachedModels,
      };
    }
    const info = adapter.info || {};
    const desc = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ') || 'WebGPU Adapter';
    const supportsF16 = Boolean(adapter.features?.has?.('shader-f16'));
    return {
      supported: true,
      adapterDescription: desc,
      deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
      supportsF16,
      cachedModels,
    };
  } catch (err) {
    return {
      supported: false,
      reason: err instanceof Error ? err.message : 'WebGPU initialization failed.',
      cachedModels,
    };
  }
}

async function resolveCompatibleWebGpuModelId(requestedModelId: string, webllm: any): Promise<string> {
  const modelList: Array<{ model_id?: string; required_features?: string[] }> =
    Array.isArray(webllm?.prebuiltAppConfig?.model_list) ? webllm.prebuiltAppConfig.model_list : [];
  let supportsF16 = true;
  try {
    const adapter = await (navigator as any)?.gpu?.requestAdapter?.();
    if (adapter?.features && typeof adapter.features.has === 'function') {
      supportsF16 = adapter.features.has('shader-f16');
    }
  } catch {}

  const entry = modelList.find((m) => m.model_id === requestedModelId);
  const needsF16 = Boolean(entry?.required_features?.includes('shader-f16') || /f16/i.test(requestedModelId));
  if (!needsF16 || supportsF16) {
    return requestedModelId;
  }

  const f32Candidate = requestedModelId
    .replace(/-q4f16_1-MLC$/i, '-q4f32_1-MLC')
    .replace(/-q0f16-MLC$/i, '-q0f32-MLC');
  const f32Entry = modelList.find((m) => m.model_id === f32Candidate && !m.required_features?.includes('shader-f16'));
  if (f32Entry?.model_id) {
    return f32Entry.model_id;
  }
  const safeFallback = modelList.find(
    (m) => m.model_id === 'SmolLM2-360M-Instruct-q4f32_1-MLC' && !m.required_features?.includes('shader-f16')
  );
  return safeFallback?.model_id || requestedModelId;
}

export async function ensureWebGpuEngine(
  modelId: string,
  onProgress?: (p: WebGpuProgress) => void
): Promise<any> {
  const navMem = typeof navigator !== 'undefined' ? (navigator as any).deviceMemory : undefined;
  if (typeof navMem === 'number' && navMem < 4) {
    throw new Error(
      `Device reports ${navMem} GB RAM (< 4 GB minimum for WebGPU LLM). Switching cleanly to Structured LangGraph (0 MB VRAM).`
    );
  }
  onProgress?.({ progressPct: 1, text: 'Preparing WebGPU runtime…' });
  const webllm = await import('@mlc-ai/web-llm');
  const effectiveModelId = await resolveCompatibleWebGpuModelId(modelId, webllm);

  if (loadPromise) {
    if (loadedModelId === effectiveModelId) {
      return loadPromise;
    }
    // Wait for any in-flight allocation to settle before swapping models
    await loadPromise.catch(() => {});
  }

  if (cachedEngine && loadedModelId === effectiveModelId) {
    onProgress?.({ progressPct: 100, text: `${effectiveModelId} ready.` });
    return cachedEngine;
  }

  if (cachedEngine && loadedModelId !== effectiveModelId) {
    await unloadWebGpuEngine();
  }

  if (effectiveModelId !== modelId) {
    onProgress?.({
      progressPct: 3,
      text: `GPU lacks shader-f16 — switching cleanly to ${effectiveModelId}…`,
    });
  }

  loadedModelId = effectiveModelId;
  loadPromise = (async () => {
    const engine = await webllm.CreateMLCEngine(effectiveModelId, {
      initProgressCallback: (report: { progress?: number; text?: string }) => {
        onProgress?.({
          progressPct: Math.max(1, Math.round((report.progress || 0) * 100)),
          text: String(report.text || 'Loading WebGPU weights…'),
        });
      },
    });
    cachedEngine = engine;
    return engine;
  })();

  try {
    return await loadPromise;
  } catch (err) {
    loadedModelId = null;
    loadPromise = null;
    throw err;
  }
}

export async function unloadWebGpuEngine(): Promise<void> {
  if (idleUnloadTimer) {
    clearTimeout(idleUnloadTimer);
    idleUnloadTimer = null;
  }
  if (cachedEngine && typeof cachedEngine.unload === 'function') {
    await cachedEngine.unload().catch(() => {});
  }
  cachedEngine = null;
  loadedModelId = null;
  loadPromise = null;
}

export async function purgeWebGpuCache(): Promise<void> {
  await unloadWebGpuEngine();
  if (typeof window !== 'undefined' && 'caches' in window) {
    const keys = await caches.keys().catch(() => []);
    for (const k of keys) {
      if (/webllm|mlc/i.test(k)) {
        await caches.delete(k).catch(() => {});
      }
    }
  }
}

function buildCompactToolPrompt(tools: ChatToolDef[]): string {
  if (!tools.length) return '';
  const desc = tools
    .map((t) => `- ${t.name}: ${t.description} | args=${JSON.stringify(t.parameters)}`)
    .join('\n');
  return [
    '\nLOCAL TOOL CALLING PROTOCOL:',
    'When a tool is needed, reply ONLY with a single line block:',
    '<tool_call>{"name":"tool_name","arguments":{...}}</tool_call>',
    'Otherwise answer the user cleanly in Markdown.',
    'AVAILABLE TOOLS:',
    desc,
  ].join('\n');
}

export function extractInlineToolCall(text: string): { cleanText: string; toolCalls?: ChatToolCall[] } {
  const collected: ChatToolCall[] = [];
  let cleanText = text;
  let seq = 1;

  const parseToolPayload = (rawJson: string): ChatToolCall | null => {
    try {
      const parsed = JSON.parse(rawJson.trim()) as {
        name?: string;
        arguments?: Record<string, unknown>;
        function?: { name?: string; arguments?: Record<string, unknown> | string };
      };
      const fnName = parsed?.name || parsed?.function?.name;
      if (!fnName) return null;
      let rawArgs = parsed?.arguments ?? parsed?.function?.arguments ?? {};
      if (typeof rawArgs === 'string') {
        try {
          rawArgs = JSON.parse(rawArgs);
        } catch {
          rawArgs = {};
        }
      }
      return {
        id: `call_local_${Date.now()}_${seq++}`,
        name: String(fnName),
        arguments: rawArgs && typeof rawArgs === 'object' ? rawArgs : {},
      };
    } catch {
      return null;
    }
  };

  // 1. Primary XML <tool_call>{...}</tool_call> tags (supports multi-tool outputs)
  const tagRegex = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
  for (const m of text.matchAll(tagRegex)) {
    const call = parseToolPayload(m[1]);
    if (call) {
      collected.push(call);
      cleanText = cleanText.replace(m[0], '');
    }
  }

  // 2. Fallback: Markdown fenced JSON block containing { "name": "...", "arguments": ... }
  if (collected.length === 0) {
    const fenceRegex = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/gi;
    for (const m of text.matchAll(fenceRegex)) {
      if (!/"name"\s*:/.test(m[1])) continue;
      const call = parseToolPayload(m[1]);
      if (call) {
        collected.push(call);
        cleanText = cleanText.replace(m[0], '');
      }
    }
  }

  return {
    cleanText: cleanText.trim(),
    ...(collected.length > 0 ? { toolCalls: collected } : {}),
  };
}

export async function runWebGpuChatTurn(params: {
  modelId: string;
  systemPrompt: string;
  messages: NormalizedChatMessage[];
  tools: ChatToolDef[];
  onToken?: (partial: string) => void;
  onLoadProgress?: (p: WebGpuProgress) => void;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  toolCalls?: ChatToolCall[];
  engineLabel: string;
}> {
  if (params.signal?.aborted) {
    throw new DOMException('Generation aborted.', 'AbortError');
  }
  const engine = await ensureWebGpuEngine(params.modelId, params.onLoadProgress);
  const fullSystem = `${params.systemPrompt}${buildCompactToolPrompt(params.tools)}`;

  const formattedMessages = [
    { role: 'system', content: fullSystem },
    ...params.messages.map((m) => ({
      role: m.role === 'tool' ? 'user' : m.role,
      content:
        m.role === 'tool'
          ? `[TOOL RESULT (${m.toolName || 'tool'})]: ${m.content}`
          : m.toolCalls?.length
            ? `<tool_call>${JSON.stringify({ name: m.toolCalls[0].name, arguments: m.toolCalls[0].arguments })}</tool_call>`
            : m.content,
    })),
  ];

  const onAbort = () => {
    try {
      engine.interruptGenerate?.();
    } catch {}
  };
  params.signal?.addEventListener('abort', onAbort, { once: true });

  const totalPromptChars = formattedMessages.reduce((acc, m) => acc + m.content.length, 0);
  const safeMaxTokens = totalPromptChars > 4_800 ? 900 : 1200;

  let acc = '';
  try {
    const chunks = await engine.chat.completions.create({
      messages: formattedMessages,
      temperature: 0.25,
      max_tokens: safeMaxTokens,
      stream: true,
    });

    for await (const chunk of chunks) {
      if (params.signal?.aborted) {
        throw new DOMException('Generation stopped by user.', 'AbortError');
      }
      const delta = chunk?.choices?.[0]?.delta?.content || '';
      if (delta) {
        acc += delta;
        if (!acc.includes('<tool_call>')) {
          params.onToken?.(acc);
        }
      }
    }
    resetWebGpuIdleTimer();
  } catch (err) {
    if (isWebGpuCrashOrOomError(err)) {
      // Immediately release GPU buffers if WebGPU ran out of memory or lost the adapter
      await unloadWebGpuEngine().catch(() => {});
    }
    throw err;
  } finally {
    params.signal?.removeEventListener('abort', onAbort);
  }

  const parsed = extractInlineToolCall(acc);
  return {
    text: parsed.cleanText,
    toolCalls: parsed.toolCalls,
    engineLabel: `WebGPU (${params.modelId.split('-Instruct')[0]})`,
  };
}
