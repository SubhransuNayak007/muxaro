'use client';

import { getRuntimePlatform, isCapacitorApp, isDesktopApp } from '@/lib/native-bridge';
import type { AiProviderId } from '../server/provider-adapters.ts';
import type { AiConnectionState } from '../types';

export type { AiProviderId };

export type AiRuntimePreference =
  | 'auto'
  | 'webgpu-local'
  | 'desktop-ollama'
  | 'lan-mesh'
  | 'byok-cloud'
  | 'tier0-offline';

export type KeyPersistenceMode = 'session' | 'device-encrypted';

export interface MuxaroAiV3Settings {
  runtimePreference: AiRuntimePreference;
  provider: AiProviderId;
  model: string;
  localModelName?: string;
  keyPersistence: KeyPersistenceMode;
  webgpuModelId: string;
  customLocalEngineUrl: string;
  lanMeshPin: string;
  reasoningEffort: 'quick' | 'deep';
  autonomyMaxTurns: number;
  allowPublicTrialFallback: boolean;
  dreamingEnabled: boolean;
  skillsAutoLearn: boolean;
  mcpServers: Array<{
    id: string;
    name: string;
    url: string;
    enabled: boolean;
    pinnedToolHashes?: Record<string, string>;
  }>;
}

export interface AiDiagnosticSnapshot {
  providerLabel: string;
  endpoint: string;
  selectedModel: string;
  connectionState: AiConnectionState;
  latencyMs?: number;
  lastSuccessAt?: number;
  lastCheckedAt: number;
  availableModels: string[];
  lastError?: string;
}

const SETTINGS_SLOT = 'muxaro_ai_v3_settings_v1';
const SESSION_BYOK_SLOT = 'muxaro_ai_v3_session_byok';
const ENCRYPTED_BYOK_SLOT = 'muxaro_ai_v3_enc_byok';
const DEVICE_SALT_SLOT = 'muxaro_ai_v3_device_salt';
const DIAGNOSTICS_SLOT = 'muxaro_ai_diagnostics_v1';
const DISCOVERED_MODELS_SLOT = 'muxaro_ai_discovered_models_v1';

export const DEFAULT_AI_V3_SETTINGS: MuxaroAiV3Settings = {
  runtimePreference: 'auto',
  provider: 'gemini',
  model: 'gemini-2.5-flash',
  localModelName: '',
  keyPersistence: 'session',
  webgpuModelId: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  customLocalEngineUrl: '',
  lanMeshPin: '',
  reasoningEffort: 'quick',
  autonomyMaxTurns: 8,
  allowPublicTrialFallback: false,
  dreamingEnabled: true,
  skillsAutoLearn: true,
  mcpServers: [],
};

export const PROVIDER_DEFAULT_MODELS: Record<AiProviderId, string[]> = {
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro'],
  openai: ['gpt-4o-mini', 'gpt-4.1', 'o3-mini'],
  anthropic: ['claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest'],
  openrouter: ['google/gemini-2.5-flash', 'anthropic/claude-3.5-sonnet', 'deepseek/deepseek-r1'],
  groq: ['llama-3.3-70b-versatile', 'qwen-qwq-32b'],
};

export function loadAiV3Settings(): MuxaroAiV3Settings {
  if (typeof window === 'undefined') return { ...DEFAULT_AI_V3_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_SLOT);
    if (!raw) return { ...DEFAULT_AI_V3_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<MuxaroAiV3Settings>;
    return {
      ...DEFAULT_AI_V3_SETTINGS,
      ...parsed,
      customLocalEngineUrl: String(parsed.customLocalEngineUrl || ''),
      lanMeshPin: String(parsed.lanMeshPin || ''),
      mcpServers: Array.isArray(parsed.mcpServers) ? parsed.mcpServers : [],
    };
  } catch {
    return { ...DEFAULT_AI_V3_SETTINGS };
  }
}

