'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Sun,
  Moon,
  Download,
  Server,
  Check,
  AlertCircle,
  CheckCircle2,
  Save,
  RotateCcw,
  Trash2,
  ArrowLeft,
  Sparkles,
  Cpu,
  KeyRound,
  Brain,
  Plug,
} from 'lucide-react';
import {
  useMuxaroSettings,
  LIGHT_BG_PRESETS,
  DARK_BG_PRESETS,
  MuxaroTheme,
  VideoQuality,
  ContainerFormat,
  AudioFormat,
} from '@/lib/settings-store';
import {
  getAutoDownloadPreference,
  setAutoDownloadPreference,
} from '@/lib/background-download';
import {
  DEFAULT_AI_V3_SETTINGS,
  PROVIDER_DEFAULT_MODELS,
  WEBGPU_RECOMMENDED_MODELS,
  getCachedDiscoveredModels,
  hasClientByokKeySync,
  loadAiDiagnosticSnapshot,
  loadAiV3Settings,
  probeByokConfiguredAsync,
  saveAiV3Settings,
  saveClientByokKey,
  type KeyPersistenceMode,
} from '@/lib/ai/v3/settings-store';
import {
  ensureWebGpuEngine,
  probeWebGpuAvailability,
  purgeWebGpuCache,
} from '@/lib/ai/v3/webgpu-runtime';
import {
  clearAllMemoryRules,
  deleteMemoryRule,
  listMemoryRules,
  toggleMemoryRule,
} from '@/lib/ai/v3/memory-dreamer';
import {
  clearAllLearnedSkills,
  deleteLearnedSkill,
  listLearnedSkills,
  type LearnedSkillRecipe,
} from '@/lib/ai/v3/skill-library';
import { discoverMcpToolsWithPinning } from '@/lib/ai/v3/mcp-client';
import {
  detectAiRuntimeStatus,
  getSavedLanMeshUrl,
  setSavedLanMeshUrl,
  testAiProviderConnection,
} from '@/lib/ai/model-router';
import {
  getBrowserOfflineWhisper,
  getDesktopVoiceStatus,
  getLastBrowserWhisperError,
  installDesktopVoicePack,
  removeDesktopVoicePack,
} from '@/lib/ai/speech-engine';
import {
  getLastSemanticEncoderError,
  getOfflineEmbeddingFn,
} from '@/lib/ai/semantic-router';
import { CopilotMemoryService } from '@/lib/ai/copilot/memory-service';
import { createBrowserIndexedDbCopilotStore } from '@/lib/ai/copilot/persistence-store';
import { deleteMemoryFromServer, syncMemoryToServer } from '@/lib/ai/copilot/api-sync';
import type { ScopedMemoryRecord } from '@/lib/ai/copilot/types';
import type {
  AiDiagnosticSnapshot,
  AiProviderId,
  AiRuntimePreference,
  AiRuntimeStatus,
  DesktopVoiceStatus,
  EpisodicMemoryRule,
  MuxaroAiV3Settings,
  WebGpuAvailability,
} from '@/lib/ai/types';
import { isDesktopApp } from '@/lib/native-bridge';
import { AdaptiveRangeSlider, AdaptiveSwitch } from '@/components/glass/AdaptiveGlass';
import {
  type GlassMode,
  DEFAULT_FROST_INTENSITY,
  DEFAULT_LIQUID_INTENSITY,
  useGlassAppearance,
} from '@/lib/glass-mode';
import { applyThemeWithSweep } from '@/lib/theme-sweep';

type SettingsTab = 'appearance' | 'downloads' | 'ai' | 'worker';

