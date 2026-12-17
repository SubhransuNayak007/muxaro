/**
 * MUXARO Tier-1 Instant In-Browser Local Engine
 * Zero credits · Zero CAPTCHA · Zero server upload
 * Gracefully falls back to Tier-2 Cloud FFmpeg 8 if file > 350 MB or browser WASM is unavailable.
 */

import JSZip from 'jszip';
import { FFmpegWorkerClient } from './ffmpeg/ffmpeg-client';
import { tryLoopbackNativeMedia } from './media/loopback-native';
import { scrubIsobmffMetadataFast } from './stream-engine/isom-scrub';
import type { ContainerFormat, AudioFormat } from './ffmpeg/types';

export const TIER1_MAX_BYTES = 350 * 1024 * 1024; // 350 MB browser RAM safety ceiling

export async function probeLocalMediaDurationSec(file: File): Promise<number | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
  const objUrl = URL.createObjectURL(file);
  try {
    const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|aac|opus|ogg)$/i.test(file.name);
    const el = document.createElement(isAudio ? 'audio' : 'video');
    el.preload = 'metadata';
    el.src = objUrl;
    const dur = await new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), 2000);
      el.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
      };
      el.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
    });
    return dur;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function inspectLocalMediaTags(file: File): Promise<{
  formatName: string;
  sizeBytes: number;
  durationSeconds: number;
  video?: { codec: string; width: number; height: number };
  audio?: { codec: string; channels: number };
  privacyFindings: Array<{ key: string; value: string; source: string }>;
}> {
  const durationSeconds = (await probeLocalMediaDurationSec(file)) || 0;
  let width = 0;
  let height = 0;
  if (!file.type.startsWith('audio/') && typeof document !== 'undefined') {
    const objUrl = URL.createObjectURL(file);
    try {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.src = objUrl;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1600);
        v.onloadedmetadata = () => {
          clearTimeout(timer);
          width = v.videoWidth || 0;
          height = v.videoHeight || 0;
          resolve();
        };
        v.onerror = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  // Lightweight ISO-BMFF container scan for embedded GPS / encoder / user-data atoms in first/last 512 KB
  const privacyFindings: Array<{ key: string; value: string; source: string }> = [];
  const headSlice = await file.slice(0, Math.min(file.size, 524_288)).arrayBuffer();
  const tailStart = Math.max(0, file.size - 524_288);
  const tailSlice = tailStart > 0 ? await file.slice(tailStart).arrayBuffer() : new ArrayBuffer(0);
  const decoder = new TextDecoder('latin1');
  const combined = decoder.decode(headSlice) + '\n' + decoder.decode(tailSlice);

  const markerRegexes: Array<[string, RegExp]> = [
    ['GPS / ISO-6709 Location Atom', /(?:©xyz|com\.apple\.quicktime\.location\.ISO6709|[+-]\d{2}\.\d+[+-]\d{3}\.\d+)/i],
    ['Camera / Device Model Atom', /(?:©mod|com\.apple\.quicktime\.model|com\.android\.manufacturer)/i],
    ['Creation Tool / Encoder Tag', /(?:©too|Lavf\d+\.\d+\.\d+|HandBrake|Android MediaCodec)/i],
    ['QuickTime User Data Atom (udta/meta)', /(?:udta|©nam|©ART|©day|©cmt)/],
  ];
  for (const [label, rx] of markerRegexes) {
    const m = combined.match(rx);
    if (m) {
      privacyFindings.push({
        key: label,
        value: m[0].replace(/[^\x20-\x7e]/g, '').slice(0, 64) || 'Present in container',
        source: 'Container Atom Scan',
      });
    }
  }

  const ext = (file.name.split('.').pop() || 'mp4').toUpperCase();
  return {
    formatName: ext,
    sizeBytes: file.size,
    durationSeconds,
    ...(width > 0 ? { video: { codec: ext === 'WEBM' ? 'vp8/vp9' : 'h264/hevc', width, height } } : {}),
    audio: { codec: ext === 'MP3' ? 'mp3' : 'aac/opus', channels: 2 },
    privacyFindings,
  };
}

export interface LocalProcessResult {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  command: string;
}

function parseFlexibleTimeToMs(str: string): number {
  const clean = String(str || '').trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 2) {
    return Math.round((Number(parts[0]) * 60 + Number(parts[1])) * 1000);
  }
  if (parts.length === 3) {
    return Math.round((Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2])) * 1000);
  }
  return Math.round((Number(clean) || 0) * 1000);
}

