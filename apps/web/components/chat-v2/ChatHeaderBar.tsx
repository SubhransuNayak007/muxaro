'use client';

import React from 'react';
import Link from 'next/link';
import {
  Activity,
  ChevronDown,
  History,
  PanelLeftOpen,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import type { AiRuntimeStatus, HarnessTelemetrySummary } from '@/lib/ai/types';
import type { PrivacyProfile } from './types';

export interface ChatHeaderBarProps {
  variant: 'embedded' | 'split' | 'sheet';
  nativeAppSurface?: boolean;
  profile: PrivacyProfile;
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
 * Flush single-row architectural command header (Coss / Cal.com ghost precision).
 * Zero pill clutter, no duplicate New button when the desktop session rail is open.
 */
export default function ChatHeaderBar({
  variant,
  nativeAppSurface = false,
  profile,
  runtime,
  busy,
  harnessState,
  inspectorOpen = false,
  onToggleInspector,
  desktopRailOpen = false,
  onToggleDesktopRail,
  onOpenEngineSheet,
  onOpenHistory,
  onNewChat,
  onClose,
}: ChatHeaderBarProps) {
  const modeTitle =
    profile === 'cloud'
      ? runtime?.byokConfigured
        ? `${(runtime.byokProvider || 'Cloud').toUpperCase()} Smart`
        : 'Connect API Key'
      : runtime?.ollamaAvailable
        ? runtime.ollamaModels[0] || 'Ollama Local'
        : runtime?.lmStudioAvailable
          ? runtime.lmStudioModels?.[0] || 'LM Studio'
          : runtime?.webgpuSupported
            ? 'WebGPU Local'
            : 'Offline Harness';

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
          <div className="flex items-center gap-2 min-w-0">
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
              onClick={onOpenEngineSheet}
              aria-label="Switch AI runtime mode"
              className="!px-3 text-xs font-semibold min-w-0"
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  busy ? 'bg-brand motion-safe:animate-pulse' : 'bg-emerald-500'
                }`}
              />
              <span className="truncate">{modeTitle}</span>
              <ChevronDown className="text-content-tertiary shrink-0" aria-hidden="true" />
            </AdaptiveGlassButton>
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
    <header className="relative z-20 shrink-0 border-b border-black/[0.06] dark:border-white/[0.08] bg-base/85 backdrop-blur-md">
      {busy && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden h-12 opacity-100 v2-bezel-wash"
        >
          <div className="h-[2px] w-full v2-bezel-beam" />
        </div>
      )}

      <div className="relative z-10 h-11 px-3 sm:px-5 flex items-center justify-between gap-2 max-w-4xl mx-auto">
        <div className="flex items-center gap-1.5 min-w-0">
          {variant === 'embedded' && onToggleDesktopRail && !desktopRailOpen && (
            <button
              type="button"
              onClick={onToggleDesktopRail}
              aria-label="Open sessions sidebar"
              className="hidden lg:inline-flex w-7 h-7 rounded-md items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label="Conversation history"
              className={`w-7 h-7 rounded-md items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                variant === 'embedded' && onToggleDesktopRail ? 'inline-flex lg:hidden' : 'inline-flex'
              }`}
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          {/* Clean Flat Runtime Switcher */}
          <button
            type="button"
            onClick={onOpenEngineSheet}
            aria-label="Switch AI runtime mode"
            className="h-7 px-2 rounded-md hover:bg-black/[0.045] dark:hover:bg-white/[0.06] inline-flex items-center gap-2 text-xs font-semibold text-content min-w-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                busy ? 'bg-brand motion-safe:animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <span className="truncate">{modeTitle}</span>
            <ChevronDown className="w-3.5 h-3.5 text-content-tertiary shrink-0" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {busy && harnessState && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-brand/10 text-[11px] font-mono font-medium text-brand tabular-nums mr-1">
              <span className="w-1.5 h-1.5 rounded-full bg-brand motion-safe:animate-pulse" aria-hidden="true" />
              <span className="capitalize">{harnessState.phase.replace('_', ' ')}</span>
            </span>
          )}

          {onToggleInspector && (
            <button
              type="button"
              onClick={onToggleInspector}
              aria-pressed={inspectorOpen}
              className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                inspectorOpen
                  ? 'bg-black/[0.07] dark:bg-white/[0.11] text-content'
                  : 'text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Traces</span>
            </button>
          )}

          {variant === 'embedded' && (
            <Link
              href="/settings?tab=ai"
              aria-label="Copilot API and model settings"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}

          {onNewChat && (!desktopRailOpen || variant !== 'embedded') && (
            <button
              type="button"
              onClick={onNewChat}
              aria-label="Start new chat"
              className="h-7 px-2.5 rounded-md border border-black/[0.1] dark:border-white/[0.12] bg-surface hover:border-black/[0.22] dark:hover:border-white/[0.22] text-content text-xs font-semibold inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
