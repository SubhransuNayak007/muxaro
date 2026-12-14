'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cloud, Cpu, ArrowRight, HardDrive, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { BottomSheet, SegmentedSwitch } from '@/components/ds';
import {
  PROVIDER_DEFAULT_MODELS,
  loadAiV3Settings,
  loadClientByokKey,
  saveAiV3Settings,
  saveClientByokKey,
} from '@/lib/ai/v3/settings-store';
import {
  getSavedLanMeshUrl,
  setSavedLanMeshUrl,
  testAiProviderConnection,
} from '@/lib/ai/model-router';
import type { AiProviderId, AiRuntimeStatus } from '@/lib/ai/types';
import type { PrivacyProfile } from './types';

export interface EngineSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  profile: PrivacyProfile;
  onChangeProfile: (next: PrivacyProfile) => void;
  runtime: AiRuntimeStatus | null;
}

const PROVIDERS: Array<{ id: AiProviderId; label: string }> = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'groq', label: 'Groq' },
];

export default function EngineSettingsSheet({
  open,
  onClose,
  profile,
  onChangeProfile,
  runtime,
}: EngineSettingsSheetProps) {
  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [cloudModel, setCloudModel] = useState(PROVIDER_DEFAULT_MODELS.gemini[0]);
  const [localUrl, setLocalUrl] = useState('http://127.0.0.1:11434');
  const [localModels, setLocalModels] = useState<string[]>([]);
  const [selectedLocalModel, setSelectedLocalModel] = useState('');
  const [testingCloud, setTestingCloud] = useState(false);
  const [testingLocal, setTestingLocal] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const s = loadAiV3Settings();
    setProvider(s.provider);
    setCloudModel(s.model || PROVIDER_DEFAULT_MODELS[s.provider][0]);
    setLocalUrl(
      getSavedLanMeshUrl() ||
        s.customLocalEngineUrl ||
        runtime?.ollamaUrl ||
        runtime?.lmStudioUrl ||
        'http://127.0.0.1:11434'
    );
    const detected = Array.from(
      new Set([...(runtime?.ollamaModels || []), ...(runtime?.lmStudioModels || []), ...(runtime?.lanMeshModels || [])])
    );
    setLocalModels(detected);
    setSelectedLocalModel(s.localModelName || runtime?.activeLocalModel || detected[0] || '');
    setStatusMsg(null);
    void loadClientByokKey().then((saved) => {
      if (saved?.apiKey) {
        setApiKey(saved.apiKey);
        setProvider(saved.provider);
      }
    });
  }, [open, runtime]);

  const notifyRefresh = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('muxaro:ai-settings-changed'));
    }
  };

  const handleSaveCloud = async () => {
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setStatusMsg({ ok: false, text: `Paste your ${provider.toUpperCase()} API key first.` });
      return;
    }
    setTestingCloud(true);
    setStatusMsg(null);
    try {
      await saveClientByokKey(provider, cleanKey);
      const chosenModel = cloudModel.trim() || PROVIDER_DEFAULT_MODELS[provider][0];
      saveAiV3Settings({ provider, model: chosenModel, runtimePreference: 'byok-cloud' });
      const res = await testAiProviderConnection({ target: 'cloud-byok', provider, apiKey: cleanKey });
      if (res.ok) {
        const bestModel =
          res.models.length > 0 && !res.models.includes(chosenModel) ? res.models[0] : chosenModel;
        setCloudModel(bestModel);
        saveAiV3Settings({ provider, model: bestModel, runtimePreference: 'byok-cloud' });
        onChangeProfile('cloud');
        notifyRefresh();
        setStatusMsg({
          ok: true,
          text: `Connected to ${provider.toUpperCase()} (${bestModel}, ${res.latencyMs} ms).`,
        });
      } else {
        notifyRefresh();
        setStatusMsg({
          ok: false,
          text: res.error || `Could not verify ${provider.toUpperCase()} key.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'API connection test failed.',
      });
    } finally {
      setTestingCloud(false);
    }
  };

  const handleConnectLocal = async () => {
    const cleanUrl = localUrl.trim().replace(/\/+$/, '');
    if (!cleanUrl) {
      setStatusMsg({ ok: false, text: 'Enter an Ollama (:11434) or LM Studio (:1234) URL.' });
      return;
    }
    setTestingLocal(true);
    setStatusMsg(null);
    try {
      setSavedLanMeshUrl(cleanUrl);
      const res = await testAiProviderConnection({ target: 'local-lan', endpointUrl: cleanUrl });
      if (res.ok && res.models.length > 0) {
        const pickedModel =
          selectedLocalModel && res.models.includes(selectedLocalModel) ? selectedLocalModel : res.models[0];
        setLocalModels(res.models);
        setSelectedLocalModel(pickedModel);
        saveAiV3Settings({
          customLocalEngineUrl: cleanUrl,
          localModelName: pickedModel,
          runtimePreference: 'desktop-ollama',
        });
        onChangeProfile('private');
        notifyRefresh();
        setStatusMsg({
          ok: true,
          text: `Connected local model ${pickedModel} (${res.models.length} available).`,
        });
      } else {
        setStatusMsg({
          ok: false,
          text: res.error || `No models found at ${cleanUrl}. Check that Ollama or LM Studio is running.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Local engine check failed.',
      });
    } finally {
      setTestingLocal(false);
    }
  };

  const availableCloudModels = PROVIDER_DEFAULT_MODELS[provider];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      overlayId="v2-chat-engine-sheet"
      title="Copilot Engine & API Models"
      subtitle="Run locally offline, connect Ollama/LM Studio, or connect a Cloud API key"
      footer={
        <Link
          href="/settings?tab=ai"
          onClick={onClose}
          className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-line bg-surface-elevated text-content text-xs font-semibold inline-flex items-center justify-center gap-2 hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span>Open Full AI &amp; WebGPU Settings</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-content">Execution Mode</div>
          <SegmentedSwitch<PrivacyProfile>
            ariaLabel="Execution privacy profile"
            value={profile}
            onChange={onChangeProfile}
            className="w-full"
            options={[
              { id: 'private', label: 'Offline / Local Model' },
              { id: 'cloud', label: 'Cloud API Key' },
            ]}
          />
        </div>

        {statusMsg && (
          <div
            className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
              statusMsg.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
            }`}
          >
            {statusMsg.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Cloud BYOK Quick Connector */}
        <div className="p-3 rounded-xl bg-surface-elevated border border-line space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-content">
              <Cloud className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Cloud API Connection</span>
            </span>
            <span className="text-[11px] text-content-secondary">
              {runtime?.byokConfigured ? `${(runtime.byokProvider || provider).toUpperCase()} Ready` : 'Not set'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={provider}
              aria-label="Cloud provider"
              onChange={(e) => {
                const nextP = e.target.value as AiProviderId;
                setProvider(nextP);
                setCloudModel(PROVIDER_DEFAULT_MODELS[nextP][0]);
              }}
              className="px-2.5 py-2 rounded-lg border border-line bg-surface text-xs text-content"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              value={availableCloudModels.includes(cloudModel) ? cloudModel : ''}
              aria-label="Cloud model"
              onChange={(e) => {
                if (e.target.value) setCloudModel(e.target.value);
              }}
              className="px-2.5 py-2 rounded-lg border border-line bg-surface text-xs text-content"
            >
              {availableCloudModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              {!availableCloudModels.includes(cloudModel) && cloudModel && (
                <option value={cloudModel}>{cloudModel}</option>
              )}
            </select>
          </div>

          <div className="flex gap-2">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={`Paste ${provider.toUpperCase()} API key…`}
              aria-label="API Key"
              className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-line bg-surface text-xs text-content"
            />
            <button
              type="button"
              disabled={testingCloud}
              onClick={() => void handleSaveCloud()}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {testingCloud && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />}
              <span>Save &amp; Test</span>
            </button>
          </div>
        </div>

        {/* Local Ollama / LM Studio Quick Connector */}
        <div className="p-3 rounded-xl bg-surface-elevated border border-line space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-content">
              <Cpu className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>Local AI App (Ollama / LM Studio)</span>
            </span>
            <span className="text-[11px] text-content-secondary">
              {localModels.length > 0 ? `${localModels.length} model(s)` : 'Not connected'}
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="url"
              value={localUrl}
              onChange={(e) => setLocalUrl(e.target.value)}
              placeholder="http://127.0.0.1:11434"
              aria-label="Local AI server URL"
              className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-line bg-surface text-xs text-content font-mono"
            />
            <button
              type="button"
              disabled={testingLocal}
              onClick={() => void handleConnectLocal()}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-line bg-surface hover:border-brand text-content font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {testingLocal && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />}
              <span>Resolve</span>
            </button>
          </div>

          {localModels.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {localModels.slice(0, 6).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setSelectedLocalModel(m);
                    saveAiV3Settings({ localModelName: m, runtimePreference: 'desktop-ollama' });
                    onChangeProfile('private');
                    notifyRefresh();
                    setStatusMsg({ ok: true, text: `Selected local model: ${m}` });
                  }}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-medium ${
                    selectedLocalModel === m
                      ? 'border-brand bg-brand/12 text-brand'
                      : 'border-line bg-surface text-content-secondary hover:text-content'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          <div className="rounded-lg border border-line bg-surface p-2 text-[11px] space-y-1 text-content-secondary">
            <div className="flex items-center justify-between">
              <span>Device Graphics Acceleration</span>
              <span className="font-mono font-medium text-content">
                {runtime?.webgpuSupported
                  ? runtime.webgpuAdapter || 'Supported (one-time ~400 MB model cache)'
                  : 'Not available (uses Offline Mode, API Key, or Ollama)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Built-in File Engines (PDF, Excel, Python)</span>
              <span className="font-mono font-medium text-success">~12 to 28 MB cached offline</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-content-secondary pt-0.5">
            <HardDrive className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
            <span>Offline PDF, Excel (.xlsx), Video, and Audio tools work even with no AI model connected.</span>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
