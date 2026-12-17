'use client';

import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Loader2,
  Send,
  Sparkles,
  TrendingUp,
  Undo2,
  Wand2,
} from 'lucide-react';
import {
  loadAiV3Settings,
  loadClientByokKey,
  PROVIDER_DEFAULT_MODELS,
  saveAiV3Settings,
  saveClientByokKey,
  type AiProviderId,
} from '@/lib/ai/v3/settings-store';
import { getSavedAiMode, setSavedAiMode } from '@/lib/ai/model-router';
import type { AiChatMessage, TimelineClip, ViralityAuditResult, ViralHighlightCandidate } from './types';

const PROVIDER_LABELS: Record<AiProviderId, { name: string; placeholder: string; hint: string }> = {
  gemini: { name: 'Google Gemini', placeholder: 'AIza...', hint: 'Fastest JSON Video Director' },
  openai: { name: 'OpenAI GPT', placeholder: 'sk-...', hint: 'GPT-4o / 4.1 Video Scripting' },
  anthropic: { name: 'Anthropic Claude', placeholder: 'sk-ant-...', hint: 'Claude Sonnet Creative Cuts' },
  groq: { name: 'Groq (Llama 3.3)', placeholder: 'gsk_...', hint: 'Sub-second Director latency' },
  openrouter: { name: 'OpenRouter', placeholder: 'sk-or-...', hint: 'DeepSeek / Multi-model hub' },
};

const DIRECTOR_PRESETS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: 'Crazy Viral',
    prompt: 'Crazy viral Reels edit: 9:16 crop, Magic Cut silences, hype punch & shake beats, karaoke captions, Fuji Velvia LUT & callout.',
  },
  {
    label: 'Cinematic',
    prompt: 'Cinematic edit: Teal & Orange LUT, slow push-in zoom, blur transition, vignette, subtle film grain and clean captions.',
  },
  {
    label: 'Podcast',
    prompt: 'Podcast highlight: remove silence, clean audio with podcast EQ, duck music under voice, smooth zoom motion & boxed captions.',
  },
  {
    label: 'Whip & Leak',
    prompt: 'High-impact whip pan and warm light leak transition, bleach bypass LUT, hero slow-mo speed ramp and callout.',
  },
  {
    label: 'VHS Retro',
    prompt: 'Vintage VHS retro camcorder tape look: Kodachrome LUT, VHS chroma edge, subtle film grain and dissolve.',
  },
  {
    label: 'Cyberpunk',
    prompt: 'Cyberpunk hype cut: glitch transition, chromatic RGB shift FX, neon glow, punch zoom and bold captions.',
  },
];

export interface AiDirectorPanelProps {
  currentTime: number;
  clips: TimelineClip[];
  aiBusy: boolean;
  aiMessages: AiChatMessage[];
  aiLogs: string[];
  canUndoAi: boolean;
  onUndoAi: () => void;
  onRunAiPrompt: (prompt: string) => void;
  viralityAudit: ViralityAuditResult | null;
  viralityBusy: boolean;
  onRunViralityAudit: () => void;
  silenceThresholdDb: number;
  onChangeSilenceThresholdDb: (db: number) => void;
  onRunMagicCut: () => void;
  viralHighlights: ViralHighlightCandidate[];
  viralBusy: boolean;
  onScanViralHighlights: () => void;
  onApplyViralHighlight: (item: ViralHighlightCandidate) => void;
  generatedScript: string;
  scriptBusy: boolean;
  onGenerateScript: (topic: string, durationSec: number) => void;
  onSendScriptToTeleprompter: (script: string) => void;
  onAiConnectionChange?: (label: string) => void;
  forceShowKeyGate?: boolean;
  onCloseKeyGate?: () => void;
}

