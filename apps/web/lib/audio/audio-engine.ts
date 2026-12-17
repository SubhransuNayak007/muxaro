import { FFmpegWorkerClient } from '../ffmpeg/ffmpeg-client.ts';
import { tryLoopbackNativeMedia } from '../media/loopback-native.ts';
import { Fmp4Muxer } from '../stream-engine/fmp4.ts';
import { sanitizeFilenameStem } from '../pdf/errors.ts';

export type AudioExportFormat = 'wav' | 'mp3' | 'flac' | 'aac' | 'ogg';

export type StemMode =
  | 'none'
  | 'vocals-center'
  | 'instrumental-sides'
  | 'drums-bass-low'
  | 'high-air';

export const EQ_BANDS_HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export interface AudioSilenceRegion {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface AudioWaveformAnalysis {
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakLinear: number;
  peakDb: number;
  rmsDb: number;
  peaks: number[];
  rms: number[];
  silenceRegions: AudioSilenceRegion[];
}

export interface AudioDspOptions {
  trimStartSec?: number;
  trimEndSec?: number;
  gainDb?: number;
  normalizeTargetDb?: number | null;
  fadeInSec?: number;
  fadeOutSec?: number;
  eqGainsDb?: number[];
  compressorEnabled?: boolean;
  compThresholdDb?: number;
  compRatio?: number;
  denoiseVoice?: boolean;
  humFreqHz?: 50 | 60;
  reverse?: boolean;
  playbackRate?: number;
  stemMode?: StemMode;
  pitchSemitones?: number;
  reverbMix?: number;
  reverbDecaySec?: number;
  delayMs?: number;
  delayFeedback?: number;
  stereoWidth?: number;
  noiseGateThresholdDb?: number | null;
  spatial8dHz?: number;
}

export interface AudioExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  elapsedMs: number;
  summary: string;
}

function getAudioContextClass(): typeof AudioContext {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }
  return Ctx;
}

