'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Cpu,
  HelpCircle,
  History,
  PanelLeftOpen,
  Plus,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import {
  PROVIDER_DEFAULT_MODELS,
  loadAiV3Settings,
  loadClientByokKey,
  saveAiV3Settings,
} from '@/lib/ai/v3/settings-store';
import { listCachedWebGpuModels, unloadWebGpuEngine } from '@/lib/ai/v3/webgpu-runtime';
import { detectAiRuntimeStatus, setSavedAiMode, testAiProviderConnection } from '@/lib/ai/model-router';
import type { AiRuntimeStatus, HarnessTelemetrySummary } from '@/lib/ai/types';
import type { PrivacyProfile } from './types';

export interface ChatHeaderBarProps {
  variant: 'embedded' | 'split' | 'sheet';
  nativeAppSurface?: boolean;
  profile: PrivacyProfile;
  onChangeProfile?: (next: PrivacyProfile) => void;
  runtime: AiRuntimeStatus | null;
  busy: boolean;
  harnessState?: HarnessTelemetrySummary | null;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  desktopRailOpen?: boolean;
  onToggleDesktopRail?: () => void;
  onOpenEngineSheet: () => void;
  onOpenHistory?: () => void;
  onNewChat?: () => void;
  onClose?: () => void;
}

/**
 * Flush single-row architectural command header with ChatGPT / Gemini-style
 * top-anchored 3-option model selector dropdown (Llama, Local AI model, API).
 */
