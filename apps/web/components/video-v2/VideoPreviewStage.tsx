'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  SplitSquareHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatSmpteTimecode } from '@/lib/video/timeline-math';
import type {
  AspectFitMode,
  AspectGuide,
  BrandKitConfig,
  CalloutOverlay,
  CaptionPosition,
  CaptionStylePreset,
  ChromaKeyConfig,
  ColorAdjustments,
  CropMarginsPct,
  PipOverlayLayer,
  SpeedRampPreset,
  StickerBadgeKind,
  TimelineClip,
  TranscriptSegment,
} from './types';
import { resolveStickerBadgeText } from '@/lib/video/video-studio-engine';
import {
  buildExtendedCssFilter,
  combineVisualStates,
  resolveSpeedRampMultiplier,
} from '@/lib/video/studio-effects-and-ai';

const VIDEO_MATTE_POSTER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3Crect width='16' height='9' fill='%230B0D12'/%3E%3C/svg%3E";

export interface VideoPreviewStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoUrl: string;
  sourceKind: 'video' | 'image';
  playing: boolean;
  currentTime: number;
  durationSec: number;
  clips?: TimelineClip[];
  activeClip?: TimelineClip | null;
  callouts?: CalloutOverlay[];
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
  speedRamp?: SpeedRampPreset;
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

