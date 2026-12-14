'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Mic, MicOff, Play, Square, Upload, Volume2 } from 'lucide-react';
import { encodePcmChannelsToWavBytes } from '@/lib/audio/signal-synth';
import { decodeAudioFile, estimateAudioBpmAndLoudness, processAudioBufferOffline } from '@/lib/audio/audio-engine';

const TRACKS = ['Kick', 'Snare', 'Hi-Hat', 'Clap'] as const;

const PRESET_PATTERNS: Record<string, boolean[][]> = {
  'Four-on-Floor': [
    [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, true],
  ],
  'Boom Bap': [
    [true, false, false, true, false, false, false, true, false, false, true, false, false, false, false, false],
    [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
    [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false],
  ],
  Trap: [
    [true, false, false, false, false, false, true, false, false, false, true, false, false, false, false, false],
    [false, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false],
    [true, true, true, true, true, false, true, true, true, true, true, false, true, true, true, true],
    [false, false, false, false, false, false, false, false, true, false, false, false, false, false, true, false],
  ],
};

function renderHitSamples(trackIdx: number, sampleRate = 44100): Float32Array {
  const dur = trackIdx === 0 ? 0.28 : trackIdx === 2 ? 0.08 : 0.18;
  const len = Math.floor(sampleRate * dur);
  const buf = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    const env = Math.exp(-t * (trackIdx === 2 ? 42 : trackIdx === 0 ? 14 : 22));
    if (trackIdx === 0) {
      const f = 145 * Math.exp(-t * 24) + 42;
      buf[i] = Math.sin(2 * Math.PI * f * t) * env * 0.9;
    } else if (trackIdx === 1) {
      const body = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 28);
      const noise = (Math.random() * 2 - 1) * env;
      buf[i] = (body * 0.45 + noise * 0.55) * 0.8;
    } else if (trackIdx === 2) {
      const n = (Math.random() * 2 - 1) * Math.sin(2 * Math.PI * 7200 * t);
      buf[i] = n * env * 0.55;
    } else {
      const burst = t < 0.03 ? (Math.sin(t * 420) > 0 ? 1 : 0.4) : 1;
      buf[i] = (Math.random() * 2 - 1) * env * burst * 0.75;
    }
  }
  return buf;
}

const INTERVALS = [
  { name: 'Minor 2nd', semitones: 1 },
  { name: 'Major 2nd', semitones: 2 },
  { name: 'Minor 3rd', semitones: 3 },
  { name: 'Major 3rd', semitones: 4 },
  { name: 'Perfect 4th', semitones: 5 },
  { name: 'Tritone', semitones: 6 },
  { name: 'Perfect 5th', semitones: 7 },
  { name: 'Major 6th', semitones: 9 },
  { name: 'Octave', semitones: 12 },
];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function detectPitchAutocorrelation(buf: Float32Array, sampleRate: number): number {
  let rms = 0;
  for (let i = 0; i < buf.length; i += 1) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.015) return -1;

  const minLag = Math.floor(sampleRate / 1000);
  const maxLag = Math.floor(sampleRate / 65);
  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= Math.min(maxLag, buf.length >> 1); lag += 1) {
    let sum = 0;
    for (let i = 0; i < buf.length - lag; i += 1) {
      sum += buf[i] * buf[i + lag];
    }
    const corr = sum / (buf.length - lag);
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  if (bestLag <= 0 || bestCorr < 0.0005) return -1;
  return sampleRate / bestLag;
}

