'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BottomSheet } from '@/components/ds';
import {
  PROVIDER_DEFAULT_MODELS,
  loadAiV3Settings,
  loadClientByokKey,
  saveAiV3Settings,
  saveClientByokKey,
} from '@/lib/ai/v3/settings-store';
import { testAiProviderConnection } from '@/lib/ai/model-router';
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

/**
 * Dedicated compact Enter API Key dialog (opened only when API is chosen without a registered key).
 */
export default function EngineSettingsSheet({
  open,
  onClose,
  onChangeProfile,
}: EngineSettingsSheetProps) {
  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [cloudModel, setCloudModel] = useState(PROVIDER_DEFAULT_MODELS.gemini[0]);
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const s = loadAiV3Settings();
    setProvider(s.provider);
    setCloudModel(s.model || PROVIDER_DEFAULT_MODELS[s.provider][0]);
    setStatusMsg(null);
    void loadClientByokKey().then((saved) => {
      if (saved?.apiKey) {
        setApiKey(saved.apiKey);
        setProvider(saved.provider);
      } else {
        setApiKey('');
      }
    });
  }, [open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setStatusMsg({ ok: false, text: `Enter your ${provider.toUpperCase()} API key.` });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      await saveClientByokKey(provider, cleanKey);
      const chosenModel = cloudModel.trim() || PROVIDER_DEFAULT_MODELS[provider][0];
      saveAiV3Settings({ provider, model: chosenModel, runtimePreference: 'byok-cloud' });
      const res = await testAiProviderConnection({ target: 'cloud-byok', provider, apiKey: cleanKey });
      if (res.ok) {
        const bestModel =
          res.models.length > 0 && !res.models.includes(chosenModel) ? res.models[0] : chosenModel;
        saveAiV3Settings({ provider, model: bestModel, runtimePreference: 'byok-cloud' });
        onChangeProfile('cloud');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('muxaro:ai-settings-changed'));
        }
        onClose();
      } else {
        onChangeProfile('cloud');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('muxaro:ai-settings-changed'));
        }
        setStatusMsg({ ok: false, text: res.error || 'Could not verify API key.' });
      }
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to save API key.' });
    } finally {
      setSaving(false);
    }
  };

  const availableModels = PROVIDER_DEFAULT_MODELS[provider];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      overlayId="v2-chat-engine-sheet"
      title="Enter API Key"
      subtitle="Stored locally on this device to power cloud API turns"
      maxWidthClass="max-w-sm"
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={provider}
            aria-label="API Provider"
            onChange={(e) => {
              const nextP = e.target.value as AiProviderId;
              setProvider(nextP);
              setCloudModel(PROVIDER_DEFAULT_MODELS[nextP][0]);
            }}
            className="px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            value={availableModels.includes(cloudModel) ? cloudModel : ''}
            aria-label="API Model"
            onChange={(e) => {
              if (e.target.value) setCloudModel(e.target.value);
            }}
            className="px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {availableModels.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
            {!availableModels.includes(cloudModel) && cloudModel && (
              <option value={cloudModel}>{cloudModel}</option>
            )}
          </select>
        </div>

        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={`Paste ${provider.toUpperCase()} API key…`}
          aria-label="API key"
          autoFocus
          className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        />

        {statusMsg && (
          <div className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
            {statusMsg.text}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-line bg-surface text-xs font-medium text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />}
            <span>Save &amp; Watch</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