export async function decodeAudioFile(
  file: File,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<AudioBuffer> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  onProgress?.(10);
  const Ctx = getAudioContextClass();
  const ctx = new Ctx();
  try {
    // Native Web Audio decode handles MP3/AAC/FLAC/WAV asynchronously in C++ threads up to ~120 MB
    const bypassMainDecode = file.size > 120 * 1024 * 1024;
    if (!bypassMainDecode) {
      try {
        const rawBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(rawBuf);
        onProgress?.(35);
        return decoded;
      } catch {
        // Fall through to off-thread FFmpeg worker audio extraction
      }
    }

    const client = FFmpegWorkerClient.getInstance();
    await client.init();
    const inputExt = file.name.split('.').pop()?.toLowerCase() || 'bin';
    const inName = `decode_in.${inputExt}`;
    const res = await client.runTask({
      action: 'exec',
      inputFiles: [{ name: inName, data: file }],
      args: ['-y', '-i', inName, '-vn', '-c:a', 'pcm_s16le', '-ac', '2', '-ar', '44100', 'decoded.wav'],
      outputFileName: 'decoded.wav',
      outputMimeType: 'audio/wav',
      signal,
    });
    const wavArr = await res.blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(wavArr);
    onProgress?.(35);
    return decoded;
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function detectAudioSilenceRegions(
  buffer: AudioBuffer,
  options?: { thresholdDb?: number; minSilenceSec?: number }
): AudioSilenceRegion[] {
  const thresholdDb = options?.thresholdDb ?? -40;
  const minSilenceSec = options?.minSilenceSec ?? 0.45;
  const thresholdLinear = Math.pow(10, thresholdDb / 20);
  const sr = buffer.sampleRate;
  const winSamples = Math.max(256, Math.floor(sr * 0.025)); // 25ms window
  const channelData: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c += 1) {
    channelData.push(buffer.getChannelData(c));
  }

  const regions: AudioSilenceRegion[] = [];
  let silenceStartSample: number | null = null;

  for (let i = 0; i < buffer.length; i += winSamples) {
    const end = Math.min(buffer.length, i + winSamples);
    let sumSq = 0;
    let count = 0;
    for (let s = i; s < end; s += 1) {
      let sample = 0;
      for (let c = 0; c < channelData.length; c += 1) {
        sample += channelData[c][s];
      }
      sample /= channelData.length;
      sumSq += sample * sample;
      count += 1;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    if (rms < thresholdLinear) {
      if (silenceStartSample === null) silenceStartSample = i;
    } else if (silenceStartSample !== null) {
      const startSec = silenceStartSample / sr;
      const endSec = i / sr;
      if (endSec - startSec >= minSilenceSec) {
        regions.push({
          startSec: Number(startSec.toFixed(3)),
          endSec: Number(endSec.toFixed(3)),
          durationSec: Number((endSec - startSec).toFixed(3)),
        });
      }
      silenceStartSample = null;
    }
  }

  if (silenceStartSample !== null) {
    const startSec = silenceStartSample / sr;
    const endSec = buffer.length / sr;
    if (endSec - startSec >= minSilenceSec) {
      regions.push({
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(endSec.toFixed(3)),
        durationSec: Number((endSec - startSec).toFixed(3)),
      });
    }
  }

  return regions;
}

export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  bars = 160,
  silenceThresholdDb = -40,
  minSilenceSec = 0.45
): AudioWaveformAnalysis {
  const chCount = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  const step = Math.max(1, Math.floor(totalSamples / bars));
  const peaks: number[] = [];
  const rmsBars: number[] = [];

  const chData: Float32Array[] = [];
  for (let c = 0; c < chCount; c += 1) chData.push(buffer.getChannelData(c));

  let globalPeak = 0;
  let globalSq = 0;
  let globalCount = 0;

  for (let b = 0; b < bars; b += 1) {
    const start = b * step;
    const end = b === bars - 1 ? totalSamples : Math.min(totalSamples, start + step);
    let maxVal = 0;
    let sumSq = 0;
    let cnt = 0;
    const stride = Math.max(1, Math.floor((end - start) / 256));
    for (let s = start; s < end; s += stride) {
      let mixed = 0;
      for (let c = 0; c < chCount; c += 1) {
        const v = Math.abs(chData[c][s]);
        if (v > maxVal) maxVal = v;
        mixed += chData[c][s];
      }
      mixed /= chCount;
      sumSq += mixed * mixed;
      cnt += 1;
    }
    if (maxVal > globalPeak) globalPeak = maxVal;
    globalSq += sumSq;
    globalCount += cnt;
    peaks.push(maxVal);
    rmsBars.push(cnt > 0 ? Math.sqrt(sumSq / cnt) : 0);
  }

  const globalRms = globalCount > 0 ? Math.sqrt(globalSq / globalCount) : 0;
  const toDb = (lin: number) => (lin > 1e-6 ? Number((20 * Math.log10(lin)).toFixed(1)) : -96);

  return {
    durationSec: Number(buffer.duration.toFixed(3)),
    sampleRate: buffer.sampleRate,
    channels: chCount,
    peakLinear: globalPeak,
    peakDb: toDb(globalPeak),
    rmsDb: toDb(globalRms),
    peaks,
    rms: rmsBars,
    silenceRegions: detectAudioSilenceRegions(buffer, {
      thresholdDb: silenceThresholdDb,
      minSilenceSec,
    }),
  };
}

export function createStandaloneAudioBuffer(
  channels: number,
  length: number,
  sampleRate: number
): AudioBuffer {
  if (typeof OfflineAudioContext !== 'undefined') {
    const ctx = new OfflineAudioContext(channels, Math.max(1, length), sampleRate);
    return ctx.createBuffer(channels, Math.max(1, length), sampleRate);
  }
  const Ctx = getAudioContextClass();
  const ctx = new Ctx();
  const buf = ctx.createBuffer(channels, Math.max(1, length), sampleRate);
  void ctx.close().catch(() => {});
  return buf;
}

export function removeSilenceFromBuffer(
  source: AudioBuffer,
  silenceRegions: AudioSilenceRegion[],
  paddingSec = 0.06
): AudioBuffer {
  if (!silenceRegions.length) return source;
  const sr = source.sampleRate;
  const keepSpans: Array<{ start: number; end: number }> = [];
  let cursor = 0;

  for (const reg of silenceRegions) {
    const cutStart = Math.min(source.length, Math.max(cursor, Math.floor((reg.startSec + paddingSec) * sr)));
    const cutEnd = Math.min(source.length, Math.max(cutStart, Math.floor((reg.endSec - paddingSec) * sr)));
    if (cutStart > cursor) {
      keepSpans.push({ start: cursor, end: cutStart });
    }
    cursor = Math.max(cursor, cutEnd);
  }
  if (cursor < source.length) {
    keepSpans.push({ start: cursor, end: source.length });
  }

  const totalOut = keepSpans.reduce((sum, s) => sum + (s.end - s.start), 0);
  if (totalOut <= 0) return source;

  const out = createStandaloneAudioBuffer(source.numberOfChannels, totalOut, sr);
  const fadeSamples = Math.min(256, Math.floor(0.005 * sr));

  for (let c = 0; c < source.numberOfChannels; c += 1) {
    const srcArr = source.getChannelData(c);
    const dstArr = out.getChannelData(c);
    let offset = 0;
    for (let idx = 0; idx < keepSpans.length; idx += 1) {
      const span = keepSpans[idx];
      const len = span.end - span.start;
      dstArr.set(srcArr.subarray(span.start, span.end), offset);
      // Micro click-free ramp at segment joins
      if (idx > 0) {
        const ramp = Math.min(fadeSamples, Math.floor(len / 2));
        for (let f = 0; f < ramp; f += 1) {
          dstArr[offset + f] *= f / ramp;
        }
      }
      if (idx < keepSpans.length - 1) {
        const ramp = Math.min(fadeSamples, Math.floor(len / 2));
        for (let f = 0; f < ramp; f += 1) {
          dstArr[offset + len - 1 - f] *= f / ramp;
        }
      }
      offset += len;
    }
  }
  return out;
}

function applyNoiseGateInPlace(channels: Float32Array[], sr: number, thresholdDb: number) {
  const thresh = Math.pow(10, thresholdDb / 20);
  const atk = Math.exp(-1 / (0.008 * sr));
  const rel = Math.exp(-1 / (0.09 * sr));
  const holdSamples = Math.floor(0.06 * sr);
  const len = channels[0]?.length ?? 0;
  let env = 0;
  let gain = 1;
  let hold = 0;
  for (let i = 0; i < len; i += 1) {
    let peak = 0;
    for (let c = 0; c < channels.length; c += 1) {
      const a = Math.abs(channels[c][i]);
      if (a > peak) peak = a;
    }
    env = peak > env ? atk * env + (1 - atk) * peak : rel * env + (1 - rel) * peak;
    if (env >= thresh) {
      hold = holdSamples;
      gain += (1 - gain) * 0.15;
    } else if (hold > 0) {
      hold -= 1;
    } else {
      gain += (0.04 - gain) * 0.04;
    }
    for (let c = 0; c < channels.length; c += 1) channels[c][i] *= gain;
  }
}

function shiftPcmPitchPreserveDuration(input: Float32Array, semitones: number, sr: number): Float32Array {
  const factor = Math.pow(2, semitones / 12);
  if (Math.abs(factor - 1) < 0.005) return input;
  const winSize = 2048;
  const hopIn = 256;
  const hopOut = Math.max(64, Math.round(hopIn * factor));
  const stretchedLen = Math.max(1, Math.floor((input.length / hopIn) * hopOut));
  const stretched = new Float32Array(stretchedLen);
  const weight = new Float32Array(stretchedLen);
  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i += 1) hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));

  let inPos = 0;
  let outPos = 0;
  while (inPos + winSize < input.length && outPos + winSize < stretchedLen) {
    for (let k = 0; k < winSize; k += 1) {
      const w = hann[k];
      stretched[outPos + k] += input[inPos + k] * w;
      weight[outPos + k] += w;
    }
    inPos += hopIn;
    outPos += hopOut;
  }
  for (let i = 0; i < stretchedLen; i += 1) {
    if (weight[i] > 1e-4) stretched[i] /= weight[i];
  }

  // Resample stretched back to input.length at exact sr so duration stays unchanged
  const out = new Float32Array(input.length);
  const ratio = (stretchedLen - 1) / Math.max(1, input.length - 1);
  for (let i = 0; i < out.length; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = stretched[idx] ?? 0;
    const b = stretched[Math.min(stretchedLen - 1, idx + 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  void sr;
  return out;
}

function createSyntheticImpulseResponse(ctx: OfflineAudioContext, decaySec: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(512, Math.floor(sr * Math.min(5, Math.max(0.3, decaySec))));
  const ir = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c += 1) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.4);
      d[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return ir;
}

export function estimateAudioBpmAndLoudness(buffer: AudioBuffer): {
  peakDb: number;
  rmsDb: number;
  approxLufs: number;
  dynamicRangeDb: number;
  estimatedBpm: number;
} {
  const ch = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  let maxPeak = 0;
  let sumSq = 0;
  for (let i = 0; i < ch.length; i += 1) {
    const a = Math.abs(ch[i]);
    if (a > maxPeak) maxPeak = a;
    sumSq += ch[i] * ch[i];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, ch.length));
  const peakDb = 20 * Math.log10(Math.max(1e-5, maxPeak));
  const rmsDb = 20 * Math.log10(Math.max(1e-5, rms));
  const approxLufs = Number((rmsDb - 0.691).toFixed(1));
  const dynamicRangeDb = Number(Math.max(0, peakDb - rmsDb).toFixed(1));

  // Onset energy envelope @ 100 Hz frames for BPM estimation (60..180 BPM)
  const frameHz = 100;
  const step = Math.max(1, Math.floor(sr / frameHz));
  const frames = Math.floor(ch.length / step);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) {
    let e = 0;
    const base = f * step;
    for (let k = 0; k < step && base + k < ch.length; k += 1) e += Math.abs(ch[base + k]);
    env[f] = e / step;
  }
  let bestLag = Math.round((60 * frameHz) / 120);
  let bestCorr = -Infinity;
  const minLag = Math.round((60 * frameHz) / 180);
  const maxLag = Math.round((60 * frameHz) / 60);
  for (let lag = minLag; lag <= maxLag && lag < frames; lag += 1) {
    let corr = 0;
    for (let i = 0; i < Math.min(2000, frames - lag); i += 1) corr += env[i] * env[i + lag];
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  const estimatedBpm = Math.round((60 * frameHz) / Math.max(1, bestLag));

  return {
    peakDb: Number(peakDb.toFixed(1)),
    rmsDb: Number(rmsDb.toFixed(1)),
    approxLufs,
    dynamicRangeDb,
    estimatedBpm,
  };
}

