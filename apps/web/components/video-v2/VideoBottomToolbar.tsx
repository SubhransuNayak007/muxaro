'use client';

import React, { useEffect, useState } from 'react';
import {
  Bot,
  Crop,
  Film,
  Gauge,
  MessageSquareText,
  Palette,
  Scissors,
  Sparkles,
  Type,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import VideoStudioPanelDeck, { type VideoStudioPanelDeckProps } from './VideoStudioPanelDeck';
import type { VideoToolPanel } from './types';

export interface VideoBottomToolbarProps extends VideoStudioPanelDeckProps {
  onSelectPanel: (next: VideoToolPanel) => void;
}

export const STUDIO_TOOL_TABS: ReadonlyArray<{
  id: VideoToolPanel;
  label: string;
  icon: typeof Scissors;
}> = [
  { id: 'agent', label: 'AI Studio', icon: Bot },
  { id: 'trim', label: 'Edit / Crop', icon: Scissors },
  { id: 'media', label: 'Media & PiP', icon: Film },
  { id: 'captions', label: 'Captions', icon: MessageSquareText },
  { id: 'text', label: 'Text & HUD', icon: Type },
  { id: 'audio', label: 'Audio & TTS', icon: Volume2 },
  { id: 'animate', label: 'Anim & FX', icon: Wand2 },
  { id: 'effects', label: 'Color & Key', icon: Sparkles },
  { id: 'ratio', label: 'Ratio', icon: Crop },
  { id: 'speed', label: 'Speed', icon: Gauge },
  { id: 'brand', label: 'Brand Kit', icon: Palette },
];

/**
 * CapCut / Edits-inspired Mobile Bottom Bar & Half-Sheet Overlay Drawer.
 * Starts collapsed (`drawerOpen = false`) so mobile Monitor & Multi-Track Timeline keep max canvas height;
 * tapping any tool slides open an unobstructed scrollable half-sheet above the icon rail.
 */
export default function VideoBottomToolbar(props: VideoBottomToolbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (props.forceShowKeyGate) setDrawerOpen(true);
  }, [props.forceShowKeyGate]);

  const activeMeta = STUDIO_TOOL_TABS.find((t) => t.id === props.activePanel) || STUDIO_TOOL_TABS[0];

  return (
    <div className="bg-surface border-t border-line flex flex-col shrink-0 pb-[env(safe-area-inset-bottom,0px)] lg:hidden relative z-30">
      {/* Slide-Up Half-Sheet Overlay Drawer (never crushes timeline or slices controls) */}
      {drawerOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/35 z-40 lg:hidden"
          />
          <div
            role="dialog"
            aria-label={`${activeMeta.label} controls`}
            className="fixed inset-x-0 bottom-[56px] z-40 lg:hidden rounded-t-2xl border-t border-line bg-surface shadow-2xl v2-sheet-enter flex flex-col max-h-[52dvh]"
          >
            <div className="px-4 py-2.5 border-b border-line-subtle flex items-center justify-between gap-2 bg-surface-elevated/60 shrink-0 rounded-t-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-content">
                <activeMeta.icon className="w-4 h-4 text-brand" aria-hidden="true" />
                <span>{activeMeta.label}</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface text-xs font-semibold text-content inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>

            <div className="p-3.5 overflow-y-auto flex-1">
              <VideoStudioPanelDeck {...props} />
            </div>
          </div>
        </>
      )}

      {/* Mobile Tier 1: Slim Horizontal Icon Bar (52px tall) */}
      <div className="h-[54px] flex items-center px-1.5">
        <div
          role="tablist"
          aria-label="Video studio tool categories"
          className="flex-1 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {STUDIO_TOOL_TABS.map((t) => {
            const Icon = t.icon;
            const active = drawerOpen && props.activePanel === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  if (drawerOpen && props.activePanel === t.id) {
                    setDrawerOpen(false);
                  } else {
                    props.onSelectPanel(t.id);
                    setDrawerOpen(true);
                  }
                }}
                className={`min-h-[44px] shrink-0 px-2.5 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  active
                    ? 'text-brand bg-brand/12'
                    : 'text-content-secondary hover:text-content hover:bg-surface-elevated/70'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span className="whitespace-nowrap">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
