import { getRuntimePlatform, isDesktopApp, isCapacitorApp } from '@/lib/native-bridge';
import { maskPromptWithPiiMap, unmaskResponseWithPiiMap } from './pii-detector';
import { buildGroundedSystemAndUserPrompt } from './prompt-guard';
import {
  buildTier0ExtractiveAnswer,
  isBroadDocumentRequest,
  queryRagSpace,
  queryRagSpaceHybrid,
  workspaceRagCache,
} from './local-rag';
import {
  PROVIDER_DEFAULT_MODELS,
  loadAiV3Settings,
  loadClientByokKey,
  recordAiDiagnosticSnapshot,
  resolveAiHttpOrigin,
  saveAiV3Settings,
  saveCachedDiscoveredModels,
  type AiProviderId,
} from './v3/settings-store';
import { extractInlineToolCall, probeWebGpuAvailability, runWebGpuChatTurn } from './v3/webgpu-runtime';
import { streamProviderChat, type ChatToolCall, type ChatToolDef, type NormalizedChatMessage } from './server/provider-adapters';
import type { ReActTurnResponse } from './v3/agent-loop';
import type { AiConnectionState, AiEngineMode, AiRuntimeStatus, CitationRef, RagSpaceIndex } from './types';

const LAN_MESH_STORAGE_KEY = 'muxaro_lan_mesh_url_v1';
const PREFERRED_MODE_KEY = 'muxaro_ai_mode_v1';

export function getSavedLanMeshUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(LAN_MESH_STORAGE_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setSavedLanMeshUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(LAN_MESH_STORAGE_KEY, clean);
    else localStorage.removeItem(LAN_MESH_STORAGE_KEY);
  } catch {}
}

export function getSavedAiMode(): AiEngineMode {
  if (typeof window === 'undefined') return 'tier0-offline';
  try {
    const v = localStorage.getItem(PREFERRED_MODE_KEY) as AiEngineMode | null;
    return v || 'tier0-offline';
  } catch {
    return 'tier0-offline';
  }
}

export function setSavedAiMode(mode: AiEngineMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFERRED_MODE_KEY, mode);
  } catch {}
}

