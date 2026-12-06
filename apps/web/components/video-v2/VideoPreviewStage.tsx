'use client';

import React from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import type { AspectGuide } from './types';

export interface VideoPreviewStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoUrl: string;
  playing: boolean;
  currentTime: number;
  durationSec: number;
  aspectGuide: AspectGuide;
  overlayText: string;
  playbackSpeed: number;
  muteAudio: boolean;
  onTogglePlay: () => void;
  onSeekBy: (deltaSec: number) => void;
  onSeekTo: (timeSec: number) => void;
  onLoadedDuration: (durSec: number) => void;
  onTimeUpdate: (curSec: number) => void;
  onPlayingChange: (playing: boolean) => void;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export default function VideoPreviewStage({
  videoRef,
  videoUrl,
  playing,
  currentTime,
  durationSec,
  aspectGuide,
  overlayText,
  playbackSpeed,
  muteAudio,
  onTogglePlay,
  onSeekBy,
  onSeekTo,
  onLoadedDuration,
  onTimeUpdate,
  onPlayingChange,
}: VideoPreviewStageProps) {
  const frameAspectClass =
    aspectGuide === '9:16'
      ? 'aspect-[9/16] max-h-full w-auto'
      : aspectGuide === '1:1'
        ? 'aspect-square max-h-full w-auto'
        : aspectGuide === '16:9'
          ? 'aspect-video w-full max-h-full'
          : 'w-full max-h-full';

  return (
    <div className="flex-1 min-h-[180px] flex flex-col v2-cinema-stage border-b border-line select-none">
      {/* Cinema Canvas */}
      <div className="relative flex-1 min-h-[140px] w-full flex items-center justify-center p-2 overflow-hidden">
        <div
          className={`relative flex items-center justify-center overflow-hidden rounded-xl ${frameAspectClass} ${
            aspectGuide !== 'original' ? 'border border-brand/60 shadow-lg bg-black' : ''
          }`}
        >
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            muted={muteAudio}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = playbackSpeed;
              onLoadedDuration(e.currentTarget.duration);
            }}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            onPlay={() => onPlayingChange(true)}
            onPause={() => onPlayingChange(false)}
            onEnded={() => onPlayingChange(false)}
            onClick={onTogglePlay}
            className="max-h-full max-w-full object-contain cursor-pointer"
          />

          {overlayText.trim() && (
            <div className="pointer-events-none absolute bottom-3 inset-x-3 flex justify-center">
              <div className="px-3 py-1 rounded-lg bg-black/80 text-white text-xs sm:text-sm font-semibold text-center truncate max-w-full">
                {overlayText}
              </div>
            </div>
          )}

          {aspectGuide !== 'original' && (
            <div className="pointer-events-none absolute top-2 left-2 px-1.5 py-0.5 rounded bg-brand/85 text-brand-fg text-[10px] font-mono">
              {aspectGuide}
            </div>
          )}
        </div>
      </div>

      {/* Transport Bar */}
      <div className="px-3 py-2 bg-surface border-t border-line flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] tabular-nums text-content-secondary shrink-0">
          {formatClock(currentTime)} / {formatClock(durationSec)}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSeekTo(0)}
            aria-label="Jump to start"
            className="w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(-1)}
            aria-label="Back 1 second"
            className="w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            className="w-11 h-9 rounded-xl bg-brand text-brand-fg flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {playing ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(1)}
            aria-label="Forward 1 second"
            className="w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <span className="font-mono text-[11px] px-2 py-1 rounded-lg bg-surface-elevated border border-line text-content-secondary shrink-0">
          {playbackSpeed}x
        </span>
      </div>
    </div>
  );
}
