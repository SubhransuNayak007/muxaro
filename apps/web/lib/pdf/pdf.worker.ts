/* eslint-disable no-restricted-globals */
/**
 * MUXARO Dedicated PDF Processing Web Worker
 * Runs pdf-lib parsing, merging, splitting, compression, rotation, flattening,
 * and deep sanitization off the main UI thread with Transferable ArrayBuffers.
 */

import { PDFDocument } from 'pdf-lib';
import { createWorkerProgressWriter } from '../processing/progress-channel.ts';
import {
  compressPdfStructOp,
  deletePagesBufferOp,
  extractPagesBufferOp,
  flattenStructuralPdfOp,
  mergePdfBuffersOp,
  reorderPagesBufferOp,
  rotatePdfBufferOp,
  sanitizePdfStructOp,
  splitPdfBufferOp,
} from './pdf-worker-ops.ts';

interface PdfWorkerMsg {
  id: string;
  action: string;
  payload?: any;
  progressBuffer?: SharedArrayBuffer;
  baseEpochMs?: number;
}

self.onmessage = async (ev: MessageEvent<PdfWorkerMsg>) => {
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

  const onProgress = (pct: number, status?: string) => {
    writer.update({
      stage: pct >= 100 ? 'done' : 'process',
      percent: pct,
      message: status,
    });
  };

  try {
    if (action === 'merge') {
      const res = await mergePdfBuffersOp(payload.items, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'split') {
      const res = await splitPdfBufferOp(payload.bytes, payload.fileName, payload.options, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'compressStruct') {
      const res = await compressPdfStructOp(payload.bytes, payload.fileName, payload.options, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.savedBytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'countPages') {
      const doc = await PDFDocument.load(payload.bytes, { ignoreEncryption: true });
      self.postMessage({ id, type: 'result', result: { pageCount: doc.getPageCount() } });
      return;
    }

    if (action === 'flattenStructural') {
      const res = await flattenStructuralPdfOp(payload.bytes, payload.fileName, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'rotate') {
      const res = await rotatePdfBufferOp(
        payload.bytes,
        payload.fileName,
        payload.rotationsByPage,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'sanitizeStruct') {
      const res = await sanitizePdfStructOp(payload.bytes, payload.fileName, payload.options, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.savedBytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'extractPages') {
      const res = await extractPagesBufferOp(
        payload.bytes,
        payload.fileName,
        payload.selectedPages,
        payload.separateFiles,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'deletePages') {
      const res = await deletePagesBufferOp(payload.bytes, payload.fileName, payload.pagesToDelete, onProgress);
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    if (action === 'reorderPages') {
      const res = await reorderPagesBufferOp(
        payload.bytes,
        payload.fileName,
        payload.newOrderOneBased,
        payload.rotationsByIndex,
        onProgress
      );
      self.postMessage({ id, type: 'result', result: res }, [res.bytes] as unknown as Transferable[]);
      return;
    }

    throw new Error(`Unknown PDF worker action: ${action}`);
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
