'use client';

import JSZip from 'jszip';
import {
  compressOrConvertImage,
  convertImagesToSinglePdf,
  resizeAndCropImage,
  stripImageExifClean,
} from '@/lib/image/image-engine';
import {
  compressPdfSmart,
  flattenPdf,
  sanitizePdfDeep,
} from '@/lib/pdf/pdf-document';
import {
  buildXlsxFromTables,
  convertPdfToPdfA,
  pdfToMarkdownStructured,
} from '@/lib/pdf/advanced-pdf';
import { extractTablesFromPdf } from '@/lib/ai/table-extractor';
import {
  decodeAudioFile,
  encodeAudioBufferToWavBlob,
  exportAudioBuffer,
  processAudioBufferOffline,
} from '@/lib/audio/audio-engine';
import { runLocalStudioJobFallback } from '@/lib/tier1-local';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import type { BatchPresetSpec } from './job-orchestrator';

export const UNIVERSAL_BATCH_PRESETS: BatchPresetSpec[] = [
  {
    id: 'img_webp_clean',
    label: 'Compress to WebP + Strip EXIF',
    domain: 'image',
    acceptExts: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp'],
    description: 'Re-encodes cleanly via Canvas (stripping EXIF/GPS) to lightweight WebP.',
    run: async (file, onProgress, signal) => {
      const res = await stripImageExifClean(file, 'webp', (p) => onProgress(p), signal);
      return new File([res.blob], res.fileName, { type: res.mimeType });
    },
  },
  {
    id: 'img_resize_1600_jpg',
    label: 'Resize Max 1600px JPEG',
    domain: 'image',
    acceptExts: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp'],
    description: 'Scales wide images down to 1600px width while preserving aspect ratio.',
    run: async (file, onProgress, signal) => {
      const res = await resizeAndCropImage(
        file,
        {
          targetWidth: 1600,
          format: 'jpeg',
          quality: 0.86,
        },
        (p) => onProgress(p),
        signal
      );
      return new File([res.blob], res.fileName, { type: res.mimeType });
    },
  },
  {
    id: 'pdf_compress_balanced',
    label: 'Compress PDF (Balanced)',
    domain: 'pdf',
    acceptExts: ['.pdf'],
    description: 'Runs QPDF lossless optimization + balanced re-encode to shrink PDFs.',
    run: async (file, onProgress, signal) => {
      const res = await compressPdfSmart(
        file,
        { mode: 'balanced', quality: 0.72, targetDpi: 144 },
        onProgress,
        signal
      );
      return new File([res.blob], res.fileName, { type: res.mimeType });
    },
  },
  {
    id: 'pdf_sanitize_flatten',
    label: 'Flatten + Deep Sanitize PDF',
    domain: 'pdf',
    acceptExts: ['.pdf'],
    description: 'Strips scripts, embedded files, metadata, comments, and flattens forms.',
    run: async (file, onProgress, signal) => {
      const flat = await flattenPdf(file, 'structural', (p) => onProgress(p * 0.5), signal);
      const flatFile = new File([flat.blob], flat.fileName, { type: flat.mimeType });
      const clean = await sanitizePdfDeep(
        flatFile,
        {
          stripJavaScript: true,
          stripEmbeddedFiles: true,
          stripMetadata: true,
          stripAnnotations: true,
        },
        (p) => onProgress(50 + p * 0.5),
        signal
      );
      return new File([clean.blob], clean.fileName, { type: clean.mimeType });
    },
  },
  {
    id: 'pdf_pdfa_2b',
    label: 'Convert PDF to PDF/A-2b Archive',
    domain: 'pdf',
    acceptExts: ['.pdf'],
    description: 'Injects ISO PDF/A-2b XMP conformance metadata cleanly.',
    run: async (file, onProgress, signal) => {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const res = await convertPdfToPdfA(file, '2b', onProgress);
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return new File([res.blob], res.fileName, { type: res.mimeType });
    },
  },
  {
    id: 'aud_voice_mp3',
    label: 'Voice Clean + Normalize (-1 dB) -> MP3',
    domain: 'audio',
    acceptExts: ['.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg'],
    description: 'Applies 85 Hz rumble filter, 60 Hz notch, compressor, -1 dB normalize -> MP3.',
    run: async (file, onProgress, signal) => {
      const buf = await decodeAudioFile(file, (p) => onProgress(p * 0.35), signal);
      const clean = await processAudioBufferOffline(buf, {
        denoiseVoice: true,
        compressorEnabled: true,
        normalizeTargetDb: -1,
      });
      onProgress(65);
      const res = await exportAudioBuffer(clean, file.name, 'mp3', {
        bitrateKbps: 192,
        suffix: 'cleaned',
        onProgress: (p) => onProgress(65 + p * 0.35),
        signal,
      });
      return new File([res.blob], res.fileName, { type: res.mimeType });
    },
  },
  {
    id: 'vid_compact_mp4',
    label: 'Compress Video -> Compact MP4',
    domain: 'video',
    acceptExts: ['.mp4', '.mov', '.webm', '.mkv'],
    description: 'Re-encodes via FFmpeg WASM ultrafast H.264 preset.',
    run: async (file, onProgress, signal) => {
      const res = await runLocalStudioJobFallback(
        file,
        { tool: 'compress_target', targetSizeMb: 12 },
        onProgress,
        signal
      );
      return new File([res.blob], res.filename, { type: res.mimeType });
    },
  },
  {
    id: 'vid_extract_mp3',
    label: 'Extract Video Audio -> MP3',
    domain: 'video',
    acceptExts: ['.mp4', '.mov', '.webm', '.mkv'],
    description: 'Strips audio stream and exports clean 192 kbps MP3.',
    run: async (file, onProgress, signal) => {
      const res = await runLocalStudioJobFallback(
        file,
        { tool: 'extract_audio', targetFormat: 'mp3', bitrateKbps: 192 },
        onProgress,
        signal
      );
      return new File([res.blob], res.filename, { type: res.mimeType });
    },
  },
];

