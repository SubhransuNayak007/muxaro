'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  AudioWaveform,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  FolderOpen,
  Volume2,
} from 'lucide-react';
import {
  analyzeAudioBuffer,
  decodeAudioFile,
  EQ_BANDS_HZ,
  estimateAudioBpmAndLoudness,
  exportAudioBuffer,
  joinAudioFilesAndExport,
  processAudioBufferOffline,
  removeSilenceFromBuffer,
  type AudioDspOptions,
  type AudioExportFormat,
  type AudioExportResult,
  type AudioWaveformAnalysis,
  type StemMode,
} from '@/lib/audio/audio-engine';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import WorkspaceResultCard from '@/components/studio/WorkspaceResultCard';
import { formatBytes } from '@/lib/formatters';

export type AudioPresetMode =
  | 'editor'
  | 'stem-splitter'
  | 'voice-denoise'
  | 'waveform-trimmer'
  | 'podcast-master';

const MODE_META: Record<
  AudioPresetMode,
  { title: string; subtitle: string; href: string; badge: string }
> = {
  editor: {
    title: 'Audio Studio & Waveform Editor',
    subtitle:
      'Interactive peak waveform, non-destructive trim/silence removal, 10-band EQ, compressor, M/S stem isolation, and MP3/WAV/FLAC/AAC export.',
    href: '/tools/audio-editor',
    badge: 'Web Audio + FFmpeg WASM',
  },
  'stem-splitter': {
    title: 'Stem Splitter (Mid/Side & Crossover)',
    subtitle:
      'Isolate center-panned vocals, stereo side instruments, low drums/bass, or high air frequencies locally via Web Audio stereo matrix and crossover DSP.',
    href: '/tools/audio/stem-splitter',
    badge: 'Local M/S Stereo DSP',
  },
  'voice-denoise': {
    title: 'Voice De-Noise & Hum Cleaner',
    subtitle:
      'Strip 85 Hz sub-rumble, 50/60 Hz mains hum, boost spoken presence, and level voice dynamics offline without uploading recordings.',
    href: '/tools/audio/voice-denoise',
    badge: 'Local Voice Clean',
  },
  'waveform-trimmer': {
    title: 'Waveform & Silence Trimmer',
    subtitle:
      'Inspect decoded audio peaks, trim exact start/end ranges, and auto-strip dead air pauses in one click.',
    href: '/tools/audio/waveform-trimmer',
    badge: 'Zero-Upload Trimmer',
  },
  'podcast-master': {
    title: 'Podcast Master & ID3 Tagger',
    subtitle:
      'Chain voice de-noise, vocal compression, peak normalization (-1 dB), custom ID3 tags, or join multi-track episodes cleanly.',
    href: '/tools/audio/podcast-master',
    badge: 'Mastering Chain',
  },
};

function formatTimeSec(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(2);
  return `${mins}:${Number(rem) < 10 ? '0' : ''}${rem}`;
}