export default function AiDirectorPanel(props: AiDirectorPanelProps) {
  const [chatInput, setChatInput] = useState('');
  const [scriptTopic, setScriptTopic] = useState('');
  const [keyOpen, setKeyOpen] = useState(false);

  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [model, setModel] = useState<string>('gemini-2.5-flash');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [keyStatusMsg, setKeyStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (props.forceShowKeyGate) setKeyOpen(true);
  }, [props.forceShowKeyGate]);

  useEffect(() => {
    const s = loadAiV3Settings();
    setProvider(s.provider);
    setModel(s.model || PROVIDER_DEFAULT_MODELS[s.provider][0]);
    void loadClientByokKey().then((saved) => {
      if (saved && saved.apiKey) {
        setProvider(saved.provider);
        setApiKeyInput(saved.apiKey);
        setHasSavedKey(true);
        props.onAiConnectionChange?.(`${PROVIDER_LABELS[saved.provider].name} · ${s.model}`);
      } else {
        setHasSavedKey(false);
        const mode = getSavedAiMode();
        props.onAiConnectionChange?.(mode === 'tier0-offline' ? 'Offline Smart AI' : mode);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectProvider = async (nextProvider: AiProviderId) => {
    setProvider(nextProvider);
    setModel(PROVIDER_DEFAULT_MODELS[nextProvider][0]);
    setKeyStatusMsg(null);
    const saved = await loadClientByokKey();
    if (saved && saved.provider === nextProvider) {
      setApiKeyInput(saved.apiKey);
      setHasSavedKey(true);
    } else {
      setApiKeyInput('');
      setHasSavedKey(false);
    }
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = apiKeyInput.trim();
    if (!clean) {
      await saveClientByokKey(provider, '');
      saveAiV3Settings({ provider, model, runtimePreference: 'tier0-offline' });
      setSavedAiMode('tier0-offline');
      setHasSavedKey(false);
      setKeyStatusMsg('Switched to Offline Deterministic Director mode.');
      props.onAiConnectionChange?.('Offline Smart AI');
      return;
    }

    await saveClientByokKey(provider, clean, 'session');
    saveAiV3Settings({ provider, model, runtimePreference: 'byok-cloud', keyPersistence: 'session' });
    setSavedAiMode('byok-cloud');
    setHasSavedKey(true);
    setKeyStatusMsg(`Connected ${PROVIDER_LABELS[provider].name} (${model}) for full Chat-to-Edit.`);
    props.onAiConnectionChange?.(`${PROVIDER_LABELS[provider].name} · ${model}`);
    setKeyOpen(false);
    props.onCloseKeyGate?.();
  };

  return (
    <div className="space-y-3 text-xs text-content">
      {/* BYOK API Key Connection Header */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <KeyRound className={`w-3.5 h-3.5 shrink-0 ${hasSavedKey ? 'text-emerald-500' : 'text-brand'}`} />
            <span className="font-semibold truncate">
              {hasSavedKey ? `${PROVIDER_LABELS[provider].name} Connected` : 'AI Director API Key'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setKeyOpen((v) => !v)}
            className="px-2 py-1 rounded-lg border border-line bg-surface text-[11px] font-semibold hover:border-brand shrink-0"
          >
            {keyOpen ? 'Hide' : hasSavedKey ? 'Change Key' : 'Add API Key'}
          </button>
        </div>

        {!keyOpen && (
          <p className="text-[11px] text-content-secondary leading-snug">
            {hasSavedKey
              ? `Using ${model} via encrypted browser session key. Chat below to fully edit, animate & style.`
              : 'Works offline instantly, or add Gemini / OpenAI / Claude / Groq / OpenRouter key for LLM AI editing.'}
          </p>
        )}

        {keyOpen && (
          <form onSubmit={(e) => void handleSaveApiKey(e)} className="space-y-2 pt-1 border-t border-line-subtle">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block space-y-1">
                <span className="text-[10px] text-content-secondary">Provider</span>
                <select
                  aria-label="AI Provider"
                  value={provider}
                  onChange={(e) => void handleSelectProvider(e.target.value as AiProviderId)}
                  className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
                >
                  {(Object.keys(PROVIDER_LABELS) as AiProviderId[]).map((pid) => (
                    <option key={pid} value={pid}>
                      {PROVIDER_LABELS[pid].name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] text-content-secondary">Model</span>
                <select
                  aria-label="AI Model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
                >
                  {PROVIDER_DEFAULT_MODELS[provider].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-content-secondary block">
                API Key ({PROVIDER_LABELS[provider].hint})
              </span>
              <div className="flex items-center gap-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={PROVIDER_LABELS[provider].placeholder}
                  autoComplete="off"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-line bg-surface text-[11px] font-mono focus:outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="p-1.5 rounded-lg border border-line bg-surface text-content-secondary hover:text-content"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="flex-1 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold text-[11px] inline-flex items-center justify-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{apiKeyInput.trim() ? 'Save & Enable AI Key' : 'Use Free Offline Mode'}</span>
              </button>
            </div>

            {keyStatusMsg && (
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">{keyStatusMsg}</p>
            )}
          </form>
        )}
      </div>

      {/* Chat-to-Edit Director Box */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-content">
            <Bot className="w-4 h-4 text-brand" aria-hidden="true" />
            <span>Chat to Edit (AI Director)</span>
          </div>
          {props.canUndoAi && (
            <button
              type="button"
              onClick={props.onUndoAi}
              className="px-2 py-0.5 rounded-md border border-line bg-surface text-[10px] font-semibold inline-flex items-center gap-1 hover:border-brand"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo AI</span>
            </button>
          )}
        </div>

        {/* Conversation Thread */}
        {props.aiMessages.length > 0 && (
          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5 [scrollbar-width:thin]">
            {props.aiMessages.slice(-6).map((msg) => (
              <div
                key={msg.id}
                className={`p-2 rounded-lg text-[11px] leading-snug ${
                  msg.role === 'user'
                    ? 'bg-brand/12 border border-brand/25 text-content ml-4'
                    : 'bg-surface border border-line text-content mr-2'
                }`}
              >
                <p className="font-medium">{msg.text}</p>
                {msg.appliedActions && msg.appliedActions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {msg.appliedActions.slice(0, 6).map((act, idx) => (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[9px] font-medium inline-flex items-center gap-0.5"
                      >
                        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                        <span>{act}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!chatInput.trim() || props.aiBusy) return;
            props.onRunAiPrompt(chatInput.trim());
            setChatInput('');
          }}
          className="space-y-1.5"
        >
          <textarea
            rows={2}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder='Describe any edit: "Make it crazy viral with punch zooms, Teal & Orange LUT, karaoke captions and flash transitions"'
            className="w-full px-2.5 py-2 rounded-xl border border-line bg-surface text-xs text-content focus:outline-none focus:border-brand resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1 flex-1 min-w-0">
              {DIRECTOR_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={props.aiBusy}
                  onClick={() => props.onRunAiPrompt(p.prompt)}
                  className="px-2 py-0.5 rounded-md border border-line bg-surface text-[10px] font-medium text-content-secondary hover:text-content hover:border-brand"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={props.aiBusy || !chatInput.trim()}
              className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold text-[11px] inline-flex items-center gap-1 disabled:opacity-45 shrink-0"
            >
              {props.aiBusy ? <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> : <Send className="w-3 h-3" />}
              <span>{props.aiBusy ? 'Editing…' : 'Edit'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Virality Score & Auto-Audit */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-brand" />
            <span>AI Clip Virality Audit</span>
          </span>
          <button
            type="button"
            disabled={props.viralityBusy}
            onClick={props.onRunViralityAudit}
            className="px-2.5 py-1 rounded-lg border border-line bg-surface text-[11px] font-semibold hover:border-brand inline-flex items-center gap-1 disabled:opacity-50"
          >
            {props.viralityBusy ? <Loader2 className="w-3 h-3 motion-safe:animate-spin" /> : <Sparkles className="w-3 h-3 text-brand" />}
            <span>{props.viralityAudit ? 'Re-Score' : 'Score Clip'}</span>
          </button>
        </div>

        {props.viralityAudit && (
          <div className="space-y-2 pt-1 border-t border-line-subtle">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-content">{props.viralityAudit.verdict}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <svg className="w-7 h-7 -rotate-90" viewBox="0 0 28 28" aria-hidden="true">
                  <circle
                    cx="14"
                    cy="14"
                    r="11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    className="text-surface"
                  />
                  <circle
                    cx="14"
                    cy="14"
                    r="11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={69.115}
                    strokeDashoffset={(69.115 * (1 - Math.max(0, Math.min(100, props.viralityAudit.overallScore)) / 100)).toFixed(2)}
                    className="text-brand transition-[stroke-dashoffset] duration-300"
                  />
                </svg>
                <span className="font-mono text-xs font-bold text-brand tabular-nums">
                  {props.viralityAudit.overallScore}/100
                </span>
              </div>
            </div>
            <div className="space-y-1">
              {props.viralityAudit.dimensions.map((d) => (
                <div key={d.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] text-content-secondary">
                    <span>{d.label}</span>
                    <span className="font-mono tabular-nums">{d.score}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full w-full origin-left bg-brand rounded-full transition-transform duration-200"
                      style={{ transform: `scaleX(${(d.score / 100).toFixed(3)})` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {props.viralityAudit.improvements.length > 0 && (
              <div className="space-y-1">
                {props.viralityAudit.improvements.slice(0, 2).map((tip, i) => (
                  <p key={i} className="text-[10px] text-content-secondary leading-snug">
                    • {tip}
                  </p>
                ))}
                {props.viralityAudit.recommendedPrompt && (
                  <button
                    type="button"
                    disabled={props.aiBusy}
                    onClick={() => props.onRunAiPrompt(props.viralityAudit!.recommendedPrompt!)}
                    className="w-full py-1.5 rounded-lg bg-brand/12 border border-brand/30 text-brand text-[11px] font-semibold hover:bg-brand/20 whitespace-nowrap spell-press"
                  >
                    Auto-Optimize Clip
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Magic Cut Silence Removal */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-brand" />
            Magic Cut (Strip Silences)
          </span>
          <span className="font-mono text-[10px] text-content-secondary">{props.silenceThresholdDb} dB</span>
        </div>
        <input
          type="range"
          min={-55}
          max={-20}
          step={1}
          value={props.silenceThresholdDb}
          onChange={(e) => props.onChangeSilenceThresholdDb(Number(e.target.value))}
          aria-label="Silence gate threshold"
          className="w-full accent-brand"
        />
        <button
          type="button"
          onClick={props.onRunMagicCut}
          className="w-full py-1.5 rounded-lg border border-line bg-surface font-semibold text-[11px] hover:border-brand whitespace-nowrap spell-press"
        >
          Magic Cut Dead Air
        </button>
      </div>

      {/* Viral Highlight Extractor */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            AI Viral Highlights
          </span>
          <button
            type="button"
            disabled={props.viralBusy}
            onClick={props.onScanViralHighlights}
            className="px-2.5 py-1 rounded-lg bg-surface border border-line text-[11px] font-semibold hover:border-brand"
          >
            {props.viralBusy ? 'Scanning…' : 'Find Clips'}
          </button>
        </div>

        {props.viralHighlights.length > 0 && (
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {props.viralHighlights.map((hl) => (
              <div key={hl.id} className="p-2 rounded-lg border border-line bg-surface flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold truncate">{hl.label}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">
                      {hl.score}
                    </span>
                  </div>
                  <p className="text-[10px] text-content-secondary truncate">{hl.previewText}</p>
                </div>
                <button
                  type="button"
                  onClick={() => props.onApplyViralHighlight(hl)}
                  className="px-2 py-1 rounded bg-brand text-brand-fg text-[10px] font-semibold shrink-0"
                >
                  Use
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Script & Teleprompter Generator */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <span className="font-semibold flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-brand" />
          AI Script &amp; Teleprompter Writer
        </span>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={scriptTopic}
            onChange={(e) => setScriptTopic(e.target.value)}
            placeholder="Topic for 30s Hook + CTA script..."
            className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px]"
          />
          <button
            type="button"
            disabled={props.scriptBusy}
            onClick={() => props.onGenerateScript(scriptTopic, 30)}
            className="px-2.5 py-1.5 rounded-lg border border-line bg-surface font-semibold text-[11px] hover:border-brand shrink-0"
          >
            {props.scriptBusy ? 'Writing…' : 'Draft'}
          </button>
        </div>
        {props.generatedScript && (
          <div className="space-y-1.5">
            <textarea
              rows={3}
              readOnly
              value={props.generatedScript}
              className="w-full p-2 rounded-lg border border-line bg-surface text-[11px] text-content-secondary"
            />
            <button
              type="button"
              onClick={() => props.onSendScriptToTeleprompter(props.generatedScript)}
              className="w-full py-1.5 rounded-lg bg-brand/12 border border-brand/30 text-brand font-semibold text-[11px] whitespace-nowrap spell-press"
            >
              Send to Teleprompter
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
