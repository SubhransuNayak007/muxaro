'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, Cloud, Loader2, X } from 'lucide-react';
import {
  formatDurationClock,
  HonestEtaTracker,
  type ProgressSnapshot,
} from '@/lib/processing/progress-channel';

export interface HonestProgressCardProps {
  /** Current honest integer/decimal percentage (0..100). */
  percent: number;
  /** Current stage description (e.g. "Optimizing PDF streams…"). */
  stageMessage?: string;
  /** Optional unit label (e.g. "Page 7 / 24", "Frame 240 / 900", "14.2 / 32.2 MB"). */
  unitSummary?: string;
  /** Optional live snapshot from a worker progress channel. */
  snapshot?: ProgressSnapshot | null;
  /** Optional SharedArrayBuffer polled via rAF for 60fps updates without postMessage spam. */
  sharedBuffer?: SharedArrayBuffer | null;
  /** Reader function when sharedBuffer is attached. */
  readShared?: ((extra?: { message?: string; unitLabel?: string }) => ProgressSnapshot | null) | null;
  /** Epoch ms when job started (defaults to mount time). */
  startedAtMs?: number;
  /** Epoch ms of last worker heartbeat/progress update. */
  lastActivityAtMs?: number;
  /** Optional cancel callback. */
  onCancel?: () => void;
  /** Optional cloud fallback callback shown only if worker stalls > 12s. */
  onFallbackCloud?: () => void;
  /** Optional accessible label. */
  ariaLabel?: string;
  className?: string;
}

/**
 * Non-freezing, honest local processing feedback card:
 * - Never fakes progress with blind timers
 * - Ticks a real elapsed clock every 250ms to prove UI responsiveness
 * - Displays unit counters + EMA ETA once >= 3% real work completes
 * - Animates strictly via GPU-composited transform: scaleX(...)
 */