async function nativeOrBrowserFetchJson(
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data: any; rawText: string; latencyMs: number }> {
  const started = performance.now();
  const timeoutMs = options.timeoutMs ?? 2500;
  const method = (options.method || 'GET').toUpperCase();

  // Route cleartext local/LAN HTTP requests inside Capacitor Android through Java MuxaroAiPlugin
  // to bypass WebView HTTPS Mixed Content blocks while still enforcing RFC1918/loopback security.
  const plugin = isCapacitorApp() ? window.Capacitor?.Plugins?.MuxaroAi : undefined;
  if (plugin?.localHttpRequest && (url.startsWith('http://') || isCapacitorApp())) {
    try {
      const res = await plugin.localHttpRequest({
        url,
        method,
        headers: options.headers || {},
        body: options.body,
        timeoutMs,
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      const rawText = String(res?.body || '');
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {}
      return {
        ok: Boolean(res?.ok),
        status: Number(res?.status || 0),
        data,
        rawText,
        latencyMs,
      };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: null,
        rawText: err instanceof Error ? err.message : 'Network unreachable.',
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
      };
    }
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method,
      headers: options.headers,
      body: options.body,
      signal: ac.signal,
      cache: 'no-store',
    });
    const rawText = await resp.text().catch(() => '');
    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {}
    return {
      ok: resp.ok,
      status: resp.status,
      data,
      rawText,
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      rawText: err instanceof Error ? err.message : 'Connection failed.',
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeLocalAiEndpoint(
  baseUrl: string,
  pin?: string
): Promise<{
  kind: 'muxaro-mesh' | 'ollama' | 'lm-studio' | 'unknown';
  reachable: boolean;
  models: string[];
  latencyMs: number;
  error?: string;
  meshRuntime?: Partial<AiRuntimeStatus>;
}> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (!clean) {
    return { kind: 'unknown', reachable: false, models: [], latencyMs: 0, error: 'Endpoint URL is empty.' };
  }

  const headers: Record<string, string> = {};
  if (pin) headers['X-Muxaro-Pin'] = pin;

  const isOllamaDefaultPort = /:11434(?:$|\/)/.test(clean);
  const isLmStudioDefaultPort = /:1234(?:$|\/)/.test(clean);

  // 1) Try MUXARO Desktop LAN Mesh runtime endpoint only when not targeting native Ollama/LM Studio ports
  if (!isOllamaDefaultPort && !isLmStudioDefaultPort) {
    const meshRes = await nativeOrBrowserFetchJson(`${clean}/api/v1/ai/runtime`, { headers, timeoutMs: 1800 });
    if (meshRes.ok && meshRes.data?.ok && meshRes.data?.data) {
      const d = meshRes.data.data;
      const models: string[] = [
        ...(Array.isArray(d.ollamaModels) ? d.ollamaModels : []),
        ...(Array.isArray(d.lmStudioModels) ? d.lmStudioModels : []),
      ];
      return {
        kind: 'muxaro-mesh',
        reachable: true,
        models: Array.from(new Set(models)),
        latencyMs: meshRes.latencyMs,
        meshRuntime: d,
      };
    }
    if (meshRes.status === 401 || meshRes.status === 403) {
      return {
        kind: 'muxaro-mesh',
        reachable: true,
        models: [],
        latencyMs: meshRes.latencyMs,
        error: 'LAN Mesh PIN mismatch or required.',
      };
    }
    // Port/host refused TCP connection (status === 0): abort immediately rather than spamming more routes
    if (meshRes.status === 0) {
      return {
        kind: 'unknown',
        reachable: false,
        models: [],
        latencyMs: meshRes.latencyMs,
        error: `Unreachable at ${clean} — check Wi-Fi, host IP, port, or firewall.`,
      };
    }
  }

  // 2) Try Ollama `/api/tags`
  if (!isLmStudioDefaultPort) {
    const ollamaRes = await nativeOrBrowserFetchJson(`${clean}/api/tags`, { timeoutMs: 1600 });
    if (ollamaRes.ok && Array.isArray(ollamaRes.data?.models)) {
      const models = ollamaRes.data.models.map((m: any) => String(m.name || m.model || '')).filter(Boolean);
      return {
        kind: 'ollama',
        reachable: true,
        models,
        latencyMs: ollamaRes.latencyMs,
        error: models.length === 0 ? 'Ollama reachable, no models pulled yet.' : undefined,
      };
    }
    if (ollamaRes.status === 0) {
      return {
        kind: 'unknown',
        reachable: false,
        models: [],
        latencyMs: ollamaRes.latencyMs,
        error: `Unreachable at ${clean} — check Wi-Fi, host IP, port, or firewall.`,
      };
    }
  }

  // 3) Try LM Studio / OpenAI-compatible `/v1/models`
  const lmRes = await nativeOrBrowserFetchJson(`${clean}/v1/models`, { timeoutMs: 1600 });
  if (lmRes.ok && Array.isArray(lmRes.data?.data)) {
    const models = lmRes.data.data.map((m: any) => String(m.id || '')).filter(Boolean);
    return {
      kind: 'lm-studio',
      reachable: true,
      models,
      latencyMs: lmRes.latencyMs,
      error: models.length === 0 ? 'LM Studio reachable, load a model in LM Studio first.' : undefined,
    };
  }

  return {
    kind: 'unknown',
    reachable: false,
    models: [],
    latencyMs: lmRes.latencyMs,
    error: `Unreachable at ${clean} — check Wi-Fi, host IP, port, or firewall.`,
  };
}

type DetectedLocalEngine = {
  kind: 'ollama' | 'lm-studio';
  url: string;
  models: string[];
};

let cachedDetectedLocalEngine: DetectedLocalEngine | null = null;
let loopbackNegativeUntil = 0;
let inFlightRuntimeDetect: Promise<AiRuntimeStatus> | null = null;
let cachedRuntimeStatusSnapshot: { prefKey: string; ts: number; status: AiRuntimeStatus } | null = null;

async function probeLoopbackLocalEngines(force = false): Promise<{
  ollama: { reachable: boolean; url: string; models: string[]; latencyMs: number };
  lmStudio: { reachable: boolean; url: string; models: string[]; latencyMs: number };
}> {
  if (!force && Date.now() < loopbackNegativeUntil) {
    return {
      ollama: { reachable: false, url: 'http://127.0.0.1:11434', models: [], latencyMs: 0 },
      lmStudio: { reachable: false, url: 'http://127.0.0.1:1234', models: [], latencyMs: 0 },
    };
  }

  // On localhost web dev, probe via Node server route so stopped daemons never spam ERR_CONNECTION_REFUSED in browser console
  if (
    typeof window !== 'undefined' &&
    !isDesktopApp() &&
    !isCapacitorApp() &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    try {
      const origin = resolveAiHttpOrigin();
      const srv = await fetch(`${origin}/api/v1/ai/local-probe`, { cache: 'no-store' });
      if (srv.ok) {
        const data: any = await srv.json().catch(() => null);
        if (data?.ok && data.ollama && data.lmStudio) {
          if (!data.ollama.reachable && !data.lmStudio.reachable) {
            loopbackNegativeUntil = Date.now() + 60_000;
          } else {
            loopbackNegativeUntil = 0;
          }
          return { ollama: data.ollama, lmStudio: data.lmStudio };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  const [ollRes, lmRes] = await Promise.all([
    probeLocalAiEndpoint('http://127.0.0.1:11434'),
    probeLocalAiEndpoint('http://127.0.0.1:1234'),
  ]);

  const ollama =
    ollRes.reachable && (ollRes.kind === 'ollama' || ollRes.models.length > 0)
      ? { reachable: true, url: 'http://127.0.0.1:11434', models: ollRes.models, latencyMs: ollRes.latencyMs }
      : { reachable: false, url: 'http://127.0.0.1:11434', models: [] as string[], latencyMs: 0 };

  const lmStudio =
    lmRes.reachable && (lmRes.kind === 'lm-studio' || lmRes.models.length > 0)
      ? { reachable: true, url: 'http://127.0.0.1:1234', models: lmRes.models, latencyMs: lmRes.latencyMs }
      : { reachable: false, url: 'http://127.0.0.1:1234', models: [] as string[], latencyMs: 0 };

  if (!ollama.reachable && !lmStudio.reachable) {
    loopbackNegativeUntil = Date.now() + 60_000;
  } else {
    loopbackNegativeUntil = 0;
  }

  return { ollama, lmStudio };
}

export async function detectAiRuntimeStatus(options?: {
  force?: boolean;
  probeLoopback?: boolean;
}): Promise<AiRuntimeStatus> {
  const settings = loadAiV3Settings();
  const lanMeshUrl = getSavedLanMeshUrl();
  const customLocalUrl = settings.customLocalEngineUrl?.trim().replace(/\/+$/, '') || '';
  const prefKey = `${settings.runtimePreference}|${lanMeshUrl}|${customLocalUrl}|${Boolean(options?.probeLoopback)}`;

  if (
    !options?.force &&
    cachedRuntimeStatusSnapshot &&
    cachedRuntimeStatusSnapshot.prefKey === prefKey &&
    Date.now() - cachedRuntimeStatusSnapshot.ts < 25_000
  ) {
    return cachedRuntimeStatusSnapshot.status;
  }

  if (!options?.force && inFlightRuntimeDetect) {
    return inFlightRuntimeDetect;
  }

  const runProbe = async (): Promise<AiRuntimeStatus> => {
    const platform = getRuntimePlatform();
    const preferredMode = getSavedAiMode();
    const byokLocal = await loadClientByokKey().catch(() => null);
    const webgpu = await probeWebGpuAvailability().catch(() => ({ supported: false, cachedModels: [] }));

    const base: AiRuntimeStatus & { webgpuSupported?: boolean; webgpuAdapter?: string } = {
      mode: preferredMode,
      platform,
      ollamaAvailable: false,
      ollamaModels: [],
      llamaServerAvailable: false,
      lmStudioAvailable: false,
      lmStudioModels: [],
      lanMeshEnabled: false,
      lanMeshUrl: lanMeshUrl || undefined,
      byokConfigured: Boolean(byokLocal?.apiKey),
      byokProvider: byokLocal?.provider,
      androidNativeTts: false,
      androidLocalSlmReady: false,
      webgpuSupported: webgpu.supported,
      webgpuAdapter: 'adapterDescription' in webgpu ? webgpu.adapterDescription : undefined,
      connectionState: 'not_configured',
      lastCheckedAt: Date.now(),
    };

    if (isDesktopApp() && window.muxaroDesktop?.localPort) {
      try {
        const res = await nativeOrBrowserFetchJson(
          `http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/runtime`,
          { timeoutMs: 3200 }
        );
        if (res.ok && res.data?.ok && res.data.data) {
          const d = res.data.data;
          const anyLocal = Boolean(d.ollamaAvailable || d.lmStudioAvailable || d.llamaServerAvailable);
          const byokConfigured = Boolean(d.byokConfigured || byokLocal?.apiKey);
          return {
            ...base,
            ...d,
            byokConfigured,
            byokProvider: d.byokProvider || byokLocal?.provider,
            mode: preferredMode,
            platform,
            lastLatencyMs: res.latencyMs,
            connectionState: anyLocal || byokConfigured || webgpu.supported ? 'connected' : 'not_configured',
          };
        }
      } catch {}
    }

    if (isCapacitorApp()) {
      try {
        const plugin = window.Capacitor?.Plugins?.MuxaroAi;
        if (plugin?.getCapabilities) {
          const caps = await plugin.getCapabilities();
          base.androidNativeTts = Boolean(caps?.ttsReady);
          base.androidLocalSlmReady = Boolean(caps?.slmReady);
          base.byokConfigured = Boolean(caps?.byokConfigured || byokLocal?.apiKey);
          base.byokProvider = (caps?.byokProvider || base.byokProvider) as AiRuntimeStatus['byokProvider'];
          base.totalRamMb = caps?.totalRamMb;
        }
      } catch {}
    }

    // Probe user-configured LAN Mesh or custom Ollama/LM Studio URL only when explicitly configured
    // (or skip localhost scanning when WebGPU / BYOK / Tier-0 / unconfigured Auto is active)
    const lanTarget =
      settings.runtimePreference === 'webgpu-local' ||
      settings.runtimePreference === 'byok-cloud' ||
      settings.runtimePreference === 'tier0-offline'
        ? ''
        : lanMeshUrl || customLocalUrl;
    const shouldAutoProbeLoopback =
      Boolean(options?.probeLoopback) || settings.runtimePreference === 'desktop-ollama';

    if (lanTarget) {
      const probed = await probeLocalAiEndpoint(lanTarget, settings.lanMeshPin);
      base.lastLatencyMs = probed.latencyMs;
      if (probed.reachable) {
        base.lanMeshReachable = true;
        base.lanMeshModels = probed.models;
        base.lanMeshError = probed.error;
        if (probed.kind === 'muxaro-mesh' && probed.meshRuntime) {
          base.ollamaAvailable = Boolean(probed.meshRuntime.ollamaAvailable);
          base.ollamaModels = probed.meshRuntime.ollamaModels || [];
          base.lmStudioAvailable = Boolean(probed.meshRuntime.lmStudioAvailable);
          base.lmStudioModels = probed.meshRuntime.lmStudioModels || [];
          base.activeLocalModel = probed.meshRuntime.activeLocalModel || probed.models[0];
          base.lanMeshEnabled = true;
        } else if (probed.kind === 'ollama') {
          base.ollamaAvailable = probed.models.length > 0;
          base.ollamaModels = probed.models;
          base.ollamaUrl = lanTarget;
          base.activeLocalModel = probed.models[0];
          if (probed.models.length > 0) {
            cachedDetectedLocalEngine = { kind: 'ollama', url: lanTarget, models: probed.models };
          }
        } else if (probed.kind === 'lm-studio') {
          base.lmStudioAvailable = probed.models.length > 0;
          base.lmStudioModels = probed.models;
          base.lmStudioUrl = lanTarget;
          base.activeLocalModel = probed.models[0];
          if (probed.models.length > 0) {
            cachedDetectedLocalEngine = { kind: 'lm-studio', url: lanTarget, models: probed.models };
          }
        }
        base.connectionState = probed.error ? 'model_unavailable' : 'connected';
        return base;
      }
      base.lanMeshReachable = false;
      base.lanMeshError = probed.error;
      base.lastError = probed.error;
      base.connectionState = 'unreachable';
    } else if (
      shouldAutoProbeLoopback &&
      platform === 'web' &&
      typeof window !== 'undefined' &&
      (window.location.protocol === 'http:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      const { ollama: oll, lmStudio: lm } = await probeLoopbackLocalEngines(Boolean(options?.force));
      if (oll.reachable) {
        base.ollamaAvailable = oll.models.length > 0;
        base.ollamaModels = oll.models;
        base.ollamaUrl = oll.url;
        base.activeLocalModel = oll.models[0];
        base.lastLatencyMs = oll.latencyMs;
        if (oll.models.length > 0) {
          cachedDetectedLocalEngine = { kind: 'ollama', url: oll.url, models: oll.models };
        }
      }
      if (lm.reachable) {
        base.lmStudioAvailable = lm.models.length > 0;
        base.lmStudioModels = lm.models;
        base.lmStudioUrl = lm.url;
        base.activeLocalModel = base.activeLocalModel || lm.models[0];
        base.lastLatencyMs = base.lastLatencyMs || lm.latencyMs;
        if (!cachedDetectedLocalEngine && lm.models.length > 0) {
          cachedDetectedLocalEngine = { kind: 'lm-studio', url: lm.url, models: lm.models };
        }
      }
    }

    if (base.ollamaAvailable || base.lmStudioAvailable || base.byokConfigured || webgpu.supported) {
      base.connectionState = 'connected';
    }
    return base;
  };

  inFlightRuntimeDetect = runProbe();
  try {
    const resolved = await inFlightRuntimeDetect;
    cachedRuntimeStatusSnapshot = { prefKey, ts: Date.now(), status: resolved };
    return resolved;
  } finally {
    inFlightRuntimeDetect = null;
  }
}

export async function testAiProviderConnection(params: {
  target: 'local-lan' | 'cloud-byok';
  provider?: AiProviderId;
  apiKey?: string;
  endpointUrl?: string;
  pin?: string;
}): Promise<{
  ok: boolean;
  connectionState: AiConnectionState;
  latencyMs: number;
  models: string[];
  endpoint: string;
  error?: string;
}> {
  if (params.target === 'local-lan') {
    if (isDesktopApp() && window.muxaroDesktop?.localPort && !params.endpointUrl?.trim()) {
      const started = performance.now();
      const rt = await detectAiRuntimeStatus();
      const latencyMs = rt.lastLatencyMs || Math.max(1, Math.round(performance.now() - started));
      const models = Array.from(new Set([...(rt.ollamaModels || []), ...(rt.lmStudioModels || [])]));
      const ok = Boolean(rt.ollamaAvailable || rt.lmStudioAvailable || rt.llamaServerAvailable);
      const err = ok
        ? undefined
        : 'Ollama (:11434), LM Studio (:1234), and llama-server (:8080) did not respond on this PC.';
      const state: AiConnectionState = ok ? 'connected' : 'unreachable';
      recordAiDiagnosticSnapshot({
        providerLabel: rt.ollamaAvailable ? 'Ollama (Local PC)' : rt.lmStudioAvailable ? 'LM Studio (Local PC)' : 'Local PC AI',
        endpoint: rt.ollamaUrl || rt.lmStudioUrl || 'http://127.0.0.1:11434',
        selectedModel: models[0] || 'None',
        connectionState: state,
        latencyMs,
        lastCheckedAt: Date.now(),
        availableModels: models,
        lastError: err,
      });
      return {
        ok,
        connectionState: state,
        latencyMs,
        models,
        endpoint: rt.ollamaUrl || rt.lmStudioUrl || 'http://127.0.0.1:11434',
        error: err,
      };
    }

    const endpoint = (params.endpointUrl || getSavedLanMeshUrl() || loadAiV3Settings().customLocalEngineUrl || '').trim();
    const res = await probeLocalAiEndpoint(endpoint, params.pin ?? loadAiV3Settings().lanMeshPin);
    const state: AiConnectionState = !res.reachable
      ? 'unreachable'
      : res.error?.includes('PIN')
        ? 'auth_failed'
        : res.models.length === 0
          ? 'model_unavailable'
          : 'connected';
    recordAiDiagnosticSnapshot({
      providerLabel: res.kind === 'muxaro-mesh' ? 'PC Wi-Fi AI Mesh' : res.kind === 'lm-studio' ? 'LM Studio' : 'Ollama',
      endpoint: endpoint || 'Not configured',
      selectedModel: res.models[0] || 'None',
      connectionState: state,
      latencyMs: res.latencyMs,
      lastCheckedAt: Date.now(),
      availableModels: res.models,
      lastError: res.error,
    });
    return {
      ok: state === 'connected',
      connectionState: state,
      latencyMs: res.latencyMs,
      models: res.models,
      endpoint: endpoint || 'Not configured',
      error: res.error,
    };
  }

  // Cloud BYOK Connection & Live Model Discovery
  const stored = await loadClientByokKey().catch(() => null);
  const provider: AiProviderId = params.provider || stored?.provider || loadAiV3Settings().provider;
  const apiKey = (params.apiKey || stored?.apiKey || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      connectionState: 'not_configured',
      latencyMs: 0,
      models: PROVIDER_DEFAULT_MODELS[provider],
      endpoint: provider,
      error: `Enter a ${provider.toUpperCase()} API key first.`,
    };
  }

  let endpoint = '';
  let headers: Record<string, string> = {};
  if (provider === 'gemini') {
    endpoint = 'https://generativelanguage.googleapis.com/v1beta/models';
    headers = { 'x-goog-api-key': apiKey };
  } else if (provider === 'anthropic') {
    endpoint = 'https://api.anthropic.com/v1/models';
    headers = {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      ...(typeof window !== 'undefined' ? { 'anthropic-dangerous-direct-browser-access': 'true' } : {}),
    };
  } else if (provider === 'openrouter') {
    endpoint = 'https://openrouter.ai/api/v1/models';
    headers = { Authorization: `Bearer ${apiKey}` };
  } else if (provider === 'groq') {
    endpoint = 'https://api.groq.com/openai/v1/models';
    headers = { Authorization: `Bearer ${apiKey}` };
  } else {
    endpoint = 'https://api.openai.com/v1/models';
    headers = { Authorization: `Bearer ${apiKey}` };
  }

  const res = await nativeOrBrowserFetchJson(endpoint, { method: 'GET', headers, timeoutMs: 6500 });
  let discovered: string[] = [];
  if (res.ok && res.data) {
    if (provider === 'gemini' && Array.isArray(res.data.models)) {
      discovered = res.data.models
        .filter((m: any) => !Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
        .map((m: any) => String(m.name || '').replace(/^models\//, ''))
        .filter((id: string) => id.includes('gemini'))
        .slice(0, 24);
    } else if (Array.isArray(res.data.data)) {
      discovered = res.data.data
        .map((m: any) => String(m.id || ''))
        .filter(Boolean)
        .slice(0, 30);
    }
  }

  if (discovered.length > 0) {
    saveCachedDiscoveredModels(provider, discovered);
    const curSettings = loadAiV3Settings();
    if (curSettings.provider === provider && (!curSettings.model || !discovered.includes(curSettings.model))) {
      saveAiV3Settings({ model: discovered[0] });
    }
  }
  const finalModels = discovered.length > 0 ? discovered : PROVIDER_DEFAULT_MODELS[provider];

  let state: AiConnectionState = 'connected';
  let errorMsg: string | undefined;
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      state = 'auth_failed';
      errorMsg = `${provider.toUpperCase()} rejected this API key (HTTP ${res.status}).`;
    } else if (res.status === 429) {
      state = 'rate_limited';
      errorMsg = `${provider.toUpperCase()} rate limit reached (HTTP 429).`;
    } else if (res.status === 0) {
      state = 'unreachable';
      errorMsg = `Could not reach ${provider.toUpperCase()} (${res.rawText || 'network timeout'}).`;
    } else {
      state = 'unreachable';
      errorMsg = `${provider.toUpperCase()} HTTP ${res.status}: ${res.data?.error?.message || res.rawText.slice(0, 160)}`;
    }
  }

  recordAiDiagnosticSnapshot({
    providerLabel: provider.toUpperCase(),
    endpoint,
    selectedModel: loadAiV3Settings().model,
    connectionState: state,
    latencyMs: res.latencyMs,
    lastCheckedAt: Date.now(),
    availableModels: finalModels,
    lastError: errorMsg,
  });

  return {
    ok: res.ok,
    connectionState: state,
    latencyMs: res.latencyMs,
    models: finalModels,
    endpoint,
    error: errorMsg,
  };
}

function parseSseDataPayload(
  rawJson: string,
  maskMap: Record<string, string>,
  onToken: ((partial: string) => void) | undefined,
  state: { acc: string; reasoning: string; toolCalls: ChatToolCall[]; engineLabel?: string; usage?: ReActTurnResponse['usage'] }
): boolean {
  if (!rawJson || rawJson === '[DONE]') return false;
  let evt: Record<string, unknown>;
  try {
    evt = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return false;
  }

  if (evt.error) {
    throw new Error(String(evt.error));
  }
  if (typeof evt.reasoning === 'string') state.reasoning += evt.reasoning;
  if (typeof evt.token === 'string') {
    state.acc += evt.token;
    const shown = Object.keys(maskMap).length > 0 ? unmaskResponseWithPiiMap(state.acc, maskMap) : state.acc;
    onToken?.(shown);
  } else if (
    evt.message &&
    typeof evt.message === 'object' &&
    typeof (evt.message as { content?: unknown }).content === 'string'
  ) {
    // Direct Ollama NDJSON compatibility
    state.acc += (evt.message as { content: string }).content;
    const shown = Object.keys(maskMap).length > 0 ? unmaskResponseWithPiiMap(state.acc, maskMap) : state.acc;
    onToken?.(shown);
  }
  if (Array.isArray(evt.toolCalls)) {
    state.toolCalls.push(...(evt.toolCalls as ChatToolCall[]));
  }
  if (evt.usage) state.usage = evt.usage as ReActTurnResponse['usage'];
  if (evt.done) {
    if (typeof evt.answer === 'string' && !state.acc) state.acc = evt.answer;
    if (typeof evt.engineLabel === 'string') state.engineLabel = evt.engineLabel;
    return true;
  }
  return false;
}

async function consumeUnifiedSseStream(
  resp: Response,
  maskMap: Record<string, string>,
  onToken?: (partial: string) => void
): Promise<ReActTurnResponse> {
  if (!resp.body) throw new Error('Missing stream body.');
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  const state = {
    acc: '',
    reasoning: '',
    toolCalls: [] as ChatToolCall[],
    engineLabel: undefined as string | undefined,
    usage: undefined as ReActTurnResponse['usage'] | undefined,
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() || '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(':') || line.startsWith('event:')) continue;
      const payload = line.startsWith('data:') ? line.slice(5).trim() : line;
      parseSseDataPayload(payload, maskMap, onToken, state);
    }
  }

  const tail = buf.trim();
  if (tail && !tail.startsWith(':') && !tail.startsWith('event:')) {
    const payload = tail.startsWith('data:') ? tail.slice(5).trim() : tail;
    parseSseDataPayload(payload, maskMap, onToken, state);
  }

  const finalText = Object.keys(maskMap).length > 0 ? unmaskResponseWithPiiMap(state.acc, maskMap) : state.acc;
  return {
    text: finalText,
    reasoning: state.reasoning || undefined,
    toolCalls: state.toolCalls.length ? state.toolCalls : undefined,
    engineLabel: state.engineLabel,
    usage: state.usage,
  };
}

async function streamViaCapacitorNativeHttp(params: {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
  maskMap: Record<string, string>;
  onToken?: (partial: string) => void;
  signal?: AbortSignal;
}): Promise<ReActTurnResponse> {
  const plugin = window.Capacitor?.Plugins?.MuxaroAi;
  if (!plugin?.streamLocalHttpChat) {
    throw new Error('Native streaming bridge unavailable.');
  }
  const streamId = `cap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const state = {
    acc: '',
    reasoning: '',
    toolCalls: [] as ChatToolCall[],
    engineLabel: undefined as string | undefined,
    usage: undefined as ReActTurnResponse['usage'] | undefined,
  };

  return await new Promise<ReActTurnResponse>(async (resolve, reject) => {
    let listenerHandle: { remove?: () => Promise<void> } | null = null;
    const cleanup = () => {
      void listenerHandle?.remove?.().catch(() => {});
      params.signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      void plugin.cancelLocalHttpStream?.({ streamId }).catch(() => {});
      cleanup();
      reject(new DOMException('Generation stopped by user.', 'AbortError'));
    };
    params.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      listenerHandle = await plugin.addListener('localAiStreamChunk', (ev: any) => {
        if (ev?.streamId !== streamId) return;
        if (ev.error) {
          cleanup();
          reject(new Error(String(ev.error)));
          return;
        }
        if (typeof ev.line === 'string') {
          const line = ev.line.trim();
          if (line && !line.startsWith(':') && !line.startsWith('event:')) {
            const payload = line.startsWith('data:') ? line.slice(5).trim() : line;
            try {
              parseSseDataPayload(payload, params.maskMap, params.onToken, state);
            } catch (e) {
              cleanup();
              reject(e);
              return;
            }
          }
        }
        if (ev.done) {
          cleanup();
          const finalText =
            Object.keys(params.maskMap).length > 0 ? unmaskResponseWithPiiMap(state.acc, params.maskMap) : state.acc;
          resolve({
            text: finalText,
            reasoning: state.reasoning || undefined,
            toolCalls: state.toolCalls.length ? state.toolCalls : undefined,
            engineLabel: state.engineLabel,
            usage: state.usage,
          });
        }
      });

      await plugin.streamLocalHttpChat({
        streamId,
        url: params.url,
        headers: params.headers,
        body: JSON.stringify(params.body),
        timeoutMs: 60000,
      });
    } catch (err) {
      cleanup();
      reject(err);
    }
  });
}

async function formatHttpFailure(resp: Response, fallbackLabel: string): Promise<string> {
  const errJson = await resp.json().catch(() => null);
  const rawMsg = errJson?.message || errJson?.error?.message || errJson?.error || '';
  if (resp.status === 401 || resp.status === 403) {
    return `${fallbackLabel} authentication failed (HTTP ${resp.status}). Check your API key or pairing PIN.`;
  }
  if (resp.status === 429) {
    const retryAfter = resp.headers.get('retry-after');
    return `${fallbackLabel} quota/rate limit hit (HTTP 429${retryAfter ? `, retry after ${retryAfter}s` : ''}).`;
  }
  return rawMsg ? `${fallbackLabel}: ${String(rawMsg)}` : `${fallbackLabel} returned HTTP ${resp.status}.`;
}

async function streamDirectOllamaChat(params: {
  baseUrl: string;
  model: string;
  systemPrompt: string;
  messages: NormalizedChatMessage[];
  tools?: ChatToolDef[];
  maskMap: Record<string, string>;
  onToken?: (partial: string) => void;
  signal?: AbortSignal;
}): Promise<ReActTurnResponse> {
  const cleanUrl = params.baseUrl.replace(/\/+$/, '');
  const formattedTools = (params.tools || []).map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
  const mappedMessages = [
    ...(params.systemPrompt ? [{ role: 'system', content: params.systemPrompt }] : []),
    ...params.messages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'tool',
          ...(m.toolName ? { tool_name: m.toolName } : {}),
          content: m.content,
        };
      }
      if (m.role === 'assistant' && m.toolCalls?.length) {
        return {
          role: 'assistant',
          content: m.content || '',
          tool_calls: m.toolCalls.map((tc) => ({
            function: {
              name: tc.name,
              arguments: tc.arguments,
            },
          })),
        };
      }
      return { role: m.role, content: m.content };
    }),
  ];

  const sendOllamaReq = (withTools: boolean) =>
    fetch(`${cleanUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        model: params.model,
        stream: true,
        messages: mappedMessages,
        ...(withTools && formattedTools.length > 0 ? { tools: formattedTools } : {}),
      }),
    });

  let resp = await sendOllamaReq(formattedTools.length > 0);
  // Some lightweight Ollama modelfiles return HTTP 400 if `tools` is supplied; retry cleanly without `tools`
  if (!resp.ok && resp.status === 400 && formattedTools.length > 0) {
    resp = await sendOllamaReq(false);
  }

  if (!resp.ok || !resp.body) {
    const msg = await formatHttpFailure(resp, `Ollama (${params.model})`);
    throw new Error(msg);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let acc = '';
  const nativeToolCalls: ChatToolCall[] = [];
  let seq = 1;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed);
        const token = parsed?.message?.content;
        if (typeof token === 'string' && token) {
          acc += token;
          if (!acc.includes('<tool_call>')) {
            params.onToken?.(unmaskResponseWithPiiMap(acc, params.maskMap));
          }
        }
        const chunkCalls = parsed?.message?.tool_calls;
        if (Array.isArray(chunkCalls)) {
          for (const tc of chunkCalls) {
            const fnName = tc?.function?.name;
            if (!fnName) continue;
            let rawArgs = tc.function.arguments ?? {};
            if (typeof rawArgs === 'string') {
              try {
                rawArgs = JSON.parse(rawArgs);
              } catch {
                rawArgs = {};
              }
            }
            nativeToolCalls.push({
              id: `call_ollama_${Date.now()}_${seq++}`,
              name: String(fnName),
              arguments: rawArgs && typeof rawArgs === 'object' ? rawArgs : {},
            });
          }
        }
      } catch {}
    }
  }

  const unmasked = unmaskResponseWithPiiMap(acc, params.maskMap);
  const inlineParsed = nativeToolCalls.length === 0 ? extractInlineToolCall(unmasked) : { cleanText: unmasked };
  return {
    text: inlineParsed.cleanText,
    toolCalls: nativeToolCalls.length > 0 ? nativeToolCalls : inlineParsed.toolCalls || [],
    engineLabel: `Ollama (${params.model})`,
  };
}

