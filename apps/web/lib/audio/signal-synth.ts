export interface SignalToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  mode:
    | 'tone'
    | 'noise'
    | 'sweep'
    | 'binaural'
    | 'dtmf'
    | 'metronome'
    | 'spectrogram'
    | 'stereo'
    | 'video-sheet'
    | 'dsp-speed'
    | 'dsp-tempo'
    | 'dsp-pitch'
    | 'dsp-reverse'
    | 'dsp-normalize'
    | 'dsp-trim'
    | 'dsp-volume'
    | 'dsp-fade'
    | 'dsp-waveform'
    | 'dsp-joiner'
    | 'drum-machine'
    | 'ear-training'
    | 'spatial-8d'
    | 'bpm-loudness';
}

export const SIGNAL_TOOL_SPECS: ReadonlyArray<SignalToolSpec> = [
  { slug: 'tone-generator', title: 'Wave Tone Generator', description: 'Synthesize sine, square, sawtooth and triangle waveforms at any frequency locally.', tag: 'Tone Synth', mode: 'tone' },
  { slug: 'noise-generator', title: 'White / Pink / Brown Noise', description: 'Generate steady acoustic noise colors for sleep, masking and speaker testing.', tag: 'Noise', mode: 'noise' },
  { slug: 'frequency-sweep', title: 'Frequency Sweep Chirp', description: 'Generate linear or logarithmic frequency sweeps (20 Hz – 20 kHz) to test speakers.', tag: 'Sweep', mode: 'sweep' },
  { slug: 'binaural-beats', title: 'Binaural Beats Generator', description: 'Synthesize left/right carrier detuned stereo frequencies for headphones.', tag: 'Binaural', mode: 'binaural' },
  { slug: 'dtmf-generator', title: 'DTMF Telephone Tone Generator', description: 'Synthesize dual-tone multi-frequency phone keypad tones for dialed sequences.', tag: 'DTMF', mode: 'dtmf' },
  { slug: 'metronome', title: 'Precision Audio Metronome', description: 'Steady tempo clicks with downbeat accent from 30 to 260 BPM.', tag: 'Metronome', mode: 'metronome' },
  { slug: 'audio-spectrogram', title: 'FFT Frequency Spectrogram', description: 'Visualize frequency intensity over time and detect dominant pitch locally.', tag: 'Spectrogram', mode: 'spectrogram' },
  { slug: 'stereo-to-mono', title: 'Stereo ⇄ Mono & Channel Mixer', description: 'Mix stereo to mono, swap L/R channels, or isolate individual channels as WAV.', tag: 'Channels', mode: 'stereo' },
  { slug: 'video-thumbnails', title: 'Video Contact Sheet Grid', description: 'Sample evenly spaced frames from any local video into a downloadable contact sheet PNG.', tag: 'Thumbnails', mode: 'video-sheet' },
  { slug: 'audio-speed', title: 'Audio Speed Changer (0.5x–2.5x)', description: 'Change playback speed and tape rate locally and export clean WAV audio.', tag: 'Speed', mode: 'dsp-speed' },
  { slug: 'audio-tempo', title: 'Pitch-Preserved Tempo Stretcher', description: 'Speed up or slow down audio tempo via Hann-windowed OLA without altering pitch.', tag: 'Tempo OLA', mode: 'dsp-tempo' },
  { slug: 'audio-pitch', title: 'Audio Pitch Shifter (-12 to +12 st)', description: 'Shift semitones up or down while preserving original clip timing.', tag: 'Pitch Shift', mode: 'dsp-pitch' },
  { slug: 'reverse-audio', title: 'Reverse Audio Reverser', description: 'Flip any MP3/WAV track backwards cleanly and preview or export WAV.', tag: 'Reverse', mode: 'dsp-reverse' },
  { slug: 'normalize-audio', title: 'Peak & Loudness Audio Normalizer', description: 'Maximize dynamic headroom cleanly to -1 dBFS or custom target peak without clipping.', tag: 'Normalize', mode: 'dsp-normalize' },
  { slug: 'audio-trimmer', title: 'Precision Audio Trimmer & Cutter', description: 'Slice exact start and end timestamps from MP3/WAV/M4A files in browser memory.', tag: 'Trim', mode: 'dsp-trim' },
  { slug: 'audio-volume', title: 'Audio Volume & Gain Booster', description: 'Boost quiet recordings or attenuate loud tracks cleanly in decibels.', tag: 'Gain dB', mode: 'dsp-volume' },
  { slug: 'audio-fade', title: 'Smooth Audio Fade In / Fade Out', description: 'Apply smooth fade-in and fade-out envelopes to clip edges locally.', tag: 'Fade', mode: 'dsp-fade' },
  { slug: 'audio-waveform', title: 'Audio Waveform PNG Visualizer', description: 'Render crisp high-resolution audio waveform images from any track locally.', tag: 'Waveform', mode: 'dsp-waveform' },
  { slug: 'audio-joiner', title: 'Merge & Join Audio Files', description: 'Concatenate multiple MP3, WAV or M4A tracks gaplessly into one continuous WAV.', tag: 'Join Audio', mode: 'dsp-joiner' },
  { slug: 'audio-converter', title: 'Offline Audio Decoder to WAV', description: 'Decode MP3, AAC, M4A, OGG, FLAC or WebM audio locally into uncompressed 16-bit WAV.', tag: 'Audio → WAV', mode: 'dsp-normalize' },
  { slug: 'audio-inspector', title: 'Audio Duration, Channels & Peak Inspector', description: 'Inspect sample rate, channel layout, peak dBFS, RMS energy and spectral peak.', tag: 'Inspect', mode: 'spectrogram' },
  { slug: 'drum-machine', title: '16-Step Drum Machine & WAV Loop Maker', description: 'Program Kick, Snare, Hi-Hat and Clap beats in Web Audio and export uncompressed WAV loops.', tag: 'Drum Machine', mode: 'drum-machine' },
  { slug: 'ear-training', title: 'Musical Interval Ear Trainer & Mic Tuner', description: 'Practice harmonic intervals by ear with Web Audio synth and tune instruments via live mic detection.', tag: 'Ear & Tuner', mode: 'ear-training' },
  { slug: 'spatial-8d-audio', title: '8D Spatial Audio & Reverb Studio', description: 'Apply rotating headphone 8D binaural azimuth pan and convolution hall reverb locally in Web Audio.', tag: '8D Spatial', mode: 'spatial-8d' },
  { slug: 'audio-bpm-loudness', title: 'Audio BPM Tempo & LUFS Meter', description: 'Detect track BPM tempo, true peak dBFS, RMS and approximate LUFS loudness offline.', tag: 'BPM & LUFS', mode: 'bpm-loudness' },
];