export default function HonestProgressCard({
  percent,
  stageMessage = 'Working on your device…',
  unitSummary,
  snapshot,
  sharedBuffer,
  readShared,
  startedAtMs,
  lastActivityAtMs,
  onCancel,
  onFallbackCloud,
  ariaLabel = 'Local processing progress',
  className = '',
}: HonestProgressCardProps) {
  const mountStartRef = useRef<number>(startedAtMs ?? Date.now());
  const etaTrackerRef = useRef<HonestEtaTracker>(new HonestEtaTracker(mountStartRef.current));
  const lastPctChangeRef = useRef<{ pctX100: number; atMs: number }>({
    pctX100: Math.round((snapshot?.percentX100 ?? percent * 100) || 0),
    atMs: Date.now(),
  });

  const [sabSnapshot, setSabSnapshot] = useState<ProgressSnapshot | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (startedAtMs) {
      mountStartRef.current = startedAtMs;
      etaTrackerRef.current = new HonestEtaTracker(startedAtMs);
    }
  }, [startedAtMs]);

  // Real elapsed-time ticker (250ms) so the user always sees live liveness
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  // Poll SharedArrayBuffer at ~15fps via rAF when crossOriginIsolated
  useEffect(() => {
    if (!sharedBuffer || !readShared) return;
    let rafId = 0;
    let lastCommit = 0;
    const tick = (ts: number) => {
      if (ts - lastCommit >= 66) {
        const next = readShared({ message: stageMessage, unitLabel: unitSummary });
        if (next) setSabSnapshot(next);
        lastCommit = ts;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [sharedBuffer, readShared, stageMessage, unitSummary]);

  const effectivePctX100 = useMemo(() => {
    const candidates = [
      Math.round((percent || 0) * 100),
      snapshot?.percentX100 ?? 0,
      sabSnapshot?.percentX100 ?? 0,
    ];
    return Math.max(0, Math.min(10000, Math.max(...candidates)));
  }, [percent, snapshot?.percentX100, sabSnapshot?.percentX100]);

  const displayPercent = Math.min(100, Math.max(0, Math.round(effectivePctX100 / 100)));

  useEffect(() => {
    if (effectivePctX100 !== lastPctChangeRef.current.pctX100) {
      lastPctChangeRef.current = { pctX100: effectivePctX100, atMs: Date.now() };
    }
  }, [effectivePctX100]);

  const { elapsedMs, etaSeconds } = etaTrackerRef.current.update(effectivePctX100, nowMs);
  const elapsedLabel = formatDurationClock(elapsedMs);

  const activeSnap = sabSnapshot ?? snapshot;
  const resolvedUnitText = useMemo(() => {
    if (unitSummary) return unitSummary;
    if (activeSnap && activeSnap.totalUnits > 0) {
      const label = activeSnap.unitLabel || 'Step';
      return `${label} ${activeSnap.completedUnits} / ${activeSnap.totalUnits}`;
    }
    if (activeSnap && activeSnap.bytesTotalKB > 0) {
      const doneMb = (activeSnap.bytesDoneKB / 1024).toFixed(1);
      const totalMb = (activeSnap.bytesTotalKB / 1024).toFixed(1);
      return `${doneMb} / ${totalMb} MB`;
    }
    return null;
  }, [unitSummary, activeSnap]);

  const effectiveLastActivity = lastActivityAtMs ?? lastPctChangeRef.current.atMs;
  const idleSincePctChangeMs = Math.max(0, nowMs - lastPctChangeRef.current.atMs);
  const workerIdleMs = Math.max(0, nowMs - effectiveLastActivity);
  const isPotentiallyStalled = workerIdleMs > 12000 && displayPercent < 100;
  const isBusySubstep = !isPotentiallyStalled && idleSincePctChangeMs > 1800 && displayPercent < 100;

  return (
    <div
      className={`p-4 rounded-2xl border border-line bg-surface space-y-2.5 shadow-sm ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {isPotentiallyStalled ? (
            <AlertTriangle className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
          ) : (
            <Loader2
              className="w-4 h-4 text-brand motion-safe:animate-spin shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="font-semibold text-content truncate">
            {activeSnap?.message || stageMessage}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 font-mono">
          <span className="text-[11px] text-content-secondary tabular-nums">
            {elapsedLabel}
          </span>
          <span className="text-xs font-bold text-content tabular-nums min-w-[3ch] text-right">
            {displayPercent}%
          </span>
        </div>
      </div>

      <div
        className="w-full h-2 rounded-full bg-surface-elevated overflow-hidden"
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={displayPercent}
      >
        <div
          className="h-full w-full bg-brand origin-left motion-safe:transition-transform motion-safe:duration-150 motion-reduce:transition-none"
          style={{
            transform: `scaleX(${Math.max(0.015, Math.min(1, effectivePctX100 / 10000))})`,
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-content-secondary">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <Activity className="w-3 h-3 text-brand" aria-hidden="true" />
            <span>
              {isPotentiallyStalled
                ? 'Taking longer than usual…'
                : isBusySubstep
                ? 'Working on your device…'
                : 'On your device'}
            </span>
          </span>
          {resolvedUnitText && (
            <span className="font-mono tabular-nums text-content">{resolvedUnitText}</span>
          )}
          {etaSeconds !== null && etaSeconds > 0 && (
            <span className="font-mono tabular-nums">
              {etaSeconds >= 60
                ? `${Math.floor(etaSeconds / 60)}m ${etaSeconds % 60}s left`
                : `${etaSeconds}s left`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isPotentiallyStalled && onFallbackCloud && (
            <button
              type="button"
              onClick={onFallbackCloud}
              className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content hover:border-line-hover font-semibold inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Cloud className="w-3 h-3" aria-hidden="true" />
              <span>Use Cloud Worker</span>
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content-secondary hover:text-content font-medium inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <X className="w-3 h-3" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Immediate skeleton thumbnail strip (inspired by 10015.io) shown while
 * parsing multi-page PDFs or decoding RAW/high-res images locally.
 */
export function SkeletonThumbnailsStrip({
  count = 4,
  label = 'Reading pages locally…',
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div
      className="p-4 rounded-2xl border border-line bg-surface space-y-3"
      role="status"
      aria-busy="true"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-content-secondary">
        <Loader2 className="w-3.5 h-3.5 text-brand motion-safe:animate-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-xl border border-line bg-surface-elevated motion-safe:animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