async function streamDirectOpenAiCompatChat(params: {
  baseUrl: string;
  model: string;
  systemPrompt: string;
  messages: NormalizedChatMessage[];
  tools?: ChatToolDef[];
  maskMap: Record<string, string>;
  onToken?: (partial: string) => void;
  signal?: AbortSignal;
}): Promise<ReActTurnResponse> {
  const cleanUrl = params.baseUrl.replace(/\/+$/, '');
  const formattedTools = (params.tools || []).map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
  const bodyMessages = [
    ...(params.systemPrompt ? [{ role: 'system', content: params.systemPrompt }] : []),
    ...params.messages.map((m) => ({
      role: m.role === 'tool' ? 'user' : m.role,
      content: m.content,
    })),
  ];
  const sendCompatReq = (withTools: boolean) =>
    fetch(`${cleanUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        model: params.model,
        stream: true,
        messages: bodyMessages,
        ...(withTools && formattedTools.length > 0 ? { tools: formattedTools } : {}),
      }),
    });

  let resp = await sendCompatReq(formattedTools.length > 0);
  if (!resp.ok && resp.status === 400 && formattedTools.length > 0) {
    resp = await sendCompatReq(false);
  }
  if (!resp.ok || !resp.body) {
    const msg = await formatHttpFailure(resp, `LM Studio (${params.model})`);
    throw new Error(msg);
  }
  const result = await consumeUnifiedSseStream(resp, params.maskMap, params.onToken);
  return {
    ...result,
    engineLabel: result.engineLabel || `LM Studio (${params.model})`,
  };
}

/**
 * Unified single ReAct model turn across:
 * 1) Desktop EXE local server (`Ollama / LM Studio / safeStorage BYOK`)
 * 2) Direct browser loopback / LAN Ollama (`:11434`) & LM Studio (`:1234`) or PC Wi-Fi AI Mesh
 * 3) Direct Cloud BYOK (with `/api/v1/ai/chat` proxy + seamless browser fallback)
 * 4) Browser WebGPU local SLM (`@mlc-ai/web-llm`)
 */
export async function executeUnifiedModelTurn(params: {
  mode: AiEngineMode;
  modelName?: string;
  systemPrompt: string;
  messages: NormalizedChatMessage[];
  tools: ChatToolDef[];
  maskPii?: boolean;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
  onToken?: (partial: string) => void;
  onWebGpuProgress?: (pct: number, text: string) => void;
  signal?: AbortSignal;
}): Promise<ReActTurnResponse> {
  const startedAt = performance.now();
  const settings = loadAiV3Settings();
  const byok = await loadClientByokKey().catch(() => null);
  let maskMap: Record<string, string> = {};
  let preparedMessages = params.messages;

  if (params.maskPii) {
    preparedMessages = params.messages.map((m) => {
      if (m.role !== 'user' || !m.content) return m;
      const masked = maskPromptWithPiiMap(m.content);
      maskMap = { ...maskMap, ...masked.tokenMap };
      return { ...m, content: masked.sanitizedText };
    });
  }

  const savedLanUrl = getSavedLanMeshUrl() || settings.customLocalEngineUrl?.trim().replace(/\/+$/, '');
  const forceWebGpuLocal =
    settings.runtimePreference === 'webgpu-local' && params.mode !== 'lan-mesh' && params.mode !== 'byok-cloud';
  const explicitLocalOff =
    forceWebGpuLocal || params.mode === 'tier0-offline' || settings.runtimePreference === 'tier0-offline';
  let localBase =
    explicitLocalOff
      ? ''
      : params.mode === 'lan-mesh' && savedLanUrl
        ? savedLanUrl
        : isDesktopApp() && window.muxaroDesktop?.localPort
          ? `http://127.0.0.1:${window.muxaroDesktop.localPort}`
          : (settings.runtimePreference === 'desktop-ollama' || params.mode === 'local-slm') && savedLanUrl
            ? savedLanUrl
            : '';

  // Auto-resolve local Ollama / LM Studio only when desktop-ollama is selected
  let autoDetectedDirect: DetectedLocalEngine | null = null;
  if (
    !explicitLocalOff &&
    !localBase &&
    params.mode !== 'byok-cloud' &&
    settings.runtimePreference === 'desktop-ollama'
  ) {
    if (cachedDetectedLocalEngine?.models.length) {
      autoDetectedDirect = cachedDetectedLocalEngine;
    } else if (
      typeof window !== 'undefined' &&
      (window.location.protocol === 'http:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      const { ollama, lmStudio } = await probeLoopbackLocalEngines().catch(() => ({
        ollama: { reachable: false, url: '', models: [] as string[], latencyMs: 0 },
        lmStudio: { reachable: false, url: '', models: [] as string[], latencyMs: 0 },
      }));
      if (ollama.reachable && ollama.models.length > 0) {
        autoDetectedDirect = { kind: 'ollama', url: ollama.url, models: ollama.models };
        cachedDetectedLocalEngine = autoDetectedDirect;
      } else if (lmStudio.reachable && lmStudio.models.length > 0) {
        autoDetectedDirect = { kind: 'lm-studio', url: lmStudio.url, models: lmStudio.models };
        cachedDetectedLocalEngine = autoDetectedDirect;
      }
    }
  }

  // 0. Direct browser connection to Ollama (:11434) or LM Studio (:1234)
  if (autoDetectedDirect && !localBase && (params.mode === 'local-slm' || settings.runtimePreference === 'desktop-ollama' || settings.runtimePreference === 'auto')) {
    const chosenModel = params.modelName || settings.localModelName || autoDetectedDirect.models[0];
    const directRes =
      autoDetectedDirect.kind === 'ollama'
        ? await streamDirectOllamaChat({
            baseUrl: autoDetectedDirect.url,
            model: chosenModel,
            systemPrompt: params.systemPrompt,
            messages: preparedMessages,
            tools: params.tools,
            maskMap,
            onToken: params.onToken,
            signal: params.signal,
          })
        : await streamDirectOpenAiCompatChat({
            baseUrl: autoDetectedDirect.url,
            model: chosenModel,
            systemPrompt: params.systemPrompt,
            messages: preparedMessages,
            tools: params.tools,
            maskMap,
            onToken: params.onToken,
            signal: params.signal,
          });
    recordAiDiagnosticSnapshot({
      providerLabel: autoDetectedDirect.kind === 'ollama' ? 'Ollama (Local)' : 'LM Studio (Local)',
      endpoint: autoDetectedDirect.url,
      selectedModel: chosenModel,
      connectionState: 'connected',
      latencyMs: Math.round(performance.now() - startedAt),
      lastCheckedAt: Date.now(),
      availableModels: autoDetectedDirect.models,
    });
    return directRes;
  }

  // 1. Desktop EXE or explicit LAN Mesh / custom URL (automatically routes Ollama/LM Studio native protocols when needed)
  let shouldFallbackToWebGpu = false;
  if (localBase && (params.mode !== 'byok-cloud' || isDesktopApp())) {
    const lastUser = [...preparedMessages].reverse().find((m) => m.role === 'user')?.content || '';
    const isLanRemote = localBase === savedLanUrl && !isDesktopApp();
    const isNativeLlmPort = /:(?:11434|1234|8080)(?:$|\/)/.test(localBase);

    if ((isLanRemote || isNativeLlmPort) && !isCapacitorApp()) {
      const isLoopbackTarget = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/?$/i.test(localBase);
      let probedKind: Awaited<ReturnType<typeof probeLocalAiEndpoint>> | null = null;
      if (isLoopbackTarget) {
        const lp = await probeLoopbackLocalEngines().catch(() => null);
        if (lp?.ollama.reachable) {
          probedKind = {
            kind: 'ollama',
            reachable: true,
            models: lp.ollama.models,
            latencyMs: lp.ollama.latencyMs,
          };
        } else if (lp?.lmStudio.reachable) {
          probedKind = {
            kind: 'lm-studio',
            reachable: true,
            models: lp.lmStudio.models,
            latencyMs: lp.lmStudio.latencyMs,
          };
        }
      } else {
        probedKind = await probeLocalAiEndpoint(localBase, settings.lanMeshPin).catch(() => null);
      }

      if (probedKind?.reachable && probedKind.kind === 'ollama') {
        const chosenModel = params.modelName || settings.localModelName || probedKind.models[0];
        if (!chosenModel) throw new Error('Ollama is reachable, but no models are pulled yet.');
        return await streamDirectOllamaChat({
          baseUrl: localBase,
          model: chosenModel,
          systemPrompt: params.systemPrompt,
          messages: preparedMessages,
          tools: params.tools,
          maskMap,
          onToken: params.onToken,
          signal: params.signal,
        });
      }
      if (probedKind?.reachable && probedKind.kind === 'lm-studio') {
        const chosenModel = params.modelName || settings.localModelName || probedKind.models[0];
        if (!chosenModel) throw new Error('LM Studio is reachable, load a model in LM Studio first.');
        return await streamDirectOpenAiCompatChat({
          baseUrl: localBase,
          model: chosenModel,
          systemPrompt: params.systemPrompt,
          messages: preparedMessages,
          tools: params.tools,
          maskMap,
          onToken: params.onToken,
          signal: params.signal,
        });
      }
      if (isNativeLlmPort) {
        throw new Error(
          `No local AI server reachable at ${localBase}. Start Ollama/LM Studio or switch to Local AI model.`
        );
      }
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (isLanRemote && settings.lanMeshPin) {
      headers['X-Muxaro-Pin'] = settings.lanMeshPin;
    }

    const reqBody = {
      mode: params.mode,
      model:
        params.modelName ||
        (params.mode === 'byok-cloud' ? settings.model || PROVIDER_DEFAULT_MODELS[settings.provider][0] : ''),
      systemPrompt: params.systemPrompt,
      userPrompt: lastUser,
      messages: preparedMessages,
      tools: params.tools,
    };

    const streamUrl = `${localBase}/api/v1/ai/chat/stream`;
    let desktopLocalErr: Error | null = null;
    try {
      let turnResult: ReActTurnResponse;
      if (isCapacitorApp() && streamUrl.startsWith('http://')) {
        turnResult = await streamViaCapacitorNativeHttp({
          url: streamUrl,
          headers,
          body: reqBody,
          maskMap,
          onToken: params.onToken,
          signal: params.signal,
        });
      } else {
        const resp = await fetch(streamUrl, {
          method: 'POST',
          headers,
          signal: params.signal,
          body: JSON.stringify(reqBody),
        });
        if (!resp.ok) {
          const msg = await formatHttpFailure(resp, isLanRemote ? 'PC Wi-Fi AI Mesh' : 'Desktop AI');
          recordAiDiagnosticSnapshot({
            providerLabel: isLanRemote ? 'PC Wi-Fi AI Mesh' : 'Desktop Local AI',
            endpoint: streamUrl,
            selectedModel: String(reqBody.model || 'local'),
            connectionState: resp.status === 401 || resp.status === 403 ? 'auth_failed' : 'unreachable',
            latencyMs: Math.round(performance.now() - startedAt),
            lastCheckedAt: Date.now(),
            availableModels: [],
            lastError: msg,
          });
          throw new Error(msg);
        }
        turnResult = await consumeUnifiedSseStream(resp, maskMap, params.onToken);
      }

      recordAiDiagnosticSnapshot({
        providerLabel: turnResult.engineLabel || 'Local AI',
        endpoint: streamUrl,
        selectedModel: String(reqBody.model || 'local'),
        connectionState: 'connected',
        latencyMs: Math.round(performance.now() - startedAt),
        lastCheckedAt: Date.now(),
        availableModels: [],
      });
      return turnResult;
    } catch (err) {
      desktopLocalErr = err instanceof Error ? err : new Error(String(err));
      const noLocalServer = /No local AI server reachable|no chat models are pulled/i.test(desktopLocalErr.message);
      if (
        !isLanRemote &&
        params.mode === 'local-slm' &&
        settings.runtimePreference === 'auto' &&
        noLocalServer
      ) {
        const gpuCheck = await probeWebGpuAvailability().catch(() => ({ supported: false }));
        if (gpuCheck.supported) {
          shouldFallbackToWebGpu = true;
        }
      }
      if (!shouldFallbackToWebGpu) {
        throw desktopLocalErr;
      }
    }
  }

  // 2. Cloud BYOK OR explicit Trial Proxy (NEVER fire unrequested cloud trial or BYOK on explicit Private/Local modes)
  const explicitLocalOnly =
    shouldFallbackToWebGpu ||
    params.mode === 'tier0-offline' ||
    params.mode === 'lan-mesh' ||
    (params.mode === 'local-slm' &&
      (settings.runtimePreference === 'desktop-ollama' ||
        settings.runtimePreference === 'webgpu-local' ||
        settings.runtimePreference === 'lan-mesh' ||
        settings.runtimePreference === 'tier0-offline')) ||
    (params.mode !== 'byok-cloud' &&
      (settings.runtimePreference === 'tier0-offline' ||
        settings.runtimePreference === 'desktop-ollama' ||
        settings.runtimePreference === 'webgpu-local' ||
        settings.runtimePreference === 'lan-mesh'));

  const shouldTryCloudProxy =
    !explicitLocalOnly &&
    (params.mode === 'byok-cloud' ||
      settings.runtimePreference === 'byok-cloud' ||
      Boolean(byok?.apiKey) ||
      (settings.runtimePreference === 'auto' && settings.allowPublicTrialFallback));

  if (shouldTryCloudProxy) {
    const provider = byok?.provider || settings.provider;
    const model = params.modelName || settings.model || PROVIDER_DEFAULT_MODELS[provider][0];
    const origin = resolveAiHttpOrigin();
    const endpoint = `${origin}/api/v1/ai/chat`;
    const maxTokens = settings.reasoningEffort === 'deep' ? 4096 : 2400;

    let proxyResp: Response | null = null;
    try {
      proxyResp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(byok?.apiKey ? { 'x-muxaro-byok': byok.apiKey } : {}),
        },
        signal: params.signal,
        body: JSON.stringify({
          provider,
          model,
          systemPrompt: params.systemPrompt,
          messages: preparedMessages,
          tools: params.tools,
          maxTokens,
          ...(params.jsonMode ? { jsonMode: true } : {}),
          ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
        }),
      });
    } catch {
      proxyResp = null;
    }

    if (proxyResp?.ok) {
      const out = await consumeUnifiedSseStream(proxyResp, maskMap, params.onToken);
      recordAiDiagnosticSnapshot({
        providerLabel: `${provider.toUpperCase()} Cloud`,
        endpoint,
        selectedModel: model,
        connectionState: 'connected',
        latencyMs: Math.round(performance.now() - startedAt),
        lastCheckedAt: Date.now(),
        availableModels: [],
      });
      return out;
    }

    // Direct browser fallback when `/api/v1/ai/chat` is unavailable or returns an error and user has a BYOK key
    if (byok?.apiKey) {
      let acc = '';
      let reasoning = '';
      let engineLabel = `${provider.toUpperCase()} (${model})`;
      let toolCalls: ChatToolCall[] = [];
      let usage: ReActTurnResponse['usage'];

      await streamProviderChat({
        request: {
          provider,
          model,
          systemPrompt: params.systemPrompt,
          messages: preparedMessages,
          tools: params.tools,
          maxTokens,
          ...(params.jsonMode ? { jsonMode: true } : {}),
          ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
        },
        apiKey: byok.apiKey,
        signal: params.signal,
        onChunk: (chunk) => {
          if (chunk.reasoning) reasoning += chunk.reasoning;
          if (chunk.token) {
            acc += chunk.token;
            params.onToken?.(unmaskResponseWithPiiMap(acc, maskMap));
          }
          if (chunk.toolCalls?.length) toolCalls = chunk.toolCalls;
          if (chunk.engineLabel) engineLabel = chunk.engineLabel;
          if (chunk.usage) usage = chunk.usage;
        },
      });

      recordAiDiagnosticSnapshot({
        providerLabel: `${provider.toUpperCase()} Direct`,
        endpoint: `direct:${provider}`,
        selectedModel: model,
        connectionState: 'connected',
        latencyMs: Math.round(performance.now() - startedAt),
        lastCheckedAt: Date.now(),
        availableModels: [],
      });
      return {
        text: unmaskResponseWithPiiMap(acc, maskMap),
        ...(reasoning ? { reasoning: unmaskResponseWithPiiMap(reasoning, maskMap) } : {}),
        toolCalls,
        engineLabel,
        ...(usage ? { usage } : {}),
      };
    }

    const msg = proxyResp
      ? await formatHttpFailure(proxyResp, `${provider.toUpperCase()} (${model})`)
      : `Could not reach ${provider.toUpperCase()} (${model}). Check your API key and network connection.`;
    recordAiDiagnosticSnapshot({
      providerLabel: `${provider.toUpperCase()} Cloud`,
      endpoint,
      selectedModel: model,
      connectionState:
        proxyResp?.status === 401 || proxyResp?.status === 403
          ? 'auth_failed'
          : proxyResp?.status === 429
            ? 'rate_limited'
            : 'unreachable',
      latencyMs: Math.round(performance.now() - startedAt),
      lastCheckedAt: Date.now(),
      availableModels: [],
      lastError: msg,
    });
    if (params.mode === 'byok-cloud' || settings.runtimePreference === 'byok-cloud') {
      throw new Error(msg);
    }
  }

  // 3. Browser WebGPU Local SLM (`@mlc-ai/web-llm`) — opt-in only to prevent high-VRAM browser crashes
  if (settings.runtimePreference === 'webgpu-local') {
    const gpuAvail = await probeWebGpuAvailability();
    if (gpuAvail.supported) {
      return await runWebGpuChatTurn({
        modelId: settings.webgpuModelId,
        systemPrompt: params.systemPrompt,
        messages: preparedMessages,
        tools: params.tools,
        onToken: params.onToken,
        onLoadProgress: (p) => params.onWebGpuProgress?.(p.progressPct, p.text),
        signal: params.signal,
      });
    }
    throw new Error(gpuAvail.reason || 'Browser WebGPU is unavailable on this device.');
  }

  if (settings.runtimePreference === 'lan-mesh' || params.mode === 'lan-mesh') {
    throw new Error('PC Wi-Fi AI address is not configured or unreachable. Verify IP, port, and 6-digit PIN in Engine Settings.');
  }

  throw new Error(
    'No generative AI engine is active. Connect Ollama/LM Studio, pair your PC Wi-Fi AI address, enable WebGPU Local SLM, or add a Cloud API Key in Engine Settings.'
  );
}

