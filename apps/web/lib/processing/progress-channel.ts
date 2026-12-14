/**
 * MUXARO Honest Progress Telemetry Channel
 *
 * Provides lock-free SharedArrayBuffer + Atomics telemetry (with throttled
 * postMessage fallback) so Web Workers can stream real 0.01%-precision
 * byte/frame/page progress and liveness heartbeats without spamming RPC
 * serialization or faking percentages.
 */

export type ProgressStageCode =
  | 'init'
  | 'fetch'
  | 'ingest'
  | 'probe'
  | 'process'
  | 'finalize'
  | 'done'
  | 'error';

export const PROGRESS_STAGES: readonly ProgressStageCode[] = [
  'init',
  'fetch',
  'ingest',
  'probe',
  'process',
  'finalize',
  'done',
  'error',
];

export const PROGRESS_SAB_SLOTS = 8;
export const PROGRESS_SAB_BYTES = PROGRESS_SAB_SLOTS * Int32Array.BYTES_PER_ELEMENT;

const SLOT_STAGE = 0;
const SLOT_PERCENT_X100 = 1;
const SLOT_COMPLETED_UNITS = 2;
const SLOT_TOTAL_UNITS = 3;
const SLOT_BYTES_DONE_KB = 4;
const SLOT_BYTES_TOTAL_KB = 5;
const SLOT_HEARTBEAT_MS = 6;
const SLOT_SEQUENCE = 7;

export interface ProgressSnapshot {
  stage: ProgressStageCode;
  percentX100: number; // 0..10000
  percent: number; // 0..100 integer
  completedUnits: number;
  totalUnits: number;
  bytesDoneKB: number;
  bytesTotalKB: number;
  heartbeatDeltaMs: number;
  sequence: number;
  message?: string;
  unitLabel?: string;
}

export interface ProgressUpdateInput {
  stage?: ProgressStageCode;
  percent?: number; // 0..100
  percentX100?: number; // 0..10000
  completedUnits?: number;
  totalUnits?: number;
  bytesDone?: number;
  bytesTotal?: number;
  message?: string;
  unitLabel?: string;
  allowDecrease?: boolean;
}

