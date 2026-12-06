'use client';

import React from 'react';
import {
  Crop,
  Gauge,
  MessageSquareText,
  Scissors,
  Trash2,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AdaptiveGlassButton,
  AdaptiveGlassTabs,
  AdaptiveRangeSlider,
} from '@/components/glass/AdaptiveGlass';
import TranscriptEditPane from './TranscriptEditPane';
import type { AspectGuide, TimelineClip, TranscriptSegment, VideoToolPanel } from './types';

export interface VideoBottomToolbarProps {
  activePanel: VideoToolPanel;
  onSelectPanel: (next: VideoToolPanel) => void;
  selectedClip: TimelineClip | null;
  clipsCount: number;
  durationSec: number;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>) => void;
  onDeleteClip: (id: string) => void;
  overlayText: string;
  onChangeOverlayText: (next: string) => void;
  muteAudio: boolean;
  onToggleMute: () => void;
  audioGain: number;
  onChangeAudioGain: (gain: number) => void;
  aspectGuide: AspectGuide;
  onChangeAspectGuide: (guide: AspectGuide) => void;
  playbackSpeed: number;
  onChangePlaybackSpeed: (speed: number) => void;
  transcriptLines: TranscriptSegment[];
  transcribing: boolean;
  onSyncTranscript: () => void;
  onSeekTo: (sec: number) => void;
  onAddTranscriptSegment: (seg: TranscriptSegment, idx: number) => void;
}

const TIER1_TABS: ReadonlyArray<{
  id: VideoToolPanel;
  label: string;
  icon: typeof Scissors;
}> = [
  { id: 'trim', label: 'Edit Clip', icon: Scissors },
  { id: 'text', label: 'Overlay', icon: Type },
  { id: 'audio', label: 'Audio', icon: Volume2 },
  { id: 'ratio', label: 'Ratio', icon: Crop },
  { id: 'speed', label: 'Speed', icon: Gauge },
  { id: 'transcript', label: 'Script', icon: MessageSquareText },
];

/**
 * CapCut-style Two-Tier Contextual Thumb Toolbar:
 * Tier 2 renders parameter controls for the selected domain right above Tier 1 icons.
 */