export const SIGNAL_TOOL_SPEC_MAP: Record<string, SignalToolSpec> = Object.fromEntries(
  SIGNAL_TOOL_SPECS.map((s) => [s.slug, s])
);

export type WaveformShape = 'sine' | 'square' | 'sawtooth' | 'triangle';
export type NoiseColor = 'white' | 'pink' | 'brown';

function sampleWaveform(shape: WaveformShape, phase: number): number {
  const frac = phase - Math.floor(phase);
  if (shape === 'sine') return Math.sin(frac * Math.PI * 2);
  if (shape === 'square') return frac < 0.5 ? 1 : -1;
  if (shape === 'sawtooth') return 2 * frac - 1;
  return frac < 0.5 ? 4 * frac - 1 : 3 - 4 * frac;
}

export function synthesizeToneSamples(options: {
  frequencyHz: number;
  durationSec: number;
  sampleRate?: number;
  shape?: WaveformShape;
  amplitude?: number;
}): Float32Array {
  const sr = options.sampleRate ?? 44100;
  const total = Math.max(1, Math.round(sr * Math.max(0.05, options.durationSec)));
  const amp = Math.max(0, Math.min(1, options.amplitude ?? 0.5));
  const shape = options.shape ?? 'sine';
  const out = new Float32Array(total);
  const fade = Math.min(Math.floor(sr * 0.015), Math.floor(total / 4));

  for (let i = 0; i < total; i += 1) {
    const phase = (i * options.frequencyHz) / sr;
    let env = 1;
    if (i < fade) env = i / Math.max(1, fade);
    else if (i > total - fade) env = (total - i) / Math.max(1, fade);
    out[i] = sampleWaveform(shape, phase) * amp * env;
  }
  return out;
}

export function synthesizeNoiseSamples(options: {
  color: NoiseColor;
  durationSec: number;
  sampleRate?: number;
  amplitude?: number;
}): Float32Array {
  const sr = options.sampleRate ?? 44100;
  const total = Math.max(1, Math.round(sr * Math.max(0.05, options.durationSec)));
  const amp = Math.max(0, Math.min(1, options.amplitude ?? 0.35));
  const out = new Float32Array(total);
  let seed = 0x12345678;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let lastBrown = 0;
  for (let i = 0; i < total; i += 1) {
    const w = rand();
    if (options.color === 'white') {
      out[i] = w * amp;
    } else if (options.color === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
      out[i] = Math.max(-1, Math.min(1, pink * amp * 1.4));
    } else {
      lastBrown = (lastBrown + 0.02 * w) / 1.02;
      out[i] = Math.max(-1, Math.min(1, lastBrown * 3.5 * amp));
    }
  }
  return out;
}

export function synthesizeSweepSamples(options: {
  startHz: number;
  endHz: number;
  durationSec: number;
  sampleRate?: number;
  logarithmic?: boolean;
}): Float32Array {
  const sr = options.sampleRate ?? 44100;
  const total = Math.max(1, Math.round(sr * Math.max(0.1, options.durationSec)));
  const out = new Float32Array(total);
  const f0 = Math.max(20, options.startHz);
  const f1 = Math.max(20, options.endHz);
  let phase = 0;

  for (let i = 0; i < total; i += 1) {
    const progress = i / Math.max(1, total - 1);
    const freq = options.logarithmic && f0 > 0 && f1 > 0
      ? f0 * (f1 / f0) ** progress
      : f0 + (f1 - f0) * progress;
    phase += (2 * Math.PI * freq) / sr;
    out[i] = Math.sin(phase) * 0.45;
  }
  return out;
}

