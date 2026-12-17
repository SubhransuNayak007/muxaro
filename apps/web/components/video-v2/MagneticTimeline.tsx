'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  MousePointer,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  collectSnapTargets,
  computeTimelineDurationSec,
  ensureTimelinePlacements,
  formatSmpteTimecode,
  getClipDurationSec,
  snapTimelineValue,
} from '@/lib/video/timeline-math';
import WaveformCanvas from './WaveformCanvas';
import type {
  AudioTrackLayer,
  PipOverlayLayer,
  TimelineClip,
  TimelineTrack,
  TranscriptSegment,
} from './types';

export type TimelineToolMode = 'select' | 'razor';

export interface MagneticTimelineProps {
  durationSec: number;
  currentTime: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  selectedClipId: string | null;
  waveformBars: number[];
  audioLayers: AudioTrackLayer[];
  pipLayer: PipOverlayLayer | null;
  transcriptLines: TranscriptSegment[];
  toolMode: TimelineToolMode;
  snapEnabled: boolean;
  onChangeToolMode: (m: TimelineToolMode) => void;
  onToggleSnap: () => void;
  onSelectClip: (id: string) => void;
  onSeekTo: (sec: number) => void;
  onSplitAtPlayhead: () => void;
  onRazorSplitClip: (clipId: string, timelineSec: number) => void;
  onMoveClip: (clipId: string, newTimelineStartSec: number, newTrackId?: string) => void;
  onTrimClipEdge: (clipId: string, edge: 'start' | 'end', deltaSec: number) => void;
  onDeleteClip: (clipId: string) => void;
  onAddSegmentAtPlayhead: () => void;
  onDuplicateClip: (id: string) => void;
  onCloseGaps: () => void;
  onToggleKeepClip: (id: string) => void;
  onAddTrack: (kind: 'video' | 'audio') => void;
  onToggleTrackFlag: (trackId: string, flag: 'muted' | 'locked' | 'hidden') => void;
  onDeleteTrack: (trackId: string) => void;
  onDropSourceAsset: (sourceId: string, trackId: string, timelineSec: number) => void;
  onReorderClip?: (id: string, dir: -1 | 1) => void;
}