export function canUseSharedArrayBuffer(): boolean {
  try {
    return (
      typeof SharedArrayBuffer !== 'undefined' &&
      typeof Atomics !== 'undefined' &&
      typeof globalThis !== 'undefined' &&
      Boolean((globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated)
    );
  } catch {
    return false;
  }
}

export function stageToIndex(stage: ProgressStageCode): number {
  const idx = PROGRESS_STAGES.indexOf(stage);
  return idx >= 0 ? idx : 0;
}

export function indexToStage(index: number): ProgressStageCode {
  return PROGRESS_STAGES[index] ?? 'process';
}

export interface ProgressChannelWriter {
  readonly buffer: SharedArrayBuffer | null;
  update(input: ProgressUpdateInput): void;
  heartbeat(): void;
  getSnapshot(): ProgressSnapshot;
}

export function createWorkerProgressWriter(options?: {
  buffer?: SharedArrayBuffer | null;
  onEmit?: (snapshot: ProgressSnapshot) => void;
  throttleMs?: number;
  baseEpochMs?: number;
}): ProgressChannelWriter {
  const sab = options?.buffer ?? null;
  const view = sab ? new Int32Array(sab) : null;
  const throttleMs = Math.max(0, options?.throttleMs ?? 110);
  const baseEpochMs = options?.baseEpochMs ?? Date.now();

  let currentStage: ProgressStageCode = 'init';
  let maxPercentX100 = 0;
  let completedUnits = 0;
  let totalUnits = 0;
  let bytesDoneKB = 0;
  let bytesTotalKB = 0;
  let lastMessage: string | undefined;
  let lastUnitLabel: string | undefined;
  let seq = 0;
  let lastEmitAt = 0;

  const currentRelMs = () => Math.max(0, Math.min(0x7fffffff, Math.round(Date.now() - baseEpochMs)));

  const buildSnapshot = (): ProgressSnapshot => ({
    stage: currentStage,
    percentX100: maxPercentX100,
    percent: Math.min(100, Math.max(0, Math.round(maxPercentX100 / 100))),
    completedUnits,
    totalUnits,
    bytesDoneKB,
    bytesTotalKB,
    heartbeatDeltaMs: currentRelMs(),
    sequence: seq,
    message: lastMessage,
    unitLabel: lastUnitLabel,
  });

  const writeSab = (hbMs: number) => {
    if (!view) return;
    Atomics.store(view, SLOT_STAGE, stageToIndex(currentStage));
    Atomics.store(view, SLOT_PERCENT_X100, maxPercentX100);
    Atomics.store(view, SLOT_COMPLETED_UNITS, Math.max(0, Math.round(completedUnits)));
    Atomics.store(view, SLOT_TOTAL_UNITS, Math.max(0, Math.round(totalUnits)));
    Atomics.store(view, SLOT_BYTES_DONE_KB, Math.max(0, Math.round(bytesDoneKB)));
    Atomics.store(view, SLOT_BYTES_TOTAL_KB, Math.max(0, Math.round(bytesTotalKB)));
    Atomics.store(view, SLOT_HEARTBEAT_MS, hbMs);
    Atomics.add(view, SLOT_SEQUENCE, 1);
  };

  const heartbeat = () => {
    const hbMs = currentRelMs();
    seq += 1;
    if (view) {
      Atomics.store(view, SLOT_HEARTBEAT_MS, hbMs);
      Atomics.add(view, SLOT_SEQUENCE, 1);
    }
  };

  const update = (input: ProgressUpdateInput) => {
    const prevStage = currentStage;
    if (input.stage) currentStage = input.stage;
    if (input.message !== undefined) lastMessage = input.message;
    if (input.unitLabel !== undefined) lastUnitLabel = input.unitLabel;
    if (typeof input.completedUnits === 'number' && Number.isFinite(input.completedUnits)) {
      completedUnits = Math.max(0, input.completedUnits);
    }
    if (typeof input.totalUnits === 'number' && Number.isFinite(input.totalUnits)) {
      totalUnits = Math.max(0, input.totalUnits);
    }
    if (typeof input.bytesDone === 'number' && Number.isFinite(input.bytesDone)) {
      bytesDoneKB = Math.max(0, Math.round(input.bytesDone / 1024));
    }
    if (typeof input.bytesTotal === 'number' && Number.isFinite(input.bytesTotal)) {
      bytesTotalKB = Math.max(0, Math.round(input.bytesTotal / 1024));
    }

    let nextX100 = maxPercentX100;
    if (typeof input.percentX100 === 'number' && Number.isFinite(input.percentX100)) {
      nextX100 = Math.round(input.percentX100);
    } else if (typeof input.percent === 'number' && Number.isFinite(input.percent)) {
      nextX100 = Math.round(input.percent * 100);
    }
    nextX100 = Math.max(0, Math.min(10000, nextX100));
    maxPercentX100 = input.allowDecrease ? nextX100 : Math.max(maxPercentX100, nextX100);

    seq += 1;
    const hbMs = currentRelMs();
    writeSab(hbMs);

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const isTerminal = currentStage === 'done' || currentStage === 'error' || maxPercentX100 >= 10000;
    const stageChanged = currentStage !== prevStage;
    if (options?.onEmit && (isTerminal || stageChanged || now - lastEmitAt >= throttleMs)) {
      lastEmitAt = now;
      options.onEmit(buildSnapshot());
    }
  };

  return {
    buffer: sab,
    update,
    heartbeat,
    getSnapshot: buildSnapshot,
  };
}

export function readProgressFromBuffer(
  buffer: SharedArrayBuffer,
  extra?: { message?: string; unitLabel?: string }
): ProgressSnapshot {
  const view = new Int32Array(buffer);
  const percentX100 = Math.max(0, Math.min(10000, Atomics.load(view, SLOT_PERCENT_X100)));
  return {
    stage: indexToStage(Atomics.load(view, SLOT_STAGE)),
    percentX100,
    percent: Math.min(100, Math.max(0, Math.round(percentX100 / 100))),
    completedUnits: Atomics.load(view, SLOT_COMPLETED_UNITS),
    totalUnits: Atomics.load(view, SLOT_TOTAL_UNITS),
    bytesDoneKB: Atomics.load(view, SLOT_BYTES_DONE_KB),
    bytesTotalKB: Atomics.load(view, SLOT_BYTES_TOTAL_KB),
    heartbeatDeltaMs: Atomics.load(view, SLOT_HEARTBEAT_MS),
    sequence: Atomics.load(view, SLOT_SEQUENCE),
    message: extra?.message,
    unitLabel: extra?.unitLabel,
  };
}

export function createHostProgressChannel(): {
  buffer: SharedArrayBuffer | null;
  baseEpochMs: number;
  read: (extra?: { message?: string; unitLabel?: string }) => ProgressSnapshot | null;
} {
  const baseEpochMs = Date.now();
  const buffer = canUseSharedArrayBuffer() ? new SharedArrayBuffer(PROGRESS_SAB_BYTES) : null;
  if (buffer) {
    const view = new Int32Array(buffer);
    Atomics.store(view, SLOT_STAGE, stageToIndex('init'));
    Atomics.store(view, SLOT_PERCENT_X100, 0);
    Atomics.store(view, SLOT_HEARTBEAT_MS, 0);
  }
  return {
    buffer,
    baseEpochMs,
    read: (extra) => (buffer ? readProgressFromBuffer(buffer, extra) : null),
  };
}

/**
 * Exponential Moving Average (EMA) ETA estimator that avoids wild jumps
 * and stays null until genuine measurable progress (>= 3% and >= 1.2s) occurs.
 */
export class HonestEtaTracker {
  private readonly startMs: number;
  private emaPctPerSec: number | null = null;
  private lastPctX100 = 0;
  private lastSampleMs: number;

  constructor(startMs = Date.now()) {
    this.startMs = startMs;
    this.lastSampleMs = startMs;
  }

  public update(percentX100: number, nowMs = Date.now()): {
    elapsedMs: number;
    etaSeconds: number | null;
  } {
    const elapsedMs = Math.max(0, nowMs - this.startMs);
    const clamped = Math.max(0, Math.min(10000, percentX100));

    if (clamped > this.lastPctX100) {
      const dtSec = Math.max(0.15, (nowMs - this.lastSampleMs) / 1000);
      const instantPctPerSec = ((clamped - this.lastPctX100) / 100) / dtSec;
      this.emaPctPerSec =
        this.emaPctPerSec === null
          ? instantPctPerSec
          : 0.25 * instantPctPerSec + 0.75 * this.emaPctPerSec;
      this.lastPctX100 = clamped;
      this.lastSampleMs = nowMs;
    }

    if (clamped < 300 || elapsedMs < 1200 || !this.emaPctPerSec || this.emaPctPerSec <= 0.01) {
      return { elapsedMs, etaSeconds: null };
    }
    if (clamped >= 9950) {
      return { elapsedMs, etaSeconds: 0 };
    }
    const remainingPct = (10000 - clamped) / 100;
    const rawEta = remainingPct / this.emaPctPerSec;
    return {
      elapsedMs,
      etaSeconds: Math.max(1, Math.min(3600, Math.ceil(rawEta))),
    };
  }
}

/**
 * Maps a sub-stage ratio [0..1] onto a bounded slice [minPct..maxPct]
 * so multi-phase pipelines advance continuously 1%, 2%, 3%... without stalling.
 */
export function mapStageProgress(
  done: number,
  total: number,
  minPct: number,
  maxPct: number
): number {
  if (!Number.isFinite(total) || total <= 0) return minPct;
  const ratio = Math.max(0, Math.min(1, done / total));
  return Math.round((minPct + ratio * (maxPct - minPct)) * 100) / 100;
}

export function formatDurationClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