export interface WorkflowExecutionLog {
  nodeId: string;
  stepNumber: number;
  outputFileName: string;
  sizeBytes: number;
  elapsedMs: number;
}

export async function executeWorkflowPipeline(
  inputFiles: File[],
  stepNodeIds: string[],
  onStepProgress?: (stepIndex: number, message: string) => void
): Promise<{ outputFiles: File[]; logs: WorkflowExecutionLog[] }> {
  let workingFiles = [...inputFiles];
  const logs: WorkflowExecutionLog[] = [];

  for (let sIdx = 0; sIdx < stepNodeIds.length; sIdx += 1) {
    const nodeId = stepNodeIds[sIdx];
    const t0 = performance.now();
    onStepProgress?.(sIdx, `Running step ${sIdx + 1} (${nodeId}) on ${workingFiles.length} file(s)…`);

    const nextFiles: File[] = [];
    if (nodeId === 'img_to_pdf') {
      const pdfBlob = await convertImagesToSinglePdf(workingFiles);
      const out = new File([pdfBlob], `${sanitizeFilenameStem(workingFiles[0].name)}-bundle.pdf`, {
        type: 'application/pdf',
      });
      nextFiles.push(out);
    } else if (nodeId === 'bundle_zip') {
      const zip = new JSZip();
      for (const wf of workingFiles) {
        zip.file(wf.name, await wf.arrayBuffer());
      }
      const zBlob = await zip.generateAsync({ type: 'blob' });
      nextFiles.push(
        new File([zBlob], `${sanitizeFilenameStem(workingFiles[0].name)}-workflow.zip`, {
          type: 'application/zip',
        })
      );
    } else {
      for (const wf of workingFiles) {
        if (nodeId === 'img_resize_1600') {
          const r = await resizeAndCropImage(wf, { targetWidth: 1600, format: 'png' });
          nextFiles.push(new File([r.blob], r.fileName, { type: r.mimeType }));
        } else if (nodeId === 'img_strip_exif_webp') {
          const r = await stripImageExifClean(wf, 'webp');
          nextFiles.push(new File([r.blob], r.fileName, { type: r.mimeType }));
        } else if (nodeId === 'pdf_compress_qpdf') {
          const r = await compressPdfSmart(wf, { mode: 'balanced', quality: 0.72, targetDpi: 144 });
          nextFiles.push(new File([r.blob], r.fileName, { type: r.mimeType }));
        } else if (nodeId === 'pdf_to_pdfa') {
          const r = await convertPdfToPdfA(wf, '2b');
          nextFiles.push(new File([r.blob], r.fileName, { type: r.mimeType }));
        } else if (nodeId === 'pdf_to_markdown') {
          const r = await pdfToMarkdownStructured(wf);
          nextFiles.push(
            new File([r.result.blob], r.result.fileName, { type: r.result.mimeType })
          );
        } else if (nodeId === 'pdf_extract_excel') {
          const tables = await extractTablesFromPdf(wf);
          const r = await buildXlsxFromTables(tables, wf.name);
          nextFiles.push(new File([r.blob], r.fileName, { type: r.mimeType }));
        } else if (nodeId === 'vid_extract_audio') {
          const r = await runLocalStudioJobFallback(wf, {
            tool: 'extract_audio',
            targetFormat: 'wav',
          });
          nextFiles.push(new File([r.blob], r.filename, { type: r.mimeType }));
        } else if (nodeId === 'vid_compress_mp4') {
          const r = await runLocalStudioJobFallback(wf, {
            tool: 'compress_target',
            targetSizeMb: 12,
          });
          nextFiles.push(new File([r.blob], r.filename, { type: r.mimeType }));
        } else if (nodeId === 'aud_denoise_normalize') {
          const buf = await decodeAudioFile(wf);
          const clean = await processAudioBufferOffline(buf, {
            denoiseVoice: true,
            compressorEnabled: true,
            normalizeTargetDb: -1,
          });
          const wav = encodeAudioBufferToWavBlob(clean);
          nextFiles.push(
            new File([wav], `${sanitizeFilenameStem(wf.name)}-cleaned.wav`, { type: 'audio/wav' })
          );
        } else if (nodeId === 'aud_export_mp3') {
          const buf = await decodeAudioFile(wf);
          const r = await exportAudioBuffer(buf, wf.name, 'mp3', {
            bitrateKbps: 192,
            suffix: 'master',
          });
          nextFiles.push(new File([r.blob], r.fileName, { type: r.mimeType }));
        } else {
          // Fallback: keep untouched if unknown
          nextFiles.push(wf);
        }
      }
    }

    workingFiles = nextFiles;
    logs.push({
      nodeId,
      stepNumber: sIdx + 1,
      outputFileName: workingFiles[0]?.name || 'output',
      sizeBytes: workingFiles.reduce((s, f) => s + f.size, 0),
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    });
  }

  return { outputFiles: workingFiles, logs };
}
