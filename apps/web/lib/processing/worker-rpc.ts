/**
 * Shared Worker RPC Client & Bounded Pool
 * Handles request correlation, Transferable buffers, AbortSignal worker
 * termination + respawn, and SharedArrayBuffer / throttled postMessage progress.
 */

import {
  createHostProgressChannel,
  type ProgressSnapshot,
} from './progress-channel.ts';

export interface WorkerRpcProgressEvent {
  id: string;
  type: 'progress';
  percent: number;
  stage?: string;
  snapshot?: ProgressSnapshot;
}

export interface WorkerRpcSuccessEvent<T = unknown> {
  id: string;
  type: 'result';
  result: T;
}

export interface WorkerRpcErrorEvent {
  id: string;
  type: 'error';
  error: string;
  code?: string;
}

export type WorkerRpcResponse<T = unknown> =
  | WorkerRpcProgressEvent
  | WorkerRpcSuccessEvent<T>
  | WorkerRpcErrorEvent
  | { id: string; type: 'pong' };

export interface WorkerRpcCallOptions {
  transfer?: Transferable[];
  signal?: AbortSignal;
  onProgress?: (pct: number, stage?: string, snapshot?: ProgressSnapshot) => void;
  timeoutMs?: number;
}

export interface WorkerRpcClient {
  prewarm(): void;
  activeCount(): number;
  call<TPayload extends Record<string, unknown>, TResult>(
    action: string,
    payload: TPayload,
    options?: WorkerRpcCallOptions
  ): Promise<TResult>;
  terminate(): void;
}

