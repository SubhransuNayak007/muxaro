'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { setLightweightMode } from '@/lib/device-mode';
import {
  type GlassMode,
  DEFAULT_GLASS_MODE,
  DEFAULT_FROST_INTENSITY,
  DEFAULT_LIQUID_INTENSITY,
  GLASS_CHANGE_EVENT,
  getStoredGlassAppearance,
  setStoredGlassAppearance,
} from '@/lib/glass-mode';

export type MuxaroTheme = 'auto' | 'light' | 'dark';
export type LightBackgroundId =
  | 'paper'
  | 'studio-white'
  | 'ceramic'
  | 'linen'
  | 'alabaster'
  | 'mint-sage'
  | 'claude-paper'
  | 'gemini-light';
export type DarkBackgroundId =
  | 'obsidian'
  | 'charcoal'
  | 'graphite'
  | 'midnight'
  | 'claude-code'
  | 'gemini-ai';

export interface ThemeBackgroundPreset<T extends string> {
  id: T;
  name: string;
  subtitle: string;
  baseHex: string;
  surfaceHex: string;
  accentHex: string;
  inkHex: string;
}

export const LIGHT_BG_PRESETS: ReadonlyArray<ThemeBackgroundPreset<LightBackgroundId>> = [
  {
    id: 'paper',
    name: 'Cotton Atelier',
    subtitle: 'Warm archival paper & cobalt',
    baseHex: '#F6F1E7',
    surfaceHex: '#FCF9F2',
    accentHex: '#1E4ED0',
    inkHex: '#1A1612',
  },
  {
    id: 'studio-white',
    name: 'Cupertino White',
    subtitle: 'Pure gallery white & Pro blue',
    baseHex: '#F5F5F7',
    surfaceHex: '#FFFFFF',
    accentHex: '#0066CC',
    inkHex: '#1D1D1F',
  },
  {
    id: 'ceramic',
    name: 'Porcelain Mist',
    subtitle: 'Crisp cool white & alpine sky',
    baseHex: '#F4F7FA',
    surfaceHex: '#FFFFFF',
    accentHex: '#0284C7',
    inkHex: '#0F172A',
  },
  {
    id: 'linen',
    name: 'Kyoto Silk',
    subtitle: 'Soft limestone white & botanical teal',
    baseHex: '#F7F4EE',
    surfaceHex: '#FFFFFF',
    accentHex: '#0F766E',
    inkHex: '#1C1917',
  },
  {
    id: 'alabaster',
    name: 'Pearl Alabaster',
    subtitle: 'Clean mineral white & studio indigo',
    baseHex: '#FAF7F8',
    surfaceHex: '#FFFFFF',
    accentHex: '#4F46E5',
    inkHex: '#18181B',
  },
  {
    id: 'mint-sage',
    name: 'Botanical Sage',
    subtitle: 'Fresh garden white & pine green',
    baseHex: '#F4FAF6',
    surfaceHex: '#FFFFFF',
    accentHex: '#15803D',
    inkHex: '#122219',
  },
  {
    id: 'claude-paper',
    name: 'Warm Terracotta',
    subtitle: 'Warm ivory paper & copper clay',
    baseHex: '#FAF5EE',
    surfaceHex: '#FFFFFF',
    accentHex: '#C96442',
    inkHex: '#1F1B18',
  },
  {
    id: 'gemini-light',
    name: 'Nordic Sky',
    subtitle: 'Crisp studio white & cobalt blue',
    baseHex: '#F6F9FF',
    surfaceHex: '#FFFFFF',
    accentHex: '#2563EB',
    inkHex: '#10182B',
  },
];