export async function processAudioBufferOffline(
  source: AudioBuffer,
  options: AudioDspOptions
): Promise<AudioBuffer> {
  const sr = source.sampleRate;
  const trimStart = Math.max(0, Math.min(source.duration, options.trimStartSec ?? 0));
  const rawEnd = options.trimEndSec ?? source.duration;
  const trimEnd = Math.max(trimStart + 0.05, Math.min(source.duration, rawEnd));

  const startSample = Math.floor(trimStart * sr);
  const endSample = Math.min(source.length, Math.floor(trimEnd * sr));
  const trimmedLen = Math.max(1, endSample - startSample);

  const channels = Math.max(source.numberOfChannels, (options.spatial8dHz ?? 0) > 0 ? 2 : 1);
  let working = createStandaloneAudioBuffer(channels, trimmedLen, sr);

  for (let c = 0; c < channels; c += 1) {
    const src = source.getChannelData(Math.min(c, source.numberOfChannels - 1));
    const dst = working.getChannelData(c);
    dst.set(src.subarray(startSample, startSample + trimmedLen));
  }

  // Pitch shift (duration-preserving OLA)
  if (options.pitchSemitones && Math.abs(options.pitchSemitones) >= 0.25) {
    for (let c = 0; c < channels; c += 1) {
      const shifted = shiftPcmPitchPreserveDuration(working.getChannelData(c), options.pitchSemitones, sr);
      working.getChannelData(c).set(shifted);
    }
  }

  // Smooth Noise Gate
  if (typeof options.noiseGateThresholdDb === 'number') {
    const chArrs = Array.from({ length: channels }, (_, c) => working.getChannelData(c));
    applyNoiseGateInPlace(chArrs, sr, options.noiseGateThresholdDb);
  }

  // M/S Stem Isolation or Stereo Width adjustment
  if (channels >= 2 && ((options.stemMode && options.stemMode !== 'none') || (options.stereoWidth !== undefined && Math.abs(options.stereoWidth - 1) > 0.02))) {
    const chL = working.getChannelData(0);
    const chR = working.getChannelData(1);
    const width = options.stereoWidth ?? 1;
    for (let i = 0; i < trimmedLen; i += 1) {
      const l = chL[i];
      const r = chR[i];
      if (options.stemMode === 'vocals-center') {
        const mid = (l + r) * 0.5;
        chL[i] = mid;
        chR[i] = mid;
      } else if (options.stemMode === 'instrumental-sides') {
        chL[i] = (l - r) * 0.7;
        chR[i] = (r - l) * 0.7;
      } else {
        const mid = (l + r) * 0.5;
        const side = (l - r) * 0.5 * width;
        chL[i] = Math.max(-1, Math.min(1, mid + side));
        chR[i] = Math.max(-1, Math.min(1, mid - side));
      }
    }
  }

  // 8D Spatial Auto-Azimuth Panning (smooth cosine/sine L/R sweep)
  if ((options.spatial8dHz ?? 0) > 0 && channels >= 2) {
    const chL = working.getChannelData(0);
    const chR = working.getChannelData(1);
    const rotHz = options.spatial8dHz!;
    for (let i = 0; i < trimmedLen; i += 1) {
      const ang = (i / sr) * rotHz * Math.PI * 2;
      const pan = (Math.sin(ang) + 1) * 0.5; // 0..1
      const gainL = Math.cos(pan * Math.PI * 0.5);
      const gainR = Math.sin(pan * Math.PI * 0.5);
      const mono = (chL[i] + chR[i]) * 0.7;
      chL[i] = mono * gainL;
      chR[i] = mono * gainR;
    }
  }

  if (options.reverse) {
    for (let c = 0; c < channels; c += 1) {
      const arr = working.getChannelData(c);
      for (let i = 0, j = arr.length - 1; i < j; i += 1, j -= 1) {
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
    }
  }

  const rate = Math.max(0.25, Math.min(3.0, options.playbackRate ?? 1));
  const outLength = Math.max(1, Math.floor(trimmedLen / rate));
  const offline = new OfflineAudioContext(channels, outLength, sr);
  const bufferSource = offline.createBufferSource();
  bufferSource.buffer = working;
  bufferSource.playbackRate.value = rate;

  let head: AudioNode = bufferSource;

  // Stem frequency crossover filter when drums/bass or high-air selected
  if (options.stemMode === 'drums-bass-low') {
    const lp = offline.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    lp.Q.value = 0.85;
    head.connect(lp);
    head = lp;
  } else if (options.stemMode === 'high-air') {
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    hp.Q.value = 0.85;
    head.connect(hp);
    head = hp;
  } else if (options.stemMode === 'vocals-center') {
    const bp = offline.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 0.45;
    head.connect(bp);
    head = bp;
  }

  // Voice De-Noise / Cleanup chain
  if (options.denoiseVoice) {
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 85;
    hp.Q.value = 0.7;

    const notch = offline.createBiquadFilter();
    notch.type = 'notch';
    notch.frequency.value = options.humFreqHz === 50 ? 50 : 60;
    notch.Q.value = 8;

    const presence = offline.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3200;
    presence.Q.value = 1.1;
    presence.gain.value = 2.5;

    const lowShelf = offline.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 160;
    lowShelf.gain.value = -2.0;

    head.connect(hp);
    hp.connect(notch);
    notch.connect(lowShelf);
    lowShelf.connect(presence);
    head = presence;
  }

  // 10-band Parametric Graphic EQ
  const eqGains = options.eqGainsDb || [];
  for (let b = 0; b < EQ_BANDS_HZ.length; b += 1) {
    const db = eqGains[b] ?? 0;
    if (Math.abs(db) >= 0.1) {
      const f = offline.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = EQ_BANDS_HZ[b];
      f.Q.value = 1.25;
      f.gain.value = Math.max(-18, Math.min(18, db));
      head.connect(f);
      head = f;
    }
  }

  // Dynamics Compressor
  if (options.compressorEnabled || options.denoiseVoice) {
    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = options.compThresholdDb ?? (options.denoiseVoice ? -20 : -18);
    comp.knee.value = 12;
    comp.ratio.value = options.compRatio ?? 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.18;
    head.connect(comp);
    head = comp;
  }

  // Echo / Delay FX
  if ((options.delayMs ?? 0) > 10 && (options.delayFeedback ?? 0) > 0.01) {
    const delayNode = offline.createDelay(2.0);
    delayNode.delayTime.value = Math.min(1.5, options.delayMs! / 1000);
    const fb = offline.createGain();
    fb.gain.value = Math.min(0.75, Math.max(0.05, options.delayFeedback!));
    const wetGain = offline.createGain();
    wetGain.gain.value = 0.4;
    const dryGain = offline.createGain();
    dryGain.gain.value = 1.0;
    const sum = offline.createGain();

    head.connect(dryGain);
    dryGain.connect(sum);
    head.connect(delayNode);
    delayNode.connect(fb);
    fb.connect(delayNode);
    delayNode.connect(wetGain);
    wetGain.connect(sum);
    head = sum;
  }

  // Studio Convolution Reverb FX
  if ((options.reverbMix ?? 0) > 0.01) {
    const conv = offline.createConvolver();
    conv.buffer = createSyntheticImpulseResponse(offline, options.reverbDecaySec ?? 1.8);
    const wet = offline.createGain();
    wet.gain.value = Math.min(0.85, Math.max(0, options.reverbMix!));
    const dry = offline.createGain();
    dry.gain.value = 1 - wet.gain.value * 0.35;
    const mixNode = offline.createGain();
    head.connect(dry);
    dry.connect(mixNode);
    head.connect(conv);
    conv.connect(wet);
    wet.connect(mixNode);
    head = mixNode;
  }

  // Gain + Fade In / Fade Out Envelope
  const gainNode = offline.createGain();
  const baseGain = options.gainDb ? Math.pow(10, options.gainDb / 20) : 1;
  const renderedDurSec = outLength / sr;
  const fadeIn = Math.min(renderedDurSec * 0.45, Math.max(0, options.fadeInSec ?? 0));
  const fadeOut = Math.min(renderedDurSec * 0.45, Math.max(0, options.fadeOutSec ?? 0));

  gainNode.gain.setValueAtTime(fadeIn > 0.005 ? 0 : baseGain, 0);
  if (fadeIn > 0.005) {
    gainNode.gain.linearRampToValueAtTime(baseGain, fadeIn);
  }
  if (fadeOut > 0.005) {
    const fadeOutStart = Math.max(fadeIn, renderedDurSec - fadeOut);
    gainNode.gain.setValueAtTime(baseGain, fadeOutStart);
    gainNode.gain.linearRampToValueAtTime(0, renderedDurSec);
  }

  head.connect(gainNode);
  gainNode.connect(offline.destination);

  bufferSource.start(0);
  working = await offline.startRendering();

  // Exact Peak Normalization Pass
  if (typeof options.normalizeTargetDb === 'number') {
    let maxPeak = 0;
    for (let c = 0; c < working.numberOfChannels; c += 1) {
      const arr = working.getChannelData(c);
      for (let i = 0; i < arr.length; i += 1) {
        const a = Math.abs(arr[i]);
        if (a > maxPeak) maxPeak = a;
      }
    }
    if (maxPeak > 1e-5) {
      const targetLin = Math.pow(10, Math.min(-0.1, options.normalizeTargetDb) / 20);
      const scale = targetLin / maxPeak;
      for (let c = 0; c < working.numberOfChannels; c += 1) {
        const arr = working.getChannelData(c);
        for (let i = 0; i < arr.length; i += 1) {
          arr[i] = Math.max(-1, Math.min(1, arr[i] * scale));
        }
      }
    }
  }

  return working;
}

export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataLength = buffer.length * blockAlign;
  const ab = new ArrayBuffer(44 + dataLength);
  const view = new DataView(ab);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) channels.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < buffer.length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([ab], { type: 'audio/wav' });
}