function formatMsSrt(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const h = String(Math.floor(total / 3600000)).padStart(2, '0');
  const m = String(Math.floor((total % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((total % 60000) / 1000)).padStart(2, '0');
  const r = String(total % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${r}`;
}

export interface SubtitleCueItem {
  startMs: number;
  endMs: number;
  body: string;
}

export function parseSubtitlesToCues(rawText: string, offsetMs = 0): SubtitleCueItem[] {
  const delta = Number(offsetMs) || 0;
  const blocks = String(rawText || '').replace(/\r\n/g, '\n').split(/\n\n+/);
  const cues: SubtitleCueItem[] = [];

  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trimEnd()).filter(Boolean);
    const tlIdx = lines.findIndex((l) => l.includes('-->'));
    if (tlIdx === -1) continue;
    const [sRaw, eRawPart] = lines[tlIdx].split('-->');
    const eRaw = (eRawPart || '').trim().split(/\s+/)[0];
    const startMs = Math.max(0, parseFlexibleTimeToMs(sRaw) + delta);
    const endMs = Math.max(startMs + 100, parseFlexibleTimeToMs(eRaw) + delta);
    const body = lines.slice(tlIdx + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    if (body) cues.push({ startMs, endMs, body });
  }
  return cues;
}

/**
 * Pure JS Instant Subtitle Timing Shifter (Tier-1: 0ms, zero upload).
 */
export function shiftSubtitlesLocal(
  rawText: string,
  offsetMs = 0,
  targetFmt: 'srt' | 'vtt' = 'srt'
): { count: number; content: string } {
  const cues = parseSubtitlesToCues(rawText, offsetMs);

  if (targetFmt === 'vtt') {
    const body = cues
      .map((c) => `${formatMsSrt(c.startMs).replace(',', '.')} --> ${formatMsSrt(c.endMs).replace(',', '.')}\n${c.body}`)
      .join('\n\n');
    return { count: cues.length, content: `WEBVTT\n\n${body}\n` };
  }
  const body = cues
    .map((c, idx) => `${idx + 1}\n${formatMsSrt(c.startMs)} --> ${formatMsSrt(c.endMs)}\n${c.body}`)
    .join('\n\n');
  return { count: cues.length, content: `${body}\n` };
}

/**
 * Browser-local Canvas + MediaRecorder + FFmpeg.wasm Subtitle Burn-In (zero upload).
 */
export async function burnSubtitlesLocal(
  file: File,
  opts: {
    subtitleText: string;
    offsetMs?: number;
    fontSize?: number;
    position?: 'bottom' | 'center' | 'top';
    primaryColor?: string;
    bold?: boolean;
  },
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<LocalProcessResult> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser video canvas recording is unavailable in this environment.');
  }

  const cues = parseSubtitlesToCues(opts.subtitleText, opts.offsetMs || 0);
  const stem = file.name.replace(/\.[^.]+$/, '') || 'subtitled';
  const objUrl = URL.createObjectURL(file);

  try {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.playsInline = true;
    video.src = objUrl;
    video.crossOrigin = 'anonymous';

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode local video file in browser.'));
    });

    const srcW = Math.max(2, video.videoWidth || 1280);
    const srcH = Math.max(2, video.videoHeight || 720);
    const scale = Math.min(1, 1280 / Math.max(srcW, srcH));
    const width = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
    const height = Math.max(2, Math.floor((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not allocate 2D canvas context.');

    const stream = canvas.captureStream(30);
    let audioCtx: AudioContext | null = null;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        const srcNode = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        srcNode.connect(dest);
        for (const track of dest.stream.getAudioTracks()) {
          stream.addTrack(track);
        }
      }
    } catch {
      /* proceed video-only if audio graph unavailable */
    }

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : 'video/mp4';

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const recordedDone = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
      recorder.onerror = () => reject(new Error('Subtitle canvas recording failed.'));
    });

    let rafId = 0;
    const fontPx = Math.max(14, Math.round((opts.fontSize || 28) * (width / 720)));
    const weight = opts.bold === false ? '500' : '700';
    const textColor = /^#[0-9a-fA-F]{6}$/.test(opts.primaryColor || '') ? opts.primaryColor! : '#FFFFFF';
    const duration = Math.max(0.5, video.duration || 1);

    const drawFrame = () => {
      ctx.drawImage(video, 0, 0, width, height);
      const tMs = video.currentTime * 1000;
      const active = cues.find((c) => tMs >= c.startMs && tMs <= c.endMs);
      if (active) {
        ctx.save();
        ctx.font = `${weight} ${fontPx}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = active.body.split('\n').slice(0, 3);
        const lineHeight = fontPx * 1.3;
        const totalH = lines.length * lineHeight;
        const baseY =
          opts.position === 'top'
            ? height * 0.14
            : opts.position === 'center'
              ? height * 0.5 - totalH / 2
              : height * 0.86 - totalH;

        lines.forEach((line, idx) => {
          const y = baseY + idx * lineHeight + lineHeight / 2;
          const metrics = ctx.measureText(line);
          const padX = 14;
          const padY = 6;
          ctx.fillStyle = 'rgba(10, 11, 16, 0.72)';
          ctx.fillRect(width / 2 - metrics.width / 2 - padX, y - lineHeight / 2 - padY / 2, metrics.width + padX * 2, lineHeight + padY);
          ctx.lineWidth = Math.max(2, Math.round(fontPx / 10));
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
          ctx.strokeText(line, width / 2, y, width * 0.9);
          ctx.fillStyle = textColor;
          ctx.fillText(line, width / 2, y, width * 0.9);
        });
        ctx.restore();
      }
      onProgress?.(Math.min(82, Math.round((video.currentTime / duration) * 82)));
      if (!video.paused && !video.ended && !signal?.aborted) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    recorder.start(250);
    await video.play();
    drawFrame();

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        video.pause();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      video.onended = () => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      };
    });

    cancelAnimationFrame(rafId);
    if (recorder.state !== 'inactive') recorder.stop();
    const rawBlob = await recordedDone;
    await audioCtx?.close().catch(() => undefined);

    // Transcode WebM canvas capture to universal H.264 MP4 locally via FFmpeg.wasm
    try {
      const client = FFmpegWorkerClient.getInstance();
      const inName = `sub_in_${Date.now()}.webm`;
      const outName = `sub_out_${Date.now()}.mp4`;
      const res = await client.runTask({
        action: 'exec',
        inputFiles: [{ name: inName, data: rawBlob }],
        args: ['-y', '-i', inName, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-movflags', '+faststart', outName],
        outputFileName: outName,
        outputMimeType: 'video/mp4',
        signal,
        onProgress: (p) => onProgress?.(82 + Math.round(p.percent * 0.18)),
      });
      return {
        blob: res.blob,
        url: res.url,
        filename: `${stem}-subtitled.mp4`,
        mimeType: 'video/mp4',
        sizeBytes: res.sizeBytes,
        command: `canvas-burn-in(${cues.length} cues) + ffmpeg -i ${inName} -c:v libx264 -c:a aac ${outName}`,
      };
    } catch (err) {
      if (signal?.aborted || (err as Error)?.name === 'AbortError') {
        throw err instanceof Error ? err : new DOMException('Aborted', 'AbortError');
      }
      onProgress?.(100);
      return {
        blob: rawBlob,
        url: URL.createObjectURL(rawBlob),
        filename: `${stem}-subtitled.webm`,
        mimeType: rawBlob.type || 'video/webm',
        sizeBytes: rawBlob.size,
        command: `canvas-burn-in(${cues.length} cues) -> webm`,
      };
    }
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * HTML5 Video + Canvas Lossless Frame Grabber (Tier-1: instant client-side capture).
 */
export async function captureLocalVideoFrame(
  file: File,
  timestampSec = 0,
  format: 'png' | 'jpg' = 'png'
): Promise<{
  format: 'png' | 'jpg';
  mime: string;
  filename: string;
  sizeBytes: number;
  dataUrl: string;
  width: number;
  height: number;
}> {
  const objUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = objUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode local video file in browser.'));
    });

    const targetTs = Math.min(Math.max(0, timestampSec), Math.max(0, (video.duration || 1) - 0.05));
    await new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      video.onerror = () => reject(new Error('Failed seeking video frame.'));
      video.currentTime = targetTs;
    });

    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(video, 0, 0, w, h);

    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas frame encoding failed.'))),
        mime,
        format === 'jpg' ? 0.94 : undefined
      );
    });

    const dataUrl = canvas.toDataURL(mime, format === 'jpg' ? 0.94 : undefined);
    const stem = file.name.replace(/\.[^.]+$/, '') || 'frame';
    return {
      format,
      mime,
      filename: `${stem}_${targetTs.toFixed(2)}s.${format}`,
      sizeBytes: blob.size,
      dataUrl,
      width: w,
      height: h,
    };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function runLocalScrubMetadata(
  file: File,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<LocalProcessResult> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
  const stem = file.name.replace(/\.[^.]+$/, '') || 'media';

  // Fast path: zero-WASM ISO-BMFF atom scrub via File.slice() (< 15 ms, zero video re-copy)
  const fastScrub = await scrubIsobmffMetadataFast(file, file.name, onProgress).catch(() => null);
  if (fastScrub) {
    return {
      blob: fastScrub.blob,
      url: URL.createObjectURL(fastScrub.blob),
      filename: `${stem}-clean.${ext}`,
      mimeType: fastScrub.blob.type || file.type || 'video/mp4',
      sizeBytes: fastScrub.blob.size,
      command: `isobmff-fast-scrub(${fastScrub.scrubbedBoxes} metadata atom(s) zeroed via File.slice)`,
    };
  }

  const client = FFmpegWorkerClient.getInstance();
  const inName = `input_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const outName = `clean_${Date.now()}.${ext}`;
  const args = [
    '-i', inName,
    '-map', '0:V?',
    '-map', '0:a?',
    '-map_chapters', '-1',
    '-map_metadata', '-1',
    '-map_metadata:s', '-1',
    '-fflags', '+bitexact',
    '-c', 'copy',
    ...(ext === 'mp4' || ext === 'mov' ? ['-movflags', '+faststart'] : []),
    outName,
  ];
  const res = await client.runTask({
    action: 'exec',
    inputFiles: [{ name: inName, data: file }],
    args,
    outputFileName: outName,
    outputMimeType: file.type || 'video/mp4',
    signal,
    onProgress: (p) => onProgress?.(p.percent),
  });
  return {
    blob: res.blob,
    url: res.url,
    filename: `${stem}-clean.${ext}`,
    mimeType: res.mimeType,
    sizeBytes: res.sizeBytes,
    command: `ffmpeg -i ${file.name} -map 0:V? -map 0:a? -map_chapters -1 -map_metadata -1 -map_metadata:s -1 -fflags +bitexact -c copy clean.${ext}`,
  };
}

export async function runLocalLosslessTrim(
  file: File,
  startSec: number,
  endSec: number | null,
  targetExt?: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
  totalDurationSec?: number
): Promise<LocalProcessResult> {
  const client = FFmpegWorkerClient.getInstance();
  const inName = `input_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const inExt = (file.name.split('.').pop() || 'mp4').toLowerCase();
  const outExt = targetExt || inExt;
  const outName = `trimmed_${Date.now()}.${outExt}`;
  const safeStart = Math.max(0, startSec);
  const clipDuration =
    endSec !== null && endSec > safeStart
      ? endSec - safeStart
      : totalDurationSec && totalDurationSec > safeStart
        ? totalDurationSec - safeStart
        : undefined;
  const args = [
    '-ss',
    safeStart.toFixed(3),
    '-i',
    inName,
    ...(clipDuration && clipDuration > 0 ? ['-t', clipDuration.toFixed(3)] : []),
    '-c',
    'copy',
    '-avoid_negative_ts',
    'make_zero',
    ...(outExt === 'mp4' ? ['-movflags', '+faststart'] : []),
    outName,
  ];
  const res = await client.runTask({
    action: 'exec',
    inputFiles: [{ name: inName, data: file }],
    args,
    outputFileName: outName,
    outputMimeType: outExt === 'mp4' ? 'video/mp4' : file.type || 'application/octet-stream',
    durationSec: clipDuration || totalDurationSec,
    signal,
    onProgress: (p) => onProgress?.(p.percent),
  });
  const stem = file.name.replace(/\.[^.]+$/, '') || 'clip';
  return {
    blob: res.blob,
    url: res.url,
    filename: `${stem}-trimmed.${outExt}`,
    mimeType: res.mimeType,
    sizeBytes: res.sizeBytes,
    command: `ffmpeg -ss ${safeStart.toFixed(3)} -i ${file.name} ${clipDuration && clipDuration > 0 ? `-t ${clipDuration.toFixed(3)} ` : ''}-c copy -avoid_negative_ts make_zero trimmed.${outExt}`,
  };
}