const MagneticTimeline = React.memo(function MagneticTimeline({
  durationSec,
  currentTime,
  tracks,
  clips,
  selectedClipId,
  waveformBars,
  audioLayers,
  transcriptLines,
  toolMode,
  snapEnabled,
  onChangeToolMode,
  onToggleSnap,
  onSelectClip,
  onSeekTo,
  onSplitAtPlayhead,
  onRazorSplitClip,
  onMoveClip,
  onTrimClipEdge,
  onDeleteClip,
  onAddSegmentAtPlayhead,
  onDuplicateClip,
  onCloseGaps,
  onToggleKeepClip,
  onAddTrack,
  onToggleTrackFlag,
  onDeleteTrack,
  onDropSourceAsset,
}: MagneticTimelineProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const draggingClipRef = useRef(false);
  const lastAutoScrollTsRef = useRef(0);
  const [pxPerSec, setPxPerSec] = useState(46);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [scrubbing, setScrubbing] = useState(false);

  // Auto-follow playhead in throttled rAF (~4Hz max) so playback never triggers forced synchronous DOM reflows
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || scrubbing || draggingClipRef.current) return;
    const now = performance.now();
    if (now - lastAutoScrollTsRef.current < 260) return;
    const raf = requestAnimationFrame(() => {
      const node = scrollerRef.current;
      if (!node || scrubbing || draggingClipRef.current) return;
      const playheadX = currentTime * pxPerSec;
      const viewStart = node.scrollLeft;
      const viewEnd = viewStart + node.clientWidth;
      if (playheadX < viewStart + 16 || playheadX > viewEnd - 36) {
        lastAutoScrollTsRef.current = performance.now();
        node.scrollLeft = Math.max(0, Math.round(playheadX - node.clientWidth * 0.35));
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [currentTime, pxPerSec, scrubbing]);

  const placedClips = useMemo(() => ensureTimelinePlacements(clips), [clips]);
  const timelineTotalSec = useMemo(
    () => Math.max(durationSec, computeTimelineDurationSec(placedClips, 10)),
    [durationSec, placedClips]
  );
  const trackWidth = Math.max(480, Math.round((timelineTotalSec + 2) * pxPerSec));

  const selectedClip = placedClips.find((c) => c.id === selectedClipId) || placedClips[0] || null;
  const tickStep = pxPerSec < 32 ? 2 : 1;
  const ticks = useMemo(
    () => Array.from({ length: Math.ceil(timelineTotalSec / tickStep) + 1 }, (_, i) => i * tickStep),
    [timelineTotalSec, tickStep]
  );

  const hasAnyCuts = placedClips.some((c) => !c.keep);

  const secFromPointerX = (clientX: number, el: HTMLElement | null): number => {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left + el.scrollLeft);
    return Number(Math.max(0, Math.min(timelineTotalSec, x / pxPerSec)).toFixed(2));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setScrubbing(true);
    onSeekTo(secFromPointerX(e.clientX, scrollerRef.current));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    onSeekTo(secFromPointerX(e.clientX, scrollerRef.current));
  };

  const handleRulerPointerUp = () => {
    setScrubbing(false);
  };

  const startClipDrag = (
    e: React.PointerEvent,
    clip: TimelineClip,
    mode: 'move' | 'trim-start' | 'trim-end',
    trackLocked?: boolean
  ) => {
    if (trackLocked) return;
    if (toolMode === 'razor' && mode === 'move') {
      const hitSec = secFromPointerX(e.clientX, scrollerRef.current);
      onRazorSplitClip(clip.id, hitSec);
      return;
    }

    e.stopPropagation();
    onSelectClip(clip.id);
    draggingClipRef.current = true;
    const startX = e.clientX;
    const startY = e.clientY;
    const initTimelineStart = clip.timelineStartSec ?? 0;
    const targets = snapEnabled ? collectSnapTargets(placedClips, currentTime, clip.id) : [];

    const onMove = (ev: PointerEvent) => {
      const deltaSec = (ev.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        let candidate = Math.max(0, initTimelineStart + deltaSec);
        if (snapEnabled) {
          const snapped = snapTimelineValue(candidate, targets, 0.2);
          candidate = snapped.snappedSec;
          setSnapGuideSec(snapped.snapGuideSec);
        }
        // Detect vertical track switching among same-kind tracks
        const trackDelta = Math.round((ev.clientY - startY) / 44);
        let nextTrackId = clip.trackId || 'V1';
        if (trackDelta !== 0) {
          const curTrackObj = tracks.find((t) => t.id === nextTrackId);
          const sameKindTracks = tracks.filter((t) => t.kind === (curTrackObj?.kind || 'video'));
          const idx = sameKindTracks.findIndex((t) => t.id === nextTrackId);
          if (idx >= 0) {
            const targetIdx = Math.max(0, Math.min(sameKindTracks.length - 1, idx + trackDelta));
            if (!sameKindTracks[targetIdx].locked) {
              nextTrackId = sameKindTracks[targetIdx].id;
            }
          }
        }
        onMoveClip(clip.id, candidate, nextTrackId);
      } else if (mode === 'trim-start') {
        onTrimClipEdge(clip.id, 'start', deltaSec);
      } else {
        onTrimClipEdge(clip.id, 'end', deltaSec);
      }
    };

    const onUp = () => {
      draggingClipRef.current = false;
      setSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="bg-surface border-t border-line flex flex-col flex-1 lg:flex-none shrink-0 min-h-[150px] select-none">
      {/* Single-Row Scrollable Action Strip (never double-wraps on mobile) */}
      <div className="px-2 py-1 border-b border-line-subtle bg-surface-elevated/60 flex items-center justify-between gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex items-center gap-1 shrink-0">
          {/* Pointer Mode: Select (V) vs Razor Blade (C) */}
          <div className="flex items-center rounded-lg border border-line bg-surface p-0.5 mr-1">
            <button
              type="button"
              onClick={() => onChangeToolMode('select')}
              title="Selection & Drag Tool (V)"
              aria-label="Selection Tool"
              className={`h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                toolMode === 'select' ? 'bg-brand text-brand-fg' : 'text-content-secondary hover:text-content'
              }`}
            >
              <MousePointer className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Move</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeToolMode('razor')}
              title="Razor Blade Cut Tool (C)"
              aria-label="Razor Split Tool"
              className={`h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                toolMode === 'razor' ? 'bg-brand text-brand-fg' : 'text-content-secondary hover:text-content'
              }`}
            >
              <Scissors className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Razor</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            title="Split clip at playhead (S)"
            className="h-7 px-2 rounded-lg bg-surface border border-line hover:border-brand text-[11px] font-semibold text-content inline-flex items-center gap-1"
          >
            <Scissors className="w-3 h-3 text-brand" aria-hidden="true" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={onAddSegmentAtPlayhead}
            title="Add new segment at playhead"
            className="h-7 px-2 rounded-lg bg-surface border border-line hover:border-brand text-[11px] text-content-secondary hover:text-content inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span className="hidden md:inline">Cut Point</span>
          </button>

          {selectedClip && (
            <>
              <button
                type="button"
                onClick={() => onDuplicateClip(selectedClip.id)}
                title="Duplicate selected clip"
                className="h-7 px-2 rounded-lg bg-surface border border-line text-[11px] text-content-secondary hover:text-content inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span className="hidden lg:inline">Dup</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleKeepClip(selectedClip.id)}
                className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                  selectedClip.keep
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    : 'bg-error/10 border-error/30 text-error'
                }`}
              >
                {selectedClip.keep ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{selectedClip.keep ? 'Keep' : 'Muted Cut'}</span>
              </button>
              {placedClips.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteClip(selectedClip.id)}
                  title="Delete clip from timeline (Del)"
                  aria-label="Delete selected clip"
                  className="h-7 px-2 rounded-lg border border-line bg-surface text-error hover:bg-error/10 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}
            </>
          )}

          {hasAnyCuts && (
            <button
              type="button"
              onClick={onCloseGaps}
              className="h-7 px-2 rounded-lg bg-brand/12 border border-brand/30 text-[11px] font-semibold text-brand inline-flex items-center gap-1"
            >
              <Magnet className="w-3 h-3" aria-hidden="true" />
              <span>Close Gaps</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* SMPTE Live Playhead Readout */}
          <span className="hidden sm:inline-block font-mono text-[11px] font-semibold text-brand tabular-nums px-2 py-0.5 rounded bg-brand/10">
            {formatSmpteTimecode(currentTime)}
          </span>

          {/* Magnetic Snap Toggle */}
          <button
            type="button"
            onClick={onToggleSnap}
            title="Toggle Magnetic Timeline Snapping"
            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
              snapEnabled ? 'border-brand bg-brand/12 text-brand' : 'border-line bg-surface text-content-secondary'
            }`}
          >
            <Magnet className="w-3 h-3" aria-hidden="true" />
            <span className="hidden md:inline">Snap</span>
          </button>

          {/* Add Track Buttons */}
          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAddTrack('video')}
              className="h-7 px-2 rounded-lg border border-line bg-surface text-[11px] font-medium hover:border-brand"
            >
              + Video Track
            </button>
            <button
              type="button"
              onClick={() => onAddTrack('audio')}
              className="h-7 px-2 rounded-lg border border-line bg-surface text-[11px] font-medium hover:border-brand"
            >
              + Audio Track
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center rounded-lg border border-line bg-surface overflow-hidden">
            <button
              type="button"
              aria-label="Zoom out timeline"
              onClick={() => setPxPerSec((p) => Math.max(18, p - 12))}
              className="w-7 h-7 flex items-center justify-center text-content-secondary hover:text-content"
            >
              <ZoomOut className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Zoom in timeline"
              onClick={() => setPxPerSec((p) => Math.min(120, p + 12))}
              className="w-7 h-7 flex items-center justify-center border-l border-line text-content-secondary hover:text-content"
            >
              <ZoomIn className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Track Sticky Track Headers + Horizontally Scrollable Ruler & Lanes */}
      <div className="flex flex-1 min-h-[118px] lg:flex-none lg:max-h-[215px] overflow-y-auto overflow-x-hidden relative">
        {/* Sticky Left Track Header Column (compact on phones so 82%+ goes to clips) */}
        <div className="w-[74px] sm:w-36 shrink-0 border-r border-line bg-surface-elevated/45 flex flex-col">
          {/* Corner Alignment spacer for Ruler height */}
          <div className="h-7 border-b border-line px-1.5 sm:px-2 flex items-center justify-between text-[10px] font-mono text-content-tertiary">
            <span className="truncate">TRK</span>
            <span>{tracks.length}</span>
          </div>

          {tracks.map((tr) => (
            <div
              key={tr.id}
              className="h-11 px-1.5 sm:px-2 border-b border-line-subtle flex items-center justify-between gap-0.5"
            >
              <span className="text-[10px] sm:text-[11px] font-semibold text-content shrink-0" title={tr.label}>
                {tr.id}
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleTrackFlag(tr.id, tr.kind === 'audio' ? 'muted' : 'hidden')}
                  title={tr.kind === 'audio' ? 'Mute Track' : 'Toggle Track Visibility'}
                  className={`w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center ${
                    (tr.kind === 'audio' ? tr.muted : tr.hidden) ? 'text-rose-500 bg-rose-500/10' : 'text-content-secondary hover:text-content'
                  }`}
                >
                  {tr.kind === 'audio' ? (
                    tr.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />
                  ) : tr.hidden ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleTrackFlag(tr.id, 'locked')}
                  title={tr.locked ? 'Unlock Track' : 'Lock Track'}
                  className={`hidden sm:flex w-6 h-6 rounded items-center justify-center ${
                    tr.locked ? 'text-amber-600 bg-amber-500/10' : 'text-content-secondary hover:text-content'
                  }`}
                >
                  {tr.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>
                {tr.id !== 'V1' && (
                  <button
                    type="button"
                    onClick={() => onDeleteTrack(tr.id)}
                    title={`Delete track ${tr.label}`}
                    aria-label={`Delete track ${tr.label}`}
                    className="w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center text-content-tertiary hover:text-error"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ))}

          {/* Captions Lane Label */}
          {transcriptLines.length > 0 && (
            <div className="h-6 px-2 border-b border-line-subtle flex items-center text-[10px] font-medium text-content-secondary">
              Captions
            </div>
          )}
        </div>

        {/* Scrollable Right Timeline Canvas Area */}
        <div
          ref={scrollerRef}
          className="flex-1 min-w-0 overflow-x-auto relative bg-base/30 [scrollbar-width:thin]"
        >
          <div className="relative" style={{ width: `${trackWidth}px` }}>
            {/* Timecode Ruler (Pointer Click / Scrubbing) */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              className="h-7 border-b border-line relative cursor-ew-resize bg-surface-elevated/35"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                  style={{ left: `${sec * pxPerSec}px` }}
                >
                  <span className="text-[9px] font-mono text-content-tertiary pl-1 tabular-nums">{sec}s</span>
                  <span className="w-px h-1.5 bg-line-hover" />
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {tracks.map((tr) => {
              const clipsOnTrack = placedClips.filter((c) => (c.trackId || 'V1') === tr.id);
              const isDropHover = dragOverTrackId === tr.id;

              return (
                <div
                  key={tr.id}
                  onDragOver={(e) => {
                    if (tr.locked) return;
                    e.preventDefault();
                    setDragOverTrackId(tr.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverTrackId === tr.id) setDragOverTrackId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverTrackId(null);
                    if (tr.locked) return;
                    const srcId = e.dataTransfer.getData('text/muxaro-source-id');
                    if (srcId) {
                      const dropSec = secFromPointerX(e.clientX, scrollerRef.current);
                      onDropSourceAsset(srcId, tr.id, dropSec);
                    }
                  }}
                  className={`h-11 relative border-b border-line-subtle transition-colors ${
                    isDropHover ? 'bg-brand/12' : tr.locked ? 'bg-surface-elevated/30 opacity-75' : ''
                  }`}
                >
                  {/* Real Audio Waveform Canvas Rendered Behind Clips on V1 / A1 */}
                  {tr.id === 'A1' && waveformBars.length > 0 && (
                    <div className="absolute inset-y-1 left-0 flex items-center pointer-events-none opacity-85">
                      <WaveformCanvas
                        bars={waveformBars}
                        widthPx={Math.max(120, Math.round(durationSec * pxPerSec))}
                        heightPx={34}
                      />
                    </div>
                  )}

                  {/* Uploaded / Generated Audio Stems on A1 */}
                  {tr.kind === 'audio' &&
                    audioLayers.map((aud) => {
                      const left = (aud.startOffsetSec || 0) * pxPerSec;
                      const width = Math.max(48, aud.durationSec * pxPerSec);
                      return (
                        <div
                          key={aud.id}
                          style={{ left: `${left}px`, width: `${width}px` }}
                          className="absolute top-1.5 bottom-1.5 px-2 rounded-md border border-emerald-600/40 bg-emerald-600/15 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center truncate pointer-events-none"
                        >
                          {aud.name}
                        </div>
                      );
                    })}

                  {/* Draggable & Trimmable Clips on Track */}
                  {clipsOnTrack.map((clip) => {
                    const tStart = clip.timelineStartSec ?? 0;
                    const dur = getClipDurationSec(clip);
                    const left = tStart * pxPerSec;
                    const width = Math.max(26, dur * pxPerSec);
                    const selected = clip.id === selectedClip?.id;

                    return (
                      <div
                        key={clip.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => startClipDrag(e, clip, 'move', tr.locked)}
                        onClick={() => onSelectClip(clip.id)}
                        style={{ left: `${left}px`, width: `${width}px` }}
                        className={`group absolute top-1 bottom-1 rounded-lg border text-left flex items-center overflow-hidden ${
                          toolMode === 'razor' ? 'cursor-crosshair' : tr.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                        } ${
                          !clip.keep
                            ? 'bg-error/12 border-error/45 text-error opacity-65'
                            : selected
                              ? 'bg-brand/20 border-brand text-content ring-2 ring-brand/25 z-10'
                              : 'bg-surface-elevated border-line text-content hover:border-brand/60'
                        }`}
                      >
                        {/* Left Edge Trim Handle */}
                        {!tr.locked && toolMode === 'select' && (
                          <div
                            onPointerDown={(e) => startClipDrag(e, clip, 'trim-start', tr.locked)}
                            title="Drag left edge to trim In"
                            className="w-2 h-full shrink-0 cursor-ew-resize bg-brand/0 group-hover:bg-brand/45 transition-colors"
                          />
                        )}

                        <div className="flex-1 min-w-0 px-1.5 flex flex-col justify-center relative">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[10px] font-semibold truncate leading-tight">
                              {clip.label}
                            </span>
                            {clip.animation?.quickStyle && clip.animation.quickStyle !== 'none' && (
                              <span className="px-1 rounded bg-brand/20 text-brand text-[8px] font-bold uppercase shrink-0">
                                {clip.animation.quickStyle}
                              </span>
                            )}
                            {clip.transitionOut?.type && clip.transitionOut.type !== 'none' && (
                              <span className="px-1 rounded bg-indigo-500/20 text-indigo-400 text-[8px] font-bold shrink-0">
                                ⇄ {clip.transitionOut.type}
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] font-mono text-content-secondary truncate tabular-nums">
                            {clip.startSec.toFixed(1)} to {clip.endSec.toFixed(1)}s
                          </span>
                          {/* Keyframe Diamonds Along Clip Bottom */}
                          {clip.keyframes && clip.keyframes.length > 0 && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2">
                              {clip.keyframes.slice(0, 24).map((kf, kIdx) => {
                                const leftPct = dur > 0 ? Math.max(2, Math.min(96, (kf.timeSec / dur) * 100)) : 50;
                                return (
                                  <span
                                    key={kIdx}
                                    style={{ left: `${leftPct}%` }}
                                    className="absolute bottom-0.5 w-1.5 h-1.5 rotate-45 bg-amber-400 border border-black/40 -translate-x-1/2"
                                  />
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Right Edge Trim Handle */}
                        {!tr.locked && toolMode === 'select' && (
                          <div
                            onPointerDown={(e) => startClipDrag(e, clip, 'trim-end', tr.locked)}
                            title="Drag right edge to trim Out"
                            className="w-2 h-full shrink-0 cursor-ew-resize bg-brand/0 group-hover:bg-brand/45 transition-colors"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Caption Cue Blocks Row */}
            {transcriptLines.length > 0 && (
              <div className="h-6 relative border-b border-line-subtle bg-surface-elevated/35">
                {transcriptLines.map((cue, idx) => {
                  if (cue.excluded) return null;
                  const left = cue.startSec * pxPerSec;
                  const width = Math.max(18, (cue.endSec - cue.startSec) * pxPerSec);
                  return (
                    <button
                      key={cue.id || idx}
                      type="button"
                      onClick={() => onSeekTo(cue.startSec)}
                      title={cue.text}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      className="absolute top-1 bottom-1 px-1 rounded bg-emerald-600/80 text-white text-[9px] truncate"
                    >
                      {cue.text}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Magnetic Snap Guide Hairline while Dragging */}
            {snapGuideSec !== null && (
              <div
                aria-hidden="true"
                style={{ left: `${snapGuideSec * pxPerSec}px` }}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-amber-400 z-30"
              />
            )}

            {/* Continuous Playhead Line and Cap Positioned Below Ruler Text (GPU translateX) */}
            <div
              aria-hidden="true"
              style={{ transform: `translateX(${Math.max(0, currentTime * pxPerSec).toFixed(1)}px)` }}
              className="pointer-events-none absolute top-[18px] left-0 bottom-0 z-20 flex flex-col items-center -translate-x-1/2 will-change-transform"
            >
              <div className="w-2.5 h-2.5 rotate-45 bg-brand shadow-sm" />
              <div className="w-[2px] flex-1 bg-brand shadow-sm" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default MagneticTimeline;