export function MusicInteractivePanel({ mode }: { mode: 'drum-machine' | 'ear-training' | 'spatial-8d' | 'bpm-loudness' }) {
  const [grid, setGrid] = useState<boolean[][]>(() =>
    PRESET_PATTERNS['Four-on-Floor'].map((r) => [...r])
  );
  const [bpm, setBpm] = useState(118);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [spatialHz, setSpatialHz] = useState(0.14);
  const [reverbAmt, setReverbAmt] = useState(0.28);
  const [fxBusy, setFxBusy] = useState(false);
  const [fxStatus, setFxStatus] = useState('');
  const [bpmStats, setBpmStats] = useState<ReturnType<typeof estimateAudioBpmAndLoudness> | null>(null);

  const [rootMidi, setRootMidi] = useState(60);
  const [targetIdx, setTargetIdx] = useState(4);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [feedback, setFeedback] = useState('Click "Play Interval" and identify the interval.');

  const [tunerActive, setTunerActive] = useState(false);
  const [pitchHz, setPitchHz] = useState<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const playOneHit = (trackIdx: number) => {
    const ctx = audioCtxRef.current ?? new AudioContext();
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const pcm = renderHitSamples(trackIdx, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    buffer.getChannelData(0).set(pcm);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start();
  };

  useEffect(() => {
    if (mode !== 'drum-machine' || !playing) return;
    const stepMs = Math.max(45, Math.round(60000 / bpm / 4));
    let cur = 0;
    const timer = window.setInterval(() => {
      setStep(cur);
      grid.forEach((row, rIdx) => {
        if (row[cur]) playOneHit(rIdx);
      });
      cur = (cur + 1) % 16;
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [mode, playing, bpm, grid]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const exportLoopWav = () => {
    const sr = 44100;
    const stepSamples = Math.floor((60 / bpm / 4) * sr);
    const totalSamples = stepSamples * 16;
    const mix = new Float32Array(totalSamples);
    const hitCache = TRACKS.map((_, i) => renderHitSamples(i, sr));
    for (let s = 0; s < 16; s += 1) {
      const start = s * stepSamples;
      for (let t = 0; t < TRACKS.length; t += 1) {
        if (!grid[t][s]) continue;
        const hit = hitCache[t];
        for (let k = 0; k < hit.length && start + k < totalSamples; k += 1) {
          mix[start + k] = Math.max(-1, Math.min(1, mix[start + k] + hit[k] * 0.7));
        }
      }
    }
    const bytes = encodePcmChannelsToWavBytes([mix], sr);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'audio/wav' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `drum-loop-${bpm}bpm.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const playInterval = (intervalSemitones: number, rMidi = rootMidi) => {
    const ctx = audioCtxRef.current ?? new AudioContext();
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const f1 = 440 * 2 ** ((rMidi - 69) / 12);
    const f2 = 440 * 2 ** ((rMidi + intervalSemitones - 69) / 12);
    [
      [f1, now, 0.45],
      [f2, now + 0.5, 0.55],
    ].forEach(([freq, t, dur]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  };

  const handleGuess = (idx: number) => {
    const correct = idx === targetIdx;
    setScore((s) => ({ right: s.right + (correct ? 1 : 0), total: s.total + 1 }));
    setFeedback(
      correct
        ? `Correct! ${INTERVALS[targetIdx].name} (${INTERVALS[targetIdx].semitones} semitones).`
        : `Not quite — that was ${INTERVALS[targetIdx].name}. Listen to the next one!`
    );
    const nextRoot = 55 + Math.floor(Math.random() * 14);
    const nextTarget = Math.floor(Math.random() * INTERVALS.length);
    setRootMidi(nextRoot);
    setTargetIdx(nextTarget);
    setTimeout(() => playInterval(INTERVALS[nextTarget].semitones, nextRoot), 350);
  };

  const toggleTuner = async () => {
    if (tunerActive) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        await audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      setTunerActive(false);
      setPitchHz(null);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    const ctx = audioCtxRef.current && audioCtxRef.current.state !== 'closed'
      ? audioCtxRef.current
      : new AudioContext();
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    setTunerActive(true);
    const loop = () => {
      analyser.getFloatTimeDomainData(buf);
      const hz = detectPitchAutocorrelation(buf, ctx.sampleRate);
      if (hz > 55 && hz < 1400) setPitchHz(hz);
      rafRef.current = requestAnimationFrame(loop);
    };
    loop();
  };

  const tunerReadout = useMemo(() => {
    if (!pitchHz) return null;
    const midiFloat = 69 + 12 * Math.log2(pitchHz / 440);
    const midi = Math.round(midiFloat);
    const cents = Math.round((midiFloat - midi) * 100);
    const note = NOTE_NAMES[((midi % 12) + 12) % 12];
    const octave = Math.floor(midi / 12) - 1;
    return { note: `${note}${octave}`, cents, hz: pitchHz.toFixed(1) };
  }, [pitchHz]);

  if (mode === 'spatial-8d' || mode === 'bpm-loudness') {
    const handleAudioDrop = async (file?: File) => {
      if (!file) return;
      setFxBusy(true);
      setFxStatus('');
      try {
        const decoded = await decodeAudioFile(file);
        if (mode === 'bpm-loudness') {
          setBpmStats(estimateAudioBpmAndLoudness(decoded));
          setFxStatus(`Measured ${file.name} (${decoded.duration.toFixed(1)}s) locally.`);
        } else {
          const rendered = await processAudioBufferOffline(decoded, {
            spatial8dHz: spatialHz,
            reverbMix: reverbAmt,
            reverbDecaySec: 2.2,
            stereoWidth: 1.35,
            normalizeTargetDb: -1,
          });
          const chans = Array.from({ length: rendered.numberOfChannels }, (_, c) => rendered.getChannelData(c));
          const wav = encodePcmChannelsToWavBytes(chans, rendered.sampleRate);
          const copy = new Uint8Array(wav.byteLength);
          copy.set(wav);
          const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'audio/wav' }));
          const a = document.createElement('a');
          a.href = url;
          a.download = `${file.name.replace(/\.[^.]+$/, '')}-8d-spatial.wav`;
          a.click();
          URL.revokeObjectURL(url);
          setFxStatus(`Exported ${decoded.duration.toFixed(1)}s 8D Spatial + Hall Reverb master WAV.`);
        }
      } catch (err: any) {
        setFxStatus(err?.message || 'Audio decode failed.');
      } finally {
        setFxBusy(false);
      }
    };

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        {mode === 'spatial-8d' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-content-secondary">
              8D Rotation Speed ({spatialHz} Hz)
              <input type="range" min={0.05} max={0.4} step={0.01} value={spatialHz} onChange={(e) => setSpatialHz(Number(e.target.value))} className="w-full" />
            </label>
            <label className="space-y-1 text-content-secondary">
              Hall Reverb Depth ({Math.round(reverbAmt * 100)}%)
              <input type="range" min={0} max={0.6} step={0.05} value={reverbAmt} onChange={(e) => setReverbAmt(Number(e.target.value))} className="w-full" />
            </label>
          </div>
        )}
        <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-content-secondary hover:text-content">
          <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
          <span>{fxBusy ? 'Processing locally…' : 'Drop audio file (MP3, WAV, FLAC, M4A, OGG) — Zero Uploads'}</span>
          <input type="file" accept="audio/*" className="hidden" onChange={(e) => void handleAudioDrop(e.target.files?.[0])} />
        </label>
        {bpmStats && mode === 'bpm-loudness' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Est. Tempo</div><div className="text-lg font-bold text-brand">{bpmStats.estimatedBpm} BPM</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Integrated Loudness</div><div className="text-lg font-bold text-content">{bpmStats.approxLufs} LUFS</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">True Peak</div><div className="text-lg font-bold text-content">{bpmStats.peakDb} dBFS</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Dynamic Range</div><div className="text-lg font-bold text-success">{bpmStats.dynamicRangeDb} dB</div></div>
          </div>
        )}
        {fxStatus && <p className="font-mono text-success">{fxStatus}</p>}
      </div>
    );
  }

  if (mode === 'drum-machine') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(PRESET_PATTERNS).map(([name, pat]) => (
              <button
                key={name}
                type="button"
                onClick={() => setGrid(pat.map((r) => [...r]))}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setGrid(TRACKS.map(() => Array(16).fill(false)))}
              className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content-secondary hover:text-content"
            >
              Clear
            </button>
          </div>
          <label className="flex items-center gap-2 font-mono text-content">
            {bpm} BPM
            <input type="range" min={60} max={180} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
          </label>
        </div>

        <div className="overflow-x-auto space-y-2">
          {TRACKS.map((name, rIdx) => (
            <div key={name} className="flex items-center gap-1.5 min-w-[540px]">
              <button
                type="button"
                onClick={() => playOneHit(rIdx)}
                className="w-20 text-left font-semibold text-content hover:text-brand px-1.5 py-1 rounded"
              >
                {name}
              </button>
              {grid[rIdx].map((active, cIdx) => (
                <button
                  key={cIdx}
                  type="button"
                  aria-label={`${name} step ${cIdx + 1}`}
                  onClick={() =>
                    setGrid((prev) =>
                      prev.map((row, ri) => (ri === rIdx ? row.map((v, ci) => (ci === cIdx ? !v : v)) : row))
                    )
                  }
                  className={`flex-1 h-8 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                    active
                      ? 'bg-brand border-brand text-white'
                      : cIdx % 4 === 0
                        ? 'bg-surface-elevated border-line-hover'
                        : 'bg-base border-line'
                  } ${playing && step === cIdx ? 'ring-2 ring-accent' : ''}`}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {playing ? <Square className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
            {playing ? 'Stop Loop' : 'Play Beat'}
          </button>
          <button
            type="button"
            onClick={exportLoopWav}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export WAV Loop
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-content">Interval Ear Trainer</span>
          <span className="font-mono text-brand">Score: {score.right}/{score.total}</span>
        </div>
        <button
          type="button"
          onClick={() => playInterval(INTERVALS[targetIdx].semitones)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          Play Interval
        </button>
        <p className="text-content-secondary">{feedback}</p>
        <div className="grid grid-cols-3 gap-2">
          {INTERVALS.map((iv, idx) => (
            <button
              key={iv.name}
              type="button"
              onClick={() => handleGuess(idx)}
              className="px-2.5 py-2 rounded-lg border border-line bg-surface-elevated text-content hover:border-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {iv.name}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-content">Chromatic Mic Pitch Tuner</span>
          <button
            type="button"
            onClick={() => toggleTuner().catch(() => {})}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {tunerActive ? <MicOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Mic className="w-3.5 h-3.5" aria-hidden="true" />}
            {tunerActive ? 'Stop Mic' : 'Enable Mic Tuner'}
          </button>
        </div>
        <div className="rounded-xl border border-line bg-base p-6 text-center space-y-1">
          <div className="text-4xl font-mono font-bold text-brand">
            {tunerReadout ? tunerReadout.note : '--'}
          </div>
          <div className="font-mono text-content-secondary">
            {tunerReadout
              ? `${tunerReadout.hz} Hz (${tunerReadout.cents >= 0 ? '+' : ''}${tunerReadout.cents} cents)`
              : tunerActive
                ? 'Play or hum a steady note...'
                : 'Uses local microphone input only — zero audio transmitted.'}
          </div>
        </div>
      </div>
    </div>
  );
}
