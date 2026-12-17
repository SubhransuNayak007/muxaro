'use client';

import { Fmp4Muxer } from '../stream-engine/fmp4.ts';
import type { AudioTrackConfig, MediaSample, VideoTrackConfig } from '../stream-engine/types.ts';

export interface ParsedIsoSample {
  offset: number;
  size: number;
  ptsUs: number;
  dtsUs: number;
  durationUs: number;
  isKeyframe: boolean;
}

export interface ParsedMp4VideoTrack {
  trackId: number;
  codec: string;
  width: number;
  height: number;
  timescale: number;
  durationSec: number;
  description?: Uint8Array;
  samples: ParsedIsoSample[];
}

export interface ParsedMp4AudioTrack {
  trackId: number;
  codec: string;
  sampleRate: number;
  channelCount: number;
  timescale: number;
  audioSpecificConfig?: Uint8Array;
  samples: ParsedIsoSample[];
}

export interface ParsedMp4File {
  video: ParsedMp4VideoTrack;
  audio?: ParsedMp4AudioTrack;
}

export interface WebCodecsCompressOptions {
  targetSizeMb: number;
  maxResolution: 'auto' | '1080p' | '720p' | '480p';
  muteVideo?: boolean;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

export interface WebCodecsCompressResult {
  blob: Blob;
  filename: string;
  sizeBytes: number;
  elapsedMs: number;
  width: number;
  height: number;
  videoKbps: number;
  engine: 'webcodecs-gpu';
}

function readFourCC(view: DataView, pos: number): string {
  return String.fromCharCode(
    view.getUint8(pos),
    view.getUint8(pos + 1),
    view.getUint8(pos + 2),
    view.getUint8(pos + 3)
  );
}

interface BoxSpan {
  type: string;
  start: number;
  headerSize: number;
  end: number;
}

function iterateBoxes(bytes: Uint8Array, start: number, end: number): BoxSpan[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: BoxSpan[] = [];
  let cursor = start;
  while (cursor + 8 <= end) {
    const size32 = view.getUint32(cursor, false);
    const type = readFourCC(view, cursor + 4);
    let headerSize = 8;
    let totalSize = size32;
    if (size32 === 1) {
      if (cursor + 16 > end) break;
      const hi = view.getUint32(cursor + 8, false);
      const lo = view.getUint32(cursor + 12, false);
      totalSize = hi * 4294967296 + lo;
      headerSize = 16;
    } else if (size32 === 0) {
      totalSize = end - cursor;
    }
    if (!Number.isFinite(totalSize) || totalSize < headerSize) break;
    const boxEnd = Math.min(end, cursor + totalSize);
    out.push({ type, start: cursor, headerSize, end: boxEnd });
    if (boxEnd <= cursor) break;
    cursor = boxEnd;
  }
  return out;
}

function parseEsdsAudioSpecificConfig(bytes: Uint8Array, start: number, end: number): Uint8Array | undefined {
  // FullBox(4) + ES_Descriptor (tag 0x03) -> DecoderConfigDescriptor (0x04) -> DecoderSpecificInfo (0x05)
  let p = start + 4;
  while (p + 2 < end) {
    const tag = bytes[p++];
    // Expandable descriptor length (up to 4 bytes with high bit continuation)
    let len = 0;
    for (let i = 0; i < 4 && p < end; i++) {
      const b = bytes[p++];
      len = (len << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    if (tag === 0x03) {
      if (p + 3 > end) break;
      const flags = bytes[p + 2];
      p += 3;
      if (flags & 0x80) p += 2;
      if (flags & 0x40) {
        const urlLen = bytes[p] ?? 0;
        p += 1 + urlLen;
      }
      if (flags & 0x20) p += 2;
      continue;
    }
    if (tag === 0x04) {
      if (p + 13 > end) break;
      p += 13;
      continue;
    }
    if (tag === 0x05 && p + len <= end && len > 0) {
      return bytes.slice(p, p + len);
    }
    p += len;
  }
  return undefined;
}

function formatHvcCCodecString(avcc: Uint8Array): string {
  if (avcc.byteLength < 13) return 'hvc1.1.6.L93.B0';
  const profileSpace = (avcc[1] >> 6) & 0x03;
  const tierFlag = (avcc[1] >> 5) & 0x01;
  const profileIdc = avcc[1] & 0x1f;
  const levelIdc = avcc[12];
  const spaceChar = ['', 'A', 'B', 'C'][profileSpace] || '';
  const view = new DataView(avcc.buffer, avcc.byteOffset, avcc.byteLength);
  const compat = view.getUint32(2, false);
  // Reverse bit order per ISO/IEC 14496-15 E.3 / WebCodecs HEVC registry
  let compatReversed = 0;
  for (let i = 0; i < 32; i++) {
    compatReversed = (compatReversed << 1) | ((compat >>> i) & 1);
  }
  const compatHex = (compatReversed >>> 0).toString(16);
  const tierChar = tierFlag ? 'H' : 'L';
  return `hvc1.${spaceChar}${profileIdc}.${compatHex}.${tierChar}${levelIdc}.B0`;
}

function parseSampleTable(bytes: Uint8Array, stbl: BoxSpan, timescale: number): {
  stsdStart: number;
  stsdEnd: number;
  samples: ParsedIsoSample[];
} | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const children = iterateBoxes(bytes, stbl.start + stbl.headerSize, stbl.end);

  const stsd = children.find((b) => b.type === 'stsd');
  const stts = children.find((b) => b.type === 'stts');
  const stsc = children.find((b) => b.type === 'stsc');
  const stsz = children.find((b) => b.type === 'stsz');
  const stco = children.find((b) => b.type === 'stco');
  const co64 = children.find((b) => b.type === 'co64');
  const ctts = children.find((b) => b.type === 'ctts');
  const stss = children.find((b) => b.type === 'stss');

  if (!stsd || !stts || !stsc || !stsz || (!stco && !co64)) {
    return null;
  }

  // 1. Sample sizes (stsz)
  const stszPay = stsz.start + stsz.headerSize;
  const uniformSize = view.getUint32(stszPay + 4, false);
  const sampleCount = view.getUint32(stszPay + 8, false);
  if (sampleCount <= 0 || sampleCount > 500_000) return null;

  const sizes = new Uint32Array(sampleCount);
  if (uniformSize > 0) {
    sizes.fill(uniformSize);
  } else {
    if (stszPay + 12 + sampleCount * 4 > stsz.end) return null;
    for (let i = 0; i < sampleCount; i++) {
      sizes[i] = view.getUint32(stszPay + 12 + i * 4, false);
    }
  }

  // 2. Chunk offsets (stco or co64)
  const chunkOffsets: number[] = [];
  if (stco) {
    const p = stco.start + stco.headerSize;
    const count = view.getUint32(p + 4, false);
    for (let i = 0; i < count && p + 8 + i * 4 + 4 <= stco.end; i++) {
      chunkOffsets.push(view.getUint32(p + 8 + i * 4, false));
    }
  } else if (co64) {
    const p = co64.start + co64.headerSize;
    const count = view.getUint32(p + 4, false);
    for (let i = 0; i < count && p + 8 + i * 8 + 8 <= co64.end; i++) {
      const hi = view.getUint32(p + 8 + i * 8, false);
      const lo = view.getUint32(p + 8 + i * 8 + 4, false);
      chunkOffsets.push(hi * 4294967296 + lo);
    }
  }
  if (chunkOffsets.length === 0) return null;

  // 3. Sample-to-Chunk map (stsc) -> byte offset per sample
  const stscP = stsc.start + stsc.headerSize;
  const stscCount = view.getUint32(stscP + 4, false);
  const stscEntries: Array<{ firstChunk: number; samplesPerChunk: number }> = [];
  for (let i = 0; i < stscCount && stscP + 8 + i * 12 + 12 <= stsc.end; i++) {
    stscEntries.push({
      firstChunk: view.getUint32(stscP + 8 + i * 12, false),
      samplesPerChunk: view.getUint32(stscP + 8 + i * 12 + 4, false),
    });
  }
  if (stscEntries.length === 0) return null;

  const offsets = new Float64Array(sampleCount);
  let sampleIdx = 0;
  for (let chunkIdx = 0; chunkIdx < chunkOffsets.length && sampleIdx < sampleCount; chunkIdx++) {
    const chunkNum = chunkIdx + 1;
    let spc = stscEntries[0].samplesPerChunk;
    for (let e = stscEntries.length - 1; e >= 0; e--) {
      if (chunkNum >= stscEntries[e].firstChunk) {
        spc = stscEntries[e].samplesPerChunk;
        break;
      }
    }
    let byteCursor = chunkOffsets[chunkIdx];
    for (let s = 0; s < spc && sampleIdx < sampleCount; s++) {
      offsets[sampleIdx] = byteCursor;
      byteCursor += sizes[sampleIdx];
      sampleIdx++;
    }
  }
  if (sampleIdx < sampleCount) return null;

  // 4. Decoding timestamps & durations (stts)
  const dtsUnits = new Float64Array(sampleCount);
  const durUnits = new Uint32Array(sampleCount);
  {
    const p = stts.start + stts.headerSize;
    const entryCount = view.getUint32(p + 4, false);
    let idx = 0;
    let dtsAcc = 0;
    for (let i = 0; i < entryCount && p + 8 + i * 8 + 8 <= stts.end && idx < sampleCount; i++) {
      const cnt = view.getUint32(p + 8 + i * 8, false);
      const delta = view.getUint32(p + 8 + i * 8 + 4, false);
      for (let k = 0; k < cnt && idx < sampleCount; k++) {
        dtsUnits[idx] = dtsAcc;
        durUnits[idx] = Math.max(1, delta);
        dtsAcc += delta;
        idx++;
      }
    }
  }

  // 5. Composition time offsets (ctts) -> PTS
  const ptsUnits = new Float64Array(dtsUnits);
  if (ctts) {
    const p = ctts.start + ctts.headerSize;
    const version = bytes[p];
    const entryCount = view.getUint32(p + 4, false);
    let idx = 0;
    for (let i = 0; i < entryCount && p + 8 + i * 8 + 8 <= ctts.end && idx < sampleCount; i++) {
      const cnt = view.getUint32(p + 8 + i * 8, false);
      const offsetVal =
        version === 1 ? view.getInt32(p + 8 + i * 8 + 4, false) : view.getUint32(p + 8 + i * 8 + 4, false);
      for (let k = 0; k < cnt && idx < sampleCount; k++) {
        ptsUnits[idx] = Math.max(0, dtsUnits[idx] + offsetVal);
        idx++;
      }
    }
  }

  // 6. Keyframes (stss)
  const keyframeSet = new Set<number>();
  if (stss) {
    const p = stss.start + stss.headerSize;
    const count = view.getUint32(p + 4, false);
    for (let i = 0; i < count && p + 8 + i * 4 + 4 <= stss.end; i++) {
      keyframeSet.add(view.getUint32(p + 8 + i * 4, false) - 1);
    }
  }

  const samples: ParsedIsoSample[] = new Array(sampleCount);
  const scaleFactor = 1_000_000 / Math.max(1, timescale);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = {
      offset: offsets[i],
      size: sizes[i],
      dtsUs: Math.round(dtsUnits[i] * scaleFactor),
      ptsUs: Math.round(ptsUnits[i] * scaleFactor),
      durationUs: Math.max(1000, Math.round(durUnits[i] * scaleFactor)),
      isKeyframe: !stss || keyframeSet.has(i),
    };
  }

  return {
    stsdStart: stsd.start + stsd.headerSize,
    stsdEnd: stsd.end,
    samples,
  };
}

/**
 * Parses a standard non-fragmented MP4/MOV file's `moov` metadata without loading mdat into RAM.
 * Returns null cleanly for fragmented MP4 or non-ISO-BMFF containers.
 */
export async function parseMp4ForWebCodecs(blob: Blob): Promise<ParsedMp4File | null> {
  let cursor = 0;
  let moovOffset = -1;
  let moovSize = 0;
  let sawFtyp = false;

  while (cursor + 8 <= blob.size) {
    const hdrBuf = new Uint8Array(await blob.slice(cursor, Math.min(blob.size, cursor + 16)).arrayBuffer());
    if (hdrBuf.byteLength < 8) break;
    const view = new DataView(hdrBuf.buffer);
    const size32 = view.getUint32(0, false);
    const type = readFourCC(view, 4);
    let boxSize = size32;
    if (size32 === 1 && hdrBuf.byteLength >= 16) {
      boxSize = view.getUint32(8, false) * 4294967296 + view.getUint32(12, false);
    } else if (size32 === 0) {
      boxSize = blob.size - cursor;
    }
    if (boxSize < 8) break;
    if (type === 'ftyp') sawFtyp = true;
    if (type === 'moov') {
      moovOffset = cursor;
      moovSize = boxSize;
      break;
    }
    cursor += boxSize;
  }

  if (!sawFtyp || moovOffset < 0 || moovSize <= 8 || moovSize > 32 * 1024 * 1024) {
    return null;
  }

  const moovBytes = new Uint8Array(await blob.slice(moovOffset, moovOffset + moovSize).arrayBuffer());
  const moovView = new DataView(moovBytes.buffer);
  const moovChildren = iterateBoxes(moovBytes, 8, moovBytes.byteLength);
  if (moovChildren.some((b) => b.type === 'mvex')) {
    // Fragmented MP4 input -> let multi-threaded FFmpeg handle cleanly
    return null;
  }

  let videoTrack: ParsedMp4VideoTrack | undefined;
  let audioTrack: ParsedMp4AudioTrack | undefined;

  for (const trak of moovChildren.filter((b) => b.type === 'trak')) {
    const trakKids = iterateBoxes(moovBytes, trak.start + trak.headerSize, trak.end);
    const mdia = trakKids.find((b) => b.type === 'mdia');
    if (!mdia) continue;
    const mdiaKids = iterateBoxes(moovBytes, mdia.start + mdia.headerSize, mdia.end);
    const mdhd = mdiaKids.find((b) => b.type === 'mdhd');
    const hdlr = mdiaKids.find((b) => b.type === 'hdlr');
    const minf = mdiaKids.find((b) => b.type === 'minf');
    if (!mdhd || !hdlr || !minf) continue;

    const mdhdP = mdhd.start + mdhd.headerSize;
    const mdhdVer = moovBytes[mdhdP];
    const timescale =
      mdhdVer === 1 ? moovView.getUint32(mdhdP + 20, false) : moovView.getUint32(mdhdP + 12, false);
    const durUnits =
      mdhdVer === 1
        ? moovView.getUint32(mdhdP + 24, false) * 4294967296 + moovView.getUint32(mdhdP + 28, false)
        : moovView.getUint32(mdhdP + 16, false);
    const durationSec = durUnits / Math.max(1, timescale);

    const hdlrType = readFourCC(moovView, hdlr.start + hdlr.headerSize + 8);
    if (hdlrType !== 'vide' && hdlrType !== 'soun') continue;

    const minfKids = iterateBoxes(moovBytes, minf.start + minf.headerSize, minf.end);
    const stbl = minfKids.find((b) => b.type === 'stbl');
    if (!stbl) continue;

    const table = parseSampleTable(moovBytes, stbl, timescale);
    if (!table || table.samples.length === 0) continue;

    // stsd payload starts with version(1) + flags(3) + entry_count(4)
    const entryBoxes = iterateBoxes(moovBytes, table.stsdStart + 8, table.stsdEnd);
    const firstEntry = entryBoxes[0];
    if (!firstEntry) continue;

    if (hdlrType === 'vide' && !videoTrack) {
      const ep = firstEntry.start + firstEntry.headerSize;
      // VisualSampleEntry has 78 bytes before child boxes
      if (ep + 78 > firstEntry.end) continue;
      const width = moovView.getUint16(ep + 24, false);
      const height = moovView.getUint16(ep + 26, false);
      const codecBoxes = iterateBoxes(moovBytes, ep + 78, firstEntry.end);
      const entryType = firstEntry.type;

      let codec = '';
      let description: Uint8Array | undefined;
      if (entryType === 'avc1' || entryType === 'avc3') {
        const avcC = codecBoxes.find((b) => b.type === 'avcC');
        if (!avcC) continue;
        description = moovBytes.slice(avcC.start + avcC.headerSize, avcC.end);
        if (description.byteLength >= 4) {
          const p = description[1].toString(16).padStart(2, '0');
          const c = description[2].toString(16).padStart(2, '0');
          const l = description[3].toString(16).padStart(2, '0');
          codec = `avc1.${p}${c}${l}`;
        }
      } else if (entryType === 'hvc1' || entryType === 'hev1') {
        const hvcC = codecBoxes.find((b) => b.type === 'hvcC');
        if (!hvcC) continue;
        description = moovBytes.slice(hvcC.start + hvcC.headerSize, hvcC.end);
        codec = formatHvcCCodecString(description);
      } else if (entryType === 'vp09') {
        const vpcC = codecBoxes.find((b) => b.type === 'vpcC');
        if (vpcC && vpcC.end - (vpcC.start + vpcC.headerSize) >= 6) {
          const vp = vpcC.start + vpcC.headerSize;
          const prof = String(moovBytes[vp + 4]).padStart(2, '0');
          const lvl = String(moovBytes[vp + 5]).padStart(2, '0');
          codec = `vp09.${prof}.${lvl}.08`;
        } else {
          codec = 'vp09.00.10.08';
        }
      } else if (entryType === 'av01') {
        codec = 'av01.0.08M.08';
        const av1C = codecBoxes.find((b) => b.type === 'av1C');
        if (av1C) description = moovBytes.slice(av1C.start + av1C.headerSize, av1C.end);
      } else {
        continue;
      }

      if (!codec || width <= 0 || height <= 0) continue;
      videoTrack = {
        trackId: 1,
        codec,
        width,
        height,
        timescale,
        durationSec,
        description,
        samples: table.samples,
      };
    } else if (hdlrType === 'soun' && !audioTrack) {
      if (firstEntry.type !== 'mp4a') {
        // Non-AAC audio: keep unsupported in pass-through WebCodecs so FFmpeg handles transcode
        continue;
      }
      const ep = firstEntry.start + firstEntry.headerSize;
      // AudioSampleEntry has 28 bytes before child boxes
      if (ep + 28 > firstEntry.end) continue;
      const channelCount = moovView.getUint16(ep + 16, false) || 2;
      const sampleRate = moovView.getUint32(ep + 24, false) >>> 16 || 48000;
      const codecBoxes = iterateBoxes(moovBytes, ep + 28, firstEntry.end);
      const esds = codecBoxes.find((b) => b.type === 'esds');
      const asc = esds ? parseEsdsAudioSpecificConfig(moovBytes, esds.start + esds.headerSize, esds.end) : undefined;
      audioTrack = {
        trackId: 2,
        codec: 'mp4a.40.2',
        sampleRate,
        channelCount,
        timescale,
        audioSpecificConfig: asc,
        samples: table.samples,
      };
    }
  }

  if (!videoTrack) return null;
  return { video: videoTrack, audio: audioTrack };
}

function computeTargetDimensions(
  srcW: number,
  srcH: number,
  maxResolution: 'auto' | '1080p' | '720p' | '480p',
  videoKbps: number
): { width: number; height: number } {
  const effectiveCap =
    maxResolution === 'auto'
      ? videoKbps < 380
        ? 480
        : videoKbps < 1100
          ? 720
          : 1080
      : maxResolution === '480p'
        ? 480
        : maxResolution === '720p'
          ? 720
          : 1080;

  const scale = srcH > effectiveCap ? effectiveCap / srcH : 1;
  const width = Math.max(2, Math.floor((srcW * scale) / 2) * 2);
  const height = Math.max(2, Math.floor((srcH * scale) / 2) * 2);
  return { width, height };
}

async function pickSupportedEncoderConfig(
  width: number,
  height: number,
  bitrateBps: number,
  framerate: number
): Promise<VideoEncoderConfig | null> {
  const VideoEncoderCtor = (globalThis as unknown as { VideoEncoder?: typeof VideoEncoder }).VideoEncoder;
  if (!VideoEncoderCtor) return null;

  const codecCandidates = ['avc1.4d002a', 'avc1.4d001f', 'avc1.640028', 'avc1.42e01e'];
  for (const codec of codecCandidates) {
    for (const hw of ['prefer-hardware', 'no-preference'] as const) {
      try {
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate: bitrateBps,
          framerate,
          bitrateMode: 'variable',
          hardwareAcceleration: hw,
          latencyMode: 'quality',
          avc: { format: 'avc' },
        };
        const sup = await VideoEncoderCtor.isConfigSupported(cfg);
        if (sup.supported) return cfg;
      } catch {
        // Try next profile
      }
    }
  }
  return null;
}