export async function exportAudioBuffer(
  buffer: AudioBuffer,
  baseName: string,
  format: AudioExportFormat,
  opts?: {
    bitrateKbps?: number;
    metadata?: { title?: string; artist?: string; album?: string; comment?: string };
    suffix?: string;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }
): Promise<AudioExportResult> {
  const t0 = performance.now();
  opts?.onProgress?.(50);
  const wavBlob = encodeAudioBufferToWavBlob(buffer);
  const stem = sanitizeFilenameStem(baseName);
  const suffix = opts?.suffix ? `-${opts.suffix}` : '-edited';
  const hasTags = Boolean(
    opts?.metadata &&
      (opts.metadata.title?.trim() || opts.metadata.artist?.trim() || opts.metadata.album?.trim() || opts.metadata.comment?.trim())
  );

  if (format === 'wav' && !hasTags) {
    const fileName = `${stem}${suffix}.wav`;
    opts?.onProgress?.(100);
    return {
      blob: wavBlob,
      url: URL.createObjectURL(wavBlob),
      fileName,
      mimeType: 'audio/wav',
      sizeBytes: wavBlob.size,
      durationSec: Number(buffer.duration.toFixed(2)),
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      summary: `Exported lossless WAV (${buffer.sampleRate} Hz, ${buffer.numberOfChannels}ch, ${buffer.duration.toFixed(1)}s)`,
    };
  }

  const outExt = format === 'aac' ? 'm4a' : format;
  const outName = `${stem}${suffix}.${outExt}`;
  const mimeMap: Record<AudioExportFormat, string> = {
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    flac: 'audio/flac',
    aac: 'audio/mp4',
    ogg: 'audio/ogg',
  };

  // Fast Path A: Loopback native multi-core FFmpeg (~120-350ms instead of 10-30s WASM)
  const nativeAudio = await tryLoopbackNativeMedia(
    wavBlob,
    `${stem}${suffix}.wav`,
    {
      tool: 'audio_encode',
      targetFormat: format,
      bitrateKbps: String(opts?.bitrateKbps ?? 192),
      durationSec: String(Math.max(0.5, buffer.duration)),
      ...(opts?.metadata?.title?.trim() ? { metaTitle: opts.metadata.title.trim() } : {}),
      ...(opts?.metadata?.artist?.trim() ? { metaArtist: opts.metadata.artist.trim() } : {}),
      ...(opts?.metadata?.album?.trim() ? { metaAlbum: opts.metadata.album.trim() } : {}),
      ...(opts?.metadata?.comment?.trim() ? { metaComment: opts.metadata.comment.trim() } : {}),
    },
    outExt,
    mimeMap[format],
    (pct) => opts?.onProgress?.(Math.min(98, 50 + Math.round(pct * 0.48))),
    opts?.signal
  );
  if (nativeAudio) {
    opts?.onProgress?.(100);
    return {
      blob: nativeAudio.blob,
      url: nativeAudio.url,
      fileName: outName,
      mimeType: mimeMap[format],
      sizeBytes: nativeAudio.sizeBytes,
      durationSec: Number(buffer.duration.toFixed(2)),
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      summary: `Exported ${format.toUpperCase()} (${buffer.duration.toFixed(1)}s, ${(nativeAudio.sizeBytes / 1024).toFixed(0)} KB)`,
    };
  }

  // Fast Path B: Browser WebCodecs hardware AudioEncoder for AAC/M4A (0 WASM, ~60ms)
  if (
    format === 'aac' &&
    !hasTags &&
    typeof window !== 'undefined' &&
    typeof AudioEncoder === 'function' &&
    typeof AudioData === 'function'
  ) {
    try {
      const bitrate = (opts?.bitrateKbps ?? 192) * 1000;
      const cfg: AudioEncoderConfig = {
        codec: 'mp4a.40.2',
        numberOfChannels: Math.min(2, Math.max(1, buffer.numberOfChannels)),
        sampleRate: buffer.sampleRate,
        bitrate,
      };
      const sup = await AudioEncoder.isConfigSupported(cfg);
      if (sup.supported) {
        const aChunks: Array<{ data: Uint8Array; pts: number; duration: number }> = [];
        let asc: Uint8Array | undefined;
        let encErr: Error | null = null;
        const ae = new AudioEncoder({
          output: (chunk, meta) => {
            if (!asc && meta?.decoderConfig?.description) {
              asc = new Uint8Array(meta.decoderConfig.description as ArrayBuffer).slice();
            }
            const raw = new Uint8Array(chunk.byteLength);
            chunk.copyTo(raw);
            aChunks.push({
              data: raw,
              pts: Math.max(0, Math.round((chunk.timestamp * buffer.sampleRate) / 1_000_000)),
              duration: Math.max(1024, Math.round(((chunk.duration || 21333) * buffer.sampleRate) / 1_000_000)),
            });
          },
          error: (e) => {
            encErr = e instanceof Error ? e : new Error(String(e));
          },
        });
        ae.configure(cfg);
        const chCount = cfg.numberOfChannels;
        const framesPerChunk = 4096;
        const channelsData = Array.from({ length: chCount }, (_, c) =>
          buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1))
        );
        for (let off = 0; off < buffer.length; off += framesPerChunk) {
          if (encErr || opts?.signal?.aborted) break;
          const n = Math.min(framesPerChunk, buffer.length - off);
          const planar = new Float32Array(n * chCount);
          for (let c = 0; c < chCount; c += 1) {
            planar.set(channelsData[c].subarray(off, off + n), c * n);
          }
          const ad = new AudioData({
            format: 'f32-planar',
            sampleRate: buffer.sampleRate,
            numberOfFrames: n,
            numberOfChannels: chCount,
            timestamp: Math.round((off / buffer.sampleRate) * 1_000_000),
            data: planar,
          });
          ae.encode(ad);
          ad.close();
        }
        await ae.flush();
        ae.close();
        if (!encErr && aChunks.length > 0) {
          const muxer = new Fmp4Muxer(undefined, {
            trackId: 2,
            codec: 'mp4a.40.2',
            channelCount: chCount,
            sampleRate: buffer.sampleRate,
            timescale: buffer.sampleRate,
            audioSpecificConfig: asc,
          });
          const samples = aChunks.map((c) => ({
            trackId: 2,
            type: 'audio' as const,
            data: c.data,
            pts: c.pts,
            dts: c.pts,
            duration: c.duration,
            isKeyframe: true,
            timescale: buffer.sampleRate,
          }));
          const m4aBlob = new Blob(
            [muxer.generateInitSegment().slice(), muxer.generateFragment([], samples).slice()],
            { type: 'audio/mp4' }
          );
          opts?.onProgress?.(100);
          return {
            blob: m4aBlob,
            url: URL.createObjectURL(m4aBlob),
            fileName: outName,
            mimeType: 'audio/mp4',
            sizeBytes: m4aBlob.size,
            durationSec: Number(buffer.duration.toFixed(2)),
            elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
            summary: `Exported M4A AAC via WebCodecs (${buffer.duration.toFixed(1)}s, ${(m4aBlob.size / 1024).toFixed(0)} KB)`,
          };
        }
      }
    } catch (wcErr) {
      if ((wcErr as Error)?.name === 'AbortError') throw wcErr;
    }
  }

  const client = FFmpegWorkerClient.getInstance();
  await client.init();
  const bitrate = `${opts?.bitrateKbps ?? 192}k`;
  const args: string[] = ['-y', '-i', 'master.wav'];

  if (format === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', bitrate);
  else if (format === 'flac') args.push('-c:a', 'flac');
  else if (format === 'aac') args.push('-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart');
  else if (format === 'ogg') args.push('-c:a', 'libvorbis', '-b:a', bitrate);
  else args.push('-c:a', 'pcm_s16le');

  if (opts?.metadata?.title?.trim()) args.push('-metadata', `title=${opts.metadata.title.trim()}`);
  if (opts?.metadata?.artist?.trim()) args.push('-metadata', `artist=${opts.metadata.artist.trim()}`);
  if (opts?.metadata?.album?.trim()) args.push('-metadata', `album=${opts.metadata.album.trim()}`);
  if (opts?.metadata?.comment?.trim()) args.push('-metadata', `comment=${opts.metadata.comment.trim()}`);
  args.push(outName);

  const ffmpegRes = await client.runTask({
    action: 'exec',
    inputFiles: [{ name: 'master.wav', data: wavBlob }],
    args,
    outputFileName: outName,
    outputMimeType: mimeMap[format],
    durationSec: buffer.duration,
    signal: opts?.signal,
    onProgress: (p) => opts?.onProgress?.(Math.min(98, 55 + Math.round(p.percent * 0.43))),
  });

  opts?.onProgress?.(100);
  return {
    blob: ffmpegRes.blob,
    url: ffmpegRes.url,
    fileName: outName,
    mimeType: mimeMap[format],
    sizeBytes: ffmpegRes.sizeBytes,
    durationSec: Number(buffer.duration.toFixed(2)),
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    summary: `Exported ${format.toUpperCase()} (${buffer.duration.toFixed(1)}s, ${(ffmpegRes.sizeBytes / 1024).toFixed(0)} KB)`,
  };
}