export function saveAiV3Settings(partialOrFull: Partial<MuxaroAiV3Settings>): void {
  if (typeof window === 'undefined') return;
  try {
    const merged: MuxaroAiV3Settings = { ...loadAiV3Settings(), ...partialOrFull };
    localStorage.setItem(SETTINGS_SLOT, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('muxaro:ai-settings-changed', { detail: merged }));
  } catch {}
}

export function loadAiDiagnosticSnapshot(): AiDiagnosticSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(DIAGNOSTICS_SLOT);
    return raw ? (JSON.parse(raw) as AiDiagnosticSnapshot) : null;
  } catch {
    return null;
  }
}

export function recordAiDiagnosticSnapshot(snap: AiDiagnosticSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = loadAiDiagnosticSnapshot();
    const merged: AiDiagnosticSnapshot = {
      ...snap,
      lastSuccessAt:
        snap.connectionState === 'connected'
          ? snap.lastSuccessAt || Date.now()
          : prev?.lastSuccessAt,
    };
    localStorage.setItem(DIAGNOSTICS_SLOT, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('muxaro:ai-diagnostics-changed', { detail: merged }));
  } catch {}
}

export function getCachedDiscoveredModels(providerKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(DISCOVERED_MODELS_SLOT);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    return Array.isArray(map[providerKey]) ? map[providerKey] : [];
  } catch {
    return [];
  }
}

export function saveCachedDiscoveredModels(providerKey: string, models: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(DISCOVERED_MODELS_SLOT);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    map[providerKey] = models.slice(0, 60);
    localStorage.setItem(DISCOVERED_MODELS_SLOT, JSON.stringify(map));
  } catch {}
}

export const WEBGPU_RECOMMENDED_MODELS = [
  {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 0.5B (Ultra-Fast · ~380 MB)',
    minRamGb: 4,
    notes: 'Fastest download & startup across Windows/Android WebGPU without requiring shader-f16.',
  },
  {
    id: 'SmolLM2-360M-Instruct-q4f16_1-MLC',
    label: 'SmolLM2 360M (Tiny · ~250 MB)',
    minRamGb: 2,
    notes: 'Smallest footprint for quick local offline chat (auto-switches to q4f32 when needed).',
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 1.5B (Balanced · ~950 MB)',
    minRamGb: 4,
    notes: 'Better quality for formatting, ReAct routing, and doc Q&A on laptops.',
  },
  {
    id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 3B (Pro · ~1.9 GB)',
    minRamGb: 8,
    notes: 'Higher reasoning and multi-tool planning quality for desktop WebGPU GPUs.',
  },
] as const;

function getOrCreateDeviceMaterial(): string {
  let salt = localStorage.getItem(DEVICE_SALT_SLOT);
  if (!salt) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    salt = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_SALT_SLOT, salt);
  }
  return `${salt}|${navigator.userAgent.slice(0, 40)}|muxaro-v3`;
}

async function deriveWebAesKey(): Promise<CryptoKey> {
  const material = new TextEncoder().encode(getOrCreateDeviceMaterial());
  const baseKey = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveKey']);
  const fixedSalt = new TextEncoder().encode('muxaro-byok-aes-gcm-v3');
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fixedSalt, iterations: 25000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function saveClientByokKey(
  provider: AiProviderId,
  apiKey: string,
  persistence: KeyPersistenceMode = loadAiV3Settings().keyPersistence
): Promise<void> {
  if (typeof window === 'undefined') return;
  const clean = apiKey.trim();

  if (isDesktopApp() && window.muxaroDesktop?.localPort) {
    await fetch(`http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/byok`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, apiKey: clean }),
    }).catch(() => {});
  } else if (isCapacitorApp()) {
    await window.Capacitor?.Plugins?.MuxaroAi?.saveByokKey?.({
      provider,
      apiKey: clean,
    }).catch(() => {});
  }

  if (!clean) {
    try {
      sessionStorage.removeItem(SESSION_BYOK_SLOT);
      localStorage.removeItem(ENCRYPTED_BYOK_SLOT);
    } catch {}
    return;
  }

  if (persistence === 'device-encrypted' && window.crypto?.subtle) {
    // Store AES-GCM encrypted payload (or Android Keystore on APK) without leaving extra plaintext in sessionStorage
    try {
      sessionStorage.removeItem(SESSION_BYOK_SLOT);
      const iv = new Uint8Array(12);
      crypto.getRandomValues(iv);
      const key = await deriveWebAesKey();
      const ct = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(JSON.stringify({ provider, apiKey: clean }))
      );
      localStorage.setItem(
        ENCRYPTED_BYOK_SLOT,
        JSON.stringify({ v: 1, iv: Array.from(iv), ct: Array.from(new Uint8Array(ct)) })
      );
    } catch {}
  } else {
    try {
      localStorage.removeItem(ENCRYPTED_BYOK_SLOT);
      sessionStorage.setItem(SESSION_BYOK_SLOT, JSON.stringify({ provider, apiKey: clean }));
    } catch {}
  }
}