export async function runLocalRemux(
  file: File,
  targetContainer: ContainerFormat,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<LocalProcessResult> {
  const client = FFmpegWorkerClient.getInstance();
  const res = await client.convert({
    file,
    targetContainer,
    streamCopy: true,
    signal,
    onProgress: (p) => onProgress?.(p.percent),
  });
  const stem = file.name.replace(/\.[^.]+$/, '') || 'video';
  return {
    blob: res.blob,
    url: res.url,
    filename: `${stem}.${targetContainer}`,
    mimeType: res.mimeType,
    sizeBytes: res.sizeBytes,
    command: `ffmpeg -i ${file.name} -c copy ${targetContainer === 'mp4' ? '-movflags +faststart ' : ''}output.${targetContainer}`,
  };
}

export async function runLocalAudioExtract(
  file: File,
  targetFormat: AudioFormat = 'copy',
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<LocalProcessResult> {
  const client = FFmpegWorkerClient.getInstance();
  const res = await client.extractAudio({
    file,
    targetFormat,
    streamCopy: targetFormat === 'copy' || targetFormat === 'native',
    signal,
    onProgress: (p) => onProgress?.(p.percent),
  });
  const stem = file.name.replace(/\.[^.]+$/, '') || 'audio';
  return {
    blob: res.blob,
    url: res.url,
    filename: res.fileName || `${stem}.${targetFormat === 'copy' ? 'm4a' : targetFormat}`,
    mimeType: res.mimeType,
    sizeBytes: res.sizeBytes,
    command: `ffmpeg -i ${file.name} -vn ${targetFormat === 'copy' || targetFormat === 'native' ? '-c:a copy' : `-c:a ${targetFormat}`} ${res.fileName}`,
  };
}

/**
 * Multi-clip local concatenation using FFmpeg.wasm filter_complex / demuxer.
 */
export async function runLocalVideoConcat(
  files: File[],
  targetFormat: 'mp4' | 'mkv' | 'mov' | 'webm' = 'mp4',
  onProgress?: (pct: number, status?: string) => void,
  signal?: AbortSignal
): Promise<LocalProcessResult> {
  if (files.length < 2) {
    throw new Error('Select at least 2 video files to join.');
  }
  const client = FFmpegWorkerClient.getInstance();
  const inputFiles = files.map((file, idx) => ({
    name: `clip_${idx}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
    data: file,
  }));
  const listTxt = inputFiles.map((f) => `file '${f.name}'`).join('\n');
  const listBytes = new TextEncoder().encode(listTxt);
  const outName = `merged_${Date.now()}.${targetFormat}`;
  const mimeMap: Record<string, string> = {
    mp4: 'video/mp4',
    mkv: 'video/x-matroska',
    mov: 'video/quicktime',
    webm: 'video/webm',
  };

  try {
    onProgress?.(12, 'Joining clips via fast concat demuxer…');
    const res = await client.runTask({
      action: 'exec',
      inputFiles: [...inputFiles, { name: 'concat.txt', data: listBytes }],
      args: [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        'concat.txt',
        '-c',
        'copy',
        ...(targetFormat === 'mp4' ? ['-movflags', '+faststart'] : []),
        outName,
      ],
      outputFileName: outName,
      outputMimeType: mimeMap[targetFormat] || 'video/mp4',
      signal,
      onProgress: (p) => onProgress?.(Math.max(15, p.percent), 'Joining video clips…'),
    });
    return {
      blob: res.blob,
      url: res.url,
      filename: `joined-${files.length}-clips.${targetFormat}`,
      mimeType: res.mimeType,
      sizeBytes: res.sizeBytes,
      command: `ffmpeg -f concat -safe 0 -i concat.txt -c copy merged.${targetFormat}`,
    };
  } catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    onProgress?.(20, 'Streams differ — normalizing resolution and re-encoding joined clips…');
    const filterInputs = inputFiles.flatMap((f) => ['-i', f.name]);
    const scaleFilters = inputFiles
      .map((_, i) => `[${i}:v]scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,fps=30[v${i}]`)
      .join(';');
    const audioNormFilters = inputFiles
      .map((_, i) => `[${i}:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,aresample=async=1[a${i}]`)
      .join(';');
    const interleavedPads = inputFiles.map((_, i) => `[v${i}][a${i}]`).join('');
    const audioComplex = `${scaleFilters};${audioNormFilters};${interleavedPads}concat=n=${inputFiles.length}:v=1:a=1[vout][aout]`;
    const audioReArgs = [
      '-y',
      ...filterInputs,
      '-filter_complex',
      audioComplex,
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-c:v',
      targetFormat === 'webm' ? 'libvpx' : 'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      targetFormat === 'webm' ? 'libvorbis' : 'aac',
      ...(targetFormat === 'mp4' ? ['-movflags', '+faststart'] : []),
      outName,
    ];
    try {
      const resWithAudio = await client.runTask({
        action: 'exec',
        inputFiles,
        args: audioReArgs,
        outputFileName: outName,
        outputMimeType: mimeMap[targetFormat] || 'video/mp4',
        signal,
        onProgress: (p) => onProgress?.(Math.max(25, p.percent), 'Re-encoding video & audio clips…'),
      });
      return {
        blob: resWithAudio.blob,
        url: resWithAudio.url,
        filename: `joined-${files.length}-clips.${targetFormat}`,
        mimeType: resWithAudio.mimeType,
        sizeBytes: resWithAudio.sizeBytes,
        command: `ffmpeg ${audioReArgs.join(' ')}`,
      };
    } catch (audioErr) {
      if (signal?.aborted || (audioErr as Error)?.name === 'AbortError') {
        throw audioErr instanceof Error ? audioErr : new DOMException('Aborted', 'AbortError');
      }
    }

    // Fallback when one or more clips contain no audio track
    const concatPads = inputFiles.map((_, i) => `[v${i}]`).join('');
    const filterComplex = `${scaleFilters};${concatPads}concat=n=${inputFiles.length}:v=1:a=0[vout]`;
    const reArgs = [
      '-y',
      ...filterInputs,
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-c:v',
      targetFormat === 'webm' ? 'libvpx' : 'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      ...(targetFormat === 'mp4' ? ['-movflags', '+faststart'] : []),
      outName,
    ];
    const res = await client.runTask({
      action: 'exec',
      inputFiles,
      args: reArgs,
      outputFileName: outName,
      outputMimeType: mimeMap[targetFormat] || 'video/mp4',
      signal,
      onProgress: (p) => onProgress?.(Math.max(25, p.percent), 'Re-encoding heterogeneous clips…'),
    });
    return {
      blob: res.blob,
      url: res.url,
      filename: `joined-${files.length}-clips.${targetFormat}`,
      mimeType: res.mimeType,
      sizeBytes: res.sizeBytes,
      command: `ffmpeg ${reArgs.join(' ')}`,
    };
  }
}

/**
 * Universal Offline Local FFmpeg WASM Engine & Fallback (Browser / Android APK / Offline WebView).
 * Executes compress, trim/split_60s ZIP, gif, loudnorm, aspect-ratio, crop/resize, speed/reverse, and gif-to-video.
 */
export async function runLocalStudioJobFallback(
  file: File,
  params: Record<string, any>,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<LocalProcessResult> {
  const client = FFmpegWorkerClient.getInstance();
  const inName = `in_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const stem = file.name.replace(/\.[^.]+$/, '') || 'output';
  const tool = String(params.tool || params.jobType || params.operation || '').toLowerCase();

  let targetExt = String(params.targetFormat || 'mp4').replace(/^\./, '').toLowerCase();
  if (targetExt === 'source') {
    targetExt = (file.name.split('.').pop() || 'mp4').toLowerCase();
  }
  const outName = `local_${Date.now()}.${targetExt}`;
  let args: string[] = [];
  let mimeType = targetExt === 'webm' ? 'video/webm' : targetExt === 'mov' ? 'video/quicktime' : 'video/mp4';

  // Handle 60s / N-sec part auto-splitter into ZIP locally
  if ((tool.includes('trim') || tool.includes('split')) && params.trimMode === 'split_60s') {
    const segSec = Math.max(5, Math.min(600, Number(params.segmentSeconds) || 60));
    const probedDur = (await probeLocalMediaDurationSec(file)) || segSec;
    const parts = Math.max(1, Math.ceil(probedDur / segSec));
    const zip = new JSZip();
    for (let idx = 0; idx < parts; idx += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const start = idx * segSec;
      const partName = `part_${String(idx + 1).padStart(3, '0')}.${targetExt}`;
      const partArgs = [
        '-y',
        '-ss',
        start.toFixed(2),
        '-i',
        inName,
        '-t',
        segSec.toFixed(2),
        '-c',
        'copy',
        '-avoid_negative_ts',
        'make_zero',
        ...(targetExt === 'mp4' ? ['-movflags', '+faststart'] : []),
        partName,
      ];
      const partRes = await client.runTask({
        action: 'exec',
        inputFiles: [{ name: inName, data: file }],
        args: partArgs,
        outputFileName: partName,
        outputMimeType: mimeType,
        signal,
      });
      zip.file(partName, partRes.blob);
      onProgress?.(Math.round(((idx + 1) / parts) * 90));
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    onProgress?.(100);
    return {
      blob: zipBlob,
      url: URL.createObjectURL(zipBlob),
      filename: `${stem}-${segSec}s-parts.zip`,
      mimeType: 'application/zip',
      sizeBytes: zipBlob.size,
      command: `ffmpeg -i ${file.name} -c copy -map 0 -f segment -segment_time ${segSec} part_%03d.${targetExt}`,
    };
  }

  if (tool.includes('trim') && params.trimMode === 'frame_accurate') {
    const s = String(params.startTime || '00:00:00');
    const eMs = params.endTime ? parseFlexibleTimeToMs(String(params.endTime)) : null;
    const sMs = parseFlexibleTimeToMs(s);
    const durSec = eMs !== null && eMs > sMs ? (eMs - sMs) / 1000 : undefined;
    args = [
      '-y',
      '-ss',
      (sMs / 1000).toFixed(2),
      '-i',
      inName,
      ...(durSec ? ['-t', durSec.toFixed(2)] : []),
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      ...(targetExt === 'mp4' ? ['-movflags', '+faststart'] : []),
      outName,
    ];
  } else if (tool.includes('compress')) {
    const targetMb = Math.max(1, Number(params.targetSizeMb) || 10);
    const paramDur = Number(params.durationSec);
    const actualDur = Math.max(
      2,
      Number.isFinite(paramDur) && paramDur > 0 ? paramDur : (await probeLocalMediaDurationSec(file)) || 30
    );
    const targetFormat = targetExt === 'mp3' ? 'mp3' : 'mp4';
    const maxRes = String(params.maxResolution || 'auto') as 'auto' | '1080p' | '720p' | '480p';
    const muteVideo = Boolean(params.muteVideo);

    // Tier-1A: Loopback native multi-core FFmpeg (~1-5s instead of 3-4 min WASM) when running locally
    const nativeCompress = await tryLoopbackNativeMedia(
      file,
      file.name,
      {
        tool: 'compress',
        targetSizeMb: String(targetMb),
        maxResolution: maxRes,
        muteVideo: muteVideo ? '1' : '0',
        durationSec: String(actualDur),
        targetFormat,
      },
      targetFormat,
      targetFormat === 'mp3' ? 'audio/mpeg' : 'video/mp4',
      onProgress,
      signal
    );
    if (nativeCompress) return nativeCompress;

    // Tier-1B: Browser Hardware GPU WebCodecs (0 server upload, ~4-12s on Chromium/Edge/Safari GPU)
    if (targetFormat === 'mp4' && /\.(mp4|m4v|mov)$/i.test(file.name)) {
      try {
        const { tryWebCodecsCompressMp4 } = await import('./media/webcodecs-compressor');
        const gpuRes = await tryWebCodecsCompressMp4(file, {
          targetSizeMb: targetMb,
          maxResolution: maxRes,
          muteVideo,
          onProgress,
          signal,
        });
        if (gpuRes) {
          return {
            blob: gpuRes.blob,
            url: URL.createObjectURL(gpuRes.blob),
            filename: gpuRes.filename,
            mimeType: 'video/mp4',
            sizeBytes: gpuRes.sizeBytes,
            command: `webcodecs-gpu (${gpuRes.width}x${gpuRes.height}, ${gpuRes.videoKbps} kbps, ${gpuRes.elapsedMs}ms)`,
          };
        }
      } catch (gpuErr) {
        if ((gpuErr as Error)?.name === 'AbortError') throw gpuErr;
      }
    }

    // Tier-1C: Optimized Multi-Thread WASM fallback
    const audioKbps = muteVideo ? 0 : 96;
    const estKbps = Math.max(160, Math.min(8000, Math.round((targetMb * 8192 * 0.90) / actualDur - audioKbps)));
    const resolvedRes =
      maxRes === 'auto'
        ? estKbps < 380
          ? '480p'
          : estKbps < 1100
            ? '720p'
            : '1080p'
        : maxRes;
    const scaleVf =
      resolvedRes === '480p'
        ? 'scale=-2:min(ih\\,480):flags=fast_bilinear'
        : resolvedRes === '720p'
          ? 'scale=-2:min(ih\\,720):flags=fast_bilinear'
          : 'scale=-2:min(ih\\,1080):flags=fast_bilinear';
    args = [
      '-y',
      '-i',
      inName,
      '-vf',
      scaleVf,
      '-c:v',
      'libx264',
      '-b:v',
      `${estKbps}k`,
      '-maxrate',
      `${Math.round(estKbps * 1.15)}k`,
      '-bufsize',
      `${Math.round(estKbps * 1.6)}k`,
      '-preset',
      'ultrafast',
      '-tune',
      'zerolatency',
      '-threads',
      '0',
    ];
    if (muteVideo) args.push('-an');
    else args.push('-c:a', 'aac', '-b:a', '96k');
    args.push('-movflags', '+faststart', outName);

    const wasmRes = await client.runTask({
      action: 'exec',
      inputFiles: [{ name: inName, data: file }],
      args,
      outputFileName: outName,
      outputMimeType: mimeType,
      durationSec: actualDur,
      signal,
      onProgress: (p) => onProgress?.(p.percent),
    });
    return {
      blob: wasmRes.blob,
      url: wasmRes.url,
      filename: `${stem}-${targetMb}mb.${targetExt}`,
      mimeType: wasmRes.mimeType,
      sizeBytes: wasmRes.sizeBytes,
      command: `ffmpeg ${args.join(' ')}`,
    };
  } else if (tool.includes('gif_to_video')) {
    args = [
      '-y',
      '-i',
      inName,
      '-movflags',
      '+faststart',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      targetExt === 'webm' ? 'libvpx' : 'libx264',
      '-preset',
      'veryfast',
      outName,
    ];
  } else if (tool.includes('gif')) {
    const fps = Math.max(5, Math.min(24, Number(params.fps) || 12));
    const width = Number(params.width) > 0 ? Number(params.width) : 480;
    mimeType = targetExt === 'webp' ? 'image/webp' : 'image/gif';
    const nativeGif = await tryLoopbackNativeMedia(
      file,
      file.name,
      {
        tool: 'gif',
        targetFormat: targetExt === 'webp' ? 'webp' : 'gif',
        fps: String(fps),
        width: String(width),
        ...(params.startTime ? { startTime: String(params.startTime) } : {}),
        ...(params.durationSec ? { durationSec: String(params.durationSec) } : {}),
      },
      targetExt === 'webp' ? 'webp' : 'gif',
      mimeType,
      onProgress,
      signal
    );
    if (nativeGif) return nativeGif;

    const ss = params.startTime ? ['-ss', String(params.startTime)] : [];
    const tt = params.durationSec ? ['-t', String(params.durationSec)] : [];
    const vf =
      targetExt === 'webp'
        ? `fps=${fps},scale=${width}:-1:flags=bilinear`
        : `fps=${fps},scale=${width}:-1:flags=bilinear,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer`;
    args = ['-y', ...ss, ...tt, '-i', inName, '-vf', vf, '-loop', String(params.loop ?? 0), '-threads', '0', outName];
  } else if (tool.includes('normalizer') || tool.includes('loudnorm')) {
    const lufs = Number(params.targetLufs) || -14;
    const isAudioOnly = ['mp3', 'flac', 'wav', 'm4a', 'opus'].includes(targetExt);
    mimeType = isAudioOnly ? `audio/${targetExt === 'mp3' ? 'mpeg' : targetExt}` : 'video/mp4';
    const normFmt = ['mp3', 'flac', 'wav', 'm4a', 'mp4'].includes(targetExt) ? targetExt : 'mp4';
    const nativeNorm = await tryLoopbackNativeMedia(
      file,
      file.name,
      { tool: 'normalizer', targetFormat: normFmt, targetLufs: String(lufs) },
      normFmt,
      mimeType,
      onProgress,
      signal
    );
    if (nativeNorm) return nativeNorm;
    args = ['-y', '-i', inName, ...(isAudioOnly ? ['-vn'] : ['-c:v', 'copy']), '-af', `loudnorm=I=${lufs}:TP=-1:LRA=11`, '-threads', '0', outName];
  } else if (tool.includes('aspect')) {
    const ratio = String(params.aspectRatio || '9:16');
    const fill = String(params.fillMode || 'blur');
    const nativeAspect = await tryLoopbackNativeMedia(
      file,
      file.name,
      { tool: 'aspect', aspectRatio: ratio, fillMode: fill, targetFormat: 'mp4' },
      'mp4',
      'video/mp4',
      onProgress,
      signal
    );
    if (nativeAspect) return nativeAspect;
    const dims =
      ratio === '1:1'
        ? { w: 720, h: 720 }
        : ratio === '4:5'
        ? { w: 720, h: 900 }
        : ratio === '16:9'
        ? { w: 1280, h: 720 }
        : { w: 720, h: 1280 };
    const vf =
      fill === 'crop'
        ? `scale=${dims.w}:${dims.h}:force_original_aspect_ratio=increase,crop=${dims.w}:${dims.h},setsar=1`
        : fill === 'blur'
        ? `split[a][b];[a]scale=${dims.w}:${dims.h}:force_original_aspect_ratio=increase,crop=${dims.w}:${dims.h},boxblur=16:2[bg];[b]scale=${dims.w}:${dims.h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1`
        : `scale=${dims.w}:${dims.h}:force_original_aspect_ratio=decrease,pad=${dims.w}:${dims.h}:(ow-iw)/2:(oh-ih)/2,setsar=1`;
    args = ['-y', '-i', inName, '-vf', vf, '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '0', '-c:a', 'copy', outName];
  } else if (tool.includes('crop_resize')) {
    const filters: string[] = [];
    if (params.cropW && params.cropH) {
      filters.push(`crop=${Math.round(Number(params.cropW))}:${Math.round(Number(params.cropH))}:${Math.round(Number(params.cropX || 0))}:${Math.round(Number(params.cropY || 0))}`);
    }
    if (params.rotateDeg === 90) filters.push('transpose=1');
    else if (params.rotateDeg === 180) filters.push('transpose=1,transpose=1');
    else if (params.rotateDeg === 270) filters.push('transpose=2');
    if (params.flipH) filters.push('hflip');
    if (params.flipV) filters.push('vflip');
    if (params.targetHeight && Number(params.targetHeight) > 0) {
      filters.push(`scale=-2:${Math.round(Number(params.targetHeight))}:flags=bilinear`);
    } else {
      filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
    }
    const rArgs = params.targetFps ? ['-r', String(params.targetFps)] : [];
    args = ['-y', '-i', inName, '-vf', filters.join(','), ...rArgs, '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '0', '-c:a', 'aac', outName];
  } else if (tool.includes('speed_reverse')) {
    const speed = Math.max(0.25, Math.min(4, Number(params.speed) || 1));
    const mute = Boolean(params.muteAudio);
    const nativeSpeed = await tryLoopbackNativeMedia(
      file,
      file.name,
      {
        tool: 'speed_reverse',
        speed: String(speed),
        reverseVideo: params.reverseVideo ? '1' : '0',
        muteVideo: mute ? '1' : '0',
        targetFormat: 'mp4',
      },
      'mp4',
      'video/mp4',
      onProgress,
      signal
    );
    if (nativeSpeed) return nativeSpeed;
    const vFilters: string[] = [];
    if (params.reverseVideo) vFilters.push('reverse');
    if (Math.abs(speed - 1) > 0.01) vFilters.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
    if (!vFilters.length) vFilters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
    const aFilters: string[] = [];
    if (!mute) {
      if (params.reverseVideo) aFilters.push('areverse');
      if (Math.abs(speed - 1) > 0.01) {
        let rem = speed;
        while (rem > 2.0) { aFilters.push('atempo=2.0'); rem /= 2.0; }
        while (rem < 0.5) { aFilters.push('atempo=0.5'); rem /= 0.5; }
        aFilters.push(`atempo=${rem.toFixed(3)}`);
      }
    }
    args = ['-y', '-i', inName, '-vf', vFilters.join(','), '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '0'];
    if (mute) args.push('-an');
    else if (aFilters.length) args.push('-af', aFilters.join(','), '-c:a', 'aac');
    else args.push('-c:a', 'copy');
    args.push(outName);
  } else if (tool.includes('extract_audio')) {
    const audioFmt = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'].includes(targetExt)
      ? targetExt
      : 'mp3';
    const bitrate = Math.max(64, Math.min(320, Number(params.bitrateKbps) || 192));
    mimeType =
      audioFmt === 'mp3'
        ? 'audio/mpeg'
        : audioFmt === 'wav'
        ? 'audio/wav'
        : audioFmt === 'm4a' || audioFmt === 'aac'
        ? 'audio/mp4'
        : `audio/${audioFmt}`;
    if (audioFmt !== 'opus') {
      const nativeExtract = await tryLoopbackNativeMedia(
        file,
        file.name,
        {
          tool: 'extract_audio',
          targetFormat: audioFmt,
          bitrateKbps: String(bitrate),
        },
        audioFmt === 'aac' ? 'm4a' : audioFmt,
        mimeType,
        onProgress,
        signal
      );
      if (nativeExtract) return nativeExtract;
    }
    const audioOut = `audio_${Date.now()}.${audioFmt}`;
    const codecArgs =
      audioFmt === 'wav'
        ? ['-c:a', 'pcm_s16le']
        : audioFmt === 'mp3'
        ? ['-c:a', 'libmp3lame', '-b:a', `${bitrate}k`]
        : audioFmt === 'm4a' || audioFmt === 'aac'
        ? ['-c:a', 'aac', '-b:a', `${bitrate}k`]
        : audioFmt === 'flac'
        ? ['-c:a', 'flac']
        : ['-c:a', 'libopus', '-b:a', `${bitrate}k`];
    const extractArgs = ['-y', '-i', inName, '-vn', ...codecArgs, audioOut];
    const res = await client.runTask({
      action: 'exec',
      inputFiles: [{ name: inName, data: file }],
      args: extractArgs,
      outputFileName: audioOut,
      outputMimeType: mimeType,
      signal,
      onProgress: (p) => onProgress?.(p.percent),
    });
    return {
      blob: res.blob,
      url: res.url,
      filename: `${stem}.${audioFmt}`,
      mimeType: res.mimeType,
      sizeBytes: res.sizeBytes,
      command: `ffmpeg ${extractArgs.join(' ')}`,
    };
  } else if (tool.includes('subtitle')) {
    return burnSubtitlesLocal(
      file,
      {
        subtitleText: String(params.subtitleText || ''),
        offsetMs: Number(params.offsetMs) || 0,
        fontSize: Number(params.fontSize) || 28,
        position: (params.position as 'bottom' | 'center' | 'top') || 'bottom',
        primaryColor: String(params.primaryColor || '#FFFFFF'),
        bold: params.bold !== false,
      },
      onProgress,
      signal
    );
  } else {
    args = ['-y', '-i', inName, outName];
  }

  const res = await client.runTask({
    action: 'exec',
    inputFiles: [{ name: inName, data: file }],
    args,
    outputFileName: outName,
    outputMimeType: mimeType,
    signal,
    onProgress: (p) => onProgress?.(p.percent),
  });

  return {
    blob: res.blob,
    url: res.url,
    filename: `${stem}-${tool.replace(/[^a-z0-9]/g, '') || 'local'}.${targetExt}`,
    mimeType: res.mimeType,
    sizeBytes: res.sizeBytes,
    command: `ffmpeg ${args.join(' ')}`,
  };
}