export default function AudioEditorWorkspace({
  presetMode = 'editor',
}: {
  presetMode?: AudioPresetMode;
}) {
  const meta = MODE_META[presetMode];
  const { artifact, setArtifactFromFile } = useOpenedArtifact();

  const [file, setFile] = useState<File | null>(null);
  const [joinFiles, setJoinFiles] = useState<File[]>([]);
  const [activeTab, setActiveTab] = useState<'studio' | 'join'>('studio');

  const [history, setHistory] = useState<AudioBuffer[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const currentBuffer = historyIdx >= 0 ? history[historyIdx] : null;
  const analysis: AudioWaveformAnalysis | null = useMemo(
    () => (currentBuffer ? analyzeAudioBuffer(currentBuffer, 180, -40, 0.45) : null),
    [currentBuffer]
  );
  const loudnessBpm = useMemo(
    () => (currentBuffer ? estimateAudioBpmAndLoudness(currentBuffer) : null),
    [currentBuffer]
  );

  // Selection & playback
  const [selStart, setSelStart] = useState(0);
  const [selEnd, setSelEnd] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const playCtxRef = useRef<AudioContext | null>(null);
  const playSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const playOffsetRef = useRef(0);
  const playStartedAtRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // DSP controls seeded cleanly by presetMode
  const [stemMode, setStemMode] = useState<StemMode>(
    presetMode === 'stem-splitter' ? 'vocals-center' : 'none'
  );
  const [denoiseVoice, setDenoiseVoice] = useState(
    presetMode === 'voice-denoise' || presetMode === 'podcast-master'
  );
  const [humFreqHz, setHumFreqHz] = useState<50 | 60>(60);
  const [compressorEnabled, setCompressorEnabled] = useState(
    presetMode === 'podcast-master' || presetMode === 'voice-denoise'
  );
  const [compThresholdDb, setCompThresholdDb] = useState(-18);
  const [compRatio, setCompRatio] = useState(3.5);
  const [normalizeTargetDb, setNormalizeTargetDb] = useState<number | null>(
    presetMode === 'podcast-master' ? -1 : null
  );
  const [gainDb, setGainDb] = useState(0);
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [eqGainsDb, setEqGainsDb] = useState<number[]>(Array(EQ_BANDS_HZ.length).fill(0));
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [reverbMix, setReverbMix] = useState(0);
  const [reverbDecaySec, setReverbDecaySec] = useState(1.8);
  const [delayMs, setDelayMs] = useState(0);
  const [delayFeedback, setDelayFeedback] = useState(0.25);
  const [stereoWidth, setStereoWidth] = useState(1);
  const [noiseGateDb, setNoiseGateDb] = useState<number | null>(null);
  const [spatial8dHz, setSpatial8dHz] = useState(0);

  const applyStudioPreset = (preset: 'flat' | 'podcast' | 'master' | 'bass' | '8d' | 'cathedral') => {
    if (preset === 'flat') {
      setDenoiseVoice(false); setCompressorEnabled(false); setNormalizeTargetDb(null);
      setEqGainsDb(Array(EQ_BANDS_HZ.length).fill(0));
      setPitchSemitones(0); setReverbMix(0); setDelayMs(0); setStereoWidth(1); setNoiseGateDb(null); setSpatial8dHz(0);
    } else if (preset === 'podcast') {
      setDenoiseVoice(true); setCompressorEnabled(true); setCompThresholdDb(-20); setCompRatio(3.5);
      setNormalizeTargetDb(-1); setNoiseGateDb(-48); setReverbMix(0); setSpatial8dHz(0);
      setEqGainsDb([-4, -2, 0, 1, 0, 0, 2, 3, 2, 0]);
    } else if (preset === 'master') {
      setDenoiseVoice(false); setCompressorEnabled(true); setCompThresholdDb(-14); setCompRatio(2.5);
      setNormalizeTargetDb(-1); setStereoWidth(1.25); setReverbMix(0.06); setSpatial8dHz(0);
      setEqGainsDb([2, 2, 1, 0, -1, 0, 1, 2, 2, 3]);
    } else if (preset === 'bass') {
      setCompressorEnabled(true); setCompThresholdDb(-16); setCompRatio(3);
      setNormalizeTargetDb(-1); setEqGainsDb([6, 7, 5, 2, 0, 0, 0, 1, 1, 0]);
    } else if (preset === '8d') {
      setSpatial8dHz(0.14); setReverbMix(0.28); setReverbDecaySec(2.2); setStereoWidth(1.35); setNormalizeTargetDb(-1);
    } else if (preset === 'cathedral') {
      setReverbMix(0.45); setReverbDecaySec(3.6); setDelayMs(180); setDelayFeedback(0.32); setStereoWidth(1.2);
    }
  };

  // Export & metadata
  const [exportFormat, setExportFormat] = useState<AudioExportFormat>(
    presetMode === 'podcast-master' ? 'mp3' : 'wav'
  );
  const [bitrateKbps, setBitrateKbps] = useState(192);
  const [id3Title, setId3Title] = useState('');
  const [id3Artist, setId3Artist] = useState('');
  const [id3Album, setId3Album] = useState('');
  const [crossfadeSec, setCrossfadeSec] = useState(0.5);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AudioExportResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const handoffDoneRef = useRef(false);

  const stopPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    try {
      playSrcRef.current?.stop();
    } catch {}
    playSrcRef.current = null;
    if (playCtxRef.current) {
      void playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => () => stopPlayback(), [stopPlayback]);

  const loadAudioFile = useCallback(
    async (f: File) => {
      stopPlayback();
      setFile(f);
      setJoinFiles((prev) => (prev.length === 0 ? [f] : prev));
      setResult(null);
      setErrorMsg(null);
      setBusy(true);
      setProgress(15);
      try {
        const buf = await decodeAudioFile(f, (p) => setProgress(p));
        setHistory([buf]);
        setHistoryIdx(0);
        setSelStart(0);
        setSelEnd(Number(buf.duration.toFixed(2)));
        setPlayheadSec(0);
        setArtifactFromFile(f, 'audio', meta.href);
        setProgress(100);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to decode audio file.');
      } finally {
        setBusy(false);
      }
    },
    [meta.href, setArtifactFromFile, stopPlayback]
  );

  // Consume active audio/video session artifact automatically on mount if offered via ?handoff=1 or open audio file
  useEffect(() => {
    if (handoffDoneRef.current || file) return;
    if (artifact?.file && (artifact.domain === 'audio' || artifact.domain === 'video')) {
      handoffDoneRef.current = true;
      void loadAudioFile(artifact.file);
    }
  }, [artifact, file, loadAudioFile]);

  const pushHistoryBuffer = (next: AudioBuffer) => {
    stopPlayback();
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      const updated = [...sliced, next].slice(-10);
      setHistoryIdx(updated.length - 1);
      return updated;
    });
    setSelStart(0);
    setSelEnd(Number(next.duration.toFixed(2)));
    setPlayheadSec(0);
  };

  // Draw live stereo peak waveform + selection + silence overlays on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !analysis) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Silence zones
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    for (const reg of analysis.silenceRegions) {
      const x1 = (reg.startSec / analysis.durationSec) * w;
      const x2 = (reg.endSec / analysis.durationSec) * w;
      ctx.fillRect(x1, 0, Math.max(2, x2 - x1), h);
    }

    // Active selection window
    const s1 = (selStart / analysis.durationSec) * w;
    const s2 = (selEnd / analysis.durationSec) * w;
    ctx.fillStyle = 'rgba(79, 70, 229, 0.15)';
    ctx.fillRect(s1, 0, Math.max(2, s2 - s1), h);

    // Bars
    const midY = h / 2;
    const barW = w / analysis.peaks.length;
    for (let i = 0; i < analysis.peaks.length; i += 1) {
      const x = i * barW;
      const barTime = (i / analysis.peaks.length) * analysis.durationSec;
      const inSel = barTime >= selStart && barTime <= selEnd;
      const amp = Math.max(0.03, analysis.peaks[i]) * (h * 0.44);
      ctx.fillStyle = inSel ? '#4f46e5' : '#71717a';
      ctx.fillRect(x + 0.5, midY - amp, Math.max(1.5, barW - 1.2), amp * 2);
    }

    // Center line
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(0, midY, w, 1);

    // Playhead
    const px = Math.min(w - 1, Math.max(0, (playheadSec / analysis.durationSec) * w));
    ctx.fillStyle = '#10b981';
    ctx.fillRect(px, 0, 2, h);
  }, [analysis, selStart, selEnd, playheadSec]);

  const handleWaveformClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!analysis || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const sec = Number((pct * analysis.durationSec).toFixed(2));
    if (e.shiftKey) {
      if (sec >= selStart) setSelEnd(sec);
      else {
        setSelEnd(selStart);
        setSelStart(sec);
      }
    } else {
      setPlayheadSec(sec);
    }
  };

  const togglePlaySelection = (playFull = false) => {
    if (!currentBuffer) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const src = ctx.createBufferSource();
    src.buffer = currentBuffer;
    src.connect(ctx.destination);
    const startSec = playFull ? 0 : Math.min(selStart, Math.max(0, currentBuffer.duration - 0.1));
    const durSec = playFull ? currentBuffer.duration : Math.max(0.1, selEnd - startSec);
    playCtxRef.current = ctx;
    playSrcRef.current = src;
    playOffsetRef.current = startSec;
    playStartedAtRef.current = ctx.currentTime;
    setIsPlaying(true);

    src.onended = () => stopPlayback();
    src.start(0, startSec, durSec);

    const tick = () => {
      if (!playCtxRef.current) return;
      const elapsed = playCtxRef.current.currentTime - playStartedAtRef.current;
      const cur = Math.min(currentBuffer.duration, playOffsetRef.current + elapsed);
      setPlayheadSec(cur);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const applyDspToWorkspace = async (overrideOpts?: Partial<AudioDspOptions>) => {
    if (!currentBuffer || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const processed = await processAudioBufferOffline(currentBuffer, {
        trimStartSec: overrideOpts?.trimStartSec ?? 0,
        trimEndSec: overrideOpts?.trimEndSec ?? currentBuffer.duration,
        gainDb,
        normalizeTargetDb,
        fadeInSec,
        fadeOutSec,
        eqGainsDb,
        compressorEnabled,
        compThresholdDb,
        compRatio,
        denoiseVoice,
        humFreqHz,
        reverse: overrideOpts?.reverse ?? false,
        playbackRate,
        stemMode,
        pitchSemitones,
        reverbMix,
        reverbDecaySec,
        delayMs,
        delayFeedback,
        stereoWidth,
        noiseGateThresholdDb: noiseGateDb,
        spatial8dHz,
        ...overrideOpts,
      });
      pushHistoryBuffer(processed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'DSP processing failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleTrimToSelection = () => {
    void applyDspToWorkspace({ trimStartSec: selStart, trimEndSec: selEnd });
  };

  const handleCutSilence = () => {
    if (!currentBuffer || !analysis?.silenceRegions.length) return;
    const clean = removeSilenceFromBuffer(currentBuffer, analysis.silenceRegions, 0.06);
    pushHistoryBuffer(clean);
  };

  const handleExportMaster = async () => {
    if (activeTab === 'join') {
      if (joinFiles.length < 2) {
        setErrorMsg('Add at least 2 audio tracks to join.');
        return;
      }
      setBusy(true);
      setErrorMsg(null);
      setProgress(10);
      abortRef.current = new AbortController();
      try {
        const res = await joinAudioFilesAndExport(
          joinFiles,
          exportFormat,
          crossfadeSec,
          (p) => setProgress(p),
          abortRef.current.signal
        );
        setResult(res);
        await saveWorkspaceOutput({
          fileName: res.fileName,
          toolName: meta.title,
          toolHref: meta.href,
          domain: 'audio',
          mimeType: res.mimeType,
          sizeBytes: res.sizeBytes,
          blob: res.blob,
        }).catch(() => {});
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Join failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!currentBuffer || !file) {
      setErrorMsg('Load an audio or video file first.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setProgress(15);
    abortRef.current = new AbortController();
    try {
      // Apply active DSP settings on export when exporting directly
      const rendered = await processAudioBufferOffline(currentBuffer, {
        trimStartSec: 0,
        trimEndSec: currentBuffer.duration,
        gainDb,
        normalizeTargetDb,
        fadeInSec,
        fadeOutSec,
        eqGainsDb,
        compressorEnabled,
        compThresholdDb,
        compRatio,
        denoiseVoice,
        humFreqHz,
        playbackRate,
        stemMode,
        pitchSemitones,
        reverbMix,
        reverbDecaySec,
        delayMs,
        delayFeedback,
        stereoWidth,
        noiseGateThresholdDb: noiseGateDb,
        spatial8dHz,
      });
      const res = await exportAudioBuffer(rendered, file.name, exportFormat, {
        bitrateKbps,
        metadata: {
          title: id3Title,
          artist: id3Artist,
          album: id3Album,
        },
        suffix: presetMode === 'editor' ? 'master' : presetMode,
        onProgress: (p) => setProgress(p),
        signal: abortRef.current.signal,
      });
      setResult(res);
      await saveWorkspaceOutput({
        fileName: res.fileName,
        toolName: meta.title,
        toolHref: meta.href,
        domain: 'audio',
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
        blob: res.blob,
      }).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to All Tools</span>
        </Link>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { href: '/tools/audio-editor', label: 'Waveform DAW' },
              { href: '/tools/audio/stem-splitter', label: 'Stem Splitter' },
              { href: '/tools/audio/voice-denoise', label: 'Voice De-Noise' },
              { href: '/tools/audio/waveform-trimmer', label: 'Silence Trimmer' },
              { href: '/tools/audio/podcast-master', label: 'Podcast Master' },
              { href: '/tools/speech-studio', label: 'Speech & TTS' },
            ] as const
          ).map((nav) => (
            <Link
              key={nav.href}
              href={nav.href}
              className={`px-2.5 py-1 rounded-lg border font-medium ${
                meta.href === nav.href
                  ? 'bg-brand text-brand-fg border-brand'
                  : 'border-line bg-surface text-content-secondary hover:text-content'
              }`}
            >
              {nav.label}
            </Link>
          ))}
        </div>
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <AudioWaveform className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>{meta.badge}</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          {meta.title}
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">{meta.subtitle}</p>
      </header>

      {/* Mode switcher: Single Waveform Workstation vs Multi-Track Joiner */}
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('studio')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
            activeTab === 'studio'
              ? 'bg-brand text-brand-fg border-brand'
              : 'bg-surface border-line text-content-secondary hover:text-content'
          }`}
        >
          Waveform Editor &amp; Mastering
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('join')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
            activeTab === 'join'
              ? 'bg-brand text-brand-fg border-brand'
              : 'bg-surface border-line text-content-secondary hover:text-content'
          }`}
        >
          Join Audio Tracks ({joinFiles.length})
        </button>
      </div>

      {activeTab === 'studio' ? (
        <div className="space-y-5">
          {/* File upload bar */}
          <label className="p-5 rounded-2xl border-2 border-dashed border-line bg-surface hover:border-line-hover cursor-pointer flex flex-wrap items-center justify-between gap-4 focus-within:ring-2 focus-within:ring-brand">
            <div className="flex items-center gap-3 min-w-0">
              <FolderOpen className="w-6 h-6 text-brand shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-content truncate">
                  {file ? file.name : 'Choose an audio or video file (MP3, WAV, FLAC, M4A, OGG, MP4)'}
                </div>
                <div className="text-xs text-content-secondary">
                  {file
                    ? `${formatBytes(file.size)} — decoded 100% locally in Web Audio memory`
                    : 'Click to browse or drop from your active session workspace'}
                </div>
              </div>
            </div>
            <input
              type="file"
              accept="audio/*,video/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadAudioFile(f);
              }}
            />
          </label>

          {analysis && currentBuffer && (
            <>
              {/* Interactive Waveform Canvas & Transport */}
              <div className="p-5 rounded-2xl border border-line bg-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                    <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-content">
                      {formatTimeSec(analysis.durationSec)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-content-secondary">
                      {analysis.sampleRate} Hz ({analysis.channels}ch)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-content-secondary">
                      Peak {analysis.peakDb} dB
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-content-secondary">
                      RMS {analysis.rmsDb} dB
                    </span>
                    {loudnessBpm && (
                      <>
                        <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-brand font-semibold">
                          ~{loudnessBpm.approxLufs} LUFS
                        </span>
                        <span className="px-2 py-0.5 rounded bg-surface-elevated border border-line text-content">
                          {loudnessBpm.estimatedBpm} BPM
                        </span>
                      </>
                    )}
                    <span className="px-2 py-0.5 rounded bg-warning-bg border border-warning/30 text-warning">
                      {analysis.silenceRegions.length} silence zone(s)
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={historyIdx <= 0 || busy}
                      onClick={() => setHistoryIdx((i) => Math.max(0, i - 1))}
                      title="Undo DSP step"
                      className="p-1.5 rounded-lg border border-line bg-surface-elevated disabled:opacity-40"
                    >
                      <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={historyIdx >= history.length - 1 || busy}
                      onClick={() => setHistoryIdx((i) => Math.min(history.length - 1, i + 1))}
                      title="Redo DSP step"
                      className="p-1.5 rounded-lg border border-line bg-surface-elevated disabled:opacity-40"
                    >
                      <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <canvas
                  ref={canvasRef}
                  width={900}
                  height={140}
                  onClick={handleWaveformClick}
                  aria-label="Interactive audio waveform canvas; click to seek, Shift+click to set range"
                  className="w-full h-36 rounded-xl border border-line bg-surface-elevated cursor-crosshair"
                />
                <p className="text-[11px] text-content-secondary">
                  Click waveform to scrub playhead ({formatTimeSec(playheadSec)}); hold Shift+click or drag numbers below to set trim bounds. Amber shading marks detected silent gaps.
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePlaySelection(false)}
                      className="px-3.5 py-1.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play Selection'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePlaySelection(true)}
                      className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Play Full</span>
                    </button>
                    {isPlaying && (
                      <button
                        type="button"
                        onClick={stopPlayback}
                        className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Square className="w-3 h-3" />
                        <span>Stop</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1">
                      <span className="text-content-secondary">Start (s)</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={selEnd}
                        value={selStart}
                        onChange={(e) => setSelStart(Math.max(0, Math.min(selEnd, Number(e.target.value) || 0)))}
                        className="w-20 px-2 py-1 rounded-lg border border-line bg-surface-elevated font-mono tabular-nums"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <span className="text-content-secondary">End (s)</span>
                      <input
                        type="number"
                        step="0.1"
                        min={selStart}
                        max={analysis.durationSec}
                        value={selEnd}
                        onChange={(e) =>
                          setSelEnd(Math.min(analysis.durationSec, Math.max(selStart, Number(e.target.value) || 0)))
                        }
                        className="w-20 px-2 py-1 rounded-lg border border-line bg-surface-elevated font-mono tabular-nums"
                      />
                    </label>
                  </div>

                  {/* Quick Mastering Presets & Creative FX Rack */}
                  <div className="space-y-3 pt-3 border-t border-line">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-content mr-1">Presets:</span>
                      {(
                        [
                          ['flat', 'Flat'],
                          ['podcast', 'Podcast'],
                          ['master', 'Music Master'],
                          ['bass', 'Bass Boost'],
                          ['8d', '8D Spatial'],
                          ['cathedral', 'Hall Reverb'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => applyStudioPreset(id)}
                          className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] font-medium text-content-secondary hover:text-content"
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Pitch ({pitchSemitones >= 0 ? `+${pitchSemitones}` : pitchSemitones} st)</span>
                        <input type="range" min={-12} max={12} step={1} value={pitchSemitones} onChange={(e) => setPitchSemitones(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Reverb ({Math.round(reverbMix * 100)}%)</span>
                        <input type="range" min={0} max={0.8} step={0.05} value={reverbMix} onChange={(e) => setReverbMix(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Echo ({delayMs} ms)</span>
                        <input type="range" min={0} max={600} step={20} value={delayMs} onChange={(e) => setDelayMs(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Stereo ({Math.round(stereoWidth * 100)}%)</span>
                        <input type="range" min={0} max={1.8} step={0.05} value={stereoWidth} onChange={(e) => setStereoWidth(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Noise Gate</span>
                        <select value={noiseGateDb === null ? 'off' : String(noiseGateDb)} onChange={(e) => setNoiseGateDb(e.target.value === 'off' ? null : Number(e.target.value))} className="w-full px-2 py-1 rounded-lg border border-line bg-surface-elevated">
                          <option value="off">Off</option>
                          <option value="-55">-55 dB (Gentle)</option>
                          <option value="-45">-45 dB (Tight Voice)</option>
                          <option value="-35">-35 dB (Aggressive)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">8D Auto-Pan</span>
                        <select value={String(spatial8dHz)} onChange={(e) => setSpatial8dHz(Number(e.target.value))} className="w-full px-2 py-1 rounded-lg border border-line bg-surface-elevated">
                          <option value="0">Off</option>
                          <option value="0.12">Slow Orbit (8s)</option>
                          <option value="0.22">Fast Orbit (4.5s)</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Quick Edit Operations */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleTrimToSelection}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated hover:border-line-hover text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Crop to Selection</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || analysis.silenceRegions.length === 0}
                    onClick={handleCutSilence}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated hover:border-line-hover text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    <span>Cut {analysis.silenceRegions.length} Silent Pause(s)</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyDspToWorkspace({ reverse: true })}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated hover:border-line-hover text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reverse</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyDspToWorkspace()}
                    className="px-3 py-1.5 rounded-xl bg-surface-elevated border border-brand/40 text-brand text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Commit DSP Rack to Waveform</span>
                  </button>
                </div>
              </div>

              {/* DSP Rack + Mastering Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
                  <div className="font-bold text-sm text-content">Voice Clean, Stems &amp; Dynamics</div>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={denoiseVoice}
                      onChange={(e) => setDenoiseVoice(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-semibold text-content block">
                        Voice De-Noise &amp; Hum Removal
                      </span>
                      <span className="text-content-secondary">
                        Applies 85 Hz rumble filter, {humFreqHz} Hz AC notch, and 3.2 kHz spoken clarity shelf.
                      </span>
                    </span>
                  </label>

                  {denoiseVoice && (
                    <div className="flex items-center gap-3 pl-5">
                      <span className="text-content-secondary">AC Mains Hum Notch:</span>
                      <button
                        type="button"
                        onClick={() => setHumFreqHz(60)}
                        className={`px-2.5 py-1 rounded-lg border font-semibold ${humFreqHz === 60 ? 'bg-brand text-brand-fg border-brand' : 'bg-surface-elevated border-line'}`}
                      >
                        60 Hz (Americas)
                      </button>
                      <button
                        type="button"
                        onClick={() => setHumFreqHz(50)}
                        className={`px-2.5 py-1 rounded-lg border font-semibold ${humFreqHz === 50 ? 'bg-brand text-brand-fg border-brand' : 'bg-surface-elevated border-line'}`}
                      >
                        50 Hz (EU / Asia)
                      </button>
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={compressorEnabled}
                      onChange={(e) => setCompressorEnabled(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-semibold text-content block">
                        Broadcast Dynamics Compressor
                      </span>
                      <span className="text-content-secondary">
                        Tames loud peaks and lifts quiet speech automatically.
                      </span>
                    </span>
                  </label>

                  {compressorEnabled && (
                    <div className="grid grid-cols-2 gap-3 pl-5">
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Threshold ({compThresholdDb} dB)</span>
                        <input
                          type="range"
                          min={-40}
                          max={-4}
                          value={compThresholdDb}
                          onChange={(e) => setCompThresholdDb(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Ratio ({compRatio}:1)</span>
                        <input
                          type="range"
                          min={1.5}
                          max={12}
                          step={0.5}
                          value={compRatio}
                          onChange={(e) => setCompRatio(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-2 border-t border-line">
                    <span className="font-semibold text-content block">
                      Mid/Side &amp; Crossover Stem Mode
                    </span>
                    <select
                      value={stemMode}
                      onChange={(e) => setStemMode(e.target.value as StemMode)}
                      className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium"
                    >
                      <option value="none">Full Mix (Unmodified)</option>
                      <option value="vocals-center">Isolate Center Vocals (M/S Mid + Bandpass)</option>
                      <option value="instrumental-sides">Extract Stereo Sides / Backing (L-R Cancel)</option>
                      <option value="drums-bass-low">Low Bass &amp; Kick Bed (&lt; 260 Hz)</option>
                      <option value="high-air">High Percussion &amp; Air (&gt; 2.6 kHz)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line">
                    <label className="space-y-1">
                      <span className="text-content-secondary block">Gain ({gainDb} dB)</span>
                      <input
                        type="number"
                        min={-24}
                        max={24}
                        value={gainDb}
                        onChange={(e) => setGainDb(Number(e.target.value) || 0)}
                        className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-content-secondary block">Normalize</span>
                      <select
                        value={normalizeTargetDb === null ? 'off' : String(normalizeTargetDb)}
                        onChange={(e) =>
                          setNormalizeTargetDb(e.target.value === 'off' ? null : Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated"
                      >
                        <option value="off">Off</option>
                        <option value="-1">-1 dB (Broadcast)</option>
                        <option value="-3">-3 dB (Safe Headroom)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-content-secondary block">Fade In (s)</span>
                      <input
                        type="number"
                        min={0}
                        max={15}
                        step={0.1}
                        value={fadeInSec}
                        onChange={(e) => setFadeInSec(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-content-secondary block">Speed ({playbackRate}x)</span>
                      <input
                        type="number"
                        min={0.5}
                        max={2.0}
                        step={0.05}
                        value={playbackRate}
                        onChange={(e) =>
                          setPlaybackRate(Math.max(0.5, Math.min(2, Number(e.target.value) || 1)))
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
                      />
                    </label>
                  </div>

                  {/* Quick Mastering Presets & Creative FX Rack */}
                  <div className="space-y-3 pt-3 border-t border-line">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-content mr-1">Presets:</span>
                      {(
                        [
                          ['flat', 'Flat'],
                          ['podcast', 'Podcast'],
                          ['master', 'Music Master'],
                          ['bass', 'Bass Boost'],
                          ['8d', '8D Spatial'],
                          ['cathedral', 'Hall Reverb'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => applyStudioPreset(id)}
                          className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] font-medium text-content-secondary hover:text-content"
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Pitch ({pitchSemitones >= 0 ? `+${pitchSemitones}` : pitchSemitones} st)</span>
                        <input type="range" min={-12} max={12} step={1} value={pitchSemitones} onChange={(e) => setPitchSemitones(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Reverb ({Math.round(reverbMix * 100)}%)</span>
                        <input type="range" min={0} max={0.8} step={0.05} value={reverbMix} onChange={(e) => setReverbMix(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Echo ({delayMs} ms)</span>
                        <input type="range" min={0} max={600} step={20} value={delayMs} onChange={(e) => setDelayMs(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Stereo ({Math.round(stereoWidth * 100)}%)</span>
                        <input type="range" min={0} max={1.8} step={0.05} value={stereoWidth} onChange={(e) => setStereoWidth(Number(e.target.value))} className="w-full" />
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Noise Gate</span>
                        <select value={noiseGateDb === null ? 'off' : String(noiseGateDb)} onChange={(e) => setNoiseGateDb(e.target.value === 'off' ? null : Number(e.target.value))} className="w-full px-2 py-1 rounded-lg border border-line bg-surface-elevated">
                          <option value="off">Off</option>
                          <option value="-55">-55 dB (Gentle)</option>
                          <option value="-45">-45 dB (Tight Voice)</option>
                          <option value="-35">-35 dB (Aggressive)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">8D Auto-Pan</span>
                        <select value={String(spatial8dHz)} onChange={(e) => setSpatial8dHz(Number(e.target.value))} className="w-full px-2 py-1 rounded-lg border border-line bg-surface-elevated">
                          <option value="0">Off</option>
                          <option value="0.12">Slow Orbit (8s)</option>
                          <option value="0.22">Fast Orbit (4.5s)</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>

                {/* 10-band EQ + Export & ID3 Tags */}
                <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-content">10-Band Parametric EQ</span>
                    <button
                      type="button"
                      onClick={() => setEqGainsDb(Array(EQ_BANDS_HZ.length).fill(0))}
                      className="text-[11px] font-semibold text-brand hover:underline"
                    >
                      Reset Flat
                    </button>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                    {EQ_BANDS_HZ.map((hz, idx) => (
                      <label key={hz} className="flex flex-col items-center gap-1">
                        <span className="font-mono text-[10px] text-content-secondary">
                          {hz >= 1000 ? `${hz / 1000}k` : hz}
                        </span>
                        <input
                          type="number"
                          min={-12}
                          max={12}
                          step={1}
                          value={eqGainsDb[idx]}
                          onChange={(e) => {
                            const val = Math.max(-12, Math.min(12, Number(e.target.value) || 0));
                            setEqGainsDb((prev) => prev.map((g, i) => (i === idx ? val : g)));
                          }}
                          className="w-full px-1 py-1 text-center rounded border border-line bg-surface-elevated font-mono text-[11px]"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-line space-y-3">
                    <div className="font-bold text-sm text-content">Export Format &amp; ID3 Tags</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Container</span>
                        <select
                          value={exportFormat}
                          onChange={(e) => setExportFormat(e.target.value as AudioExportFormat)}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold"
                        >
                          <option value="wav">WAV (Lossless PCM)</option>
                          <option value="mp3">MP3 (ID3 Supported)</option>
                          <option value="flac">FLAC (Lossless)</option>
                          <option value="aac">M4A / AAC</option>
                          <option value="ogg">OGG Vorbis</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-content-secondary block">Bitrate</span>
                        <select
                          disabled={exportFormat === 'wav' || exportFormat === 'flac'}
                          value={bitrateKbps}
                          onChange={(e) => setBitrateKbps(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated disabled:opacity-50"
                        >
                          <option value={128}>128 kbps</option>
                          <option value={192}>192 kbps</option>
                          <option value={320}>320 kbps</option>
                        </select>
                      </label>
                      <label className="space-y-1 col-span-2">
                        <span className="text-content-secondary block">Title Tag</span>
                        <input
                          type="text"
                          value={id3Title}
                          onChange={(e) => setId3Title(e.target.value)}
                          placeholder="Episode or track title"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={id3Artist}
                        onChange={(e) => setId3Artist(e.target.value)}
                        placeholder="Artist / Host"
                        className="px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated"
                      />
                      <input
                        type="text"
                        value={id3Album}
                        onChange={(e) => setId3Album(e.target.value)}
                        placeholder="Album / Podcast Series"
                        className="px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-content">Join &amp; Crossfade Multiple Tracks</div>
              <p className="text-content-secondary">
                Combine podcast intros, voice clips, or music tracks cleanly in browser memory.
              </p>
            </div>
            <label className="px-3.5 py-2 rounded-xl bg-surface-elevated border border-line hover:border-line-hover font-semibold cursor-pointer inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Audio Files</span>
              <input
                type="file"
                multiple
                accept="audio/*"
                className="sr-only"
                onChange={(e) => {
                  const picked = Array.from(e.target.files || []);
                  if (picked.length) setJoinFiles((prev) => [...prev, ...picked]);
                }}
              />
            </label>
          </div>

          {joinFiles.length > 0 && (
            <div className="space-y-1.5">
              {joinFiles.map((jf, i) => (
                <div
                  key={`${jf.name}-${i}`}
                  className="flex items-center justify-between px-3 py-2 rounded-xl border border-line bg-surface-elevated"
                >
                  <span className="font-medium text-content truncate">
                    {i + 1}. {jf.name} ({formatBytes(jf.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setJoinFiles((prev) => prev.filter((_, idx) => idx !== i))}
                    className="p-1 text-content-secondary hover:text-error"
                    aria-label={`Remove ${jf.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-line">
            <label className="inline-flex items-center gap-2">
              <span className="font-semibold text-content">Crossfade (sec):</span>
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={crossfadeSec}
                onChange={(e) => setCrossfadeSec(Math.max(0, Math.min(5, Number(e.target.value) || 0)))}
                className="w-20 px-2 py-1 rounded-lg border border-line bg-surface-elevated font-mono"
              />
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="font-semibold text-content">Output Format:</span>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as AudioExportFormat)}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated font-semibold"
              >
                <option value="wav">WAV</option>
                <option value="mp3">MP3</option>
                <option value="flac">FLAC</option>
                <option value="aac">AAC</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl border border-error/30 bg-error-bg text-error text-xs font-medium">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || (activeTab === 'studio' ? !currentBuffer : joinFiles.length < 2)}
          onClick={() => void handleExportMaster()}
          className="px-5 py-2.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
              <span>Processing Audio ({progress}%)…</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {activeTab === 'join'
                  ? `Join ${joinFiles.length} Track(s) & Export ${exportFormat.toUpperCase()}`
                  : `Render & Export ${exportFormat.toUpperCase()}`}
              </span>
            </>
          )}
        </button>
      </div>

      {result && (
        <WorkspaceResultCard
          fileName={result.fileName}
          sizeBytes={result.sizeBytes}
          elapsedMs={result.elapsedMs}
          summary={result.summary}
          statusLabel="Browser Audio DSP"
          onDownload={(finalName) => {
            const a = document.createElement('a');
            a.href = result.url;
            a.download = finalName;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }}
          onReset={() => setResult(null)}
          chainTargets={[
            { href: '/tools/speech-studio', label: 'Transcribe Speech' },
            { href: '/tools/audio-video-merger', label: 'Merge to Video' },
            { href: '/tools/metadata-scrubber', label: 'Inspect Tags' },
          ]}
        />
      )}
    </div>
  );
}