export const DARK_BG_PRESETS: ReadonlyArray<ThemeBackgroundPreset<DarkBackgroundId>> = [
  {
    id: 'obsidian',
    name: 'Obsidian OLED',
    subtitle: 'Deep ink black & sapphire rim',
    baseHex: '#07080B',
    surfaceHex: '#111319',
    accentHex: '#3E84F4',
    inkHex: '#F8FAFC',
  },
  {
    id: 'charcoal',
    name: 'Matte Charcoal',
    subtitle: 'Brushed carbon & warm titanium ink',
    baseHex: '#141413',
    surfaceHex: '#1D1D1B',
    accentHex: '#E5E5E0',
    inkHex: '#F5F5F2',
  },
  {
    id: 'graphite',
    name: 'Space Titanium',
    subtitle: 'Anodized matte slate & studio light',
    baseHex: '#121316',
    surfaceHex: '#1A1C21',
    accentHex: '#60A5FA',
    inkHex: '#F4F4F5',
  },
  {
    id: 'midnight',
    name: 'Abyssal Green',
    subtitle: 'Nocturnal forest carbon & emerald',
    baseHex: '#060A0B',
    surfaceHex: '#0D1416',
    accentHex: '#10B981',
    inkHex: '#ECFEFF',
  },
  {
    id: 'claude-code',
    name: 'Espresso Dark',
    subtitle: 'Warm dark espresso & terracotta copper',
    baseHex: '#181615',
    surfaceHex: '#221F1D',
    accentHex: '#D97757',
    inkHex: '#F5EFE8',
  },
  {
    id: 'gemini-ai',
    name: 'Midnight Cobalt',
    subtitle: 'Deep ink slate & cobalt sky accent',
    baseHex: '#080B14',
    surfaceHex: '#101524',
    accentHex: '#4796E3',
    inkHex: '#EEF3FF',
  },
];

export type VideoQuality = 'auto' | '1080p' | '1440p' | '2160p' | '4320p' | '6480p';
export type VideoCodec = 'auto' | 'h264' | 'av1' | 'vp9';
export type ContainerFormat = 'auto' | 'mp4' | 'mkv' | 'webm';
export type AudioFormat = 'mp3' | 'flac' | 'm4a' | 'opus' | 'wav';
export type AudioBitrate = '320' | '256' | '192' | '128';
export type FilenameTemplate = 'title' | 'title_artist' | 'title_id';
export type StreamChunkSize = '1' | '4' | '8' | '16';
export type RequestTimeout = '30' | '60' | '120' | '300';

export interface MuxaroUserSettings {
  // Appearance
  theme: MuxaroTheme;
  lightBackground: LightBackgroundId;
  darkBackground: DarkBackgroundId;
  glassMode: GlassMode;
  frostIntensity: number;
  liquidIntensity: number;
  autoLanguage: boolean;
  preferredLanguage: string;

  // Accessibility
  highContrast: boolean;
  reduceMotion: boolean;

  // Video
  videoQuality: VideoQuality;
  videoCodec: VideoCodec;
  containerFormat: ContainerFormat;
  muteVideo: boolean;

  // Audio
  audioFormat: AudioFormat;
  audioBitrate: AudioBitrate;

  // Metadata
  embedThumbnail: boolean;
  filenameTemplate: FilenameTemplate;

  // Local Processing
  enableWasmMuxing: boolean;

  // Instances
  customWorkerUrl: string;

  // Advanced
  streamChunkSize: StreamChunkSize;
  requestTimeout: RequestTimeout;
}

export const DEFAULT_MUXARO_SETTINGS: MuxaroUserSettings = {
  theme: 'auto',
  lightBackground: 'paper',
  darkBackground: 'obsidian',
  glassMode: DEFAULT_GLASS_MODE,
  frostIntensity: DEFAULT_FROST_INTENSITY,
  liquidIntensity: DEFAULT_LIQUID_INTENSITY,
  autoLanguage: true,
  preferredLanguage: 'english',
  highContrast: false,
  reduceMotion: false,
  videoQuality: 'auto',
  videoCodec: 'auto',
  containerFormat: 'auto',
  muteVideo: false,
  audioFormat: 'mp3',
  audioBitrate: '320',
  embedThumbnail: true,
  filenameTemplate: 'title',
  enableWasmMuxing: true,
  customWorkerUrl: '',
  streamChunkSize: '4',
  requestTimeout: '60',
};

