'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatSmpteTimecode } from '@/lib/video/timeline-math';
import type {
  AspectFitMode,
  AspectGuide,
  BrandKitConfig,
  CaptionPosition,
  CaptionStylePreset,
  ChromaKeyConfig,
  ColorAdjustments,
  CropMarginsPct,
  PipOverlayLayer,
  StickerBadgeKind,
  TranscriptSegment,
} from './types';
import { resolveStickerBadgeText } from '@/lib/video/video-studio-engine';

export interface VideoPreviewStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoUrl: string;
  sourceKind: 'video' | 'image';
  playing: boolean;
  currentTime: number;
  durationSec: number;
  aspectGuide: AspectGuide;
  aspectFitMode: AspectFitMode;
  cropMargins: CropMarginsPct;
  rotateDeg: number;
  flipH: boolean;
  flipV: boolean;
  color: ColorAdjustments;
  chromaKey: ChromaKeyConfig;
  overlayText: string;
  stickerBadge: StickerBadgeKind;
  showCaptions: boolean;
  captionStyle: CaptionStylePreset;
  captionPosition: CaptionPosition;
  activeTranscriptLine: TranscriptSegment | null;
  progressBarEnabled: boolean;
  visualizerEnabled: boolean;
  waveformBars: number[];
  pipLayer: PipOverlayLayer | null;
  brandKit: BrandKitConfig;
  playbackSpeed: number;
  muteAudio: boolean;
  onToggleMute: () => void;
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

function getAspectClass(ratio: AspectGuide): string {
  switch (ratio) {
    case '9:16':
      return 'aspect-[9/16] max-h-full w-auto';
    case '4:5':
      return 'aspect-[4/5] max-h-full w-auto';
    case '2:3':
      return 'aspect-[2/3] max-h-full w-auto';
    case '1:1':
      return 'aspect-square max-h-full w-auto';
    case '4:3':
      return 'aspect-[4/3] max-h-full w-auto';
    case '16:9':
      return 'aspect-video w-full max-h-full';
    case '21:9':
      return 'aspect-[21/9] w-full max-h-full';
    default:
      return 'w-full max-h-full';
  }
}

