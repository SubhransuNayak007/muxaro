'use client';

import type { MediaProcessingEngine } from './processing-capabilities';

export type MediaProcessingOperation = 'convert' | 'extract-audio' | 'merge' | 'exec';

export interface MediaProcessingMetric {
  operation: MediaProcessingOperation;
  engine: MediaProcessingEngine | 'wasm-fallback';
  inputBytes: number;
  outputBytes: number;
  elapsedMs: number;
  success: boolean;
  recordedAt: number;
}

const STORAGE_KEY = 'muxaro_media_processing_metrics_v1';
const MAX_METRICS = 40;

/**
 * Local-only processing telemetry. No filename, URL, media bytes, or content
 * is recorded. This makes Phase 1 measurable without silently creating a
 * server-side tracking stream before consent and retention are designed.
 */
export function recordMediaProcessingMetric(metric: MediaProcessingMetric): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const current = raw ? (JSON.parse(raw) as MediaProcessingMetric[]) : [];
    const next = [...(Array.isArray(current) ? current : []), metric].slice(-MAX_METRICS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage is optional; processing must never fail because telemetry cannot persist.
  }
}

export function readMediaProcessingMetrics(): MediaProcessingMetric[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as MediaProcessingMetric[]) : [];
  } catch {
    return [];
  }
}