const STORAGE_KEY = 'muxaro_user_settings';
const LEGACY_STORAGE_KEY = 'muxaro_cobalt_settings';
const WORKER_STORAGE_KEY = 'muxaro_custom_worker_url';
const THEME_STORAGE_KEY = 'theme';
const LIGHT_BG_STORAGE_KEY = 'muxaro-light-bg';
const DARK_BG_STORAGE_KEY = 'muxaro-dark-bg';

function applyBackgroundPresetsDom(
  lightBg: LightBackgroundId,
  darkBg: DarkBackgroundId
) {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-light-bg', lightBg);
  root.setAttribute('data-dark-bg', darkBg);
  try {
    window.localStorage.setItem(LIGHT_BG_STORAGE_KEY, lightBg);
    window.localStorage.setItem(DARK_BG_STORAGE_KEY, darkBg);
  } catch {}
}

function applyThemeSetting(theme: MuxaroTheme) {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);

  let isDark: boolean;
  if (theme === 'dark') {
    isDark = true;
  } else if (theme === 'light') {
    isDark = false;
  } else if (storedTheme === 'dark') {
    isDark = true;
  } else if (storedTheme === 'light') {
    isDark = false;
  } else {
    isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  if (isDark) {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
  }
}

export function loadStoredSettings(): MuxaroUserSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_MUXARO_SETTINGS;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    const existingWorker = window.localStorage.getItem(WORKER_STORAGE_KEY) || '';
    const storedTheme = (window.localStorage.getItem(THEME_STORAGE_KEY) as MuxaroTheme) || null;

    let parsed: Partial<MuxaroUserSettings> = {};
    if (raw) {
      parsed = JSON.parse(raw);
    }
    const storedGlass = getStoredGlassAppearance();
    const storedLightBg = window.localStorage.getItem(LIGHT_BG_STORAGE_KEY) as LightBackgroundId | null;
    const storedDarkBg = window.localStorage.getItem(DARK_BG_STORAGE_KEY) as DarkBackgroundId | null;

    const validLight = LIGHT_BG_PRESETS.some((p) => p.id === (storedLightBg || parsed.lightBackground))
      ? ((storedLightBg || parsed.lightBackground) as LightBackgroundId)
      : 'paper';
    const validDark = DARK_BG_PRESETS.some((p) => p.id === (storedDarkBg || parsed.darkBackground))
      ? ((storedDarkBg || parsed.darkBackground) as DarkBackgroundId)
      : 'obsidian';

    return {
      ...DEFAULT_MUXARO_SETTINGS,
      ...parsed,
      theme: storedTheme || parsed.theme || 'auto',
      lightBackground: validLight,
      darkBackground: validDark,
      glassMode: storedGlass.mode || parsed.glassMode || DEFAULT_GLASS_MODE,
      frostIntensity: storedGlass.frostIntensity ?? parsed.frostIntensity ?? DEFAULT_FROST_INTENSITY,
      liquidIntensity: storedGlass.liquidIntensity ?? parsed.liquidIntensity ?? DEFAULT_LIQUID_INTENSITY,
      customWorkerUrl: parsed.customWorkerUrl !== undefined ? parsed.customWorkerUrl : existingWorker,
    };
  } catch {
    return DEFAULT_MUXARO_SETTINGS;
  }
}