export async function loadClientByokKey(): Promise<{ provider: AiProviderId; apiKey: string } | null> {
  if (typeof window === 'undefined') return null;

  try {
    const sess = sessionStorage.getItem(SESSION_BYOK_SLOT);
    if (sess) {
      const p = JSON.parse(sess) as { provider?: AiProviderId; apiKey?: string };
      if (p.apiKey && p.provider) return { provider: p.provider, apiKey: p.apiKey };
    }
  } catch {}

  try {
    const raw = localStorage.getItem(ENCRYPTED_BYOK_SLOT);
    if (raw && window.crypto?.subtle) {
      const pack = JSON.parse(raw) as { iv?: number[]; ct?: number[] };
      if (Array.isArray(pack.iv) && Array.isArray(pack.ct)) {
        const key = await deriveWebAesKey();
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: new Uint8Array(pack.iv) },
          key,
          new Uint8Array(pack.ct)
        );
        const parsed = JSON.parse(new TextDecoder().decode(plain)) as {
          provider?: AiProviderId;
          apiKey?: string;
        };
        if (parsed.apiKey && parsed.provider) {
          return { provider: parsed.provider, apiKey: parsed.apiKey };
        }
      }
    }
  } catch {}

  if (isCapacitorApp()) {
    try {
      const nativeRes = await window.Capacitor?.Plugins?.MuxaroAi?.getByokKey?.();
      if (nativeRes?.configured && nativeRes?.apiKey) {
        return {
          provider: (nativeRes.provider || 'gemini') as AiProviderId,
          apiKey: String(nativeRes.apiKey),
        };
      }
    } catch {}
  }

  return null;
}

export async function probeByokConfiguredAsync(): Promise<{ configured: boolean; provider?: AiProviderId }> {
  if (typeof window === 'undefined') return { configured: false };
  const client = await loadClientByokKey().catch(() => null);
  if (client?.apiKey) {
    return { configured: true, provider: client.provider };
  }
  if (isDesktopApp() && window.muxaroDesktop?.localPort) {
    try {
      const res = await fetch(`http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/byok/status`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.configured) {
          return { configured: true, provider: (json.provider || 'gemini') as AiProviderId };
        }
      }
    } catch {}
  }
  return { configured: false };
}

export function hasClientByokKeySync(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      sessionStorage.getItem(SESSION_BYOK_SLOT) || localStorage.getItem(ENCRYPTED_BYOK_SLOT)
    );
  } catch {
    return false;
  }
}

export function resolveAiHttpOrigin(): string {
  const platform = getRuntimePlatform();
  if (platform === 'desktop-exe' && typeof window !== 'undefined' && window.muxaroDesktop?.localPort) {
    return `http://127.0.0.1:${window.muxaroDesktop.localPort}`;
  }
  if (platform === 'android-apk') {
    try {
      const custom = (localStorage.getItem('muxaro_custom_worker_url') || '').trim().replace(/\/+$/, '');
      if (custom) return custom;
    } catch {}
    const pubSite = (process.env.NEXT_PUBLIC_SITE_URL || 'https://muxaro.vercel.app').trim().replace(/\/+$/, '');
    return pubSite;
  }
  return '';
}