export default function VideoBottomToolbar({
  activePanel,
  onSelectPanel,
  selectedClip,
  clipsCount,
  durationSec,
  onUpdateClip,
  onDeleteClip,
  overlayText,
  onChangeOverlayText,
  muteAudio,
  onToggleMute,
  audioGain,
  onChangeAudioGain,
  aspectGuide,
  onChangeAspectGuide,
  playbackSpeed,
  onChangePlaybackSpeed,
  transcriptLines,
  transcribing,
  onSyncTranscript,
  onSeekTo,
  onAddTranscriptSegment,
}: VideoBottomToolbarProps) {
  return (
    <div className="bg-surface border-t border-line flex flex-col shrink-0 pb-[env(safe-area-inset-bottom,0px)]">
      {/* Tier 2: Inline Contextual Control Deck */}
      <div className="px-3.5 py-2.5 border-b border-line-subtle bg-surface-elevated/65 max-h-40 sm:max-h-56 overflow-y-auto">
        {activePanel === 'trim' && (
          <div className="space-y-2.5 text-xs">
            {selectedClip ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-content truncate">{selectedClip.label}</span>
                  {clipsCount > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteClip(selectedClip.id)}
                      aria-label={`Delete ${selectedClip.label}`}
                      className="min-h-[30px] px-2 py-1 rounded-lg border border-line text-error hover:bg-error/10 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-[11px] text-content-secondary">
                    <span>In (seconds)</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={Math.max(0.1, selectedClip.endSec - 0.1)}
                      value={selectedClip.startSec}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          startSec: Math.max(0, Math.min(selectedClip.endSec - 0.1, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-line bg-surface text-xs font-mono text-content"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-content-secondary">
                    <span>Out (seconds)</span>
                    <input
                      type="number"
                      step="0.1"
                      min={selectedClip.startSec + 0.1}
                      max={durationSec || 9999}
                      value={selectedClip.endSec}
                      onChange={(e) =>
                        onUpdateClip(selectedClip.id, {
                          endSec: Math.min(durationSec || 9999, Math.max(selectedClip.startSec + 0.1, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl border border-line bg-surface text-xs font-mono text-content"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <p className="text-content-secondary">Select a clip segment on the timeline to edit boundaries.</p>
            )}
          </div>
        )}

        {activePanel === 'text' && (
          <div className="space-y-2 text-xs">
            <label className="block font-semibold text-content">
              Lower-Third Title Banner
              <input
                type="text"
                value={overlayText}
                onChange={(e) => onChangeOverlayText(e.target.value)}
                placeholder="Type an on-screen title or hook (e.g. Part 1 Breakdown)"
                className="mt-1.5 w-full px-3 py-2 rounded-xl border border-line bg-surface text-xs text-content focus:outline-none focus:border-brand"
              />
            </label>
          </div>
        )}

        {activePanel === 'audio' && (
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <AdaptiveGlassButton
                size="sm"
                material={muteAudio ? 'tinted' : 'clear'}
                onClick={onToggleMute}
                icon={muteAudio ? <VolumeX aria-hidden="true" /> : <Volume2 className="text-brand" aria-hidden="true" />}
                iconPosition="start"
                className={muteAudio ? 'bg-rose-600/15 text-rose-600 dark:text-rose-400 border border-rose-500/30' : ''}
              >
                <span>{muteAudio ? 'Audio Muted' : 'Audio Enabled'}</span>
              </AdaptiveGlassButton>

              <span className="font-mono text-content tabular-nums">
                Gain: {audioGain.toFixed(2)}x
              </span>
            </div>

            {!muteAudio && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[160px]">
                  <AdaptiveRangeSlider
                    min={0.2}
                    max={2.4}
                    step={0.1}
                    value={audioGain}
                    onChange={onChangeAudioGain}
                    size="sm"
                    showValue={false}
                  />
                </div>
                <AdaptiveGlassTabs<string>
                  aria-label="Audio gain presets"
                  size="sm"
                  value={String([0.5, 1.0, 1.5, 2.0].find((g) => Math.abs(audioGain - g) < 0.05) ?? '1')}
                  onValueChange={(v) => onChangeAudioGain(Number(v))}
                  highlightClassName="bg-white dark:bg-zinc-800 shadow-sm"
                  options={[0.5, 1.0, 1.5, 2.0].map((g) => ({ value: String(g), label: `${g}x` }))}
                />
              </div>
            )}
          </div>
        )}

        {activePanel === 'ratio' && (
          <div className="flex justify-center">
            <AdaptiveGlassTabs<AspectGuide>
              aria-label="Video aspect ratio guide"
              size="sm"
              value={aspectGuide}
              onValueChange={onChangeAspectGuide}
              highlightClassName="bg-white dark:bg-zinc-800 shadow-sm"
              options={[
                { value: 'original', label: 'Original' },
                { value: '9:16', label: '9:16 Reels' },
                { value: '16:9', label: '16:9 Wide' },
                { value: '1:1', label: '1:1 Square' },
              ]}
            />
          </div>
        )}

        {activePanel === 'speed' && (
          <div className="flex justify-center">
            <AdaptiveGlassTabs<string>
              aria-label="Playback speed"
              size="sm"
              value={String([0.5, 0.75, 1.0, 1.5, 2.0].find((sp) => Math.abs(playbackSpeed - sp) < 0.01) ?? '1')}
              onValueChange={(v) => onChangePlaybackSpeed(Number(v))}
              highlightClassName="bg-white dark:bg-zinc-800 shadow-sm"
              options={[0.5, 0.75, 1.0, 1.5, 2.0].map((sp) => ({ value: String(sp), label: `${sp}x` }))}
            />
          </div>
        )}

        {activePanel === 'transcript' && (
          <TranscriptEditPane
            lines={transcriptLines}
            transcribing={transcribing}
            onSyncTranscript={onSyncTranscript}
            onSeekTo={onSeekTo}
            onAddSegment={onAddTranscriptSegment}
          />
        )}
      </div>

      {/* Tier 1: Primary Thumb Navigation Strip */}
      <div className="px-2 py-1.5 grid grid-cols-6 gap-1">
        {TIER1_TABS.map((item) => {
          const Icon = item.icon;
          const active = activePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPanel(item.id)}
              aria-pressed={active}
              className={`min-h-[46px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                active
                  ? 'bg-brand/12 text-brand font-semibold'
                  : 'text-content-secondary hover:text-content hover:bg-surface-elevated font-medium'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