export function saveSettings(settings: MuxaroUserSettings): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    // Keep legacy key synced for backward compatibility
    window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(settings));

    // Sync worker URL
    if (settings.customWorkerUrl.trim()) {
      window.localStorage.setItem(WORKER_STORAGE_KEY, settings.customWorkerUrl.trim());
    } else {
      window.localStorage.removeItem(WORKER_STORAGE_KEY);
    }

    applyThemeSetting(settings.theme);
    applyBackgroundPresetsDom(settings.lightBackground, settings.darkBackground);

    setStoredGlassAppearance({
      mode: settings.glassMode,
      frostIntensity: settings.frostIntensity,
      liquidIntensity: settings.liquidIntensity,
    });

    // Synchronize Reduce Motion <-> Eco / Lightweight GPU mode attribute
    setLightweightMode(settings.glassMode === 'off' || Boolean(settings.reduceMotion));

    // Broadcast across windows/tabs
    window.dispatchEvent(
      new CustomEvent('muxaro-settings-changed', { detail: settings })
    );
  } catch {}
}

export function useMuxaroSettings() {
  const [settings, setSettings] = useState<MuxaroUserSettings>(DEFAULT_MUXARO_SETTINGS);
  const [mounted, setMounted] = useState<boolean>(false);
  const settingsRef = useRef<MuxaroUserSettings>(DEFAULT_MUXARO_SETTINGS);
  settingsRef.current = settings;

  useEffect(() => {
    const current = loadStoredSettings();
    applyBackgroundPresetsDom(current.lightBackground, current.darkBackground);
    settingsRef.current = current;
    setSettings(current);
    setMounted(true);

    const handleExternalChange = (e: Event) => {
      const customEvent = e as CustomEvent<MuxaroUserSettings>;
      if (customEvent.detail) {
        if (customEvent.detail === settingsRef.current) return;
        settingsRef.current = customEvent.detail;
        setSettings(customEvent.detail);
      } else {
        const stored = loadStoredSettings();
        settingsRef.current = stored;
        setSettings(stored);
      }
    };

    const handleGlassSync = () => {
      const latestGlass = getStoredGlassAppearance();
      setSettings((prev) => {
        if (
          prev.glassMode === latestGlass.mode &&
          prev.frostIntensity === latestGlass.frostIntensity &&
          prev.liquidIntensity === latestGlass.liquidIntensity
        ) {
          return prev;
        }
        const next = {
          ...prev,
          glassMode: latestGlass.mode,
          frostIntensity: latestGlass.frostIntensity,
          liquidIntensity: latestGlass.liquidIntensity,
        };
        settingsRef.current = next;
        return next;
      });
    };

    window.addEventListener('muxaro-settings-changed', handleExternalChange);
    window.addEventListener(GLASS_CHANGE_EVENT, handleGlassSync);
    window.addEventListener('storage', handleExternalChange);

    return () => {
      window.removeEventListener('muxaro-settings-changed', handleExternalChange);
      window.removeEventListener(GLASS_CHANGE_EVENT, handleGlassSync);
      window.removeEventListener('storage', handleExternalChange);
    };
  }, []);

  const updateSettings = useCallback(
    <K extends keyof MuxaroUserSettings>(key: K, value: MuxaroUserSettings[K]) => {
      const next = { ...settingsRef.current, [key]: value };
      settingsRef.current = next;
      setSettings(next);
      saveSettings(next);
    },
    []
  );

  const updateManySettings = useCallback(
    (patch: Partial<MuxaroUserSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      saveSettings(next);
    },
    []
  );

  const resetSettings = useCallback(() => {
    settingsRef.current = DEFAULT_MUXARO_SETTINGS;
    setSettings(DEFAULT_MUXARO_SETTINGS);
    saveSettings(DEFAULT_MUXARO_SETTINGS);
  }, []);

  return {
    settings,
    mounted,
    updateSettings,
    updateManySettings,
    resetSettings,
  };
}

// Aliases for compatibility
export type CobaltTheme = MuxaroTheme;
export type CobaltSettings = MuxaroUserSettings;
export const DEFAULT_COBALT_SETTINGS = DEFAULT_MUXARO_SETTINGS;
export const useCobaltSettings = useMuxaroSettings;
export const loadStoredCobaltSettings = loadStoredSettings;
export const saveCobaltSettings = saveSettings;