export function createWorkerRpcClient(
  createWorkerFn: () => Worker,
  label = 'WorkerRpc'
): WorkerRpcClient {
  let worker: Worker | null = null;
  let seq = 0;

  const pending = new Map<
    string,
    {
      resolve: (val: any) => void;
      reject: (err: Error) => void;
      onProgress?: (pct: number, stage?: string, snapshot?: ProgressSnapshot) => void;
      readShared?: (() => ProgressSnapshot | null) | null;
      rafId?: number;
      timerId?: ReturnType<typeof setTimeout>;
      cleanupAbort?: () => void;
    }
  >();

  const clearPendingEntry = (id: string) => {
    const entry = pending.get(id);
    if (!entry) return undefined;
    pending.delete(id);
    if (entry.rafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(entry.rafId);
    }
    if (entry.timerId !== undefined) clearTimeout(entry.timerId);
    entry.cleanupAbort?.();
    return entry;
  };

  const rejectAllPending = (reason: string) => {
    for (const id of Array.from(pending.keys())) {
      const entry = clearPendingEntry(id);
      entry?.reject(new Error(reason));
    }
  };

  const terminateWorkerInstance = (target: Worker, flushReason: string) => {
    try {
      target.terminate();
    } catch {}
    if (worker === target) worker = null;
    if (pending.size > 0) {
      rejectAllPending(flushReason);
    }
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    const w = createWorkerFn();
    w.onmessage = (ev: MessageEvent<WorkerRpcResponse>) => {
      const msg = ev.data;
      if (!msg || !msg.id) return;
      const entry = pending.get(msg.id);
      if (!entry) return;

      if (msg.type === 'progress') {
        entry.onProgress?.(msg.percent, msg.stage, msg.snapshot);
        return;
      }

      if (msg.type === 'result') {
        pending.delete(msg.id);
        if (entry.rafId !== undefined && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(entry.rafId);
        }
        if (entry.timerId !== undefined) clearTimeout(entry.timerId);
        entry.cleanupAbort?.();
        entry.resolve(msg.result);
        return;
      }

      if (msg.type === 'error') {
        pending.delete(msg.id);
        if (entry.rafId !== undefined && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(entry.rafId);
        }
        if (entry.timerId !== undefined) clearTimeout(entry.timerId);
        entry.cleanupAbort?.();
        const err = new Error(msg.error || `${label} task failed`);
        if (msg.code) (err as Error & { code?: string }).code = msg.code;
        entry.reject(err);
      }
    };

    w.onerror = (ev) => {
      const msg = ev?.message || `${label} crashed`;
      try {
        w.terminate();
      } catch {}
      worker = null;
      rejectAllPending(msg);
    };

    worker = w;
    return w;
  };

  const terminate = () => {
    if (worker) {
      try {
        worker.terminate();
      } catch {}
      worker = null;
    }
    rejectAllPending(`${label} terminated`);
  };

  const prewarm = () => {
    if (typeof Worker === 'undefined') return;
    try {
      const w = ensureWorker();
      w.postMessage({ id: `ping_${++seq}`, action: 'ping' });
    } catch {
      // Ignore prewarm failures; caller handles execution errors cleanly
    }
  };

  const call = <TPayload extends Record<string, unknown>, TResult>(
    action: string,
    payload: TPayload,
    options?: WorkerRpcCallOptions
  ): Promise<TResult> => {
    if (options?.signal?.aborted) {
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    }

    const w = ensureWorker();
    const id = `${label}_${++seq}_${Date.now().toString(36)}`;
    const channel = options?.onProgress ? createHostProgressChannel() : null;

    return new Promise<TResult>((resolve, reject) => {
      let rafId: number | undefined;
      if (channel?.buffer && options?.onProgress && typeof requestAnimationFrame === 'function') {
        let lastSeq = -1;
        const poll = () => {
          const entry = pending.get(id);
          if (!entry) return;
          const snap = channel.read();
          if (snap && snap.sequence !== lastSeq) {
            lastSeq = snap.sequence;
            options.onProgress?.(snap.percent, snap.message, snap);
          }
          rafId = requestAnimationFrame(poll);
          entry.rafId = rafId;
        };
        rafId = requestAnimationFrame(poll);
      }

      const cleanupAbort = () => {
        if (options?.signal) {
          options.signal.removeEventListener('abort', onAbort);
        }
      };

      const onAbort = () => {
        const entry = clearPendingEntry(id);
        if (!entry) return;
        // Terminate and drop worker immediately so stalled WASM/pixel work stops burning CPU,
        // and fail any sibling in-flight calls on that same terminated worker cleanly.
        terminateWorkerInstance(w, `${label} aborted`);
        reject(new DOMException('Aborted', 'AbortError'));
      };

      if (options?.signal) {
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      const timerId =
        options?.timeoutMs && options.timeoutMs > 0
          ? setTimeout(() => {
              const entry = clearPendingEntry(id);
              if (!entry) return;
              terminateWorkerInstance(w, `${label} restarted after timeout`);
              reject(new Error(`${label} timed out after ${Math.round(options.timeoutMs! / 1000)}s`));
            }, options.timeoutMs)
          : undefined;

      pending.set(id, {
        resolve,
        reject,
        onProgress: options?.onProgress,
        readShared: channel?.read,
        rafId,
        timerId,
        cleanupAbort,
      });

      w.postMessage(
        {
          id,
          action,
          payload,
          progressBuffer: channel?.buffer ?? undefined,
          baseEpochMs: channel?.baseEpochMs,
        },
        options?.transfer ?? []
      );
    });
  };

  return {
    prewarm,
    activeCount: () => pending.size,
    call,
    terminate,
  };
}

export function createWorkerPool(
  createWorkerFn: () => Worker,
  size?: number,
  label = 'WorkerPool'
): {
  size: number;
  prewarmAll(): void;
  nextClient(): WorkerRpcClient;
  getClients(): readonly WorkerRpcClient[];
  terminateAll(): void;
} {
  const hw =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  const poolSize = Math.max(1, Math.min(6, size ?? Math.min(6, Math.max(2, hw - 1))));
  const clients = Array.from({ length: poolSize }, (_, idx) =>
    createWorkerRpcClient(createWorkerFn, `${label}#${idx + 1}`)
  );
  let rr = 0;

  return {
    size: poolSize,
    prewarmAll() {
      clients.forEach((c) => c.prewarm());
    },
    nextClient() {
      let bestIdx = rr % clients.length;
      let bestLoad = clients[bestIdx].activeCount();
      for (let offset = 1; offset < clients.length; offset++) {
        const idx = (rr + offset) % clients.length;
        const load = clients[idx].activeCount();
        if (load < bestLoad) {
          bestLoad = load;
          bestIdx = idx;
        }
      }
      rr = (bestIdx + 1) % clients.length;
      return clients[bestIdx];
    },
    getClients() {
      return clients;
    },
    terminateAll() {
      clients.forEach((c) => c.terminate());
    },
  };
}
