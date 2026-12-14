'use client';

import React, { useMemo, useState } from 'react';
import { Scissors, Layers, Zap } from 'lucide-react';
import StudioToolShell from '@/components/tools/StudioToolShell';
import { runLocalLosslessTrim } from '@/lib/tier1-local';

function parseClockSeconds(v: string): number {
  const s = String(v || '').trim();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  const parts = s.split(':').map(Number);
  if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
  if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  return 0;
}

function formatClock(sec: number): string {
  const whole = Math.max(0, Math.round(sec));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function VideoTrimmerPage() {
  const [mode, setMode] = useState<'lossless_copy' | 'frame_accurate' | 'split_60s'>('lossless_copy');
  const [startTime, setStartTime] = useState<string>('00:00:00');
  const [endTime, setEndTime] = useState<string>('00:00:30');
  const [segmentSeconds, setSegmentSeconds] = useState<number>(60);
  const [targetFormat, setTargetFormat] = useState<'mp4' | 'mkv' | 'mov' | 'webm'>('mp4');
  const [mediaDurationSec, setMediaDurationSec] = useState<number>(0);

  const startSec = parseClockSeconds(startTime);
  const endSec = endTime.trim() ? parseClockSeconds(endTime) : mediaDurationSec || 30;

  const previewCommand = useMemo(() => {
    if (mode === 'split_60s') {
      return `ffmpeg -i input.mp4 -c copy -map 0 -f segment -segment_time ${segmentSeconds} -reset_timestamps 1 part_%03d.mp4`;
    }
    const s = parseClockSeconds(startTime || '0');
    const e = parseClockSeconds(endTime || '30');
    const dur = e > s ? (e - s).toFixed(2) : '';
    if (mode === 'frame_accurate') {
      return `ffmpeg -ss ${startTime || '0'} -i input.mp4 ${dur ? `-t ${dur} ` : ''}-vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -crf 20 -c:a aac -b:a 192k -movflags +faststart trimmed.${targetFormat}`;
    }
    return `ffmpeg -ss ${startTime || '0'} -i input.mp4 ${dur ? `-t ${dur} ` : ''}-c copy -avoid_negative_ts make_zero trimmed.${targetFormat}`;
  }, [mode, startTime, endTime, segmentSeconds, targetFormat]);

  const timeRangeValid = useMemo(() => {
    if (mode === 'split_60s') return true;
    const s = parseClockSeconds(startTime);
    const e = endTime.trim() ? parseClockSeconds(endTime) : null;
    return e === null || e > s;
  }, [mode, startTime, endTime]);

  return (
    <StudioToolShell
      title="Trim Video"
      description="Cut or split clips cleanly on your device."
      badgeText="Trim & Split"
      executionMode="hybrid"
      canSubmit={timeRangeValid}
      submitLabel={mode === 'split_60s' ? `Split into ${segmentSeconds}s clips` : 'Trim & save clip'}
      previewCommand={previewCommand}
      instantCommandBadge={mode === 'lossless_copy'}
      localRunner={
        mode === 'lossless_copy'
          ? async (file, onProgress, signal) => {
              if (!file) return null;
              const startSec = parseClockSeconds(startTime);
              const endSec = endTime.trim() ? parseClockSeconds(endTime) : null;
              if (endSec !== null && endSec <= startSec) {
                throw new Error('End time must be strictly after Start time.');
              }
              return runLocalLosslessTrim(
                file,
                startSec,
                endSec,
                targetFormat,
                onProgress,
                signal,
                mediaDurationSec
              );
            }
          : undefined
      }
      onMediaLoaded={(info) => {
        if (info && info.durationSec > 0) {
          setMediaDurationSec(info.durationSec);
          const secs = Math.max(1, Math.round(info.durationSec));
          const h = String(Math.floor(secs / 3600)).padStart(2, '0');
          const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
          const s = String(secs % 60).padStart(2, '0');
          setEndTime(`${h}:${m}:${s}`);
        }
        if (info?.name) {
          const ext = info.name.split('.').pop()?.toLowerCase();
          if (ext === 'mp4' || ext === 'mkv' || ext === 'mov' || ext === 'webm') {
            setTargetFormat(ext);
          }
        }
      }}
      onBuildJobParams={() => ({
        tool: 'video_trimmer',
        operation: 'TRIM_SPLIT',
        trimMode: mode,
        startTime,
        endTime: endTime.trim() || undefined,
        segmentSeconds,
        targetFormat,
      })}
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setMode('lossless_copy')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              mode === 'lossless_copy'
                ? 'border-content bg-content text-base'
                : 'border-line bg-surface-elevated hover:bg-surface text-content'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fast cut (original quality)</span>
            </div>
            <p className={`text-[11px] mt-1 ${mode === 'lossless_copy' ? 'opacity-80' : 'text-content-secondary'}`}>
              Instant trim with zero loss in video quality.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('frame_accurate')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              mode === 'frame_accurate'
                ? 'border-content bg-content text-base'
                : 'border-line bg-surface-elevated hover:bg-surface text-content'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exact cut</span>
            </div>
            <p className={`text-[11px] mt-1 ${mode === 'frame_accurate' ? 'opacity-80' : 'text-content-secondary'}`}>
              Trims down to the exact second you choose.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('split_60s')}
            className={`p-3.5 rounded-xl border text-left transition-colors ${
              mode === 'split_60s'
                ? 'border-content bg-content text-base'
                : 'border-line bg-surface-elevated hover:bg-surface text-content'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Split into short clips</span>
            </div>
            <p className={`text-[11px] mt-1 ${mode === 'split_60s' ? 'opacity-80' : 'text-content-secondary'}`}>
              Auto-split for Reels, Shorts &amp; WhatsApp Status.
            </p>
          </button>
        </div>

        {mode === 'split_60s' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-content-secondary">Part length (seconds)</span>
              <select
                value={segmentSeconds}
                onChange={(e) => setSegmentSeconds(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface-elevated text-sm text-content"
              >
                <option value={15}>15s parts (Stories)</option>
                <option value={30}>30s parts (WhatsApp Status)</option>
                <option value={60}>60s parts (YouTube Shorts / Reels)</option>
                <option value={90}>90s parts (IG Reels)</option>
              </select>
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            {mediaDurationSec > 1 && (
              <div className="p-4 rounded-xl border border-line bg-surface-elevated/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-content">Visual trim range</span>
                  <span className="font-mono text-brand font-semibold tabular-nums">
                    {formatClock(startSec)} → {formatClock(endSec)} ({Math.max(0, Math.round(endSec - startSec))}s)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-content-secondary flex justify-between">
                      <span>Start slider</span>
                      <span className="font-mono">{formatClock(startSec)}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, Math.floor(mediaDurationSec) - 1)}
                      step={1}
                      value={Math.min(startSec, Math.max(0, Math.floor(mediaDurationSec) - 1))}
                      onChange={(e) => {
                        const nextStart = Number(e.target.value);
                        setStartTime(formatClock(nextStart));
                        if (endSec <= nextStart) {
                          setEndTime(formatClock(Math.min(mediaDurationSec, nextStart + 1)));
                        }
                      }}
                      className="w-full accent-brand"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] text-content-secondary flex justify-between">
                      <span>End slider</span>
                      <span className="font-mono">{formatClock(endSec)}</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(1, Math.round(mediaDurationSec))}
                      step={1}
                      value={Math.max(1, Math.min(Math.round(mediaDurationSec), Math.round(endSec)))}
                      onChange={(e) => {
                        const nextEnd = Number(e.target.value);
                        setEndTime(formatClock(nextEnd));
                        if (nextEnd <= startSec) {
                          setStartTime(formatClock(Math.max(0, nextEnd - 1)));
                        }
                      }}
                      className="w-full accent-brand"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-content-secondary">Start time (HH:MM:SS)</span>
                <input
                  type="text"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  placeholder="00:00:05"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface-elevated text-sm font-mono text-content"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-content-secondary">End time (blank = to end)</span>
                <input
                  type="text"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  placeholder="00:00:35"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface-elevated text-sm font-mono text-content"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-content-secondary">Save format</span>
                <select
                  value={targetFormat}
                  onChange={(e) => setTargetFormat(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface-elevated text-sm text-content"
                >
                  <option value="mp4">MP4 (Universal)</option>
                  <option value="mkv">MKV</option>
                  <option value="mov">MOV (QuickTime)</option>
                  <option value="webm">WebM</option>
                </select>
              </label>
            </div>
          </div>
        )}
      </div>
    </StudioToolShell>
  );
}