/**
 * Compresses an MP4/MOV file directly in the browser using Hardware GPU WebCodecs
 * (VideoDecoder -> optional OffscreenCanvas scale -> VideoEncoder) + zero-CPU AAC stream copy
 * via pure-TS Fmp4Muxer. Returns null cleanly when input requires FFmpeg fallback.
 */
export async function tryWebCodecsCompressMp4(
  file: File,
  opts: WebCodecsCompressOptions
): Promise<WebCodecsCompressResult | null> {
  if (
    typeof window === 'undefined' ||
    typeof VideoDecoder === 'undefined' ||
    typeof VideoEncoder === 'undefined' ||
    typeof EncodedVideoChunk === 'undefined' ||
    typeof VideoFrame === 'undefined'
  ) {
    return null;
  }

  if (opts.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const parsed = await parseMp4ForWebCodecs(file);
  if (!parsed) return null;

  const { video, audio } = parsed;
  // Require AAC or muteVideo so we don't accidentally drop incompatible audio codecs
  const keepAudio = !opts.muteVideo && Boolean(audio && audio.samples.length > 0);
  const durSec = Math.max(1, video.durationSec || 30);
  const totalKbps = Math.floor((opts.targetSizeMb * 0.90 * 8192) / durSec);
  const approxAudioKbps = keepAudio ? 112 : 0;
  const videoKbps = Math.max(160, Math.min(12000, totalKbps - approxAudioKbps));

  const { width: outW, height: outH } = computeTargetDimensions(
    video.width,
    video.height,
    opts.maxResolution,
    videoKbps
  );
  const needsScale = outW !== video.width || outH !== video.height;
  if (needsScale && typeof OffscreenCanvas === 'undefined') {
    return null;
  }

  const decoderCfg: VideoDecoderConfig = {
    codec: video.codec,
    codedWidth: video.width,
    codedHeight: video.height,
    ...(video.description ? { description: video.description } : {}),
    hardwareAcceleration: 'prefer-hardware',
  };

  let decSup;
  try {
    decSup = await VideoDecoder.isConfigSupported(decoderCfg);
  } catch {
    return null;
  }
  if (!decSup.supported) return null;

  const estFps = Math.max(15, Math.min(60, Math.round(video.samples.length / durSec)));
  const encoderCfg = await pickSupportedEncoderConfig(outW, outH, videoKbps * 1000, estFps);
  if (!encoderCfg) return null;

  const startedAt = performance.now();
  opts.onProgress?.(4);

  const scaleCanvas = needsScale ? new OffscreenCanvas(outW, outH) : null;
  const scaleCtx = scaleCanvas ? scaleCanvas.getContext('2d') : null;
  if (needsScale && !scaleCtx) return null;

  const encodedChunks: Array<{ data: Uint8Array; timestampUs: number; durationUs: number; isKeyframe: boolean }> = [];
  let encoderAvcC: Uint8Array | undefined;
  let fatalErr: Error | null = null;
  let encodedFrames = 0;
  const totalFrames = video.samples.length;

  let encoder!: VideoEncoder;
  let decoder!: VideoDecoder;

  const cleanupCodecs = () => {
    try {
      if (decoder && decoder.state !== 'closed') decoder.close();
    } catch {}
    try {
      if (encoder && encoder.state !== 'closed') encoder.close();
    } catch {}
  };

  const onAbort = () => {
    fatalErr = new DOMException('Aborted', 'AbortError');
    cleanupCodecs();
  };
  opts.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    encoder = new VideoEncoder({
      output: (chunk, metadata) => {
        if (!encoderAvcC && metadata?.decoderConfig?.description) {
          encoderAvcC = new Uint8Array(metadata.decoderConfig.description as ArrayBuffer).slice();
        }
        const buf = new Uint8Array(chunk.byteLength);
        chunk.copyTo(buf);
        encodedChunks.push({
          data: buf,
          timestampUs: chunk.timestamp,
          durationUs: Math.max(1000, chunk.duration || Math.round(1_000_000 / estFps)),
          isKeyframe: chunk.type === 'key',
        });
        encodedFrames++;
        if (encodedFrames % 8 === 0 || encodedFrames === totalFrames) {
          opts.onProgress?.(Math.max(5, Math.min(92, Math.round((encodedFrames / totalFrames) * 88) + 4)));
        }
      },
      error: (err) => {
        fatalErr = err instanceof Error ? err : new Error(String(err));
      },
    });
    encoder.configure(encoderCfg);

    let keyframeCounter = 0;
    const keyInterval = Math.max(30, estFps * 2);

    decoder = new VideoDecoder({
      output: (frame) => {
        if (fatalErr || encoder.state !== 'configured') {
          frame.close();
          return;
        }
        try {
          const isKey = keyframeCounter % keyInterval === 0;
          keyframeCounter++;
          if (needsScale && scaleCanvas && scaleCtx) {
            scaleCtx.drawImage(frame, 0, 0, outW, outH);
            const scaled = new VideoFrame(scaleCanvas, {
              timestamp: frame.timestamp,
              duration: frame.duration ?? Math.round(1_000_000 / estFps),
            });
            frame.close();
            encoder.encode(scaled, { keyFrame: isKey });
            scaled.close();
          } else {
            encoder.encode(frame, { keyFrame: isKey });
            frame.close();
          }
        } catch (err) {
          try {
            frame.close();
          } catch {}
          fatalErr = err instanceof Error ? err : new Error(String(err));
        }
      },
      error: (err) => {
        fatalErr = err instanceof Error ? err : new Error(String(err));
      },
    });
    decoder.configure(decoderCfg);

    // Stream file in bounded batches (~2 MB slices) to keep RAM flat & I/O sequential
    let idx = 0;
    while (idx < video.samples.length) {
      if (fatalErr) throw fatalErr;
      if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

      while (decoder.decodeQueueSize > 8 || encoder.encodeQueueSize > 6) {
        await new Promise((r) => setTimeout(r, 8));
        if (fatalErr) throw fatalErr;
        if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      }

      // Group consecutive nearby samples in one slice when possible
      const batchStartOffset = video.samples[idx].offset;
      let batchEndOffset = batchStartOffset + video.samples[idx].size;
      let batchEndIdx = idx + 1;
      while (
        batchEndIdx < video.samples.length &&
        batchEndIdx - idx < 32 &&
        video.samples[batchEndIdx].offset >= batchStartOffset &&
        video.samples[batchEndIdx].offset + video.samples[batchEndIdx].size - batchStartOffset <= 2 * 1024 * 1024
      ) {
        batchEndOffset = Math.max(
          batchEndOffset,
          video.samples[batchEndIdx].offset + video.samples[batchEndIdx].size
        );
        batchEndIdx++;
      }

      const sliceBytes = new Uint8Array(await file.slice(batchStartOffset, batchEndOffset).arrayBuffer());
      for (let j = idx; j < batchEndIdx; j++) {
        const s = video.samples[j];
        const relStart = s.offset - batchStartOffset;
        const payload = sliceBytes.subarray(relStart, relStart + s.size);
        decoder.decode(
          new EncodedVideoChunk({
            type: s.isKeyframe ? 'key' : 'delta',
            timestamp: s.dtsUs,
            duration: s.durationUs,
            data: payload,
          })
        );
      }
      idx = batchEndIdx;
    }

    await decoder.flush();
    await encoder.flush();
    if (fatalErr) throw fatalErr;
    if (encodedChunks.length < Math.max(1, Math.floor(totalFrames * 0.85))) {
      return null;
    }

    opts.onProgress?.(94);

    // Mux H.264 encoded samples + optional copy of AAC audio via pure-TS Fmp4Muxer
    const videoTimescale = 90000;
    const vTrackCfg: VideoTrackConfig = {
      trackId: 1,
      codec: encoderCfg.codec,
      width: outW,
      height: outH,
      timescale: videoTimescale,
      sps: encoderAvcC,
      rawAvcC: encoderAvcC,
    };
    const aTrackCfg: AudioTrackConfig | undefined = keepAudio && audio
      ? {
          trackId: 2,
          codec: 'mp4a.40.2',
          channelCount: audio.channelCount,
          sampleRate: audio.sampleRate,
          timescale: audio.timescale,
          audioSpecificConfig: audio.audioSpecificConfig,
        }
      : undefined;

    const muxer = new Fmp4Muxer(vTrackCfg, aTrackCfg);
    const outParts: Uint8Array[] = [muxer.generateInitSegment().slice()];

    const videoMediaSamples: MediaSample[] = encodedChunks.map((c) => {
      const ts = Math.max(0, Math.round((c.timestampUs * videoTimescale) / 1_000_000));
      const dur = Math.max(1, Math.round((c.durationUs * videoTimescale) / 1_000_000));
      return {
        trackId: 1,
        type: 'video',
        data: c.data,
        pts: ts,
        dts: ts,
        duration: dur,
        isKeyframe: c.isKeyframe,
        timescale: videoTimescale,
      };
    });

    const audioMediaSamples: MediaSample[] = [];
    if (keepAudio && audio) {
      let aIdx = 0;
      while (aIdx < audio.samples.length) {
        const aStart = audio.samples[aIdx].offset;
        let aEnd = aStart + audio.samples[aIdx].size;
        let aEndIdx = aIdx + 1;
        while (
          aEndIdx < audio.samples.length &&
          audio.samples[aEndIdx].offset >= aStart &&
          audio.samples[aEndIdx].offset + audio.samples[aEndIdx].size - aStart <= 2 * 1024 * 1024
        ) {
          aEnd = Math.max(aEnd, audio.samples[aEndIdx].offset + audio.samples[aEndIdx].size);
          aEndIdx++;
        }
        const aSlice = new Uint8Array(await file.slice(aStart, aEnd).arrayBuffer());
        for (let k = aIdx; k < aEndIdx; k++) {
          const as = audio.samples[k];
          const rel = as.offset - aStart;
          const ts = Math.max(0, Math.round((as.ptsUs * audio.timescale) / 1_000_000));
          const dur = Math.max(1, Math.round((as.durationUs * audio.timescale) / 1_000_000));
          audioMediaSamples.push({
            trackId: 2,
            type: 'audio',
            data: aSlice.slice(rel, rel + as.size),
            pts: ts,
            dts: ts,
            duration: dur,
            isKeyframe: true,
            timescale: audio.timescale,
          });
        }
        aIdx = aEndIdx;
      }
    }

    // Interleave cleanly in ~1.5-second fragments
    let vi = 0;
    let ai = 0;
    while (vi < videoMediaSamples.length || ai < audioMediaSamples.length) {
      const fragV: MediaSample[] = [];
      const fragA: MediaSample[] = [];
      let fragDurUs = 0;
      const startVUs = vi < encodedChunks.length ? encodedChunks[vi].timestampUs : Number.MAX_SAFE_INTEGER;
      while (vi < videoMediaSamples.length && (fragDurUs < 1_500_000 || !videoMediaSamples[vi].isKeyframe)) {
        fragV.push(videoMediaSamples[vi]);
        fragDurUs += encodedChunks[vi].durationUs;
        vi++;
        if (vi < videoMediaSamples.length && videoMediaSamples[vi].isKeyframe && fragDurUs >= 1_200_000) {
          break;
        }
      }
      const cutoffUs = vi < encodedChunks.length ? encodedChunks[vi].timestampUs : Number.MAX_SAFE_INTEGER;
      while (ai < audioMediaSamples.length && (audio!.samples[ai].ptsUs < cutoffUs || vi >= videoMediaSamples.length)) {
        fragA.push(audioMediaSamples[ai]);
        ai++;
      }
      if (fragV.length > 0 || fragA.length > 0) {
        const frag = muxer.generateFragment(fragV, fragA);
        outParts.push(frag.slice());
      } else if (startVUs === Number.MAX_SAFE_INTEGER) {
        break;
      }
    }

    const blob = new Blob(outParts as BlobPart[], { type: 'video/mp4' });
    if (blob.size < 1024) return null;
    opts.onProgress?.(100);
    const stem = file.name.replace(/\.[^.]+$/, '') || 'compressed';
    return {
      blob,
      filename: `${stem}-${opts.targetSizeMb}mb.mp4`,
      sizeBytes: blob.size,
      elapsedMs: Math.round(performance.now() - startedAt),
      width: outW,
      height: outH,
      videoKbps,
      engine: 'webcodecs-gpu',
    };
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    return null;
  } finally {
    opts.signal?.removeEventListener('abort', onAbort);
    cleanupCodecs();
    if (scaleCanvas) {
      scaleCanvas.width = 0;
      scaleCanvas.height = 0;
    }
  }
}
