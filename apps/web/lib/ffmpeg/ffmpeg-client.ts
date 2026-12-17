/**
 * MUXARO FFmpeg Worker Client
 * High-level typed client communicating with the shared Web Worker.
 * Automatically manages worker pooling, fallback to in-thread FFmpegEngine if workers are disabled,
 * cancellation with AbortSignal, and typed promise resolution.
 */

import type {
  ConvertTaskOptions,
  ExtractAudioTaskOptions,
  MergeTaskOptions,
  CustomExecTaskOptions,
  FFmpegTaskConfig,
  FFmpegTaskResult,
  FFmpegProgress,
  WorkerRequestMessage,
  WorkerResponseMessage,
} from './types.ts';
import { FFmpegEngine } from './ffmpeg-engine.ts';
import { recordMediaProcessingMetric, type MediaProcessingOperation } from '../media/processing-telemetry.ts';

export class FFmpegWorkerClient {
  private static instance: FFmpegWorkerClient | null = null;
  private worker: Worker | null = null;
  private fallbackEngine: FFmpegEngine | null = null;
  private isInitializing = false;
  private isReady = false;
  private initPromise: Promise<void> | null = null;
  private taskMutex: Promise<void> = Promise.resolve();
  private callbacks: Map<
    string,
    {
      resolve: (res: FFmpegTaskResult) => void;
      reject: (err: Error) => void;
      onProgress?: (progress: FFmpegProgress) => void;
      onLog?: (log: string) => void;
    }
  > = new Map();