export function synthesizeBinauralStereoSamples(options: {
  carrierHz: number;
  beatHz: number;
  durationSec: number;
  sampleRate?: number;
}): [Float32Array, Float32Array] {
  const sr = options.sampleRate ?? 44100;
  const left = synthesizeToneSamples({ frequencyHz: options.carrierHz, durationSec: options.durationSec, sampleRate: sr });
  const right = synthesizeToneSamples({ frequencyHz: options.carrierHz + options.beatHz, durationSec: options.durationSec, sampleRate: sr });
  return [left, right];
}

const DTMF_TABLE: Record<string, [number, number]> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], A: [697, 1633],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], B: [770, 1633],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], C: [852, 1633],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477], D: [941, 1633],
};

export function synthesizeDtmfSequence(digits: string, sampleRate = 44100, toneMs = 180, gapMs = 60): Float32Array {
  const validKeys = digits.toUpperCase().split('').filter((c) => c in DTMF_TABLE);
  if (validKeys.length === 0) return new Float32Array(Math.round(sampleRate * 0.2));
  const toneLen = Math.round((toneMs / 1000) * sampleRate);
  const gapLen = Math.round((gapMs / 1000) * sampleRate);
  const out = new Float32Array(validKeys.length * (toneLen + gapLen));

  validKeys.forEach((ch, idx) => {
    const [f1, f2] = DTMF_TABLE[ch];
    const start = idx * (toneLen + gapLen);
    for (let i = 0; i < toneLen; i += 1) {
      out[start + i] = (Math.sin((2 * Math.PI * f1 * i) / sampleRate) + Math.sin((2 * Math.PI * f2 * i) / sampleRate)) * 0.35;
    }
  });
  return out;
}

export function encodePcmChannelsToWavBytes(channels: Float32Array[], sampleRate = 44100): Uint8Array {
  const numChannels = Math.max(1, channels.length);
  const numSamples = channels[0]?.length ?? 0;
  const dataSize = numSamples * numChannels * 2;
  const buffer = new Uint8Array(44 + dataSize);
  const dv = new DataView(buffer.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) buffer[off + i] = s.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  dv.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, numChannels, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * numChannels * 2, true);
  dv.setUint16(32, numChannels * 2, true);
  dv.setUint16(34, 16, true);
  writeStr(36, 'data');
  dv.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      dv.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

export function reversePcmSamples(samples: Float32Array): Float32Array {
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = samples[samples.length - 1 - i];
  }
  return out;
}

export function normalizePcmPeak(samples: Float32Array, targetDb = -1): Float32Array {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 1e-6) return new Float32Array(samples);
  const targetAmp = 10 ** (Math.min(0, targetDb) / 20);
  const scale = targetAmp / maxAbs;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = Math.max(-1, Math.min(1, samples[i] * scale));
  }
  return out;
}

export function changePcmSpeedRate(samples: Float32Array, speedFactor: number): Float32Array {
  const rate = Math.max(0.25, Math.min(4, speedFactor));
  const outLen = Math.max(1, Math.round(samples.length / rate));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const pos = i * rate;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(samples.length - 1, idx + 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/**
 * Pitch-preserving Hann-windowed Overlap-Add (OLA) time stretch.
 */
export function stretchPcmTempo(samples: Float32Array, tempoFactor: number): Float32Array {
  const tempo = Math.max(0.5, Math.min(2.5, tempoFactor));
  if (Math.abs(tempo - 1) < 0.01) return new Float32Array(samples);
  const winSize = 1024;
  const synHop = 256;
  const anaHop = Math.max(1, Math.round(synHop * tempo));
  const outLen = Math.max(winSize, Math.round(samples.length / tempo));
  const out = new Float32Array(outLen);
  const weightSum = new Float32Array(outLen);

  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i += 1) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  let anaPos = 0;
  let synPos = 0;
  while (anaPos + winSize < samples.length && synPos + winSize < outLen) {
    for (let i = 0; i < winSize; i += 1) {
      const w = hann[i];
      out[synPos + i] += samples[anaPos + i] * w;
      weightSum[synPos + i] += w;
    }
    anaPos += anaHop;
    synPos += synHop;
  }

  for (let i = 0; i < outLen; i += 1) {
    if (weightSum[i] > 1e-4) out[i] = Math.max(-1, Math.min(1, out[i] / weightSum[i]));
  }
  return out;
}

export function shiftPcmPitchSemitones(samples: Float32Array, semitones: number): Float32Array {
  const ratio = 2 ** (semitones / 12);
  const resampled = changePcmSpeedRate(samples, ratio);
  return stretchPcmTempo(resampled, 1 / ratio);
}
