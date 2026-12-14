'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play, Square, Upload } from 'lucide-react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import { MusicInteractivePanel } from '@/components/audio/MusicInteractivePanel';
import {
  changePcmSpeedRate,
  encodePcmChannelsToWavBytes,
  normalizePcmPeak,
  reversePcmSamples,
  shiftPcmPitchSemitones,
  SIGNAL_TOOL_SPEC_MAP,
  SIGNAL_TOOL_SPECS,
  stretchPcmTempo,
  synthesizeBinauralStereoSamples,
  synthesizeDtmfSequence,
  synthesizeNoiseSamples,
  synthesizeSweepSamples,
  synthesizeToneSamples,
  type NoiseColor,
  type WaveformShape,
} from '@/lib/audio/signal-synth';

function downloadWav(channels: Float32Array[], filename: string, sampleRate = 44100) {
  const bytes = encodePcmChannelsToWavBytes(channels, sampleRate);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'audio/wav' });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(u);
}

export default function SignalSynthWorkspace({ slug }: { slug: string }) {
  const spec = SIGNAL_TOOL_SPEC_MAP[slug] ?? SIGNAL_TOOL_SPECS[0];
  const [freqHz, setFreqHz] = useState(440);
  const [endHz, setEndHz] = useState(2000);
  const [beatHz, setBeatHz] = useState(10);
  const [durationSec, setDurationSec] = useState(3);
  const [shape, setShape] = useState<WaveformShape>('sine');
  const [noiseColor, setNoiseColor] = useState<NoiseColor>('pink');
  const [dtmfDigits, setDtmfDigits] = useState('12345#');
  const [bpm, setBpm] = useState(120);
  const [metroActive, setMetroActive] = useState(false);
  const [metroBeat, setMetroBeat] = useState(0);
  const [stereoOp, setStereoOp] = useState<'mono' | 'left' | 'right' | 'swap'>('mono');
  const [specSummary, setSpecSummary] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [status, setStatus] = useState('');
  const [dspRate, setDspRate] = useState(1.25);
  const [semitones, setSemitones] = useState(3);
  const [gainDb, setGainDb] = useState(3);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(30);
  const [fadeSec, setFadeSec] = useState(1.5);
  const [waveUrl, setWaveUrl] = useState('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const spectrogramCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const siblings = useMemo(
    () =>
      SIGNAL_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
        .slice(0, 4)
        .map((s) => ({
          href: `/tools/audio/signals/${s.slug}`,
          title: s.title,
          tag: s.tag,
        })),
    [spec.slug]
  );

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!metroActive || spec.mode !== 'metronome') return;
    const ms = Math.round(60000 / Math.max(30, Math.min(260, bpm)));
    let beat = 0;
    const tick = () => {
      beat = (beat + 1) % 4;
      setMetroBeat(beat);
      try {
        const ctx = audioCtxRef.current || new AudioContext();
        audioCtxRef.current = ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = beat === 1 ? 1050 : 750;
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.06);
      } catch {
        /* AudioContext unavailable */
      }
    };
    tick();
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }, [metroActive, bpm, spec.mode]);

  const buildActiveChannels = (): Float32Array[] => {
    if (spec.mode === 'noise') {
      return [synthesizeNoiseSamples({ color: noiseColor, durationSec })];
    }
    if (spec.mode === 'sweep') {
      return [synthesizeSweepSamples({ startHz: freqHz, endHz, durationSec, logarithmic: true })];
    }
    if (spec.mode === 'binaural') {
      return synthesizeBinauralStereoSamples({ carrierHz: freqHz, beatHz, durationSec });
    }
    if (spec.mode === 'dtmf') {
      return [synthesizeDtmfSequence(dtmfDigits)];
    }
    return [synthesizeToneSamples({ frequencyHz: freqHz, durationSec, shape })];
  };

  const handlePlaySignal = async () => {
    const channels = buildActiveChannels();
    const ctx = audioCtxRef.current || new AudioContext();
    audioCtxRef.current = ctx;
    const buf = ctx.createBuffer(channels.length, channels[0].length, 44100);
    channels.forEach((ch, idx) => buf.copyToChannel(new Float32Array(ch), idx));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
    setStatus('Playing synthesized audio locally via Web Audio API.');
  };

  const handleAudioInspectionOrStereo = async (file: File) => {
    const ctx = new AudioContext();
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    } finally {
      await ctx.close().catch(() => {});
    }
    if (spec.mode === 'stereo') {
      const l = decoded.getChannelData(0);
      const r = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : l;
      if (stereoOp === 'mono') {
        const mono = new Float32Array(l.length);
        for (let i = 0; i < l.length; i += 1) mono[i] = (l[i] + r[i]) * 0.5;
        downloadWav([mono], 'mono-mix.wav', decoded.sampleRate);
      } else if (stereoOp === 'left') {
        downloadWav([new Float32Array(l)], 'left-channel.wav', decoded.sampleRate);
      } else if (stereoOp === 'right') {
        downloadWav([new Float32Array(r)], 'right-channel.wav', decoded.sampleRate);
      } else {
        downloadWav([new Float32Array(r), new Float32Array(l)], 'swapped-stereo.wav', decoded.sampleRate);
      }
      setStatus(`Exported ${stereoOp} WAV locally.`);
      await ctx.close();
      return;
    }

    // Simple spectral energy heatmap across time slices for Spectrogram
    const samples = decoded.getChannelData(0);
    const canvas = spectrogramCanvasRef.current;
    if (canvas) {
      const c = canvas;
      const g = c.getContext('2d');
      if (g) {
        const cols = 64;
        const bands = 32;
        const sliceLen = Math.max(128, Math.floor(samples.length / cols));
        g.fillStyle = '#0b0c0f';
        g.fillRect(0, 0, c.width, c.height);
        const bw = c.width / cols;
        const bh = c.height / bands;
        let peakBand = 0;
        let peakMag = 0;
        for (let col = 0; col < cols; col += 1) {
          const offset = col * sliceLen;
          const nfft = Math.min(128, sliceLen);
          for (let b = 0; b < bands; b += 1) {
            const k = b + 1;
            let re = 0;
            let im = 0;
            for (let n = 0; n < nfft; n += 1) {
              const s = samples[offset + n] || 0;
              const ang = (2 * Math.PI * k * n) / nfft;
              re += s * Math.cos(ang);
              im -= s * Math.sin(ang);
            }
            const mag = Math.sqrt(re * re + im * im) / nfft;
            if (mag > peakMag) {
              peakMag = mag;
              peakBand = Math.round(((k * decoded.sampleRate) / nfft));
            }
            const intensity = Math.min(255, Math.round(mag * 1800));
            g.fillStyle = `rgb(${intensity}, ${Math.round(intensity * 0.55)}, ${Math.min(255, 45 + intensity)})`;
            g.fillRect(col * bw, c.height - (b + 1) * bh, bw + 0.5, bh + 0.5);
          }
        }
        setSpecSummary(
          `${file.name} | ${decoded.duration.toFixed(2)}s | ${decoded.sampleRate} Hz | ${decoded.numberOfChannels}ch | Peak bin ~${peakBand} Hz`
        );
      }
    }
    await ctx.close();
  };

  const handleAudioDspFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    const ctx = new AudioContext();
    try {
      if (spec.mode === 'dsp-joiner') {
        const decodedAll = await Promise.all(
          fileList.map(async (f) => ctx.decodeAudioData(await f.arrayBuffer()))
        );
        const sr = decodedAll[0].sampleRate;
        const maxCh = Math.max(...decodedAll.map((d) => d.numberOfChannels));
        const totalSamples = decodedAll.reduce((sum, d) => sum + d.length, 0);
        const joined: Float32Array[] = Array.from({ length: maxCh }, () => new Float32Array(totalSamples));
        let offset = 0;
        for (const d of decodedAll) {
          for (let ch = 0; ch < maxCh; ch += 1) {
            const src = d.getChannelData(Math.min(ch, d.numberOfChannels - 1));
            joined[ch].set(src, offset);
          }
          offset += d.length;
        }
        downloadWav(joined, 'joined-audio.wav', sr);
        setStatus(`Joined ${decodedAll.length} track(s) (${(totalSamples / sr).toFixed(2)}s) into joined-audio.wav.`);
        return;
      }

      const file = fileList[0];
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
      const sr = decoded.sampleRate;
      const chans = Array.from({ length: decoded.numberOfChannels }, (_, c) => new Float32Array(decoded.getChannelData(c)));

      if (spec.mode === 'dsp-waveform') {
        const samples = chans[0];
        const c = document.createElement('canvas');
        c.width = 960;
        c.height = 240;
        const g = c.getContext('2d');
        if (g) {
          g.fillStyle = '#0b0c0f';
          g.fillRect(0, 0, c.width, c.height);
          g.fillStyle = '#3b82f6';
          const step = Math.max(1, Math.floor(samples.length / c.width));
          for (let x = 0; x < c.width; x += 1) {
            let min = 1;
            let max = -1;
            for (let i = 0; i < step; i += 1) {
              const v = samples[x * step + i] ?? 0;
              if (v < min) min = v;
              if (v > max) max = v;
            }
            const yTop = ((1 - max) / 2) * c.height;
            const yBot = ((1 - min) / 2) * c.height;
            g.fillRect(x, yTop, 1, Math.max(1, yBot - yTop));
          }
          c.toBlob((b) => {
            if (b) {
              const u = URL.createObjectURL(b);
              setWaveUrl(u);
              const a = document.createElement('a');
              a.href = u;
              a.download = `${file.name.replace(/\.[^.]+$/, '')}-waveform.png`;
              a.click();
            }
          }, 'image/png');
        }
        setStatus(`Rendered ${file.name} (${decoded.duration.toFixed(2)}s, ${sr} Hz) waveform PNG.`);
        return;
      }

      let processed: Float32Array[] = chans;
      if (spec.mode === 'dsp-reverse') {
        processed = chans.map((ch) => reversePcmSamples(ch));
      } else if (spec.mode === 'dsp-normalize') {
        processed = chans.map((ch) => normalizePcmPeak(ch, -1));
      } else if (spec.mode === 'dsp-speed') {
        processed = chans.map((ch) => changePcmSpeedRate(ch, dspRate));
      } else if (spec.mode === 'dsp-tempo') {
        processed = chans.map((ch) => stretchPcmTempo(ch, dspRate));
      } else if (spec.mode === 'dsp-pitch') {
        processed = chans.map((ch) => shiftPcmPitchSemitones(ch, semitones));
      } else if (spec.mode === 'dsp-volume') {
        const mult = 10 ** (gainDb / 20);
        processed = chans.map((ch) => {
          const out = new Float32Array(ch.length);
          for (let i = 0; i < ch.length; i += 1) out[i] = Math.max(-1, Math.min(1, ch[i] * mult));
          return out;
        });
      } else if (spec.mode === 'dsp-trim') {
        const sIdx = Math.max(0, Math.min(decoded.length - 1, Math.round(trimStartSec * sr)));
        const eIdx = Math.max(sIdx + 1, Math.min(decoded.length, Math.round(trimEndSec * sr)));
        processed = chans.map((ch) => ch.slice(sIdx, eIdx));
      } else if (spec.mode === 'dsp-fade') {
        const fSamples = Math.max(1, Math.round(fadeSec * sr));
        processed = chans.map((ch) => {
          const out = new Float32Array(ch);
          const len = out.length;
          const cap = Math.min(fSamples, Math.floor(len / 2));
          for (let i = 0; i < cap; i += 1) {
            const ramp = i / cap;
            out[i] *= ramp;
            out[len - 1 - i] *= ramp;
          }
          return out;
        });
      }

      downloadWav(processed, `${spec.slug}-${file.name.replace(/\.[^.]+$/, '')}.wav`, sr);
      setStatus(`Processed ${file.name} (${spec.tag}) -> WAV (${(processed[0].length / sr).toFixed(2)}s).`);
    } finally {
      await ctx.close();
    }
  };

  const handleVideoContactSheet = async (file: File) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    await new Promise<void>((resolve, reject) => {
      v.onloadedmetadata = () => resolve();
      v.onerror = () => reject(new Error('Video load failed'));
    });
    const cols = 4;
    const rows = 3;
    const total = cols * rows;
    const tw = 240;
    const th = Math.round((tw * (v.videoHeight || 180)) / (v.videoWidth || 320));
    const c = document.createElement('canvas');
    c.width = cols * (tw + 8) + 8;
    c.height = rows * (th + 22) + 8;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < total; i += 1) {
        const t = ((i + 0.5) / total) * Math.max(0.5, v.duration);
        v.currentTime = t;
        await new Promise<void>((res) => {
          v.onseeked = () => res();
        });
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = 8 + col * (tw + 8);
        const y = 8 + row * (th + 22);
        g.drawImage(v, x, y, tw, th);
        g.fillStyle = '#cbd5e1';
        g.font = '11px monospace';
        g.fillText(`${t.toFixed(1)}s`, x + 4, y + th + 14);
      }
      c.toBlob((blob) => {
        if (blob) {
          const su = URL.createObjectURL(blob);
          setSheetUrl(su);
          const a = document.createElement('a');
          a.href = su;
          a.download = 'video-thumbnails.png';
          a.click();
        }
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
    setStatus(`Captured ${total} evenly spaced video frames locally.`);
  };

  return (
    <StudioToolFrame
      categoryLabel="Audio & Signal Tools"
      categoryHref="/tools?section=audio"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/audio/signals/${spec.slug}`}
      badges={[spec.tag, 'Web Audio']}
      siblings={siblings}
      steps={[
        'Adjust frequencies, waveform, tempo, or drop a local audio/video file.',
        'All DSP waveforms, DTMF sequences, and FFT spectra synthesize locally.',
        'Listen live or export lossless uncompressed WAV / PNG directly.',
      ]}
    >
      {spec.mode.startsWith('dsp-') ? (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          {(spec.mode === 'dsp-speed' || spec.mode === 'dsp-tempo') && (
            <label className="flex items-center gap-3 text-content-secondary">
              Factor ({dspRate.toFixed(2)}x)
              <input type="range" min={0.5} max={2.5} step={0.05} value={dspRate} onChange={(e) => setDspRate(Number(e.target.value))} className="flex-1" />
            </label>
          )}
          {spec.mode === 'dsp-pitch' && (
            <label className="flex items-center gap-3 text-content-secondary">
              Pitch Shift ({semitones > 0 ? `+${semitones}` : semitones} semitones)
              <input type="range" min={-12} max={12} step={1} value={semitones} onChange={(e) => setSemitones(Number(e.target.value))} className="flex-1" />
            </label>
          )}
          {spec.mode === 'dsp-volume' && (
            <label className="flex items-center gap-3 text-content-secondary">
              Gain ({gainDb > 0 ? `+${gainDb}` : gainDb} dB)
              <input type="range" min={-24} max={18} step={1} value={gainDb} onChange={(e) => setGainDb(Number(e.target.value))} className="flex-1" />
            </label>
          )}
          {spec.mode === 'dsp-trim' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-content-secondary">Start (sec)<input type="number" min={0} step={0.5} value={trimStartSec} onChange={(e) => setTrimStartSec(Number(e.target.value) || 0)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
              <label className="space-y-1 text-content-secondary">End (sec)<input type="number" min={0.5} step={0.5} value={trimEndSec} onChange={(e) => setTrimEndSec(Number(e.target.value) || 10)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
            </div>
          )}
          {spec.mode === 'dsp-fade' && (
            <label className="flex items-center gap-3 text-content-secondary">
              Fade In / Out ({fadeSec.toFixed(1)}s)
              <input type="range" min={0.2} max={8} step={0.1} value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} className="flex-1" />
            </label>
          )}
          <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-content-secondary hover:text-content focus-within:ring-2 focus-within:ring-focus">
            <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
            <span>{spec.mode === 'dsp-joiner' ? 'Select 2 or more audio files (MP3 / WAV / M4A)' : 'Select an audio file (MP3 / WAV / M4A / OGG / FLAC)'}</span>
            <input
              type="file"
              accept="audio/*"
              multiple={spec.mode === 'dsp-joiner'}
              className="hidden"
              onChange={(e) => handleAudioDspFiles(Array.from(e.target.files ?? [])).catch(() => setStatus('Audio decode failed.'))}
            />
          </label>
          {waveUrl && <img src={waveUrl} alt="Rendered audio waveform" className="w-full rounded-xl border border-line" />}
          {status && <p className="text-success">{status}</p>}
        </div>
      ) : spec.mode === 'drum-machine' || spec.mode === 'ear-training' || spec.mode === 'spatial-8d' || spec.mode === 'bpm-loudness' ? (
        <MusicInteractivePanel mode={spec.mode} />
      ) : spec.mode === 'metronome' ? (
        <div className="rounded-2xl border border-line bg-surface p-6 space-y-4 text-center">
          <div className="font-mono text-4xl font-bold text-brand">{bpm} BPM</div>
          <input type="range" min={30} max={260} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="w-full max-w-md" />
          <div className="flex justify-center gap-2">
            {[1, 2, 3, 0].map((b, idx) => (
              <div key={idx} className={`w-4 h-4 rounded-full border ${metroBeat === b && metroActive ? 'bg-brand border-brand' : 'bg-surface-elevated border-line'}`} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setMetroActive((a) => !a)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand text-white text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {metroActive ? <Square className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            {metroActive ? 'Stop Metronome' : 'Start Metronome'}
          </button>
        </div>
      ) : spec.mode === 'spectrogram' || spec.mode === 'stereo' || spec.mode === 'video-sheet' ? (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          {spec.mode === 'stereo' && (
            <div className="flex flex-wrap gap-2">
              {(['mono', 'left', 'right', 'swap'] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setStereoOp(op)}
                  className={`px-3 py-1.5 rounded-lg capitalize border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${stereoOp === op ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}
                >
                  {op === 'mono' ? 'Mix to Mono' : op === 'swap' ? 'Swap L/R' : `Extract ${op}`}
                </button>
              ))}
            </div>
          )}
          <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-content-secondary hover:text-content">
            <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
            <span>{spec.mode === 'video-sheet' ? 'Select local video file (MP4 / WebM)' : 'Select audio file (WAV / MP3 / OGG / M4A)'}</span>
            <input
              type="file"
              accept={spec.mode === 'video-sheet' ? 'video/*' : 'audio/*'}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (spec.mode === 'video-sheet') handleVideoContactSheet(f).catch(() => {});
                else handleAudioInspectionOrStereo(f).catch(() => {});
              }}
            />
          </label>
          {spec.mode === 'spectrogram' && (
            <canvas ref={spectrogramCanvasRef} width={640} height={240} aria-label="Audio FFT frequency spectrogram" className="w-full rounded-xl border border-line bg-base" />
          )}
          {specSummary && <p className="font-mono text-content">{specSummary}</p>}
          {sheetUrl && <img src={sheetUrl} alt="Video contact sheet thumbnails" className="w-full rounded-xl border border-line" />}
          {status && <p className="text-success">{status}</p>}
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {spec.mode === 'dtmf' ? (
              <input value={dtmfDigits} onChange={(e) => setDtmfDigits(e.target.value)} placeholder="Dial sequence 0-9 * #" className="sm:col-span-2 px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            ) : spec.mode === 'noise' ? (
              <select value={noiseColor} onChange={(e) => setNoiseColor(e.target.value as NoiseColor)} className="px-3 py-2 rounded-xl border border-line bg-base text-content">
                <option value="white">White Noise</option>
                <option value="pink">Pink Noise (-3dB/oct)</option>
                <option value="brown">Brownian Noise (-6dB/oct)</option>
              </select>
            ) : (
              <>
                <label className="space-y-1 text-content-secondary">
                  {spec.mode === 'sweep' ? 'Start Hz' : spec.mode === 'binaural' ? 'Carrier Hz' : 'Frequency (Hz)'}
                  <input type="number" min={20} max={20000} value={freqHz} onChange={(e) => setFreqHz(Number(e.target.value) || 440)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
                </label>
                {spec.mode === 'sweep' && (
                  <label className="space-y-1 text-content-secondary">End Hz <input type="number" min={20} max={20000} value={endHz} onChange={(e) => setEndHz(Number(e.target.value) || 2000)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                )}
                {spec.mode === 'binaural' && (
                  <label className="space-y-1 text-content-secondary">Beat Offset Hz <input type="number" min={1} max={40} value={beatHz} onChange={(e) => setBeatHz(Number(e.target.value) || 10)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                )}
                {spec.mode === 'tone' && (
                  <select value={shape} onChange={(e) => setShape(e.target.value as WaveformShape)} className="px-3 py-2 rounded-xl border border-line bg-base text-content">
                    <option value="sine">Sine</option>
                    <option value="square">Square</option>
                    <option value="sawtooth">Sawtooth</option>
                    <option value="triangle">Triangle</option>
                  </select>
                )}
              </>
            )}
            <label className="space-y-1 text-content-secondary">Duration (s)
              <input type="number" min={1} max={30} value={durationSec} onChange={(e) => setDurationSec(Number(e.target.value) || 3)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handlePlaySignal().catch(() => {})} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <Play className="w-3.5 h-3.5" aria-hidden="true" /> Preview Audio
            </button>
            <button type="button" onClick={() => downloadWav(buildActiveChannels(), `${spec.slug}.wav`)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export WAV
            </button>
          </div>
          {status && <p className="text-success">{status}</p>}
        </div>
      )}
    </StudioToolFrame>
  );
}