export default function VideoPreviewStage({
  videoRef,
  videoUrl,
  sourceKind,
  playing,
  currentTime,
  durationSec,
  aspectGuide,
  aspectFitMode,
  cropMargins,
  rotateDeg,
  flipH,
  flipV,
  color,
  chromaKey,
  overlayText,
  stickerBadge,
  showCaptions,
  captionStyle,
  captionPosition,
  activeTranscriptLine,
  progressBarEnabled,
  visualizerEnabled,
  waveformBars,
  pipLayer,
  brandKit,
  playbackSpeed,
  muteAudio,
  onToggleMute,
  onTogglePlay,
  onSeekBy,
  onSeekTo,
  onLoadedDuration,
  onTimeUpdate,
  onPlayingChange,
}: VideoPreviewStageProps) {
  const [showSafeMargins, setShowSafeMargins] = useState(false);

  // Throttled rAF playhead sync (~15Hz React state updates) avoids mobile CPU thrashing while <video> decodes at native fps
  useEffect(() => {
    if (!playing || sourceKind === 'image') return;
    let rafId = 0;
    let lastCommit = 0;
    const step = (now: number) => {
      const v = videoRef.current;
      if (v && !v.paused) {
        if (now - lastCommit >= 66) {
          lastCommit = now;
          onTimeUpdate(v.currentTime);
        }
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, sourceKind, videoRef, onTimeUpdate]);

  const frameAspectClass = getAspectClass(aspectGuide);
  const progressFrac = durationSec > 0 ? Math.max(0, Math.min(1, currentTime / durationSec)) : 0;

  const cssFilter = useMemo(() => {
    const parts: string[] = [];
    if (color.preset === 'bw') parts.push('grayscale(1)');
    else if (color.preset === 'vivid') parts.push('contrast(1.12) saturate(1.4)');
    else if (color.preset === 'warm') parts.push('sepia(0.18) saturate(1.18) brightness(1.03)');
    else if (color.preset === 'cinema') parts.push('contrast(1.16) brightness(0.98) saturate(0.92)');
    else if (color.preset === 'crisp') parts.push('contrast(1.07) saturate(1.06)');

    if (Math.abs(color.brightness) > 0.01) {
      parts.push(`brightness(${(1 + color.brightness).toFixed(2)})`);
    }
    if (Math.abs(color.contrast - 1) > 0.02) {
      parts.push(`contrast(${color.contrast.toFixed(2)})`);
    }
    if (Math.abs(color.saturation - 1) > 0.02) {
      parts.push(`saturate(${color.saturation.toFixed(2)})`);
    }
    return parts.length ? parts.join(' ') : undefined;
  }, [color]);

  const clipInset =
    cropMargins.top || cropMargins.right || cropMargins.bottom || cropMargins.left
      ? `inset(${cropMargins.top}% ${cropMargins.right}% ${cropMargins.bottom}% ${cropMargins.left}%)`
      : undefined;

  const badgeText = resolveStickerBadgeText(stickerBadge);

  const pipActive =
    pipLayer && currentTime >= pipLayer.startSec && currentTime <= (pipLayer.endSec || durationSec || 9999);

  const pipCornerClass =
    pipLayer?.corner === 'tl'
      ? 'top-3 left-3'
      : pipLayer?.corner === 'tr'
        ? 'top-3 right-3'
        : pipLayer?.corner === 'bl'
          ? 'bottom-12 left-3'
          : pipLayer?.corner === 'center'
            ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
            : 'bottom-12 right-3';

  const watermarkCornerClass =
    brandKit.watermarkPosition === 'tl'
      ? 'top-2.5 left-2.5'
      : brandKit.watermarkPosition === 'bl'
        ? 'bottom-3 left-2.5'
        : brandKit.watermarkPosition === 'br'
          ? 'bottom-3 right-2.5'
          : 'top-2.5 right-2.5';

  // Time-proportional active word index for real Karaoke highlight preview
  const karaokeWords = useMemo(() => {
    if (!activeTranscriptLine?.text) return [];
    const words = activeTranscriptLine.text.trim().split(/\s+/).filter(Boolean);
    const span = Math.max(0.2, activeTranscriptLine.endSec - activeTranscriptLine.startSec);
    const rel = Math.max(0, Math.min(1, (currentTime - activeTranscriptLine.startSec) / span));
    const activeIdx = Math.min(words.length - 1, Math.floor(rel * words.length));
    return words.map((w, i) => ({ word: w, active: i === activeIdx }));
  }, [activeTranscriptLine, currentTime]);

  const handleFullscreen = () => {
    const el = videoRef.current?.parentElement;
    if (el && el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div className="flex-1 min-h-[145px] flex flex-col bg-[#0B0D12] border-b border-line select-none">
      {/* Cinema Canvas */}
      <div className="relative flex-1 min-h-[115px] w-full flex items-center justify-center p-1.5 sm:p-3 overflow-hidden">
        <div
          className={`relative flex items-center justify-center overflow-hidden rounded-xl ${frameAspectClass} ${
            aspectGuide !== 'original' ? 'border border-brand/60 shadow-lg bg-[#0B0D12]' : 'bg-[#0B0D12]'
          }`}
        >
          {/* Blurred background fill when AspectFitMode is pad-blur */}
          {aspectGuide !== 'original' && aspectFitMode === 'pad-blur' && sourceKind === 'image' && (
            <img
              src={videoUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-45 scale-110 pointer-events-none"
            />
          )}

          {sourceKind === 'image' ? (
            <img
              src={videoUrl}
              alt="Timeline visual clip"
              onClick={onTogglePlay}
              style={{
                filter: cssFilter,
                clipPath: clipInset,
                transform: `rotate(${rotateDeg}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`,
              }}
              className={`max-h-full max-w-full cursor-pointer transition-transform duration-150 ${
                aspectGuide !== 'original' && aspectFitMode === 'crop' ? 'w-full h-full object-cover' : 'object-contain'
              }`}
            />
          ) : (
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              muted={muteAudio}
              onLoadedMetadata={(e) => {
                e.currentTarget.playbackRate = playbackSpeed;
                onLoadedDuration(e.currentTarget.duration);
                if (currentTime > 0.1 && currentTime < (e.currentTarget.duration || 0)) {
                  e.currentTarget.currentTime = currentTime;
                }
              }}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onPlay={() => onPlayingChange(true)}
              onPause={() => onPlayingChange(false)}
              onEnded={() => onPlayingChange(false)}
              onClick={onTogglePlay}
              style={{
                filter: cssFilter,
                clipPath: clipInset,
                transform: `rotate(${rotateDeg}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`,
              }}
              className={`max-h-full max-w-full cursor-pointer transition-transform duration-150 ${
                aspectGuide !== 'original' && aspectFitMode === 'crop' ? 'w-full h-full object-cover' : 'object-contain'
              }`}
            />
          )}

          {/* Top Retention Progress Bar */}
          {progressBarEnabled && (
            <div aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-0 h-1.5 bg-white/15 z-20">
              <div
                className="h-full transition-[width] duration-75"
                style={{ width: `${Math.round(progressFrac * 100)}%`, backgroundColor: brandKit.primaryColor }}
              />
            </div>
          )}

          {/* Brand Kit Watermark */}
          {brandKit.watermarkEnabled && (
            <div
              className={`pointer-events-none absolute ${watermarkCornerClass} z-20 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/50 text-white text-[10px] font-semibold`}
              style={{ opacity: brandKit.watermarkOpacity }}
            >
              {brandKit.logoDataUrl && (
                <img src={brandKit.logoDataUrl} alt="" className="w-4 h-4 rounded object-contain" />
              )}
              <span>{brandKit.brandName}</span>
            </div>
          )}

          {/* Sticker Badge */}
          {badgeText && (
            <div
              className="pointer-events-none absolute top-3 left-3 z-20 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white shadow"
              style={{ backgroundColor: brandKit.primaryColor }}
            >
              {badgeText}
            </div>
          )}

          {/* Picture-in-Picture Overlay Layer */}
          {pipActive && pipLayer && (
            <div
              className={`pointer-events-none absolute ${pipCornerClass} z-10 overflow-hidden rounded-xl border border-white/30 shadow-lg`}
              style={{ width: `${pipLayer.scalePct}%`, opacity: pipLayer.opacity }}
            >
              {pipLayer.kind === 'image' ? (
                <img src={pipLayer.url} alt={pipLayer.name} className="w-full h-auto object-cover" />
              ) : (
                <video src={pipLayer.url} muted loop autoPlay playsInline className="w-full h-auto object-cover" />
              )}
            </div>
          )}

          {/* Live Audio Visualizer Strip */}
          {visualizerEnabled && waveformBars.length > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-10 inset-x-4 h-7 z-10 flex items-end justify-center gap-0.5 opacity-85"
            >
              {waveformBars.slice(0, 36).map((amp, i) => {
                const cursorIdx = Math.floor(progressFrac * Math.min(36, waveformBars.length));
                const isNear = Math.abs(i - cursorIdx) <= 2;
                const boost = playing && isNear ? Math.min(1, amp * 1.35 + 0.15) : amp;
                return (
                  <span
                    key={i}
                    className="w-1 rounded-full transition-opacity"
                    style={{
                      height: `${Math.max(15, Math.round(boost * 100))}%`,
                      backgroundColor: i <= cursorIdx ? brandKit.primaryColor : 'rgba(255,255,255,0.45)',
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Synced Live Captions */}
          {showCaptions && activeTranscriptLine?.text && (
            <div
              className={`pointer-events-none absolute inset-x-3 z-20 flex justify-center ${
                captionPosition === 'top'
                  ? 'top-8'
                  : captionPosition === 'center'
                    ? 'top-1/2 -translate-y-1/2'
                    : 'bottom-10'
              }`}
            >
              <div
                className={`px-3 py-1.5 rounded-xl text-center max-w-[92%] text-xs sm:text-sm font-bold leading-snug ${
                  captionStyle === 'karaoke'
                    ? 'bg-black/80 text-white'
                    : captionStyle === 'minimal'
                      ? 'bg-black/50 text-white rounded-full font-medium'
                      : captionStyle === 'classic'
                        ? 'text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
                        : 'bg-[#0B0D12]/90 text-white border'
                }`}
                style={captionStyle === 'boxed' ? { borderColor: brandKit.primaryColor } : undefined}
              >
                {captionStyle === 'karaoke' && karaokeWords.length > 0 ? (
                  <span className="inline-flex flex-wrap justify-center gap-x-1">
                    {karaokeWords.map((w, idx) => (
                      <span
                        key={idx}
                        className={w.active ? 'px-1 rounded text-black font-extrabold' : ''}
                        style={w.active ? { backgroundColor: '#FACC15' } : undefined}
                      >
                        {w.word}
                      </span>
                    ))}
                  </span>
                ) : (
                  activeTranscriptLine.text
                )}
              </div>
            </div>
          )}

          {/* Lower-Third Headline Banner */}
          {overlayText.trim() && (
            <div className="pointer-events-none absolute bottom-2.5 inset-x-3 z-20 flex justify-center">
              <div
                className="px-3.5 py-1 rounded-lg bg-black/85 text-white text-xs sm:text-sm font-semibold text-center truncate max-w-full border-l-4"
                style={{ borderLeftColor: brandKit.primaryColor }}
              >
                {overlayText}
              </div>
            </div>
          )}

          {/* Broadcast Safe Action (90%) & Title (80%) Margins */}
          {showSafeMargins && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="w-[90%] h-[90%] border border-dashed border-white/35 flex items-center justify-center">
                <div className="w-[88%] h-[88%] border border-dotted border-amber-400/50" />
              </div>
            </div>
          )}

          {/* Top Metadata Pills (Aspect + Chroma) */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
            {aspectGuide !== 'original' && (
              <span className="px-1.5 py-0.5 rounded bg-brand/90 text-brand-fg text-[10px] font-mono">
                {aspectGuide}
              </span>
            )}
            {chromaKey.enabled && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-mono">
                Key {chromaKey.hexColor}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Transport Bar */}
      <div className="px-3 py-1.5 bg-surface border-t border-line flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] tabular-nums text-brand font-semibold shrink-0" title={`${formatClock(currentTime)} / ${formatClock(durationSec)}`}>
          {formatSmpteTimecode(currentTime)} <span className="text-content-tertiary font-normal">/ {formatClock(durationSec)}</span>
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSeekTo(0)}
            aria-label="Jump to start"
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(-1)}
            aria-label="Back 1 second"
            className="hidden sm:flex w-8 h-8 rounded-lg bg-surface-elevated border border-line items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(-0.04)}
            aria-label="Previous frame"
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            className="w-10 h-8 rounded-lg bg-brand text-brand-fg flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {playing ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(0.04)}
            aria-label="Next frame"
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(1)}
            aria-label="Forward 1 second"
            className="hidden sm:flex w-8 h-8 rounded-lg bg-surface-elevated border border-line items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muteAudio ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {muteAudio ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <span className="font-mono text-[11px] px-2 py-1 rounded-lg bg-surface-elevated border border-line text-content-secondary">
            {playbackSpeed}x
          </span>
          <button
            type="button"
            onClick={() => setShowSafeMargins((v) => !v)}
            aria-label="Toggle broadcast safe margin guides"
            title="Toggle Action & Title Safe Margins"
            className={`hidden sm:flex w-8 h-8 rounded-lg border items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              showSafeMargins
                ? 'bg-brand/15 border-brand text-brand'
                : 'bg-surface-elevated border-line text-content-secondary hover:text-content'
            }`}
          >
            <Grid className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleFullscreen}
            aria-label="Toggle fullscreen preview"
            className="hidden sm:flex w-8 h-8 rounded-lg bg-surface-elevated border border-line items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