export async function joinAudioFilesAndExport(
  files: File[],
  format: AudioExportFormat,
  crossfadeSec = 0,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<AudioExportResult> {
  if (files.length < 2) throw new Error('Select at least 2 audio files to join.');
  const buffers: AudioBuffer[] = new Array(files.length);
  const BATCH = 3;
  for (let start = 0; start < files.length; start += BATCH) {
    const chunk = files.slice(start, start + BATCH);
    const decoded = await Promise.all(chunk.map((f) => decodeAudioFile(f, undefined, signal)));
    for (let k = 0; k < decoded.length; k += 1) buffers[start + k] = decoded[k];
    onProgress?.(Math.round((Math.min(files.length, start + BATCH) / files.length) * 40));
  }

  const targetSr = buffers[0].sampleRate;
  const maxCh = Math.max(...buffers.map((b) => b.numberOfChannels));
  const resampled: AudioBuffer[] = [];

  for (const buf of buffers) {
    if (buf.sampleRate === targetSr && buf.numberOfChannels === maxCh) {
      resampled.push(buf);
    } else {
      const len = Math.max(1, Math.floor(buf.duration * targetSr));
      const off = new OfflineAudioContext(maxCh, len, targetSr);
      const src = off.createBufferSource();
      src.buffer = buf;
      src.connect(off.destination);
      src.start(0);
      resampled.push(await off.startRendering());
    }
  }

  const cfSamples = Math.max(0, Math.floor(crossfadeSec * targetSr));
  let totalSamples = 0;
  for (let i = 0; i < resampled.length; i += 1) {
    totalSamples += resampled[i].length;
    if (i > 0) totalSamples -= Math.min(cfSamples, Math.floor(resampled[i].length / 2), Math.floor(resampled[i - 1].length / 2));
  }

  const joined = createStandaloneAudioBuffer(maxCh, Math.max(1, totalSamples), targetSr);
  let cursor = 0;
  for (let idx = 0; idx < resampled.length; idx += 1) {
    const b = resampled[idx];
    const overlap =
      idx > 0
        ? Math.min(cfSamples, Math.floor(b.length / 2), Math.floor(resampled[idx - 1].length / 2))
        : 0;
    const writeStart = Math.max(0, cursor - overlap);
    for (let c = 0; c < maxCh; c += 1) {
      const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
      const dst = joined.getChannelData(c);
      for (let s = 0; s < b.length; s += 1) {
        if (s < overlap && overlap > 0) {
          const wIn = s / overlap;
          const wOut = 1 - wIn;
          dst[writeStart + s] = dst[writeStart + s] * wOut + src[s] * wIn;
        } else {
          dst[writeStart + s] = src[s];
        }
      }
    }
    cursor = writeStart + b.length;
  }

  return exportAudioBuffer(joined, files[0].name, format, {
    suffix: 'joined',
    onProgress: (p) => onProgress?.(40 + Math.round(p * 0.6)),
    signal,
  });
}
