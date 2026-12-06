'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  FolderOpen,
} from 'lucide-react';
import { decodeAudioFile, createStandaloneAudioBuffer } from '@/lib/audio/audio-engine';
import { getBrowserOfflineWhisper } from '@/lib/ai/speech-engine';
import { FFmpegWorkerClient } from '@/lib/ffmpeg/ffmpeg-client';
import { probeLocalMediaDurationSec } from '@/lib/tier1-local';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import WorkspaceResultCard from '@/components/studio/WorkspaceResultCard';
import { formatBytes } from '@/lib/formatters';

interface TimelineClip {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  keep: boolean;
}

interface TimelineRenderResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  elapsedMs: number;
  summary: string;
}

async function renderOverlayBannerPng(text: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(40, 20, 1200, 96, 18);
    ctx.fill();
    ctx.font = 'bold 38px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 64), 640, 68);
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Overlay canvas export failed'))), 'image/png');
  });
}

export default function VideoTimelineEditor() {
  const { artifact, setArtifactFromFile } = useOpenedArtifact();
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [clips, setClips] = useState<TimelineClip[]>([]);

  const [overlayText, setOverlayText] = useState('');
  const [muteAudio, setMuteAudio] = useState(false);
  const [audioGain, setAudioGain] = useState(1.0);
  const [colorGrade, setColorGrade] = useState<'none' | 'bw' | 'vivid' | 'warm' | 'cinema'>('none');
  const [speedRate, setSpeedRate] = useState<number>(1.0);
  const [fadeSec, setFadeSec] = useState<number>(0);
  const [exportHeight, setExportHeight] = useState<0 | 1080 | 720>(0);
  const [transcriptLines, setTranscriptLines] = useState<Array<{ startSec: number; endSec: number; text: string }>>([]);
  const [transcribing, setTranscribing] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<TimelineRenderResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  const loadVideoFile = async (f: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(f);
    setFile(f);
    setVideoUrl(nextUrl);
    setResult(null);
    setErrorMsg(null);
    setTranscriptLines([]);
    setArtifactFromFile(f, 'video', '/tools/video-editor');

    const dur = (await probeLocalMediaDurationSec(f).catch(() => 10)) ?? 10;
    const safeDur = dur > 0 ? Number(dur.toFixed(2)) : 10;
    setDurationSec(safeDur);
    setClips([
      {
        id: 'clip-1',
        label: 'Full Timeline Segment',
        startSec: 0,
        endSec: safeDur,
        keep: true,
      },
    ]);
  };

  useEffect(() => {
    if (!file && artifact?.file && artifact.domain === 'video') {
      void loadVideoFile(artifact.file);
    }
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact]);

  const splitAtPlayhead = () => {
    const t = Number(currentTime.toFixed(2));
    if (t <= 0.1 || t >= durationSec - 0.1) return;
    setClips((prev) => {
      const next: TimelineClip[] = [];
      for (const c of prev) {
        if (t > c.startSec + 0.1 && t < c.endSec - 0.1) {
          next.push({
            id: `${c.id}-a-${Date.now()}`,
            label: `${c.label} (Part 1)`,
            startSec: c.startSec,
            endSec: t,
            keep: c.keep,
          });
          next.push({
            id: `${c.id}-b-${Date.now()}`,
            label: `${c.label} (Part 2)`,
            startSec: t,
            endSec: c.endSec,
            keep: c.keep,
          });
        } else {
          next.push(c);
        }
      }
      return next;
    });
  };

  const keptClips = useMemo(() => clips.filter((c) => c.keep && c.endSec - c.startSec > 0.08), [clips]);

  const handleBuildTranscriptEdl = async () => {
    if (!file || transcribing) return;
    setTranscribing(true);
    setErrorMsg(null);
    try {
      const audioBuf = await decodeAudioFile(file);
      const off = new OfflineAudioContext(1, Math.max(1, Math.floor(audioBuf.duration * 16000)), 16000);
      const mono = createStandaloneAudioBuffer(1, audioBuf.length, audioBuf.sampleRate);
      const dst = mono.getChannelData(0);
      for (let s = 0; s < audioBuf.length; s += 1) {
        dst[s] = audioBuf.getChannelData(0)[s];
      }
      const src = off.createBufferSource();
      src.buffer = mono;
      src.connect(off.destination);
      src.start(0);
      const resampled = await off.startRendering();
      const pcm = resampled.getChannelData(0);

      const whisper = await getBrowserOfflineWhisper();
      if (!whisper) throw new Error('Whisper model unavailable. Retry online once to cache weights.');

      const chunkSamples = 20 * 16000;
      const out: Array<{ startSec: number; endSec: number; text: string }> = [];
      for (let i = 0; i * chunkSamples < pcm.length; i += 1) {
        const start = i * chunkSamples;
        const end = Math.min(pcm.length, start + chunkSamples);
        const txt = await whisper(pcm.subarray(start, end));
        if (txt.trim()) {
          out.push({
            startSec: Number((start / 16000).toFixed(2)),
            endSec: Number((end / 16000).toFixed(2)),
            text: txt.trim(),
          });
        }
      }
      setTranscriptLines(out);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transcript sync failed.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleRenderTimeline = async () => {
    if (!file || !keptClips.length || rendering) return;
    setRendering(true);
    setProgress(10);
    setErrorMsg(null);
    const t0 = performance.now();

    try {
      const client = FFmpegWorkerClient.getInstance();
      await client.init();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
      const inName = `edl_in.${ext}`;
      const outName = `${sanitizeFilenameStem(file.name)}-edited.mp4`;

      const inputFiles: Array<{ name: string; data: File | Blob }> = [{ name: inName, data: file }];
      const hasOverlay = Boolean(overlayText.trim());
      if (hasOverlay) {
        const bannerBlob = await renderOverlayBannerPng(overlayText.trim());
        inputFiles.push({ name: 'banner.png', data: bannerBlob });
      }

      const filters: string[] = [];
      const concatV: string[] = [];
      const gradeFilter =
        colorGrade === 'bw'
          ? ',hue=s=0'
          : colorGrade === 'vivid'
            ? ',eq=contrast=1.12:saturation=1.42'
            : colorGrade === 'warm'
              ? ',eq=brightness=0.03:saturation=1.18,colorbalance=rs=0.08:bs=-0.06'
              : colorGrade === 'cinema'
                ? ',eq=contrast=1.18:brightness=-0.03:saturation=0.92'
                : '';
      const scaleFilter =
        exportHeight > 0 ? `,scale=-2:${exportHeight}:flags=lanczos` : ',scale=trunc(iw/2)*2:trunc(ih/2)*2';
      const speedVideo = Math.abs(speedRate - 1) > 0.02 ? `,setpts=${(1 / speedRate).toFixed(4)}*PTS` : '';

      let audioTempoChain = '';
      if (!muteAudio && Math.abs(speedRate - 1) > 0.02) {
        let rem = speedRate;
        const parts: string[] = [];
        while (rem > 2) { parts.push('atempo=2.0'); rem /= 2; }
        while (rem < 0.5) { parts.push('atempo=0.5'); rem /= 0.5; }
        parts.push(`atempo=${rem.toFixed(3)}`);
        audioTempoChain = `,${parts.join(',')}`;
      }

      keptClips.forEach((c, idx) => {
        filters.push(
          `[0:v]trim=start=${c.startSec}:end=${c.endSec},setpts=PTS-STARTPTS${scaleFilter}${gradeFilter}${speedVideo}[v${idx}]`
        );
        if (!muteAudio) {
          const vol = Math.abs(audioGain - 1) > 0.05 ? `,volume=${audioGain.toFixed(2)}` : '';
          filters.push(
            `[0:a]atrim=start=${c.startSec}:end=${c.endSec},asetpts=PTS-STARTPTS${vol}${audioTempoChain}[a${idx}]`
          );
          concatV.push(`[v${idx}][a${idx}]`);
        } else {
          concatV.push(`[v${idx}]`);
        }
      });

      const totalKeptDurRaw = keptClips.reduce((s, c) => s + (c.endSec - c.startSec), 0) / speedRate;
      const useFade = fadeSec > 0.05 && totalKeptDurRaw > fadeSec * 2 + 0.3;
      const vPostTag = useFade || hasOverlay ? '[postv]' : '[outv]';
      const aPostTag = useFade && !muteAudio ? '[posta]' : '[outa]';

      if (muteAudio) {
        filters.push(`${concatV.join('')}concat=n=${keptClips.length}:v=1:a=0${vPostTag}`);
      } else {
        filters.push(`${concatV.join('')}concat=n=${keptClips.length}:v=1:a=1${vPostTag}${aPostTag}`);
      }

      let curVTag = vPostTag;
      if (useFade) {
        const fadeOutSt = Math.max(0.1, totalKeptDurRaw - fadeSec).toFixed(2);
        const nextV = hasOverlay ? '[fadev]' : '[outv]';
        filters.push(`${curVTag}fade=t=in:st=0:d=${fadeSec},fade=t=out:st=${fadeOutSt}:d=${fadeSec}${nextV}`);
        curVTag = nextV;
        if (!muteAudio) {
          filters.push(`${aPostTag}afade=t=in:st=0:d=${fadeSec},afade=t=out:st=${fadeOutSt}:d=${fadeSec}[outa]`);
        }
      }

      if (hasOverlay) {
        filters.push(`${curVTag}[1:v]overlay=(main_w-overlay_w)/2:main_h-overlay_h-24[outv]`);
      }

      const args = [
        '-y',
        '-i',
        inName,
        ...(hasOverlay ? ['-i', 'banner.png'] : []),
        '-filter_complex',
        filters.join(';'),
        '-map',
        '[outv]',
        ...(muteAudio ? ['-an'] : ['-map', '[outa]', '-c:a', 'aac']),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        outName,
      ];

      const totalKeptDur = keptClips.reduce((s, c) => s + (c.endSec - c.startSec), 0);
      const ffmpegRes = await client.runTask({
        action: 'exec',
        inputFiles,
        args,
        outputFileName: outName,
        outputMimeType: 'video/mp4',
        durationSec: totalKeptDur,
        onProgress: (p) => setProgress(Math.min(98, 12 + Math.round(p.percent * 0.86))),
      });

      const localRes: TimelineRenderResult = {
        blob: ffmpegRes.blob,
        url: ffmpegRes.url,
        fileName: outName,
        mimeType: 'video/mp4',
        sizeBytes: ffmpegRes.sizeBytes,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        summary: `Rendered ${keptClips.length} kept segment(s) (${totalKeptDur.toFixed(1)}s)${
          hasOverlay ? ' with title overlay' : ''
        }.`,
      };
      setResult(localRes);
      await saveWorkspaceOutput({
        fileName: outName,
        toolName: 'Video Timeline Editor',
        toolHref: '/tools/video-editor',
        domain: 'video',
        mimeType: 'video/mp4',
        sizeBytes: ffmpegRes.sizeBytes,
        blob: ffmpegRes.blob,
      }).catch(() => {});
      setProgress(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video timeline render failed.');
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Tools</span>
        </Link>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link href="/tools/screen-recorder" className="px-2.5 py-1 rounded-lg border border-line bg-surface">
            Screen Recorder
          </Link>
          <Link href="/tools/video-silence-remover" className="px-2.5 py-1 rounded-lg border border-line bg-surface">
            Silence Remover
          </Link>
        </div>
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>Timeline + Text EDL + FFmpeg Export</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          Video Timeline &amp; Transcript Editor
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">
          Split clips at playhead, drop unwanted sections, sync spoken transcript jump markers, add lower-third captions, adjust audio gain, and render clean MP4 locally.
        </p>
      </header>

      <label className="p-5 rounded-2xl border-2 border-dashed border-line bg-surface hover:border-line-hover cursor-pointer flex items-center gap-3">
        <FolderOpen className="w-6 h-6 text-brand shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-content truncate">
            {file ? file.name : 'Choose a video file to load into the timeline editor'}
          </div>
          <div className="text-xs text-content-secondary">
            {file ? `${formatBytes(file.size)} — ${durationSec.toFixed(1)}s` : 'MP4, WebM, MOV, MKV supported'}
          </div>
        </div>
        <input
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void loadVideoFile(f);
          }}
        />
      </label>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl border border-error/30 bg-error-bg text-error text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {videoUrl && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Player + Timeline Ruler */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-4 rounded-2xl border border-line bg-surface space-y-3">
              <video
                ref={videoRef}
                controls
                src={videoUrl}
                style={{
                  filter:
                    colorGrade === 'bw'
                      ? 'grayscale(1)'
                      : colorGrade === 'vivid'
                        ? 'contrast(1.12) saturate(1.42)'
                        : colorGrade === 'warm'
                          ? 'sepia(0.18) saturate(1.18) brightness(1.03)'
                          : colorGrade === 'cinema'
                            ? 'contrast(1.18) saturate(0.92) brightness(0.97)'
                            : undefined,
                }}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setDurationSec(Number(d.toFixed(2)));
                    setClips((prev) =>
                      prev.length === 1 && prev[0].id === 'clip-1'
                        ? [{ ...prev[0], endSec: Number(d.toFixed(2)) }]
                        : prev
                    );
                  }
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                className="w-full max-h-80 rounded-xl bg-black object-contain"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono tabular-nums text-content-secondary">
                  Playhead: {currentTime.toFixed(2)}s / {durationSec.toFixed(2)}s
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={splitAtPlayhead}
                    className="px-3 py-1.5 rounded-xl bg-surface-elevated border border-line hover:border-line-hover font-semibold inline-flex items-center gap-1.5"
                  >
                    <Scissors className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    <span>Split Clip at Playhead</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setClips((prev) => [
                        ...prev,
                        {
                          id: `clip-${Date.now()}`,
                          label: `Segment ${prev.length + 1}`,
                          startSec: Number(currentTime.toFixed(2)),
                          endSec: Math.min(durationSec, Number((currentTime + 5).toFixed(2))),
                          keep: true,
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Range</span>
                  </button>
                </div>
              </div>

              {/* Timeline track segments */}
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-xs font-bold text-content">
                  Cut &amp; Keep Segments ({keptClips.length} active)
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {clips.map((c) => (
                    <div
                      key={c.id}
                      className={`p-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                        c.keep
                          ? 'border-brand/30 bg-surface-elevated'
                          : 'border-line bg-surface opacity-55'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={c.keep}
                          onChange={(e) =>
                            setClips((prev) =>
                              prev.map((x) => (x.id === c.id ? { ...x, keep: e.target.checked } : x))
                            )
                          }
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (videoRef.current) videoRef.current.currentTime = c.startSec;
                          }}
                          className="font-semibold text-content hover:text-brand"
                        >
                          {c.label}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono">
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={c.endSec}
                          value={c.startSec}
                          onChange={(e) => {
                            const v = Math.max(0, Math.min(c.endSec, Number(e.target.value) || 0));
                            setClips((prev) => prev.map((x) => (x.id === c.id ? { ...x, startSec: v } : x)));
                          }}
                          className="w-16 px-1.5 py-1 rounded border border-line bg-surface text-center"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          step="0.1"
                          min={c.startSec}
                          max={durationSec}
                          value={c.endSec}
                          onChange={(e) => {
                            const v = Math.min(durationSec, Math.max(c.startSec, Number(e.target.value) || 0));
                            setClips((prev) => prev.map((x) => (x.id === c.id ? { ...x, endSec: v } : x)));
                          }}
                          className="w-16 px-1.5 py-1 rounded border border-line bg-surface text-center"
                        />
                        {clips.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setClips((prev) => prev.filter((x) => x.id !== c.id))}
                            className="p-1 text-content-secondary hover:text-error"
                            aria-label={`Remove ${c.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Overlays, Audio & Text-Driven Transcript Jumps */}
          <div className="lg:col-span-5 space-y-4 text-xs">
            <div className="p-4 rounded-2xl border border-line bg-surface space-y-3">
              <div className="font-bold text-sm text-content flex items-center gap-1.5">
                <Type className="w-4 h-4 text-brand" aria-hidden="true" />
                <span>Banner Overlay &amp; Audio</span>
              </div>

              <label className="space-y-1 block">
                <span className="text-content-secondary block">
                  Optional Lower-Third Title / Watermark Text
                </span>
                <input
                  type="text"
                  value={overlayText}
                  onChange={(e) => setOverlayText(e.target.value)}
                  placeholder="Leave blank for no overlay..."
                  className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={muteAudio}
                    onChange={(e) => setMuteAudio(e.target.checked)}
                  />
                  <span className="font-medium text-content">Mute Audio</span>
                </label>

                {!muteAudio && (
                  <label className="inline-flex items-center gap-2">
                    <span className="text-content-secondary">Gain ({audioGain.toFixed(1)}x)</span>
                    <input
                      type="range"
                      min={0.2}
                      max={2.0}
                      step={0.1}
                      value={audioGain}
                      onChange={(e) => setAudioGain(Number(e.target.value))}
                    />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-line">
                <label className="space-y-1">
                  <span className="text-content-secondary block">Color Grade</span>
                  <select value={colorGrade} onChange={(e) => setColorGrade(e.target.value as any)} className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">
                    <option value="none">Original</option>
                    <option value="vivid">Vibrant Punch</option>
                    <option value="cinema">Cinema Contrast</option>
                    <option value="warm">Warm Golden</option>
                    <option value="bw">B&amp;W Noir</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-content-secondary block">Speed</span>
                  <select value={speedRate} onChange={(e) => setSpeedRate(Number(e.target.value))} className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono text-content">
                    <option value={0.5}>0.5x Slow</option>
                    <option value={0.75}>0.75x</option>
                    <option value={1}>1.0x Normal</option>
                    <option value={1.25}>1.25x</option>
                    <option value={1.5}>1.5x Fast</option>
                    <option value={2}>2.0x Fast</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-content-secondary block">Fade In/Out</span>
                  <select value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono text-content">
                    <option value={0}>None</option>
                    <option value={0.5}>0.5s Smooth</option>
                    <option value={1}>1.0s Soft</option>
                    <option value={1.5}>1.5s Cinema</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-content-secondary block">Resolution</span>
                  <select value={exportHeight} onChange={(e) => setExportHeight(Number(e.target.value) as 0 | 1080 | 720)} className="w-full px-2 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono text-content">
                    <option value={0}>Original</option>
                    <option value={1080}>1080p HD</option>
                    <option value={720}>720p Fast</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="p-4 rounded-2xl border border-line bg-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-content">Transcript-Driven Jump Navigation</span>
                <button
                  type="button"
                  disabled={transcribing}
                  onClick={() => void handleBuildTranscriptEdl()}
                  className="px-3 py-1.5 rounded-xl bg-surface-elevated border border-line font-semibold disabled:opacity-45"
                >
                  {transcribing ? 'Scanning Speech…' : 'Sync Transcript'}
                </button>
              </div>
              {transcriptLines.length === 0 ? (
                <p className="text-content-secondary">
                  Run Whisper speech sync to inspect spoken paragraphs and seek or add cut ranges straight from text.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-line border border-line rounded-xl">
                  {transcriptLines.map((line, i) => (
                    <div key={i} className="p-2.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            if (videoRef.current) videoRef.current.currentTime = line.startSec;
                          }}
                          className="font-mono text-[11px] text-brand hover:underline"
                        >
                          Jump {line.startSec.toFixed(1)}s - {line.endSec.toFixed(1)}s
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setClips((prev) => [
                              ...prev,
                              {
                                id: `tx-${i}-${Date.now()}`,
                                label: `Quote ${i + 1}`,
                                startSec: line.startSec,
                                endSec: line.endSec,
                                keep: true,
                              },
                            ])
                          }
                          className="text-[11px] font-semibold text-content-secondary hover:text-content"
                        >
                          + Add Segment
                        </button>
                      </div>
                      <p className="text-content-secondary">{line.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={rendering || !keptClips.length}
              onClick={() => void handleRenderTimeline()}
              className="w-full py-2.5 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {rendering ? (
                <>
                  <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
                  <span>Rendering Final MP4 ({progress}%)…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Export Edited MP4 ({keptClips.length} segment(s))</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {result && (
        <WorkspaceResultCard
          fileName={result.fileName}
          sizeBytes={result.sizeBytes}
          elapsedMs={result.elapsedMs}
          summary={result.summary}
          statusLabel="Browser Timeline Render"
          onDownload={(name) => {
            const a = document.createElement('a');
            a.href = result.url;
            a.download = name;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }}
          onReset={() => setResult(null)}
          chainTargets={[
            { href: '/tools/video-compressor', label: 'Compress Output' },
            { href: '/tools/subtitle-burner', label: 'Burn Subtitles' },
            { href: '/tools/audio-extractor', label: 'Extract Audio' },
          ]}
        />
      )}
    </div>
  );
}