  private acquireMutex(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Operation aborted.', 'AbortError'));
    }
    let release!: () => void;
    const prev = this.taskMutex;
    const gate = new Promise<void>((res) => {
      release = res;
    });
    this.taskMutex = prev.then(
      () => gate,
      () => gate
    );
    return prev.then(
      () => {
        if (signal?.aborted) {
          release();
          throw new DOMException('Operation aborted.', 'AbortError');
        }
        return release;
      },
      () => {
        if (signal?.aborted) {
          release();
          throw new DOMException('Operation aborted.', 'AbortError');
        }
        return release;
      }
    );
  }

  private async withTelemetry(
    operation: MediaProcessingOperation,
    inputBytes: number,
    task: () => Promise<FFmpegTaskResult>,
    signal?: AbortSignal
  ): Promise<FFmpegTaskResult> {
    const release = await this.acquireMutex(signal);
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const result = await task();
      const engine = result.engine || (this.worker ? 'wasm-worker' : 'wasm-fallback');
      const enriched = { ...result, engine } as FFmpegTaskResult;
      recordMediaProcessingMetric({
        operation,
        engine,
        inputBytes: Math.max(0, inputBytes),
        outputBytes: Math.max(0, result.sizeBytes || result.blob.size),
        elapsedMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)),
        success: true,
        recordedAt: Date.now(),
      });
      return enriched;
    } catch (error) {
      recordMediaProcessingMetric({
        operation,
        engine: this.worker ? 'wasm-worker' : 'wasm-fallback',
        inputBytes: Math.max(0, inputBytes),
        outputBytes: 0,
        elapsedMs: Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)),
        success: false,
        recordedAt: Date.now(),
      });
      throw error;
    } finally {
      release();
    }
  }

  /**
   * Singleton accessor for shared worker instance.
   */
  public static getInstance(): FFmpegWorkerClient {
    if (!FFmpegWorkerClient.instance) {
      FFmpegWorkerClient.instance = new FFmpegWorkerClient();
    }
    return FFmpegWorkerClient.instance;
  }

  /**
   * Initializes the shared background Web Worker first, falling back to in-thread FFmpegEngine
   * only when Web Workers are unavailable or fail to initialize.
   */
  public async init(config?: { coreURL?: string; wasmURL?: string }): Promise<void> {
    if (this.isReady && (this.worker || this.fallbackEngine)) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      this.isInitializing = true;
      try {
        if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
          try {
            const worker = new Worker('/workers/ffmpeg-worker.js');
            this.worker = worker;
            this.setupWorkerListeners();

            await new Promise<void>((resolve, reject) => {
              const id = `init_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const timer = setTimeout(() => {
                this.callbacks.delete(id);
                reject(new Error('FFmpeg worker init timeout (60s).'));
              }, 60000);

              this.callbacks.set(id, {
                resolve: () => {
                  clearTimeout(timer);
                  resolve();
                },
                reject: (err) => {
                  clearTimeout(timer);
                  reject(err);
                },
              });

              const msg: WorkerRequestMessage = {
                id,
                type: 'init',
                config,
              };
              worker.postMessage(msg);
            });

            this.isReady = true;
            return;
          } catch (workerErr) {
            console.warn(
              '[FFmpegWorkerClient] Failed to initialize dedicated Web Worker, falling back to in-thread FFmpegEngine.',
              workerErr
            );
            if (this.worker) {
              try {
                this.worker.terminate();
              } catch {}
              this.worker = null;
            }
          }
        }

        if (!this.fallbackEngine) {
          this.fallbackEngine = new FFmpegEngine();
        }
        await this.fallbackEngine.load(config);
        this.isReady = true;
      } catch (err) {
        console.error('[FFmpegWorkerClient] Failed to initialize in-browser FFmpegEngine:', err);
        this.isReady = false;
        this.initPromise = null;
        throw err;
      } finally {
        this.isInitializing = false;
      }
    })();

    return this.initPromise;
  }

  private setupWorkerListeners(): void {
    if (!this.worker) return;

    this.worker.onmessage = (e: MessageEvent<WorkerResponseMessage>) => {
      const msg = e.data;
      if (!msg || !msg.id) return;

      const handler = this.callbacks.get(msg.id);
      if (!handler) return;

      if (msg.type === 'init-ok') {
        handler.resolve({} as FFmpegTaskResult);
        this.callbacks.delete(msg.id);
        return;
      }

      if (msg.type === 'progress') {
        handler.onProgress?.(msg.progress);
        return;
      }

      if (msg.type === 'log') {
        handler.onLog?.(msg.message);
        return;
      }

      if (msg.type === 'success') {
        const { buffer, fileName, mimeType, sizeBytes, elapsedMs, isStreamCopy } = msg.result;
        const blob = new Blob([buffer], { type: mimeType });
        const url = URL.createObjectURL(blob);
        handler.resolve({
          blob,
          url,
          fileName,
          mimeType,
          sizeBytes,
          elapsedMs,
          isStreamCopy,
        });
        this.callbacks.delete(msg.id);
        return;
      }

      if (msg.type === 'error') {
        handler.reject(new Error(msg.error));
        this.callbacks.delete(msg.id);
        return;
      }
    };

    this.worker.onerror = (errEvent) => {
      console.error('[FFmpegWorkerClient] Worker error event:', errEvent);
      this.callbacks.forEach((cb, id) => {
        cb.reject(new Error(`Worker execution failed: ${errEvent.message || 'unknown error'}`));
        this.callbacks.delete(id);
      });
      if (this.worker) {
        try {
          this.worker.terminate();
        } catch {}
        this.worker = null;
      }
      this.isReady = false;
      this.isInitializing = false;
      this.initPromise = null;
    };
  }

  private dispatchWorkerTask(
    id: string,
    msg: WorkerRequestMessage,
    options: {
      signal?: AbortSignal;
      onProgress?: (progress: FFmpegProgress) => void;
      onLog?: (message: string) => void;
      timeoutMs?: number;
    },
    transfer?: Transferable[]
  ): Promise<FFmpegTaskResult> {
    if (options.signal?.aborted) {
      return Promise.reject(new DOMException('Operation aborted.', 'AbortError'));
    }

    const idleLimitMs = options.timeoutMs ?? 120_000;

    return new Promise((resolve, reject) => {
      let settled = false;
      let idleTimer: ReturnType<typeof setTimeout> | null = null;
      let abortListener: (() => void) | null = null;

      const cleanup = () => {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
        if (options.signal && abortListener) {
          options.signal.removeEventListener('abort', abortListener);
        }
      };

      const armWatchdog = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          this.callbacks.delete(id);
          // Kill stalled synchronous WASM worker so the next run gets a clean thread
          this.terminate();
          reject(new Error('Local FFmpeg processing timed out cleanly. Try shorter clip or cloud processing.'));
        }, idleLimitMs);
      };

      this.callbacks.set(id, {
        resolve: (res) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(res);
        },
        reject: (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        },
        onProgress: (p) => {
          armWatchdog();
          options.onProgress?.(p);
        },
        onLog: (log) => {
          armWatchdog();
          options.onLog?.(log);
        },
      });

      if (options.signal) {
        abortListener = () => {
          if (settled) return;
          settled = true;
          cleanup();
          this.callbacks.delete(id);
          // Synchronous core.exec() blocks worker event loop; terminate immediately to stop CPU burn
          this.terminate();
          reject(new DOMException('Operation aborted.', 'AbortError'));
        };
        options.signal.addEventListener('abort', abortListener, { once: true });
      }

      armWatchdog();
      if (transfer && transfer.length > 0) {
        this.worker?.postMessage(msg, transfer);
      } else {
        this.worker?.postMessage(msg);
      }
    });
  }

  /**
   * Converts video container with default stream copy.
   */
  public async convert(options: ConvertTaskOptions): Promise<FFmpegTaskResult> {
    return this.withTelemetry('convert', options.file.size, async () => {
      await this.init();

      if (!this.worker && this.fallbackEngine) {
        return { ...(await this.fallbackEngine.convert(options)), engine: 'wasm-fallback' };
      }

    const id = `convert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const fileName = options.fileName || (options.file instanceof File ? options.file.name : 'video.mp4');

      return this.dispatchWorkerTask(
      id,
      {
        id,
        type: 'convert',
        payload: {
          file: options.file,
          fileName,
          targetContainer: options.targetContainer,
          streamCopy: options.streamCopy,
          videoCodec: options.videoCodec,
          audioCodec: options.audioCodec,
        },
      },
      options
      );
    }, options.signal);
  }

  /**
   * Extracts audio track with default stream copy.
   */
  public async extractAudio(options: ExtractAudioTaskOptions): Promise<FFmpegTaskResult> {
    return this.withTelemetry('extract-audio', options.file.size, async () => {
      await this.init();

      if (!this.worker && this.fallbackEngine) {
        return { ...(await this.fallbackEngine.extractAudio(options)), engine: 'wasm-fallback' };
      }

    const id = `extract_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const fileName = options.fileName || (options.file instanceof File ? options.file.name : 'video.mp4');

      return this.dispatchWorkerTask(
      id,
      {
        id,
        type: 'extract-audio',
        payload: {
          file: options.file,
          fileName,
          targetFormat: options.targetFormat || 'copy',
          streamCopy: options.streamCopy,
          bitrateKbps: options.bitrateKbps,
        },
      },
      options
      );
    }, options.signal);
  }

  /**
   * Merges separate video and audio files into a unified container.
   */
  public async merge(options: MergeTaskOptions): Promise<FFmpegTaskResult> {
    return this.withTelemetry('merge', options.videoFile.size + options.audioFile.size, async () => {
      await this.init();

      if (!this.worker && this.fallbackEngine) {
        return { ...(await this.fallbackEngine.merge(options)), engine: 'wasm-fallback' };
      }

    const id = `merge_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const videoFileName =
      options.videoFileName ||
      (options.videoFile instanceof File ? options.videoFile.name : 'video.mp4');
    const audioFileName =
      options.audioFileName ||
      (options.audioFile instanceof File ? options.audioFile.name : 'audio.m4a');

      return this.dispatchWorkerTask(
      id,
      {
        id,
        type: 'merge',
        payload: {
          videoFile: options.videoFile,
          videoFileName,
          audioFile: options.audioFile,
          audioFileName,
          targetContainer: options.targetContainer || 'mp4',
          streamCopy: options.streamCopy,
          audioDelayMs: options.audioDelayMs,
        },
      },
      options
      );
    }, options.signal);
  }

  /**
   * Executes a custom task configuration.
   */
  public async runTask(config: FFmpegTaskConfig): Promise<FFmpegTaskResult> {
    if (config.action === 'convert') {
      return this.convert(config);
    }
    if (config.action === 'extract-audio') {
      return this.extractAudio(config);
    }
    if (config.action === 'merge') {
      return this.merge(config);
    }
    if (config.action === 'exec') {
      const totalInputBytes = config.inputFiles.reduce((acc, input) => {
        if ('size' in input.data && typeof input.data.size === 'number') return acc + input.data.size;
        return acc + (input.data as ArrayBuffer | Uint8Array).byteLength;
      }, 0);
      return this.withTelemetry('exec', totalInputBytes, async () => {
        await this.init();
        if (!this.worker && this.fallbackEngine) {
          return { ...(await this.fallbackEngine.exec(config)), engine: 'wasm-fallback' };
        }
        const inputFiles: Array<{ name: string; data?: Blob; buffer?: ArrayBuffer }> = [];
        const transferables: Transferable[] = [];
        for (const input of config.inputFiles) {
          if (typeof Blob !== 'undefined' && input.data instanceof Blob) {
            // Pass File/Blob zero-copy so the worker can mount it via WORKERFS without cloning into RAM
            inputFiles.push({ name: input.name, data: input.data });
          } else if (input.data instanceof ArrayBuffer) {
            inputFiles.push({ name: input.name, buffer: input.data });
            transferables.push(input.data);
          } else {
            const view = input.data as Uint8Array;
            const sliced = view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer;
            inputFiles.push({ name: input.name, buffer: sliced });
            transferables.push(sliced);
          }
        }

        const id = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        return this.dispatchWorkerTask(
          id,
          {
            id,
            type: 'exec',
            payload: {
              args: config.args,
              inputFiles,
              outputFileName: config.outputFileName,
              outputMimeType: config.outputMimeType,
              durationSec: config.durationSec,
            },
          },
          config,
          transferables
        );
      }, config.signal);
    }
    throw new Error(`Unsupported task action: ${(config as { action: string }).action}`);
  }

  /**
   * Terminates active worker or fallback engine.
   */
  public terminate(): void {
    const pendingCallbacks = Array.from(this.callbacks.values());
    this.callbacks.clear();
    for (const cb of pendingCallbacks) {
      try {
        cb.reject(new Error('FFmpeg worker terminated.'));
      } catch {}
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.fallbackEngine) {
      this.fallbackEngine.terminate();
      this.fallbackEngine = null;
    }
    this.isReady = false;
    this.isInitializing = false;
    this.initPromise = null;
  }
}