const VideoPreviewStage = React.memo(function VideoPreviewStage({
  videoRef,
  videoUrl,
  sourceKind,
  playing,
  currentTime,
  durationSec,
  clips = [],
  activeClip = null,
  callouts = [],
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
  speedRamp = 'none',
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
  const [bypassFx, setBypassFx] = useState(false);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;

  // Throttled rAF playhead sync (~10Hz React state updates) + live Speed Ramp curve modulation during playback
  useEffect(() => {
    if (!playing || sourceKind === 'image') return;
    let rafId = 0;
    let lastCommit = 0;
    const step = (now: number) => {
      const v = videoRef.current;
      if (v && !v.paused) {
        if (speedRamp !== 'none' && durationSec > 0.2) {
          const p = Math.max(0, Math.min(1, v.currentTime / durationSec));
          const mult = resolveSpeedRampMultiplier(speedRamp, p);
          const nextRate = Math.max(0.25, Math.min(4, Number((playbackSpeed * mult).toFixed(2))));
          if (Math.abs(v.playbackRate - nextRate) > 0.03) v.playbackRate = nextRate;
        }
        if (now - lastCommit >= 100) {
          lastCommit = now;
          onTimeUpdateRef.current(v.currentTime);
        }
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, sourceKind, videoRef, speedRamp, playbackSpeed, durationSec]);

  const frameAspectClass = getAspectClass(aspectGuide);
  const progressFrac = durationSec > 0 ? Math.max(0, Math.min(1, currentTime / durationSec)) : 0;

  const visualState = useMemo(
    () => combineVisualStates(clips, activeClip, currentTime),
    [clips, activeClip, currentTime]
  );

  const effectiveVisual = bypassFx
    ? { scale: 1, xPct: 0, yPct: 0, rotationDeg: 0, opacity: 1, blurPx: 0, glitchOffsetPx: 0, flashOpacity: 0, clipPath: undefined }
    : visualState;

  const cssFilter = useMemo(
    () => (bypassFx ? undefined : buildExtendedCssFilter(color, effectiveVisual.blurPx)),
    [bypassFx, color, effectiveVisual.blurPx]
  );

  const fxStyle = bypassFx ? 'none' : color.fxStyle || 'none';
  const fxIntensity = color.fxIntensity ?? 0.65;
  const vignetteStrength = bypassFx
    ? 0
    : Math.max(Number(color.vignette) || 0, fxStyle === 'vignette' || fxStyle === 'cinematic-depth' ? fxIntensity : 0);
  const grainStrength = bypassFx
    ? 0
    : Math.max(Number(color.grain) || 0, fxStyle === 'film-grain' ? fxIntensity * 0.45 : 0);

  const clipInset =
    effectiveVisual.clipPath ||
    (cropMargins.top || cropMargins.right || cropMargins.bottom || cropMargins.left
      ? `inset(${cropMargins.top}% ${cropMargins.right}% ${cropMargins.bottom}% ${cropMargins.left}%)`
      : undefined);

  const combinedTransform = `translate(${effectiveVisual.xPct.toFixed(2)}%, ${effectiveVisual.yPct.toFixed(
    2
  )}%) rotate(${(rotateDeg + effectiveVisual.rotationDeg).toFixed(2)}deg) scale(${(
    (flipH ? -1 : 1) *
    effectiveVisual.scale
  ).toFixed(3)}, ${((flipV ? -1 : 1) * effectiveVisual.scale).toFixed(3)})`;

  const activeCallouts = useMemo(
    () => callouts.filter((c) => currentTime >= c.startSec && currentTime <= c.endSec),
    [callouts, currentTime]
  );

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
    <div className="flex-1 min-h-[145px] flex flex-col bg-cinema-canvas border-b border-line select-none">
      {/* Cinema Canvas */}
      <div className="relative flex-1 min-h-[115px] w-full flex items-center justify-center p-1.5 sm:p-3 overflow-hidden">
        <div
          style={{ contain: 'layout paint' }}
          className={`relative flex items-center justify-center overflow-hidden rounded-xl ${frameAspectClass} ${
            aspectGuide !== 'original' ? 'border border-brand/60 shadow-lg bg-cinema-canvas' : 'bg-cinema-canvas'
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
                opacity: effectiveVisual.opacity,
                transform: combinedTransform,
              }}
              className={`max-h-full max-w-full cursor-pointer ${
                aspectGuide !== 'original' && aspectFitMode === 'crop' ? 'w-full h-full object-cover' : 'object-contain'
              }`}
            />
          ) : (
            <video
              ref={videoRef}
              src={videoUrl}
              poster={VIDEO_MATTE_POSTER}
              playsInline
              muted={muteAudio}
              onLoadedMetadata={(e) => {
                e.currentTarget.playbackRate = playbackSpeed;
                onLoadedDuration(e.currentTarget.duration);
                if (currentTime > 0.1 && currentTime < (e.currentTarget.duration || 0)) {
                  e.currentTarget.currentTime = currentTime;
                }
              }}
              onTimeUpdate={(e) => {
                if (!playing) onTimeUpdateRef.current(e.currentTarget.currentTime);
              }}
              onPlay={() => onPlayingChange(true)}
              onPause={() => onPlayingChange(false)}
              onEnded={() => onPlayingChange(false)}
              onClick={onTogglePlay}
              style={{
                filter: cssFilter,
                clipPath: clipInset,
                opacity: effectiveVisual.opacity,
                transform: combinedTransform,
                willChange: playing ? 'transform' : 'auto',
              }}
              className={`max-h-full max-w-full cursor-pointer ${
                aspectGuide !== 'original' && aspectFitMode === 'crop' ? 'w-full h-full object-cover' : 'object-contain'
              }`}
            />
          )}

          {/* Subject & Optics Live FX Overlay Layers */}
          {vignetteStrength > 0.03 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                background: `radial-gradient(circle at center, transparent ${Math.round(
                  66 - vignetteStrength * 26
                )}%, rgba(5,7,11,${Math.min(0.88, vignetteStrength * 0.78).toFixed(2)}) 100%)`,
              }}
            />
          )}

          {(fxStyle === 'chromatic-rgb' || Math.abs(effectiveVisual.glitchOffsetPx) > 0.5) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
              style={{
                boxShadow: `inset ${Math.round(4 + Math.abs(effectiveVisual.glitchOffsetPx))}px 0 12px rgba(255,40,120,${
                  fxStyle === 'chromatic-rgb' ? (0.35 * fxIntensity).toFixed(2) : '0.45'
                }), inset -${Math.round(4 + Math.abs(effectiveVisual.glitchOffsetPx))}px 0 12px rgba(34,211,238,${
                  fxStyle === 'chromatic-rgb' ? (0.35 * fxIntensity).toFixed(2) : '0.45'
                })`,
              }}
            />
          )}

          {(fxStyle === 'neon-outline' || fxStyle === 'cyan-outline') && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 z-10 rounded-xl border-2"
              style={{
                borderColor: fxStyle === 'neon-outline' ? 'rgba(236,72,153,0.75)' : 'rgba(50,234,216,0.75)',
                boxShadow: `0 0 ${Math.round(14 + fxIntensity * 22)}px ${
                  fxStyle === 'neon-outline' ? 'rgba(236,72,153,0.45)' : 'rgba(50,234,216,0.45)'
                }`,
              }}
            />
          )}

          {fxStyle === 'frosted-glass' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 z-10 rounded-2xl border border-white/30"
              style={{ boxShadow: `inset 0 0 ${Math.round(28 * fxIntensity)}px rgba(255,255,255,0.22)` }}
            />
          )}

          {fxStyle === 'bloom' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                background: `radial-gradient(circle at 50% 45%, rgba(255,255,255,${(0.16 * fxIntensity).toFixed(
                  2
                )}) 0%, transparent 65%)`,
              }}
            />
          )}

          {fxStyle === 'halftone' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: 0.22 * fxIntensity,
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.75) 1px, transparent 1px)',
                backgroundSize: '8px 8px',
              }}
            />
          )}

          {fxStyle === 'light-leak-fx' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: 0.55 * fxIntensity,
                background:
                  'radial-gradient(circle at 88% 12%, rgba(255,155,60,0.65) 0%, rgba(244,63,94,0.28) 28%, transparent 62%)',
              }}
            />
          )}

          {fxStyle === 'vhs-tape' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                boxShadow: `inset ${Math.round(3 + fxIntensity * 4)}px 0 8px rgba(236,72,153,0.32), inset -${Math.round(
                  3 + fxIntensity * 4
                )}px 0 8px rgba(34,211,238,0.32)`,
              }}
            />
          )}

          {fxStyle === 'crt-scanlines' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: 0.28 * fxIntensity,
                backgroundImage: 'linear-gradient(to bottom, transparent 50%, rgba(0,0,0,0.65) 50%)',
                backgroundSize: '100% 4px',
              }}
            />
          )}

          {grainStrength > 0.03 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                opacity: Math.min(0.24, grainStrength * 0.65),
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Crect x='2' y='3' width='1' height='1' fill='%23ffffff' fill-opacity='0.5'/%3E%3Crect x='11' y='7' width='1' height='1' fill='%23000000' fill-opacity='0.55'/%3E%3Crect x='18' y='2' width='1' height='1' fill='%23ffffff' fill-opacity='0.4'/%3E%3Crect x='7' y='15' width='1' height='1' fill='%23ffffff' fill-opacity='0.45'/%3E%3Crect x='20' y='18' width='1' height='1' fill='%23000000' fill-opacity='0.5'/%3E%3Crect x='14' y='21' width='1' height='1' fill='%23ffffff' fill-opacity='0.35'/%3E%3C/svg%3E\")",
                backgroundSize: '24px 24px',
              }}
            />
          )}

          {effectiveVisual.flashOpacity > 0.02 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 bg-white"
              style={{ opacity: effectiveVisual.flashOpacity }}
            />
          )}

          {/* AI Director Timed Callouts */}
          {!bypassFx && activeCallouts.map((callout) => (
            <div
              key={callout.id}
              style={{ top: `${callout.yPct}%` }}
              className="pointer-events-none absolute inset-x-4 -translate-y-1/2 z-20 flex justify-center"
            >
              <span
                className={`px-3 py-1 rounded-full text-xs sm:text-sm font-bold tracking-tight shadow-lg ${
                  callout.style === 'alert'
                    ? 'bg-cinema-highlight text-cinema-canvas'
                    : callout.style === 'neon'
                      ? 'bg-cinema-canvas/85 text-cinema-ink border border-brand/70'
                      : callout.style === 'editorial'
                        ? 'bg-cinema-ink text-cinema-stageInk border border-black/15'
                        : 'bg-brand text-brand-fg'
                }`}
              >
                {callout.text}
              </span>
            </div>
          ))}

          {/* Top Retention Progress Bar */}
          {progressBarEnabled && (
            <div aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-0 h-1.5 bg-white/15 z-20 overflow-hidden">
              <div
                className="h-full w-full origin-left transition-transform duration-75"
                style={{ transform: `scaleX(${progressFrac.toFixed(4)})`, backgroundColor: brandKit.primaryColor }}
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
                <video src={pipLayer.url} poster={VIDEO_MATTE_POSTER} muted loop autoPlay playsInline className="w-full h-auto object-cover" />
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
                        ? 'text-white drop-shadow-caption'
                        : 'bg-cinema-canvas/90 text-white border'
                }`}
                style={captionStyle === 'boxed' ? { borderColor: brandKit.primaryColor } : undefined}
              >
                {captionStyle === 'karaoke' && karaokeWords.length > 0 ? (
                  <span className="inline-flex flex-wrap justify-center gap-x-1">
                    {karaokeWords.map((w, idx) => (
                      <span
                        key={idx}
                        className={w.active ? 'px-1 rounded bg-cinema-highlight text-cinema-stageInk font-extrabold' : ''}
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

          {/* Top Metadata Pills (Aspect + Chroma + Raw Compare) */}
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
            {bypassFx && (
              <span className="px-1.5 py-0.5 rounded bg-cinema-highlight text-cinema-stageInk text-[10px] font-semibold">
                Original Raw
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
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(-1)}
            aria-label="Back 1 second"
            className="hidden sm:flex w-8 h-8 rounded-lg bg-surface-elevated border border-line items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(-0.04)}
            aria-label="Previous frame"
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            className="w-10 h-8 rounded-lg bg-brand text-brand-fg flex items-center justify-center spell-transport-play focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSeekBy(1)}
            aria-label="Forward 1 second"
            className="hidden sm:flex w-8 h-8 rounded-lg bg-surface-elevated border border-line items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setBypassFx((v) => !v)}
            aria-pressed={bypassFx}
            aria-label={bypassFx ? 'Restore AI grade and effects' : 'Compare raw original footage'}
            title="Toggle Original Raw vs Graded FX"
            className={`hidden sm:flex h-8 px-2 rounded-lg border items-center gap-1 text-[10px] font-semibold whitespace-nowrap spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              bypassFx
                ? 'bg-brand/15 border-brand text-brand'
                : 'bg-surface-elevated border-line text-content-secondary hover:text-content'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{bypassFx ? 'Raw' : 'A/B'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muteAudio ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 rounded-lg bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {muteAudio ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <span className="font-mono text-[11px] px-2 py-1 rounded-lg bg-surface-elevated border border-line text-content-secondary tabular-nums">
            {playbackSpeed}x
          </span>
          <button
            type="button"
            onClick={() => setShowSafeMargins((v) => !v)}
            aria-label="Toggle broadcast safe margin guides"
            title="Toggle Action and Title Safe Margins"
            className={`hidden sm:flex w-8 h-8 rounded-lg border items-center justify-center spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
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
            className="hidden sm:flex w-8 h-8 rounded-lg bg-surface-elevated border border-line items-center justify-center text-content-secondary hover:text-content spell-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
});

export default VideoPreviewStage;