export async function runGroundedRagAnswer(params: {
  index: RagSpaceIndex;
  question: string;
  mode: AiEngineMode;
  modelName?: string;
}): Promise<{
  answer: string;
  citations: CitationRef[];
  usedEngineLabel: string;
  piiMaskedCount: number;
  cacheHit?: boolean;
}> {
  const { index, question, mode, modelName } = params;
  const cacheFingerprint = index.fingerprint || index.spaceId;
  const cacheKey = `${mode}:${modelName || 'default'}:${question}`;
  const cached = workspaceRagCache.get(cacheFingerprint, cacheKey);
  if (cached) {
    return {
      answer: cached.answer,
      citations: cached.citations,
      usedEngineLabel: `${cached.engineLabel} (cached)`,
      piiMaskedCount: 0,
      cacheHit: true,
    };
  }

  const isBroadAnalysis = isBroadDocumentRequest(question);
  // Broad asks need representative document passages, not lexical matches for
  // words such as "analyze" or "PDF" that may never appear in the file.
  const retrievalQuestion = isBroadAnalysis ? '' : question;
  const citations = await queryRagSpaceHybrid(index, retrievalQuestion, 8).catch(() => queryRagSpace(index, retrievalQuestion, 8));
  const groundedQuestion = isBroadAnalysis
    ? `Analyze the attached document and summarize its purpose, key points, important details, and any clear conclusions. Use only the supplied document passages and cite page numbers. Original request: ${question}`
    : question;

  if (mode === 'tier0-offline' || !citations.length) {
    const { buildStructuredDocumentReport } = await import('./v3/structured-langgraph.ts');
    const structured = buildStructuredDocumentReport({
      index,
      question: groundedQuestion,
      citations,
    });
    if (!structured.insufficientEvidence) {
      workspaceRagCache.set(cacheFingerprint, cacheKey, {
        answer: structured.markdown,
        citations: structured.citations,
        engineLabel: 'LangGraph Structured AI (0 MB VRAM)',
        createdAt: Date.now(),
      });
    }
    return {
      answer: structured.markdown,
      citations: structured.citations,
      usedEngineLabel: 'LangGraph Structured AI (0 MB VRAM)',
      piiMaskedCount: 0,
    };
  }

  const maskPii = mode === 'byok-cloud';
  const promptPack = buildGroundedSystemAndUserPrompt(groundedQuestion, citations);
  const piiCount = maskPii ? Object.keys(maskPromptWithPiiMap(promptPack.userPrompt).tokenMap).length : 0;

  try {
    const res = await executeUnifiedModelTurn({
      mode,
      modelName,
      systemPrompt: promptPack.systemPrompt,
      messages: [{ role: 'user', content: promptPack.userPrompt }],
      tools: [],
      maskPii,
    });
    const finalText = res.text ? res.text.trim() : '';
    if (finalText) {
      const usedEngineLabel = res.engineLabel || 'MUXARO AI';
      workspaceRagCache.set(cacheFingerprint, cacheKey, {
        answer: finalText,
        citations,
        engineLabel: usedEngineLabel,
        createdAt: Date.now(),
      });
      return {
        answer: finalText,
        citations,
        usedEngineLabel,
        piiMaskedCount: piiCount,
      };
    }
  } catch {
    // Grounded RAG falls back cleanly to local extractive snippets when no generative engine answers
  }

  const fallback = buildTier0ExtractiveAnswer(index, groundedQuestion, citations);
  return {
    ...fallback,
    usedEngineLabel: 'Tier-0 Offline Engine',
    piiMaskedCount: 0,
  };
}
