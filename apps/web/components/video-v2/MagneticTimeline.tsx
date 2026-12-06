'use client';

import React, { useEffect, useRef } from 'react';
import { Eye, EyeOff, Plus, Scissors } from 'lucide-react';
import type { TimelineClip } from './types';

export interface MagneticTimelineProps {
  durationSec: number;
  currentTime: number;
  clips: TimelineClip[];
  selectedClipId: string | null;
  onSelectClip: (id: string) => void;
  onSeekTo: (sec: number) => void;
  onSplitAtPlayhead: () => void;
  onAddSegmentAtPlayhead: () => void;
  onToggleKeepClip: (id: string) => void;
}

const PX_PER_SEC = 48;

/**
 * CapCut-style stationary center playhead with horizontally pannable timeline track (`v2-pan-x`)
 * so mobile thumbs never hide the active video frame cut point.
 */
export default function MagneticTimeline({
  durationSec,
  currentTime,
  clips,
  selectedClipId,
  onSelectClip,
  onSeekTo,
  onSplitAtPlayhead,
  onAddSegmentAtPlayhead,
  onToggleKeepClip,
}: MagneticTimelineProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef(false);

  const safeDur = Math.max(1, durationSec);
  const trackWidth = Math.max(200, Math.round(safeDur * PX_PER_SEC));

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    syncingRef.current = true;
    const targetLeft = Math.round(currentTime * PX_PER_SEC);
    if (Math.abs(el.scrollLeft - targetLeft) > 3) {
      el.scrollLeft = targetLeft;
    }
    const t = setTimeout(() => {
      syncingRef.current = false;
    }, 30);
    return () => clearTimeout(t);
  }, [currentTime]);

  const handleScroll = () => {
    if (syncingRef.current || !scrollerRef.current) return;
    const sec = Math.max(0, Math.min(safeDur, scrollerRef.current.scrollLeft / PX_PER_SEC));
    onSeekTo(Number(sec.toFixed(2)));
  };

  const selectedClip = clips.find((c) => c.id === selectedClipId) || clips[0] || null;
  const ticks = Array.from({ length: Math.ceil(safeDur) + 1 }, (_, i) => i);

  return (
    <div className="bg-surface border-b border-line py-2.5 space-y-2 shrink-0">
      {/* Quick Split / Keep Controls Row */}
      <div className="px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="min-h-[34px] px-3 py-1 rounded-xl bg-surface-elevated border border-line hover:border-brand text-xs font-semibold text-content inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Scissors className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
            <span>Split Here</span>
          </button>

          <button
            type="button"
            onClick={onAddSegmentAtPlayhead}
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-surface-elevated border border-line hover:border-line-hover text-xs font-medium text-content-secondary hover:text-content inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        {selectedClip && (
          <button
            type="button"
            onClick={() => onToggleKeepClip(selectedClip.id)}
            className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              selectedClip.keep
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-error/12 border-error/30 text-error'
            }`}
          >
            {selectedClip.keep ? (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{selectedClip.keep ? 'Keep Clip' : 'Cut Out'}</span>
          </button>
        )}
      </div>

      {/* Stationary Center Playhead + Scrollable Track */}
      <div className="relative h-20 select-none">
        {/* Fixed Dead-Center Playhead Indicator */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
        >
          <div className="w-2.5 h-2.5 rotate-45 bg-brand -mt-1" />
          <div className="w-[2px] flex-1 bg-brand shadow-sm" />
        </div>

        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="v2-pan-x h-full w-full overflow-x-auto no-scrollbar relative"
        >
          {/* 50% leading & trailing gutters allow scrolling exact start (0s) and end (duration) under dead-center line */}
          <div
            className="h-full flex flex-col justify-end relative"
            style={{
              width: `calc(100% + ${trackWidth}px)`,
              paddingLeft: '50%',
              paddingRight: '50%',
            }}
          >
            {/* Second Ruler */}
            <div className="h-5 relative border-b border-line-subtle" style={{ width: `${trackWidth}px` }}>
              {ticks.map((sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 flex flex-col justify-between"
                  style={{ left: `${sec * PX_PER_SEC}px` }}
                >
                  <span className="text-[10px] font-mono text-content-tertiary -translate-x-1/2 tabular-nums">
                    {sec}s
                  </span>
                  <span className="w-px h-1.5 bg-line-hover" />
                </div>
              ))}
            </div>

            {/* Clip Strip */}
            <div className="h-12 relative flex items-center py-1" style={{ width: `${trackWidth}px` }}>
              {clips.map((clip) => {
                const left = clip.startSec * PX_PER_SEC;
                const width = Math.max(22, (clip.endSec - clip.startSec) * PX_PER_SEC);
                const selected = clip.id === selectedClip?.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => onSelectClip(clip.id)}
                    style={{ left: `${left}px`, width: `${width}px` }}
                    className={`absolute top-1.5 bottom-1.5 px-2 rounded-lg border text-left flex flex-col justify-center overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                      !clip.keep
                        ? 'bg-error/12 border-error/40 text-error opacity-65'
                        : selected
                          ? 'bg-brand/20 border-brand text-content ring-2 ring-brand/25'
                          : 'bg-surface-elevated border-line text-content'
                    }`}
                  >
                    <span className="text-[11px] font-semibold truncate">{clip.label}</span>
                    <span className="text-[9px] font-mono text-content-secondary truncate tabular-nums">
                      {clip.startSec.toFixed(1)}-{clip.endSec.toFixed(1)}s
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
