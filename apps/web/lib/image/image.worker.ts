/* eslint-disable no-restricted-globals */
/**
 * MUXARO Dedicated Image Processing Web Worker
 * Executes OffscreenCanvas compression, cropping, filters, neural/smart cutouts,
 * and batch ZIP packaging completely off the main UI thread.
 */

import { createWorkerProgressWriter } from '../processing/progress-channel.ts';
import {
  batchProcessImagesOp,
  compareImagesDiffOp,
  compressOrConvertOp,
  compressToTargetKbOp,
  extractImagePaletteOp,
  filtersAndWatermarkOp,
  removeBackgroundOp,
  resizeAndCropOp,
  traceImageToSvgOp,
} from './image-worker-ops.ts';

interface WorkerMsg {
  id: string;
  action: string;
  payload?: any;
  progressBuffer?: SharedArrayBuffer;
  baseEpochMs?: number;
}

self.onmessage = async (ev: MessageEvent<WorkerMsg>) => {
  const { id, action, payload, progressBuffer, baseEpochMs } = ev.data || {};
  if (!id) return;

  if (action === 'ping') {
    self.postMessage({ id, type: 'pong' });
    return;
  }

  const writer = createWorkerProgressWriter({
    buffer: progressBuffer ?? null,
    baseEpochMs,
    onEmit: (snapshot) => {
      self.postMessage({
        id,
        type: 'progress',
        percent: snapshot.percent,
        stage: snapshot.message,
        snapshot,
      });
    },
  });

  const onProgress = (pct: number, stage?: string) => {
    writer.update({
      stage: pct >= 100 ? 'done' : 'process',
      percent: pct,
      message: stage,
    });
  };

  try {
    if (action === 'compressOrConvert') {
      const res = await compressOrConvertOp(
        payload.blob,
        payload.fileName,
        payload.originalSizeBytes,
        payload.opts,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'resizeAndCrop') {
      const res = await resizeAndCropOp(
        payload.blob,
        payload.fileName,
        payload.originalSizeBytes,
        payload.opts,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'filtersAndWatermark') {
      const res = await filtersAndWatermarkOp(
        payload.blob,
        payload.fileName,
        payload.originalSizeBytes,
        payload.opts,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'removeBackground') {
      const res = await removeBackgroundOp(
        payload.blob,
        payload.fileName,
        payload.originalSizeBytes,
        payload.opts,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'compressToTargetKb') {
      const res = await compressToTargetKbOp(
        payload.blob,
        payload.fileName,
        payload.originalSizeBytes,
        payload.opts,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'extractPalette') {
      const res = await extractImagePaletteOp(payload.blob, payload.maxColors);
      self.postMessage({ id, type: 'result', result: res });
      return;
    }

    if (action === 'compareDiff') {
      const res = await compareImagesDiffOp(payload.blobA, payload.blobB);
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'traceSvg') {
      const res = await traceImageToSvgOp(
        payload.blob,
        payload.fileName,
        payload.originalSizeBytes,
        payload.opts
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'batchZip') {
      const res = await batchProcessImagesOp(payload.items, payload.opts, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.zipBytes] as unknown as Transferable[]);
      return;
    }

    throw new Error(`Unknown image worker action: ${action}`);
  } catch (err) {
    writer.update({
      stage: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
    self.postMessage({
      id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