export default function SettingsPage() {
  const { settings, mounted, updateSettings, updateManySettings, resetSettings } = useMuxaroSettings();
  const {
    mode: glassMode,
    frostIntensity,
    liquidIntensity,
    mounted: glassMounted,
    setMode: setGlassMode,
    setFrostIntensity,
    setLiquidIntensity,
  } = useGlassAppearance();
  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [autoDownload, setAutoDownload] = useState<boolean>(true);
  const [customWorkerInput, setCustomWorkerInput] = useState<string>('');
  const [testingWorker, setTestingWorker] = useState<boolean>(false);
  const [workerTestResult, setWorkerTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [saveWorkerFeedback, setSaveWorkerFeedback] = useState<boolean>(false);
  const [clearedDataFeedback, setClearedDataFeedback] = useState<boolean>(false);

  // AI & Memory v3 state
  const [aiSettings, setAiSettings] = useState<MuxaroAiV3Settings>(DEFAULT_AI_V3_SETTINGS);
  const [byokInput, setByokInput] = useState<string>('');
  const [hasStoredKey, setHasStoredKey] = useState<boolean>(false);
  const [aiSavedNote, setAiSavedNote] = useState<string | null>(null);
  const [lanUrlInput, setLanUrlInput] = useState<string>('');
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [aiDiag, setAiDiag] = useState<AiDiagnosticSnapshot | null>(null);
  const [testingAi, setTestingAi] = useState<boolean>(false);
  const [aiTestMsg, setAiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [webgpuInfo, setWebgpuInfo] = useState<WebGpuAvailability | null>(null);
  const [webgpuBusy, setWebgpuBusy] = useState<boolean>(false);
  const [webgpuLoadStatus, setWebgpuLoadStatus] = useState<string | null>(null);
  const [desktopExeMode, setDesktopExeMode] = useState<boolean>(false);
  const [desktopAiRuntime, setDesktopAiRuntime] = useState<AiRuntimeStatus | null>(null);
  const [desktopVoice, setDesktopVoice] = useState<DesktopVoiceStatus | null>(null);
  const [voicePackBusyId, setVoicePackBusyId] = useState<string | null>(null);
  const [ollamaTagInput, setOllamaTagInput] = useState<string>('llama3.2:1b');
  const [ollamaPullBusy, setOllamaPullBusy] = useState<boolean>(false);
  const [localModelNote, setLocalModelNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [offlineBrowserBusy, setOfflineBrowserBusy] = useState<boolean>(false);
  const [memoryRules, setMemoryRules] = useState<EpisodicMemoryRule[]>([]);
  const [scopedMemories, setScopedMemories] = useState<ScopedMemoryRecord[]>([]);
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState<string>('');
  const [learnedSkills, setLearnedSkills] = useState<LearnedSkillRecipe[]>([]);
  const [mcpNameInput, setMcpNameInput] = useState<string>('');
  const [mcpUrlInput, setMcpUrlInput] = useState<string>('');
  const [mcpStatus, setMcpStatus] = useState<string | null>(null);

  const reloadScopedMemories = async () => {
    try {
      const store = await createBrowserIndexedDbCopilotStore();
      const rows = await store.listMemories('local-workspace-user', { includeInactive: false });
      setScopedMemories(rows);
    } catch {}
  };

  const reloadAiPanels = () => {
    const desktop = isDesktopApp();
    setDesktopExeMode(desktop);
    const loaded = loadAiV3Settings();
    setAiSettings(loaded);
    setLanUrlInput(getSavedLanMeshUrl() || loaded.customLocalEngineUrl || '');
    setDiscoveredModels(getCachedDiscoveredModels(loaded.provider));
    setAiDiag(loadAiDiagnosticSnapshot());
    setHasStoredKey(hasClientByokKeySync());
    void probeByokConfiguredAsync().then((res) => {
      if (res.configured) setHasStoredKey(true);
    });
    setMemoryRules(listMemoryRules());
    void reloadScopedMemories();
    setLearnedSkills(listLearnedSkills());
    void probeWebGpuAvailability().then(setWebgpuInfo).catch(() => {});
    if (desktop) {
      void detectAiRuntimeStatus().then(setDesktopAiRuntime).catch(() => {});
      void getDesktopVoiceStatus().then(setDesktopVoice).catch(() => {});
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('muxaro-auto-download');
      setAutoDownload(stored === null ? true : getAutoDownloadPreference());
      reloadAiPanels();

      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'downloads' || tab === 'video' || tab === 'audio') setActiveTab('downloads');
      else if (tab === 'ai' || tab === 'memory' || tab === 'models') setActiveTab('ai');
      else if (tab === 'worker' || tab === 'instances') setActiveTab('worker');
    }
  }, []);

  useEffect(() => {
    if (mounted) {
      setCustomWorkerInput(settings.customWorkerUrl);
    }
  }, [mounted, settings.customWorkerUrl]);

  const handleToggleAutoDownload = () => {
    const next = !autoDownload;
    setAutoDownload(next);
    setAutoDownloadPreference(next);
  };

  const handleWorkerTest = async () => {
    const target = customWorkerInput.trim();
    if (!target) {
      setWorkerTestResult({ success: false, message: 'Enter a worker URL to test.' });
      return;
    }
    setTestingWorker(true);
    setWorkerTestResult(null);
    try {
      const cleanUrl = target.replace(/\/+$/, '');
      const healthUrl = cleanUrl.endsWith('/health') ? cleanUrl : `${cleanUrl}/api/health`;
      const res = await fetch(healthUrl, { method: 'GET' });
      if (res.ok) {
        setWorkerTestResult({ success: true, message: 'Worker connected and healthy.' });
      } else {
        setWorkerTestResult({ success: false, message: `Worker returned HTTP ${res.status}.` });
      }
    } catch (err: any) {
      setWorkerTestResult({ success: false, message: err?.message || 'Connection failed.' });
    } finally {
      setTestingWorker(false);
    }
  };

  const handleWorkerSave = () => {
    const clean = customWorkerInput.trim();
    updateSettings('customWorkerUrl', clean);
    if (typeof window !== 'undefined') {
      if (clean) window.localStorage.setItem('muxaro_custom_worker_url', clean);
      else window.localStorage.removeItem('muxaro_custom_worker_url');
    }
    setSaveWorkerFeedback(true);
    setTimeout(() => setSaveWorkerFeedback(false), 1800);
  };

  const handleClearLocalData = () => {
    if (typeof window === 'undefined') return;
    try {
      const keysToRemove = [
        'muxaro_downloads_history_v1',
        'muxaro_user_settings',
        'muxaro_custom_worker_url',
        'muxaro_recent_tools_v1',
        'muxaro_pinned_tools_v1',
        'muxaro_workspace_prefs_v1',
        'muxaro_locale_v1',
      ];
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      window.sessionStorage.removeItem('muxaro_cached_jobs');
      if (typeof indexedDB !== 'undefined') {
        ['muxaro_workspace_v1', 'muxaro_doc_thumbs_v1', 'muxaro_session_store', 'muxaro_chat_sessions_v1'].forEach(
          (dbName) => {
            try {
              indexedDB.deleteDatabase(dbName);
            } catch {}
          }
        );
      }
      if ('caches' in window) {
        void window.caches
          .keys()
          .then((names) => Promise.all(names.map((n) => window.caches.delete(n))))
          .catch(() => {});
      }
      setClearedDataFeedback(true);
      setTimeout(() => setClearedDataFeedback(false), 2000);
    } catch {}
  };

  const tabs: { id: SettingsTab; label: string; Icon: React.ElementType }[] = [
    { id: 'appearance', label: 'Appearance', Icon: Sun },
    { id: 'downloads', label: 'Download Defaults', Icon: Download },
    { id: 'ai', label: 'AI & Memory', Icon: Sparkles },
    { id: 'worker', label: 'Worker & Data', Icon: Server },
  ];

  return (
    <div className="w-full min-h-[calc(100dvh-140px)] pb-16">
      <section className="muxaro-hero-surface border-b border-line">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div className="mb-3 muxaro-native-hide-website">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-content-secondary hover:text-content transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to downloader</span>
            </Link>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold leading-tight tracking-[-0.03em] text-content sm:text-3xl">
                Settings
              </h1>
              <p className="text-xs sm:text-sm text-content-secondary mt-1">
                Preferences &amp; saved details stay privately on this device.
              </p>
            </div>
            <button
              type="button"
              onClick={resetSettings}
              className="ios-glass-pill h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset defaults</span>
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Clean iOS Segmented Tab Switcher */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
        >
          {tabs.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                    : 'text-content-secondary hover:text-content'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Appearance */}
        {activeTab === 'appearance' && (
          <div className="ios-glass-card rounded-[22px] p-6 space-y-6">
            <div>
              <h2 className="text-[1rem] leading-6 font-bold text-content">Theme</h2>
              <p className="text-xs text-content-secondary mt-1">
                Match your system appearance or force light/dark canvas.
              </p>
              <div className="grid grid-cols-3 gap-2.5 mt-3">
                {(['auto', 'light', 'dark'] as MuxaroTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={(e) => {
                      const nextDark =
                        t === 'dark' ||
                        (t === 'auto' &&
                          typeof window !== 'undefined' &&
                          window.matchMedia('(prefers-color-scheme: dark)').matches);
                      applyThemeWithSweep(nextDark, e.currentTarget, () => {
                        updateSettings('theme', t);
                      });
                    }}
                    className={`h-10 px-4 rounded-xl text-xs font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      settings.theme === t
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                        : 'ios-glass-pill text-content-secondary hover:text-content'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* 8 Light ("White") Canvas Themes */}
            <div className="pt-5 border-t border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-content inline-flex items-center gap-1.5">
                    <Sun className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>Light mode canvases (8 themes)</span>
                  </h2>
                  <p className="text-xs text-content-secondary mt-0.5">
                    Choose any daylight color theme, such as Botanical Sage, Warm Terracotta, or Nordic Sky, to restyle the workspace.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-content-tertiary">
                  Active: {LIGHT_BG_PRESETS.find((p) => p.id === settings.lightBackground)?.name || 'Cotton Atelier'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {LIGHT_BG_PRESETS.map((preset) => {
                  const selected = settings.lightBackground === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={(e) => {
                        applyThemeWithSweep(false, e.currentTarget, () => {
                          updateManySettings({ lightBackground: preset.id, theme: 'light' });
                        });
                      }}
                      className={`group text-left rounded-2xl border p-2.5 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        selected
                          ? 'border-brand ring-1 ring-brand/40 shadow-sm bg-surface-elevated/60'
                          : 'border-line bg-surface-elevated/30 hover:border-line-hover'
                      }`}
                    >
                      {/* Miniature live swatch preview */}
                      <div
                        className="h-14 w-full rounded-xl border border-black/10 p-2 flex flex-col justify-between"
                        style={{ backgroundColor: preset.baseHex }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-2.5 w-8 rounded-full"
                            style={{ backgroundColor: preset.inkHex, opacity: 0.85 }}
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                        </div>
                        <div
                          className="h-5 w-full rounded-md border border-black/8 px-1.5 flex items-center justify-between"
                          style={{ backgroundColor: preset.surfaceHex }}
                        >
                          <span
                            className="h-1.5 w-10 rounded-full"
                            style={{ backgroundColor: preset.inkHex, opacity: 0.45 }}
                          />
                          <span
                            className="h-2 w-4 rounded-full"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-content truncate">
                          {preset.name}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-[11px] text-content-secondary leading-snug mt-0.5">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6 Dark Mode Canvas Themes */}
            <div className="pt-5 border-t border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-content inline-flex items-center gap-1.5">
                    <Moon className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>Dark mode canvases (6 themes)</span>
                  </h2>
                  <p className="text-xs text-content-secondary mt-0.5">
                    Low-glare dark finishes—including Matte Charcoal, Abyssal Green, Espresso Dark, and Midnight Cobalt.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-content-tertiary">
                  Active: {DARK_BG_PRESETS.find((p) => p.id === settings.darkBackground)?.name || 'Obsidian OLED'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {DARK_BG_PRESETS.map((preset) => {
                  const selected = settings.darkBackground === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={(e) => {
                        applyThemeWithSweep(true, e.currentTarget, () => {
                          updateManySettings({ darkBackground: preset.id, theme: 'dark' });
                        });
                      }}
                      className={`group text-left rounded-2xl border p-3 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        selected
                          ? 'border-brand ring-1 ring-brand/40 shadow-sm bg-surface-elevated/60'
                          : 'border-line bg-surface-elevated/30 hover:border-line-hover'
                      }`}
                    >
                      <div
                        className="h-16 w-full rounded-xl border border-white/10 p-2.5 flex flex-col justify-between"
                        style={{ backgroundColor: preset.baseHex }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-2.5 w-10 rounded-full"
                            style={{ backgroundColor: preset.inkHex, opacity: 0.9 }}
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                        </div>
                        <div
                          className="h-6 w-full rounded-md border border-white/10 px-2 flex items-center justify-between"
                          style={{ backgroundColor: preset.surfaceHex }}
                        >
                          <span
                            className="h-1.5 w-12 rounded-full"
                            style={{ backgroundColor: preset.inkHex, opacity: 0.5 }}
                          />
                          <span
                            className="h-2.5 w-5 rounded-full"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-content">{preset.name}</span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-[11px] text-content-secondary leading-snug mt-0.5">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-line space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-content">Window &amp; surface style</h2>
                  <p className="text-xs text-content-secondary mt-0.5">
                    Choose between clean solid cards, soft frosted glass, or rich depth across the app.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGlassMode('frost');
                    setFrostIntensity(DEFAULT_FROST_INTENSITY);
                    setLiquidIntensity(DEFAULT_LIQUID_INTENSITY);
                  }}
                  className="text-[11px] font-medium text-content-secondary hover:text-content underline-offset-2 hover:underline"
                >
                  Reset defaults
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Website glass mode">
                {(
                  [
                    {
                      id: 'off' as GlassMode,
                      title: 'Solid (Fastest)',
                      desc: 'Clean solid backgrounds · zero blur · best battery life.',
                    },
                    {
                      id: 'frost' as GlassMode,
                      title: 'Soft Frost (Balanced)',
                      desc: 'Light frosted glass · smooth scrolling on all devices.',
                    },
                    {
                      id: 'liquid' as GlassMode,
                      title: 'Depth Glass',
                      desc: 'Dynamic lens refraction effect · uses extra graphics power.',
                    },
                  ] as const
                ).map((option) => {
                  const selected = (glassMounted ? glassMode : 'frost') === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setGlassMode(option.id)}
                      className={`text-left p-3.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        selected
                          ? 'border-brand bg-brand/10 dark:bg-brand/15 ring-1 ring-brand/40'
                          : 'border-line bg-surface-elevated/60 hover:bg-surface-muted'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-content">{option.title}</span>
                        {selected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-[11px] text-content-secondary mt-1 leading-relaxed">
                        {option.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div
                  className={`rounded-xl border p-4 space-y-2.5 transition-opacity ${
                    (glassMounted ? glassMode : 'frost') === 'frost'
                      ? 'border-brand/35 bg-surface-elevated/70'
                      : 'border-line bg-surface-elevated/40 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-content">Frost amount</span>
                    <span className="font-mono font-semibold text-content tabular-nums">
                      {glassMounted ? frostIntensity : DEFAULT_FROST_INTENSITY}%
                    </span>
                  </div>
                  <AdaptiveRangeSlider
                    min={0}
                    max={100}
                    step={1}
                    value={glassMounted ? frostIntensity : DEFAULT_FROST_INTENSITY}
                    onChange={(val) => {
                      setFrostIntensity(val);
                      if (glassMode !== 'frost') setGlassMode('frost');
                    }}
                    aria-label="Frost intensity percentage"
                    showValue={false}
                    label=""
                    startIcon="none"
                    endIcon="none"
                  />
                  <p className="text-[11px] text-content-secondary">
                    Adjusts background blur depth and panel transparency.
                  </p>
                </div>

                <div
                  className={`rounded-xl border p-4 space-y-2.5 transition-opacity ${
                    (glassMounted ? glassMode : 'frost') === 'liquid'
                      ? 'border-brand/35 bg-surface-elevated/70'
                      : 'border-line bg-surface-elevated/40 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-content">Depth glass amount</span>
                    <span className="font-mono font-semibold text-content tabular-nums">
                      {glassMounted ? liquidIntensity : DEFAULT_LIQUID_INTENSITY}%
                    </span>
                  </div>
                  <AdaptiveRangeSlider
                    min={0}
                    max={100}
                    step={1}
                    value={glassMounted ? liquidIntensity : DEFAULT_LIQUID_INTENSITY}
                    onChange={(val) => {
                      setLiquidIntensity(val);
                      if (glassMode !== 'liquid') setGlassMode('liquid');
                    }}
                    aria-label="Liquid Glass intensity percentage"
                    showValue={false}
                    label=""
                    startIcon="none"
                    endIcon="none"
                  />
                  <p className="text-[11px] text-content-secondary">
                    Controls lens glow and refraction depth when enabled.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-line flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-content">Reduce motion</h2>
                <p className="text-xs text-content-secondary mt-0.5">
                  Minimize animations and ambient background effects for faster rendering.
                </p>
              </div>
              <AdaptiveSwitch
                size="md"
                label=""
                checked={settings.reduceMotion}
                onChange={(next: boolean) => updateSettings('reduceMotion', next)}
              />
            </div>
          </div>
        )}

        {/* Tab 2: Download Defaults */}
        {activeTab === 'downloads' && (
          <div className="muxaro-card p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                  Default video quality
                </label>
                <select
                  value={settings.videoQuality}
                  onChange={(e) => updateSettings('videoQuality', e.target.value as VideoQuality)}
                  className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-medium text-content"
                >
                  <option value="auto">Auto (Best available)</option>
                  <option value="4320p">8K (4320p)</option>
                  <option value="2160p">4K (2160p)</option>
                  <option value="1440p">2K (1440p)</option>
                  <option value="1080p">1080p Full HD</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                  Default video container
                </label>
                <select
                  value={settings.containerFormat}
                  onChange={(e) => updateSettings('containerFormat', e.target.value as ContainerFormat)}
                  className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-medium text-content"
                >
                  <option value="auto">Auto (MP4)</option>
                  <option value="mp4">MP4</option>
                  <option value="mkv">MKV</option>
                  <option value="webm">WebM</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                  Default audio format
                </label>
                <select
                  value={settings.audioFormat}
                  onChange={(e) => updateSettings('audioFormat', e.target.value as AudioFormat)}
                  className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-medium text-content"
                >
                  <option value="mp3">MP3 (320 kbps)</option>
                  <option value="flac">FLAC (Lossless)</option>
                  <option value="m4a">M4A (Apple AAC)</option>
                  <option value="opus">Opus</option>
                  <option value="wav">WAV (PCM)</option>
                </select>
              </div>
            </div>

            <div className="pt-5 border-t border-line flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-content">Mute audio by default</h2>
                <p className="text-xs text-content-secondary mt-0.5">
                  Strip audio tracks automatically when downloading video streams.
                </p>
              </div>
              <AdaptiveSwitch
                size="md"
                label=""
                checked={settings.muteVideo}
                onChange={(next: boolean) => updateSettings('muteVideo', next)}
              />
            </div>

            <div className="pt-5 border-t border-line flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-content">Auto-save when processing finishes</h2>
                <p className="text-xs text-content-secondary mt-0.5">
                  Automatically trigger browser file save as soon as progress reaches 100%.
                </p>
              </div>
              <AdaptiveSwitch
                size="md"
                label=""
                checked={autoDownload}
                onChange={() => handleToggleAutoDownload()}
              />
            </div>
          </div>
        )}

        {/* Tab 3: AI & Memory (WebGPU, BYOK, Voyager Skills, Dreaming Memory & MCP) */}
        {activeTab === 'ai' && (
          <div className="space-y-6">
            {/* Engine Mode & BYOK Keys */}
            <div className="muxaro-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[1rem] leading-6 font-bold text-content flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>AI Assistant &amp; Connected Keys</span>
                  </h2>
                  <p className="text-xs text-content-secondary mt-1">
                    Use free built-in on-device AI, a local desktop app, or connect your own API key. Keys stay on your device.
                  </p>
                </div>
                {hasStoredKey && (
                  <span className="px-2.5 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Key active ({aiSettings.provider})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    Runtime Priority
                  </label>
                  <select
                    value={aiSettings.runtimePreference}
                    onChange={(e) => {
                      const next = {
                        ...aiSettings,
                        runtimePreference: e.target.value as AiRuntimePreference,
                      };
                      setAiSettings(next);
                      saveAiV3Settings(next);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-medium text-content"
                  >
                    <option value="auto">Auto Smart Routing (Structured LangGraph + Cloud/Ollama)</option>
                    <option value="desktop-ollama">Desktop Ollama / LM Studio</option>
                    <option value="lan-mesh">PC Wi-Fi AI Mesh (Phone -&gt; PC)</option>
                    <option value="webgpu-local">On-Device Browser WebGPU (Experimental · High RAM)</option>
                    <option value="byok-cloud">Connected API Key</option>
                    <option value="tier0-offline">Structured Local AI (LangGraph · 0 MB VRAM)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    Cloud Provider
                  </label>
                  <select
                    value={aiSettings.provider}
                    onChange={(e) => {
                      const prov = e.target.value as AiProviderId;
                      const cached = getCachedDiscoveredModels(prov);
                      const models = cached.length ? cached : PROVIDER_DEFAULT_MODELS[prov];
                      setDiscoveredModels(models);
                      const next = {
                        ...aiSettings,
                        provider: prov,
                        model: models[0],
                      };
                      setAiSettings(next);
                      saveAiV3Settings(next);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-medium text-content"
                  >
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI (GPT / o3-mini)</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="groq">Groq</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    Model ID
                  </label>
                  <input
                    type="text"
                    list="muxaro-settings-models"
                    value={aiSettings.model}
                    onChange={(e) => {
                      const next = { ...aiSettings, model: e.target.value };
                      setAiSettings(next);
                      saveAiV3Settings(next);
                    }}
                    placeholder={PROVIDER_DEFAULT_MODELS[aiSettings.provider][0]}
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-mono text-content"
                  />
                  <datalist id="muxaro-settings-models">
                    {Array.from(
                      new Set([...discoveredModels, ...PROVIDER_DEFAULT_MODELS[aiSettings.provider]])
                    ).map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    PC Wi-Fi AI / Ollama / LM Studio URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={lanUrlInput}
                    onChange={(e) => setLanUrlInput(e.target.value)}
                    placeholder="http://192.168.1.5:11434 or http://192.168.1.5:PORT"
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-mono text-content"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    Wi-Fi Mesh PIN (Optional)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={aiSettings.lanMeshPin}
                    onChange={(e) => {
                      const next = { ...aiSettings, lanMeshPin: e.target.value };
                      setAiSettings(next);
                      saveAiV3Settings(next);
                    }}
                    placeholder="6-digit PIN"
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-mono text-content"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    API Key (Optional · Overrides server fallback)
                  </label>
                  <input
                    type="password"
                    value={byokInput}
                    onChange={(e) => setByokInput(e.target.value)}
                    placeholder={hasStoredKey ? 'Saved key active — enter new key to replace' : 'Paste Gemini / OpenAI / Anthropic / Groq key'}
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-mono text-content"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1.5">
                    Key Storage
                  </label>
                  <select
                    value={aiSettings.keyPersistence}
                    onChange={(e) => {
                      const next = {
                        ...aiSettings,
                        keyPersistence: e.target.value as KeyPersistenceMode,
                      };
                      setAiSettings(next);
                      saveAiV3Settings(next);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-line bg-base text-xs font-medium text-content"
                  >
                    <option value="session">This tab session only</option>
                    <option value="device-encrypted">Encrypted local device (AES-GCM / Keystore)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const cleanLan = lanUrlInput.trim().replace(/\/+$/, '');
                    setSavedLanMeshUrl(cleanLan);
                    const nextSettings = { ...aiSettings, customLocalEngineUrl: cleanLan };
                    setAiSettings(nextSettings);
                    saveAiV3Settings(nextSettings);
                    if (byokInput.trim()) {
                      await saveClientByokKey(aiSettings.provider, byokInput, aiSettings.keyPersistence);
                      setByokInput('');
                      const st = await probeByokConfiguredAsync();
                      setHasStoredKey(st.configured);
                      window.dispatchEvent(new CustomEvent('muxaro:ai-settings-changed', { detail: nextSettings }));
                    }
                    setAiSavedNote('AI configuration saved cleanly.');
                    setTimeout(() => setAiSavedNote(null), 2400);
                  }}
                  className="px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold hover:bg-brand-hover"
                >
                  Save AI Settings
                </button>
                <button
                  type="button"
                  disabled={testingAi}
                  onClick={async () => {
                    setTestingAi(true);
                    setAiTestMsg(null);
                    try {
                      const target =
                        aiSettings.runtimePreference === 'lan-mesh' ||
                        aiSettings.runtimePreference === 'desktop-ollama' ||
                        Boolean(lanUrlInput.trim())
                          ? 'local-lan'
                          : 'cloud-byok';
                      const res = await testAiProviderConnection({
                        target,
                        provider: aiSettings.provider,
                        apiKey: byokInput.trim() || undefined,
                        endpointUrl: lanUrlInput.trim() || undefined,
                        pin: aiSettings.lanMeshPin,
                      });
                      if (res.models.length) {
                        setDiscoveredModels(res.models);
                      }
                      setAiDiag(loadAiDiagnosticSnapshot());
                      setAiTestMsg({
                        ok: res.ok,
                        text: res.ok
                          ? `Connected (${res.latencyMs} ms · ${res.models.length} models found)`
                          : res.error || 'Connection test failed.',
                      });
                    } finally {
                      setTestingAi(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-brand disabled:opacity-50"
                >
                  {testingAi ? 'Testing…' : 'Test Connection & Refresh Models'}
                </button>
                {hasStoredKey && (
                  <button
                    type="button"
                    onClick={async () => {
                      await saveClientByokKey(aiSettings.provider, '', 'session');
                      setHasStoredKey(false);
                      setAiSavedNote('Cleared API key from device.');
                      setTimeout(() => setAiSavedNote(null), 2200);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content-secondary hover:text-error"
                  >
                    Remove Key
                  </button>
                )}
                {aiSavedNote && <span className="text-xs text-emerald-600 dark:text-emerald-400">{aiSavedNote}</span>}
              </div>

              {(aiTestMsg || aiDiag) && (
                <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-1 text-xs">
                  {aiTestMsg && (
                    <div className={aiTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-error font-semibold'}>
                      {aiTestMsg.text}
                    </div>
                  )}
                  {aiDiag && (
                    <div className="text-content-secondary space-y-0.5 text-[11px]">
                      <div>
                        <strong className="text-content">Diagnostics:</strong> {aiDiag.providerLabel} · State:{' '}
                        <span className="font-mono">{aiDiag.connectionState}</span>
                        {aiDiag.latencyMs ? ` · Latency: ${aiDiag.latencyMs} ms` : ''}
                      </div>
                      <div className="font-mono text-[10px] truncate">
                        Endpoint: {aiDiag.endpoint} · Model: {aiDiag.selectedModel}
                      </div>
                      {aiDiag.availableModels.length > 0 && (
                        <div className="truncate">
                          Models: {aiDiag.availableModels.slice(0, 6).join(', ')}
                          {aiDiag.availableModels.length > 6 ? ` +${aiDiag.availableModels.length - 6} more` : ''}
                        </div>
                      )}
                      {aiDiag.lastError && <div className="text-amber-600 dark:text-amber-400">Last error: {aiDiag.lastError}</div>}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Browser WebGPU Local SLM */}
            <div className="muxaro-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[1rem] leading-6 font-bold text-content flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>On-Device AI Models</span>
                  </h2>
                  <p className="text-xs text-content-secondary mt-1">
                    {webgpuInfo?.supported
                      ? 'Your browser supports private on-device AI acceleration.'
                      : webgpuInfo?.reason || 'Checking browser support for on-device AI…'}
                  </p>
                </div>
                {webgpuInfo && webgpuInfo.cachedModels.length > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-surface-elevated border border-line text-[11px] font-mono text-content">
                    Cached locally
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {WEBGPU_RECOMMENDED_MODELS.map((m) => {
                  const selected = aiSettings.webgpuModelId === m.id;
                  const f32Id = m.id.replace(/-q4f16_1-MLC$/i, '-q4f32_1-MLC');
                  const cached = Boolean(
                    webgpuInfo?.cachedModels.includes(m.id) || webgpuInfo?.cachedModels.includes(f32Id)
                  );
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const next = { ...aiSettings, webgpuModelId: m.id };
                        setAiSettings(next);
                        saveAiV3Settings(next);
                      }}
                      className={`p-3 rounded-xl border text-left space-y-1 transition-colors ${
                        selected
                          ? 'border-brand bg-brand/8'
                          : 'border-line bg-base hover:border-line-hover'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="text-xs font-semibold text-content">{m.label}</div>
                        {cached && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold shrink-0">
                            Cached
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-content-secondary leading-snug">{m.notes}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!webgpuInfo?.supported || webgpuBusy}
                  onClick={async () => {
                    setWebgpuBusy(true);
                    setWebgpuLoadStatus('Checking device compatibility & starting download…');
                    try {
                      await ensureWebGpuEngine(aiSettings.webgpuModelId, (p) =>
                        setWebgpuLoadStatus(`${p.progressPct}% — ${p.text}`)
                      );
                      setWebgpuLoadStatus('AI model downloaded and saved on this device.');
                      reloadAiPanels();
                    } catch (err) {
                      setWebgpuLoadStatus(err instanceof Error ? err.message : 'On-device AI setup failed.');
                    } finally {
                      setWebgpuBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-content text-base text-xs font-semibold disabled:opacity-45"
                >
                  {webgpuBusy ? 'Downloading Model…' : 'Download & Ready Model'}
                </button>
                <button
                  type="button"
                  disabled={webgpuBusy}
                  onClick={() => {
                    const next = { ...aiSettings, runtimePreference: 'webgpu-local' as AiRuntimePreference };
                    setAiSettings(next);
                    saveAiV3Settings(next);
                    setWebgpuLoadStatus('Active chat engine set to On-Device AI.');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content hover:border-brand disabled:opacity-45"
                >
                  Use On-Device Default
                </button>
                <button
                  type="button"
                  disabled={webgpuBusy}
                  onClick={async () => {
                    await purgeWebGpuCache();
                    setWebgpuLoadStatus('Cleared saved AI model cache from this browser.');
                    reloadAiPanels();
                  }}
                  className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content-secondary hover:text-content disabled:opacity-45"
                >
                  Clear Saved Model
                </button>
                {webgpuLoadStatus && <span className="text-xs text-content-secondary">{webgpuLoadStatus}</span>}
              </div>
            </div>

            {/* Offline Voice & Local Engine Packs */}
            <div className="muxaro-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[1rem] leading-6 font-bold text-content flex items-center gap-2">
                    <Download className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>Offline Voice &amp; Search Packs</span>
                  </h2>
                  <p className="text-xs text-content-secondary mt-1">
                    Download compact voice dictation and document search packs so chat and mic work without internet or API keys.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={offlineBrowserBusy}
                  onClick={async () => {
                    setOfflineBrowserBusy(true);
                    setLocalModelNote({ ok: true, text: 'Downloading offline search & voice dictation pack (~55 MB)…' });
                    try {
                      const [emb, whisp] = await Promise.all([
                        getOfflineEmbeddingFn(true),
                        getBrowserOfflineWhisper(),
                      ]);
                      if (emb && whisp) {
                        setLocalModelNote({ ok: true, text: 'Offline document search and voice dictation are ready.' });
                      } else {
                        const errText =
                          (!emb ? getLastSemanticEncoderError() : '') ||
                          (!whisp ? getLastBrowserWhisperError() : '') ||
                          'Could not download offline packs.';
                        setLocalModelNote({ ok: false, text: errText });
                      }
                    } catch (err) {
                      setLocalModelNote({
                        ok: false,
                        text: err instanceof Error ? err.message : 'Offline pack download failed.',
                      });
                    } finally {
                      setOfflineBrowserBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated hover:border-brand text-xs font-semibold text-content disabled:opacity-45"
                >
                  {offlineBrowserBusy ? 'Downloading (~55 MB)…' : 'Install Offline Voice & Search'}
                </button>
              </div>

              {desktopExeMode && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-line bg-base space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-content">Desktop Whisper &amp; Neural Voice Packs</span>
                      <span className="text-[11px] text-content-secondary">
                        {desktopVoice?.whisperReady ? 'Whisper Ready ✓' : 'Not installed'}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {(desktopVoice?.packs || []).map((pack) => (
                        <div
                          key={pack.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-line bg-surface"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-content truncate">{pack.label}</div>
                            <div className="text-[11px] text-content-tertiary">{pack.sizeLabel}</div>
                          </div>
                          {pack.installed ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Installed
                              </span>
                              <button
                                type="button"
                                disabled={voicePackBusyId !== null}
                                onClick={async () => {
                                  setVoicePackBusyId(pack.id);
                                  setLocalModelNote(null);
                                  try {
                                    const updated = await removeDesktopVoicePack(pack.id);
                                    setDesktopVoice(updated);
                                    setLocalModelNote({ ok: true, text: `Removed ${pack.label}.` });
                                  } catch (err) {
                                    setLocalModelNote({
                                      ok: false,
                                      text: err instanceof Error ? err.message : 'Remove failed.',
                                    });
                                  } finally {
                                    setVoicePackBusyId(null);
                                  }
                                }}
                                aria-label={`Remove ${pack.label}`}
                                className="p-1.5 rounded-lg border border-line hover:text-error"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={voicePackBusyId !== null}
                              onClick={async () => {
                                setVoicePackBusyId(pack.id);
                                setLocalModelNote({ ok: true, text: `Installing ${pack.label} (${pack.sizeLabel})…` });
                                try {
                                  const updated = await installDesktopVoicePack(pack.id);
                                  setDesktopVoice(updated);
                                  setLocalModelNote({ ok: true, text: `${pack.label} installed successfully.` });
                                } catch (err) {
                                  setLocalModelNote({
                                    ok: false,
                                    text: err instanceof Error ? err.message : 'Install failed.',
                                  });
                                } finally {
                                  setVoicePackBusyId(null);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg text-xs font-semibold disabled:opacity-45 shrink-0"
                            >
                              {voicePackBusyId === pack.id ? 'Installing…' : 'Install'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-line bg-base space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-content">Desktop Ollama Model Manager</span>
                      <span
                        className={`text-[11px] font-medium ${
                          desktopAiRuntime?.ollamaAvailable
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-content-secondary'
                        }`}
                      >
                        {desktopAiRuntime?.ollamaAvailable
                          ? `Running (${desktopAiRuntime.ollamaModels.length} models)`
                          : 'Daemon not running (:11434)'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['llama3.2:1b', 'qwen2.5:3b', 'phi4-mini'].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setOllamaTagInput(tag)}
                          className="px-2.5 py-1 rounded-lg border border-line bg-surface text-[11px] font-mono text-content hover:border-brand"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={ollamaTagInput}
                        onChange={(e) => setOllamaTagInput(e.target.value)}
                        placeholder="e.g. llama3.2:1b"
                        className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface text-xs font-mono text-content"
                      />
                      <button
                        type="button"
                        disabled={ollamaPullBusy || !ollamaTagInput.trim()}
                        onClick={async () => {
                          if (!window.muxaroDesktop?.localPort) return;
                          setOllamaPullBusy(true);
                          setLocalModelNote({ ok: true, text: `Pulling Ollama model ${ollamaTagInput.trim()}…` });
                          try {
                            const resp = await fetch(
                              `http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/ollama/pull`,
                              {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ model: ollamaTagInput.trim(), stream: true }),
                              }
                            );
                            if (!resp.ok || !resp.body) {
                              const errJson = await resp.json().catch(() => null);
                              throw new Error(errJson?.error || `Ollama pull HTTP ${resp.status}`);
                            }
                            const reader = resp.body.getReader();
                            const dec = new TextDecoder();
                            let buf = '';
                            let pullErr: string | null = null;
                            while (true) {
                              const { value, done } = await reader.read();
                              if (done) break;
                              buf += dec.decode(value, { stream: true });
                              const lines = buf.split(/\r?\n/);
                              buf = lines.pop() || '';
                              for (const line of lines) {
                                if (!line.startsWith('data:')) continue;
                                try {
                                  const evt = JSON.parse(line.slice(5).trim());
                                  if (evt.error) {
                                    pullErr = String(evt.error);
                                  } else if (evt.status) {
                                    setLocalModelNote({
                                      ok: true,
                                      text:
                                        typeof evt.pct === 'number'
                                          ? `Ollama ${ollamaTagInput.trim()}: ${evt.status} (${evt.pct}%)`
                                          : `Ollama ${ollamaTagInput.trim()}: ${evt.status}`,
                                    });
                                  }
                                } catch {}
                              }
                            }
                            if (pullErr) throw new Error(pullErr);
                            setLocalModelNote({
                              ok: true,
                              text: `Ollama model ${ollamaTagInput.trim()} installed and ready.`,
                            });
                            reloadAiPanels();
                          } catch (err) {
                            setLocalModelNote({
                              ok: false,
                              text: err instanceof Error ? err.message : 'Ollama model pull failed.',
                            });
                          } finally {
                            setOllamaPullBusy(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold disabled:opacity-45 shrink-0"
                      >
                        {ollamaPullBusy ? 'Pulling…' : 'Pull Ollama Model'}
                      </button>
                    </div>
                    {desktopAiRuntime?.ollamaModels && desktopAiRuntime.ollamaModels.length > 0 && (
                      <div className="text-[11px] font-mono text-content-secondary truncate">
                        Installed: {desktopAiRuntime.ollamaModels.join(', ')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {localModelNote && (
                <div
                  className={`p-3 rounded-xl border text-xs ${
                    localModelNote.ok
                      ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300'
                      : 'border-error/30 bg-error/8 text-error'
                  }`}
                >
                  {localModelNote.text}
                </div>
              )}
            </div>

            {/* Dreaming Memory & Voyager Skills */}
            <div className="muxaro-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[1rem] leading-6 font-bold text-content flex items-center gap-2">
                    <Brain className="w-4 h-4 text-brand" aria-hidden="true" />
                    <span>Saved AI Preferences &amp; Workflows</span>
                  </h2>
                  <p className="text-xs text-content-secondary mt-1">
                    Saved assistant preferences stored privately on this device. Review or delete anything anytime.
                  </p>
                </div>
                  <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiSettings.dreamingEnabled}
                      onChange={(e) => {
                        saveAiV3Settings({ dreamingEnabled: e.target.checked });
                        reloadAiPanels();
                      }}
                      className="rounded border-line"
                    />
                    <span>Memory Enabled</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      clearAllMemoryRules();
                      clearAllLearnedSkills();
                      reloadAiPanels();
                    }}
                    className="px-3 py-1.5 rounded-xl border border-line text-xs font-medium text-content-secondary hover:text-error"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-xs font-semibold text-content">
                  Scoped Copilot Memories &amp; Provenance ({scopedMemories.length})
                </div>
                {scopedMemories.length === 0 ? (
                  <p className="text-xs text-content-secondary p-3 rounded-xl border border-line bg-base">
                    No scoped Copilot memories stored yet. Explicit &quot;remember&quot; preferences and project rules appear here with source provenance.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {scopedMemories.map((mem) => (
                      <div key={mem.id} className="p-3 rounded-xl border border-line bg-base space-y-1.5 text-xs">
                        {editingMemoryId === mem.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editingMemoryText}
                              onChange={(e) => setEditingMemoryText(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface text-xs text-content"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const store = await createBrowserIndexedDbCopilotStore();
                                const svc = new CopilotMemoryService(store);
                                const res = await svc.correctMemory({
                                  ownerUserId: 'local-workspace-user',
                                  memoryId: mem.id,
                                  correctedContent: editingMemoryText,
                                });
                                if (res.ok && res.updated) {
                                  void syncMemoryToServer(res.updated);
                                }
                                setEditingMemoryId(null);
                                await reloadScopedMemories();
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-brand text-white text-xs font-medium"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMemoryId(null)}
                              className="px-2 py-1.5 rounded-lg border border-line text-xs text-content-secondary"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="text-content font-medium">{mem.content}</div>
                              <div className="text-[11px] text-content-secondary flex flex-wrap gap-2">
                                <span>scope: {mem.scopeType}</span>
                                <span>type: {mem.memoryType}</span>
                                <span>evidence: {mem.evidenceType}</span>
                                <span>v{mem.version}</span>
                                {mem.sourceMessageIds.length > 0 && (
                                  <span>source: {mem.sourceMessageIds[0]}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMemoryId(mem.id);
                                  setEditingMemoryText(mem.content);
                                }}
                                className="px-2 py-1 rounded border border-line text-[11px] text-content-secondary hover:text-content"
                              >
                                Correct
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const store = await createBrowserIndexedDbCopilotStore();
                                  await store.deleteMemory('local-workspace-user', mem.id);
                                  void deleteMemoryFromServer(mem.id);
                                  await reloadScopedMemories();
                                }}
                                aria-label="Delete scoped memory"
                                className="p-1 text-content-tertiary hover:text-error"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-content">
                    Memory Rules ({memoryRules.length})
                  </div>
                  {memoryRules.length === 0 ? (
                    <p className="text-xs text-content-secondary p-3 rounded-xl border border-line bg-base">
                      No episodic preferences learned yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {memoryRules.map((rule) => (
                        <div
                          key={rule.id}
                          className="p-2.5 rounded-xl border border-line bg-base flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              toggleMemoryRule(rule.id);
                              reloadAiPanels();
                            }}
                            className={`flex-1 text-left truncate ${rule.enabled ? 'text-content' : 'line-through text-content-tertiary'}`}
                          >
                            {rule.ruleText}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteMemoryRule(rule.id);
                              reloadAiPanels();
                            }}
                            aria-label="Delete rule"
                            className="p-1 text-content-tertiary hover:text-error"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-content">
                    Verified Skill Library ({learnedSkills.length})
                  </div>
                  {learnedSkills.length === 0 ? (
                    <p className="text-xs text-content-secondary p-3 rounded-xl border border-line bg-base">
                      No verified multi-step skills saved yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {learnedSkills.map((sk) => (
                        <div
                          key={sk.id}
                          className="p-2.5 rounded-xl border border-line bg-base flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-content truncate">{sk.intentSummary}</div>
                            <div className="text-[11px] text-content-secondary">
                              {sk.domain} · {sk.verifiedPassCount} pass / {sk.failCount} fail
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              deleteLearnedSkill(sk.id);
                              reloadAiPanels();
                            }}
                            aria-label="Delete skill"
                            className="p-1 text-content-tertiary hover:text-error"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* External MCP Servers (Spec 2026-07-28) */}
            <div className="muxaro-card p-6 space-y-4">
              <div>
                <h2 className="text-[1rem] leading-6 font-bold text-content flex items-center gap-2">
                  <Plug className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span>External App Connections (Optional)</span>
                </h2>
                <p className="text-xs text-content-secondary mt-1">
                  Connect compatible external MCP tool servers safely with automatic permission checks.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={mcpNameInput}
                  onChange={(e) => setMcpNameInput(e.target.value)}
                  placeholder="Server label (e.g. Docs)"
                  className="px-3 py-2 rounded-xl border border-line bg-base text-xs text-content sm:w-44"
                />
                <input
                  type="url"
                  value={mcpUrlInput}
                  onChange={(e) => setMcpUrlInput(e.target.value)}
                  placeholder="https://your-mcp-server.example/mcp"
                  className="flex-1 px-3 py-2 rounded-xl border border-line bg-base text-xs font-mono text-content"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const url = mcpUrlInput.trim();
                    const name = mcpNameInput.trim() || 'MCP Server';
                    if (!url) return;
                    setMcpStatus('Inspecting & pinning tool schemas…');
                    try {
                      const res = await discoverMcpToolsWithPinning(url, {});
                      const entry = {
                        id: `mcp-${Date.now()}`,
                        name,
                        url,
                        enabled: true,
                        pinnedToolHashes: res.updatedPins,
                      };
                      const next = { ...aiSettings, mcpServers: [...aiSettings.mcpServers, entry] };
                      setAiSettings(next);
                      saveAiV3Settings(next);
                      setMcpNameInput('');
                      setMcpUrlInput('');
                      setMcpStatus(`Pinned ${res.tools.length} tool(s). ${res.rugPullWarnings[0] || ''}`);
                    } catch (err) {
                      setMcpStatus(err instanceof Error ? err.message : 'Failed to connect MCP server.');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold shrink-0"
                >
                  Connect &amp; Pin
                </button>
              </div>
              {mcpStatus && <div className="text-xs text-content-secondary">{mcpStatus}</div>}
              {aiSettings.mcpServers.length > 0 && (
                <div className="space-y-1.5">
                  {aiSettings.mcpServers.map((srv) => (
                    <div
                      key={srv.id}
                      className="p-2.5 rounded-xl border border-line bg-base flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-content truncate">{srv.name}</div>
                        <div className="text-[11px] font-mono text-content-secondary truncate">{srv.url}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = {
                            ...aiSettings,
                            mcpServers: aiSettings.mcpServers.filter((x) => x.id !== srv.id),
                          };
                          setAiSettings(next);
                          saveAiV3Settings(next);
                        }}
                        className="p-1 text-content-tertiary hover:text-error"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Worker & Data */}
        {activeTab === 'worker' && (
          <div className="muxaro-card p-6 space-y-6">
            <div className="space-y-3">
              <h2 className="text-[1rem] leading-6 font-bold text-content">Custom processing server (Advanced)</h2>
              <p className="text-xs text-content-secondary">
                Optional: connect the app to your own self-hosted MUXARO server. Leave blank to use the default service.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={customWorkerInput}
                  onChange={(e) => setCustomWorkerInput(e.target.value)}
                  placeholder="http://localhost:3000"
                  className="muxaro-input flex-1 px-3.5 py-2.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleWorkerTest}
                  disabled={testingWorker}
                  className="px-4 py-2.5 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-line-hover"
                >
                  {testingWorker ? 'Testing…' : 'Test health'}
                </button>
                <button
                  type="button"
                  onClick={handleWorkerSave}
                  className="px-4 py-2.5 rounded-xl bg-content text-base text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {saveWorkerFeedback ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{saveWorkerFeedback ? 'Saved' : 'Save'}</span>
                </button>
              </div>
              {workerTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    workerTestResult.success
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-error-bg border-error/20 text-error'
                  }`}
                >
                  {workerTestResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{workerTestResult.message}</span>
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-content">Clear browser history &amp; cache</h2>
                <p className="text-xs text-content-secondary mt-0.5">
                  Removes local download history, cached jobs, and saved preferences from this browser.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearLocalData}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-error/30 bg-error-bg text-error text-xs font-semibold hover:opacity-90 shrink-0"
              >
                {clearedDataFeedback ? <Check className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{clearedDataFeedback ? 'Cleared' : 'Clear local data'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