export default function ChatHeaderBar({
  variant,
  nativeAppSurface = false,
  profile,
  onChangeProfile,
  runtime,
  busy,
  inspectorOpen = false,
  onToggleInspector,
  desktopRailOpen = false,
  onToggleDesktopRail,
  onOpenEngineSheet,
  onOpenHistory,
  onNewChat,
  onClose,
}: ChatHeaderBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<'root' | 'local-options'>('root');
  const [cachedSlmModels, setCachedSlmModels] = useState<string[]>([]);
  const [hasSavedApiKey, setHasSavedApiKey] = useState(Boolean(runtime?.byokConfigured));
  const [apiWatchNote, setApiWatchNote] = useState('');
  const [, setSettingsTick] = useState(0);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const onSettingsSync = () => setSettingsTick((t) => t + 1);
    window.addEventListener('muxaro:ai-settings-changed', onSettingsSync);
    return () => window.removeEventListener('muxaro:ai-settings-changed', onSettingsSync);
  }, []);

  const savedSettings = typeof window !== 'undefined' ? loadAiV3Settings() : null;
  const runtimePref = savedSettings?.runtimePreference || 'auto';

  const activeChoice: 'llama' | 'local-ai' | 'api' =
    profile === 'cloud' || runtimePref === 'byok-cloud'
      ? 'api'
      : runtimePref === 'desktop-ollama'
        ? 'llama'
        : 'local-ai';

  const activeLocalSubChoice: 'langgraph' | 'slm' =
    runtimePref === 'webgpu-local' ? 'slm' : 'langgraph';

  const modeTitle =
    activeChoice === 'api'
      ? runtime?.byokConfigured || hasSavedApiKey
        ? `API · ${(runtime?.byokProvider || savedSettings?.provider || 'Cloud').toUpperCase()}`
        : 'API'
      : activeChoice === 'llama'
        ? savedSettings?.localModelName || runtime?.ollamaModels?.[0] || runtime?.lmStudioModels?.[0] || 'Llama'
        : activeLocalSubChoice === 'slm' && savedSettings?.webgpuModelId
          ? `Local AI · ${savedSettings.webgpuModelId.split('-Instruct')[0]}`
          : 'Local AI · LangGraph';

  useEffect(() => {
    setHasSavedApiKey(Boolean(runtime?.byokConfigured));
  }, [runtime?.byokConfigured]);

  useEffect(() => {
    if (!menuOpen) {
      setMenuView('root');
      return;
    }
    void loadClientByokKey().then((saved) => {
      setHasSavedApiKey(Boolean(saved?.apiKey?.trim()));
    });
    void listCachedWebGpuModels().then((models) => {
      setCachedSlmModels(models);
    });
    const onPointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const notifyRefresh = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('muxaro:ai-settings-changed'));
    }
  };

  const pickLocalLangGraph = async () => {
    setMenuOpen(false);
    setApiWatchNote('');
    await unloadWebGpuEngine().catch(() => {});
    setSavedAiMode('tier0-offline');
    saveAiV3Settings({ runtimePreference: 'tier0-offline' });
    onChangeProfile?.('private');
    notifyRefresh();
  };

  const downloadedSlmList = Array.from(
    new Set([
      ...cachedSlmModels,
      ...(runtime?.ollamaModels || []),
      ...(runtime?.lmStudioModels || []),
    ])
  );

  const pickDownloadedSlm = () => {
    setMenuOpen(false);
    setApiWatchNote('');
    if (cachedSlmModels.length > 0) {
      setSavedAiMode('local-slm');
      saveAiV3Settings({
        runtimePreference: 'webgpu-local',
        webgpuModelId: cachedSlmModels[0],
      });
      onChangeProfile?.('private');
      notifyRefresh();
      return;
    }
    const localDaemonModels = [...(runtime?.ollamaModels || []), ...(runtime?.lmStudioModels || [])];
    if (localDaemonModels.length > 0) {
      setSavedAiMode('local-slm');
      saveAiV3Settings({
        runtimePreference: 'desktop-ollama',
        localModelName: localDaemonModels[0],
      });
      onChangeProfile?.('private');
      notifyRefresh();
      return;
    }
    router.push('/settings?tab=ai');
  };

  const pickLlama = async () => {
    setMenuOpen(false);
    setApiWatchNote('');
    const s = loadAiV3Settings();
    const detected = Array.from(
      new Set([...(runtime?.ollamaModels || []), ...(runtime?.lmStudioModels || []), ...(runtime?.lanMeshModels || [])])
    );
    const pickedModel =
      (s.localModelName && detected.includes(s.localModelName) ? s.localModelName : '') ||
      detected.find((m) => /llama/i.test(m)) ||
      detected[0] ||
      s.localModelName ||
      '';
    setSavedAiMode('local-slm');
    saveAiV3Settings({
      runtimePreference: 'desktop-ollama',
      localModelName: pickedModel,
      customLocalEngineUrl: '',
    });
    onChangeProfile?.('private');
    notifyRefresh();
    if (!detected.length) {
      const fresh = await detectAiRuntimeStatus({ force: true }).catch(() => null);
      const foundModels = [...(fresh?.ollamaModels || []), ...(fresh?.lmStudioModels || [])];
      if (foundModels.length > 0) {
        const best = foundModels.find((m) => /llama/i.test(m)) || foundModels[0];
        saveAiV3Settings({ runtimePreference: 'desktop-ollama', localModelName: best, customLocalEngineUrl: '' });
        notifyRefresh();
      }
    }
  };

  const pickApi = async () => {
    setMenuOpen(false);
    const saved = await loadClientByokKey().catch(() => null);
    const key = saved?.apiKey?.trim();
    if (!key) {
      onOpenEngineSheet();
      return;
    }

    const s = loadAiV3Settings();
    const activeProvider = saved?.provider || s.provider;
    const activeModel = s.model || PROVIDER_DEFAULT_MODELS[activeProvider][0];
    setHasSavedApiKey(true);
    setSavedAiMode('byok-cloud');
    saveAiV3Settings({
      provider: activeProvider,
      model: activeModel,
      runtimePreference: 'byok-cloud',
    });
    onChangeProfile?.('cloud');
    notifyRefresh();
    setApiWatchNote('Watching');

    const res = await testAiProviderConnection({
      target: 'cloud-byok',
      provider: activeProvider,
      apiKey: key,
    }).catch(() => null);
    if (res?.ok) {
      setApiWatchNote(`${res.latencyMs}ms`);
    } else if (res && !res.ok) {
      setApiWatchNote('Check key');
      onOpenEngineSheet();
    }
  };

  const modelDropdown = menuOpen ? (
    <div
      role="menu"
      aria-label="Model selector"
      className="absolute left-0 top-full mt-1.5 z-50 w-72 rounded-2xl border border-line bg-surface shadow-xl p-1.5"
    >
      {menuView === 'local-options' ? (
        <div>
          <button
            type="button"
            onClick={() => setMenuView('root')}
            className="w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-2 text-xs font-medium text-content-secondary hover:text-content hover:bg-surface-elevated/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Local AI model</span>
          </button>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={activeChoice === 'local-ai' && activeLocalSubChoice === 'langgraph'}
            onClick={() => void pickLocalLangGraph()}
            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              activeChoice === 'local-ai' && activeLocalSubChoice === 'langgraph'
                ? 'bg-surface-elevated'
                : 'hover:bg-surface-elevated/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-content shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-content">LangGraph</div>
                <div className="text-[11px] text-content-secondary truncate">Structured AI · 0 MB VRAM</div>
              </div>
            </div>
            {activeChoice === 'local-ai' && activeLocalSubChoice === 'langgraph' && (
              <Check className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={activeChoice === 'local-ai' && activeLocalSubChoice === 'slm'}
            onClick={pickDownloadedSlm}
            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              activeChoice === 'local-ai' && activeLocalSubChoice === 'slm'
                ? 'bg-surface-elevated'
                : 'hover:bg-surface-elevated/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Cpu className="w-4 h-4 text-content shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-content">SLM Model</div>
                <div className="text-[11px] text-content-secondary truncate">
                  {downloadedSlmList.length > 0
                    ? `Downloaded: ${downloadedSlmList[0]}`
                    : 'Not downloaded — open AI Settings'}
                </div>
              </div>
            </div>
            {activeChoice === 'local-ai' && activeLocalSubChoice === 'slm' && (
              <Check className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={activeChoice === 'llama'}
            onClick={() => void pickLlama()}
            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              activeChoice === 'llama' ? 'bg-surface-elevated' : 'hover:bg-surface-elevated/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Cpu className="w-4 h-4 text-content shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-content">Llama</div>
                <div className="text-[11px] text-content-secondary truncate">
                  {runtime?.ollamaAvailable || runtime?.lmStudioAvailable
                    ? `Connected · ${runtime.ollamaModels?.[0] || runtime.lmStudioModels?.[0] || 'Local'}`
                    : 'Ollama / LM Studio not running (:11434)'}
                </div>
              </div>
            </div>
            {activeChoice === 'llama' && <Check className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => setMenuView('local-options')}
            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              activeChoice === 'local-ai' ? 'bg-surface-elevated' : 'hover:bg-surface-elevated/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-content shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-content">Local AI model</div>
                <div className="text-[11px] text-content-secondary truncate">
                  {activeLocalSubChoice === 'slm'
                    ? `SLM · ${savedSettings?.webgpuModelId || 'Cached'}`
                    : 'LangGraph · SLM Model'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={activeChoice === 'api'}
            onClick={() => void pickApi()}
            className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              activeChoice === 'api' ? 'bg-surface-elevated' : 'hover:bg-surface-elevated/70'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud className="w-4 h-4 text-content shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-content">API</div>
                <div className="text-[11px] text-content-secondary truncate">
                  {hasSavedApiKey ? 'Use saved key & watch status' : 'Enter Gemini, OpenAI, or Claude key'}
                </div>
              </div>
            </div>
            {activeChoice === 'api' && <Check className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />}
          </button>
        </>
      )}
    </div>
  ) : null;

  if (nativeAppSurface) {
    return (
      <header className="relative z-20 shrink-0 muxaro-refraction-band border-b border-black/[0.06] dark:border-white/[0.08] bg-base/85 backdrop-blur-xl">
        {busy && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden h-12 opacity-100 v2-bezel-wash"
          >
            <div className="h-[2px] w-full v2-bezel-beam" />
          </div>
        )}

        <div className="relative z-10 h-12 px-3 sm:px-5 flex items-center justify-between gap-2 max-w-4xl mx-auto">
          <div ref={menuContainerRef} className="relative flex items-center gap-2 min-w-0">
            {onOpenHistory && (
              <AdaptiveGlassButton
                size="sm"
                material="clear"
                onClick={onOpenHistory}
                aria-label="Conversation history"
                className="w-8 !px-0 shrink-0"
              >
                <History aria-hidden="true" />
              </AdaptiveGlassButton>
            )}

            <AdaptiveGlassButton
              size="sm"
              material="clear"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Select AI model"
              className="!px-3 text-xs font-semibold min-w-0"
            >
              <span className="truncate">{modeTitle}</span>
              <ChevronDown className="text-content-tertiary shrink-0" aria-hidden="true" />
            </AdaptiveGlassButton>

            {modelDropdown}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleInspector && (
              <AdaptiveGlassButton
                size="sm"
                material={inspectorOpen ? 'tinted' : 'clear'}
                onClick={onToggleInspector}
                aria-pressed={inspectorOpen}
                className={`!px-3 text-xs ${inspectorOpen ? 'bg-black/[0.08] dark:bg-white/[0.14]' : ''}`}
              >
                <Activity aria-hidden="true" />
                <span className="hidden sm:inline">Traces</span>
              </AdaptiveGlassButton>
            )}

            {onNewChat && (
              <AdaptiveGlassButton
                size="sm"
                material="clear"
                onClick={onNewChat}
                aria-label="Start new chat"
                className="!px-3 text-xs font-semibold"
              >
                <Plus className="text-brand" aria-hidden="true" />
                <span>New</span>
              </AdaptiveGlassButton>
            )}

            {onClose && variant !== 'embedded' && (
              <AdaptiveGlassButton
                size="sm"
                material="clear"
                onClick={onClose}
                aria-label="Close assistant"
                className="w-8 !px-0"
              >
                <X aria-hidden="true" />
              </AdaptiveGlassButton>
            )}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="relative z-20 shrink-0 bg-base/80 backdrop-blur-xl">
      {busy && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden h-12 opacity-100 v2-bezel-wash"
        >
          <div className="h-[2px] w-full v2-bezel-beam" />
        </div>
      )}

      <div className="relative z-10 h-14 px-3 sm:px-5 flex items-center justify-between gap-2 max-w-4xl mx-auto">
        <div ref={menuContainerRef} className="relative flex items-center gap-1.5 min-w-0">
          {variant === 'embedded' && onToggleDesktopRail && !desktopRailOpen && (
            <button
              type="button"
              onClick={onToggleDesktopRail}
              aria-label="Open sessions sidebar"
              className="hidden lg:inline-flex w-9 h-9 rounded-full items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label="Conversation history"
              className={`w-9 h-9 rounded-full items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                variant === 'embedded' && onToggleDesktopRail ? 'inline-flex lg:hidden' : 'inline-flex'
              }`}
            >
              <History className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {/* Flagship ChatGPT/Gemini Top-Left Anchored 3-Option Dropdown */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Select AI model"
            className="h-9 px-3 rounded-xl hover:bg-black/[0.045] dark:hover:bg-white/[0.06] inline-flex items-center gap-2 text-[14px] font-semibold tracking-[-0.015em] text-content min-w-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <span className="truncate">{modeTitle}</span>
            {activeChoice === 'api' && apiWatchNote && (
              <span className="text-[11px] font-medium text-content-tertiary shrink-0">{apiWatchNote}</span>
            )}
            <ChevronDown className="w-3.5 h-3.5 text-content-tertiary shrink-0" aria-hidden="true" />
          </button>

          {modelDropdown}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleInspector && (
            <button
              type="button"
              onClick={onToggleInspector}
              aria-pressed={inspectorOpen}
              aria-label="Agent activity and trace inspector"
              title="Activity"
              className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                inspectorOpen
                  ? 'bg-black/[0.08] dark:bg-white/[0.12] text-content'
                  : 'text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
              }`}
            >
              <Activity className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {variant === 'embedded' && (
            <>
              <Link
                href="/docs"
                aria-label="Assistant help and tips"
                title="Help"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/settings?tab=ai"
                aria-label="Assistant API and model settings"
                title="AI Settings"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </Link>
            </>
          )}

          {onNewChat && (!desktopRailOpen || variant !== 'embedded') && (
            <button
              type="button"
              onClick={onNewChat}
              aria-label="Start new chat"
              className="h-8 px-3 rounded-full border border-line bg-surface hover:border-line-hover text-content text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Plus className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              <span>New</span>
            </button>
          )}

          {onClose && variant !== 'embedded' && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close assistant"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
