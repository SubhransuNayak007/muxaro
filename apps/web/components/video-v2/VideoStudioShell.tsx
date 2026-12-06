'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Film,
  Minimize2,
  Monitor,
  Scissors,
  Sparkles,
  Subtitles,
  UploadCloud,
} from 'lucide-react';
import { ArtifactResultCard, BottomSheet, ExecutionTimeline, TopBar } from '@/components/ds';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { createStandaloneAudioBuffer, decodeAudioFile } from '@/lib/audio/audio-engine';
import { getBrowserOfflineWhisper } from '@/lib/ai/speech-engine';
import { FFmpegWorkerClient } from '@/lib/ffmpeg/ffmpeg-client';
import { probeLocalMediaDurationSec } from '@/lib/tier1-local';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { saveOrShareArtifact } from '@/lib/native-bridge';
import VideoPreviewStage from './VideoPreviewStage';
import MagneticTimeline from './MagneticTimeline';
import VideoBottomToolbar from './VideoBottomToolbar';
import TranscriptEditPane from './TranscriptEditPane';
import type {
  AspectGuide,
  TimelineClip,
  TranscriptSegment,
  VideoRenderResult,
  VideoToolPanel,
} from './types';

async function renderBannerPng(text: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(11, 12, 15, 0.82)';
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

const VIDEO_WORKFLOW_PILLS = [
  { href: '/tools/video-trimmer', label: 'Quick Trim', icon: Scissors },
  { href: '/tools/video-compressor', label: 'Shrink 10/16 MB', icon: Minimize2 },
  { href: '/tools/subtitle-burner', label: 'Burn Subtitles', icon: Subtitles },
  { href: '/tools/video-silence-remover', label: 'Remove Silence', icon: Sparkles },
  { href: '/tools/screen-recorder', label: 'Screen Record', icon: Monitor },
] as const;

export default function VideoStudioShell() {
  const { artifact, setArtifactFromFile } = useOpenedArtifact();
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoPickerRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<VideoToolPanel>('trim');

  const [overlayText, setOverlayText] = useState('');
  const [muteAudio, setMuteAudio] = useState(false);
  const [audioGain, setAudioGain] = useState(1.0);
  const [aspectGuide, setAspectGuide] = useState<AspectGuide>('original');
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);

  const [transcriptLines, setTranscriptLines] = useState<TranscriptSegment[]>([]);
  const [transcribing, setTranscribing] = useState(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<VideoRenderResult | null>(null);

  const loadVideoFile = async (f: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(f);
    setFile(f);
    setVideoUrl(nextUrl);
    setPlaying(false);
    setResult(null);
    setErrorMsg(null);
    setTranscriptLines([]);
    setArtifactFromFile(f, 'video', '/tools/video-editor');

    const dur = (await probeLocalMediaDurationSec(f).catch(() => 10)) ?? 10;
    const safeDur = dur > 0 ? Number(dur.toFixed(2)) : 10;
    setDurationSec(safeDur);
    setClips([{ id: 'clip-1', label: 'Segment 1', startSec: 0, endSec: safeDur, keep: true }]);
    setSelectedClipId('clip-1');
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

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const seekTo = (sec: number) => {
    const safe = Math.max(0, Math.min(durationSec || 9999, sec));
    setCurrentTime(safe);
    if (videoRef.current) videoRef.current.currentTime = safe;
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  const splitAtPlayhead = () => {
    const t = Number(currentTime.toFixed(2));
    if (t <= 0.1 || t >= durationSec - 0.1) return;
    setClips((prev) => {
      const next: TimelineClip[] = [];
      for (const c of prev) {
        if (t > c.startSec + 0.1 && t < c.endSec - 0.1) {
          const idA = `${c.id}-a-${Date.now()}`;
          next.push({ id: idA, label: `${c.label} A`, startSec: c.startSec, endSec: t, keep: c.keep });
          next.push({ id: `${c.id}-b-${Date.now()}`, label: `${c.label} B`, startSec: t, endSec: c.endSec, keep: c.keep });
          setSelectedClipId(idA);
        } else {
          next.push(c);
        }
      }
      return next;
    });
  };

  const keptClips = useMemo(() => clips.filter((c) => c.keep && c.endSec - c.startSec > 0.08), [clips]);
  const selectedClip = clips.find((c) => c.id === selectedClipId) || clips[0] || null;

  const handleSyncTranscript = async () => {
    if (!file || transcribing) return;
    setTranscribing(true);
    setErrorMsg(null);
    try {
      const audioBuf = await decodeAudioFile(file);
      const off = new OfflineAudioContext(1, Math.max(1, Math.floor(audioBuf.duration * 16000)), 16000);
      const mono = createStandaloneAudioBuffer(1, audioBuf.length, audioBuf.sampleRate);
      const dst = mono.getChannelData(0);
      const srcChan = audioBuf.getChannelData(0);
      for (let s = 0; s < audioBuf.length; s += 1) dst[s] = srcChan[s];
      const src = off.createBufferSource();
      src.buffer = mono;
      src.connect(off.destination);
      src.start(0);
      const resampled = await off.startRendering();
      const pcm = resampled.getChannelData(0);

      const whisper = await getBrowserOfflineWhisper();
      if (!whisper) throw new Error('Offline Whisper model unavailable. Retry online once to cache weights.');

      const chunkSamples = 20 * 16000;
      const out: TranscriptSegment[] = [];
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

  const handleExportMp4 = async () => {
    if (!file || !keptClips.length || rendering) return;
    setExportOpen(true);
    setRendering(true);
    setProgress(10);
    setErrorMsg(null);
    const t0 = performance.now();

    try {
      const client = FFmpegWorkerClient.getInstance();
      await client.init();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
      const inName = `edl_in.${ext}`;
      const outName = `${sanitizeFilenameStem(file.name)}-studio.mp4`;

      const inputFiles: Array<{ name: string; data: File | Blob }> = [{ name: inName, data: file }];
      const hasOverlay = Boolean(overlayText.trim());
      if (hasOverlay) {
        inputFiles.push({ name: 'banner.png', data: await renderBannerPng(overlayText.trim()) });
      }

      const cropExpr =
        aspectGuide === '9:16'
          ? ',crop=trunc(min(iw\\,ih*9/16)/2)*2:trunc(min(ih\\,iw*16/9)/2)*2'
          : aspectGuide === '16:9'
            ? ',crop=trunc(min(iw\\,ih*16/9)/2)*2:trunc(min(ih\\,iw*9/16)/2)*2'
            : aspectGuide === '1:1'
              ? ',crop=trunc(min(iw\\,ih)/2)*2:trunc(min(iw\\,ih)/2)*2'
              : '';
      const ptsSpeed = playbackSpeed !== 1 ? `/(${playbackSpeed.toFixed(2)})` : '';
      const audioTempo =
        playbackSpeed !== 1 ? `,atempo=${Math.max(0.5, Math.min(2.0, playbackSpeed)).toFixed(2)}` : '';

      const filters: string[] = [];
      const concatV: string[] = [];
      keptClips.forEach((c, idx) => {
        filters.push(
          `[0:v]trim=start=${c.startSec}:end=${c.endSec},setpts=(PTS-STARTPTS)${ptsSpeed}${cropExpr},scale=trunc(iw/2)*2:trunc(ih/2)*2[v${idx}]`
        );
        if (!muteAudio) {
          const vol = Math.abs(audioGain - 1) > 0.05 ? `,volume=${audioGain.toFixed(2)}` : '';
          filters.push(`[0:a]atrim=start=${c.startSec}:end=${c.endSec},asetpts=PTS-STARTPTS${audioTempo}${vol}[a${idx}]`);
          concatV.push(`[v${idx}][a${idx}]`);
        } else {
          concatV.push(`[v${idx}]`);
        }
      });

      const vOutTag = hasOverlay ? '[basev]' : '[outv]';
      if (muteAudio) {
        filters.push(`${concatV.join('')}concat=n=${keptClips.length}:v=1:a=0${vOutTag}`);
      } else {
        filters.push(`${concatV.join('')}concat=n=${keptClips.length}:v=1:a=1${vOutTag}[outa]`);
      }
      if (hasOverlay) {
        filters.push('[basev][1:v]overlay=(main_w-overlay_w)/2:main_h-overlay_h-24[outv]');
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

      const totalKeptDur = keptClips.reduce((s, c) => s + (c.endSec - c.startSec), 0) / Math.max(0.5, playbackSpeed);
      const ffmpegRes = await client.runTask({
        action: 'exec',
        inputFiles,
        args,
        outputFileName: outName,
        outputMimeType: 'video/mp4',
        durationSec: totalKeptDur,
        onProgress: (p) => setProgress(Math.min(98, 12 + Math.round(p.percent * 0.86))),
      });

      const outFile = new File([ffmpegRes.blob], outName, { type: 'video/mp4' });
      setArtifactFromFile(outFile, 'video', '/tools/video-editor');
      await saveWorkspaceOutput({
        fileName: outName,
        toolName: 'Video Studio',
        toolHref: '/tools/video-editor',
        domain: 'video',
        mimeType: 'video/mp4',
        sizeBytes: ffmpegRes.sizeBytes,
        blob: ffmpegRes.blob,
      }).catch(() => {});

      setResult({
        blob: ffmpegRes.blob,
        url: ffmpegRes.url,
        fileName: outName,
        mimeType: 'video/mp4',
        sizeBytes: ffmpegRes.sizeBytes,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        summary: `Rendered ${keptClips.length} segment(s) (${totalKeptDur.toFixed(1)}s)${aspectGuide !== 'original' ? `, ${aspectGuide}` : ''}.`,
      });
      setProgress(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      setRendering(false);
    }
  };

  if (!videoUrl || !file) {
    return (
      <div className="min-h-[calc(100dvh-3.5rem)] w-full bg-base flex flex-col">
        <TopBar
          left={
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Studio</span>
            </Link>
          }
          center={<span className="text-xs font-semibold text-content">Video Timeline Studio</span>}
        />

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-2xl border border-line bg-surface p-6 space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-brand/12 border border-brand/25 flex items-center justify-center mx-auto">
              <Film className="w-6 h-6 text-brand" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-display font-semibold text-content">Pocket &amp; Desktop Video Studio</h1>
              <p className="text-xs text-content-secondary leading-relaxed">
                Frame-accurate timeline cuts, Whisper script editing, 9:16 Reels framing, audio gain, and local FFmpeg MP4 export.
              </p>
            </div>

            <input
              ref={videoPickerRef}
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadVideoFile(f);
              }}
            />
            <AdaptiveGlassButton
              size="lg"
              material="tinted"
              onClick={() => videoPickerRef.current?.click()}
              icon={<UploadCloud aria-hidden="true" />}
              iconPosition="start"
              className="w-full bg-brand text-white"
            >
              <span>Open Video Clip (MP4 / WebM / MOV / MKV)</span>
            </AdaptiveGlassButton>

            <div className="pt-2 border-t border-line-subtle flex flex-wrap justify-center gap-2">
              {VIDEO_WORKFLOW_PILLS.map((wp) => {
                const Icon = wp.icon;
                return (
                  <AdaptiveGlassButton
                    key={wp.href}
                    asChild
                    size="sm"
                    material="clear"
                    className="!px-3 text-xs"
                  >
                    <Link href={wp.href}>
                      <Icon className="text-brand" aria-hidden="true" />
                      <span>{wp.label}</span>
                    </Link>
                  </AdaptiveGlassButton>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] h-[calc(100dvh-3.5rem)] w-full bg-base flex flex-col overflow-hidden">
      <TopBar
        left={
          <div className="flex items-center gap-2 min-w-0">
            <AdaptiveGlassButton
              asChild
              size="sm"
              material="clear"
              aria-label="Back to tools"
              className="w-8 !px-0 shrink-0"
            >
              <Link href="/tools">
                <ArrowLeft aria-hidden="true" />
              </Link>
            </AdaptiveGlassButton>
            <span className="text-xs font-semibold text-content truncate">{file.name}</span>
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            <input
              ref={videoPickerRef}
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadVideoFile(f);
              }}
            />
            <AdaptiveGlassButton
              size="sm"
              material="clear"
              onClick={() => videoPickerRef.current?.click()}
              className="!px-3 text-xs"
            >
              <span>Replace</span>
            </AdaptiveGlassButton>
            <AdaptiveGlassButton
              size="sm"
              material="tinted"
              disabled={rendering || !keptClips.length}
              onClick={() => void handleExportMp4()}
              className="bg-brand text-white"
            >
              <CheckCircle2 aria-hidden="true" />
              <span>Export</span>
            </AdaptiveGlassButton>
          </div>
        }
      />

      {/* Desktop 3-Pane NLE Grid | Mobile Locked Viewport Stack */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
        {/* Desktop Left: Whisper Script & Segments Bin */}
        <aside className="hidden lg:flex lg:col-span-3 border-r border-line bg-surface p-3.5 flex-col overflow-y-auto">
          <TranscriptEditPane
            lines={transcriptLines}
            transcribing={transcribing}
            onSyncTranscript={() => void handleSyncTranscript()}
            onSeekTo={seekTo}
            onAddSegment={(line, i) => {
              const id = `tx-${i}-${Date.now()}`;
              setClips((prev) => [
                ...prev,
                { id, label: `Quote ${i + 1}`, startSec: line.startSec, endSec: line.endSec, keep: true },
              ]);
              setSelectedClipId(id);
            }}
          />
        </aside>

        {/* Center Preview + Magnetic Timeline + Mobile Bottom Toolbar */}
        <div className="flex-1 min-h-0 flex flex-col lg:col-span-9 overflow-hidden">
          <VideoPreviewStage
            videoRef={videoRef}
            videoUrl={videoUrl}
            playing={playing}
            currentTime={currentTime}
            durationSec={durationSec}
            aspectGuide={aspectGuide}
            overlayText={overlayText}
            playbackSpeed={playbackSpeed}
            muteAudio={muteAudio}
            onTogglePlay={togglePlay}
            onSeekBy={(delta) => seekTo(currentTime + delta)}
            onSeekTo={seekTo}
            onLoadedDuration={(d) => {
              if (Number.isFinite(d) && d > 0) {
                const safeDur = Number(d.toFixed(2));
                setDurationSec(safeDur);
                setClips((prev) =>
                  prev.length === 1 && prev[0].id === 'clip-1' ? [{ ...prev[0], endSec: safeDur }] : prev
                );
              }
            }}
            onTimeUpdate={setCurrentTime}
            onPlayingChange={setPlaying}
          />

          <MagneticTimeline
            durationSec={durationSec}
            currentTime={currentTime}
            clips={clips}
            selectedClipId={selectedClipId}
            onSelectClip={setSelectedClipId}
            onSeekTo={seekTo}
            onSplitAtPlayhead={splitAtPlayhead}
            onAddSegmentAtPlayhead={() => {
              const id = `clip-${Date.now()}`;
              setClips((prev) => [
                ...prev,
                {
                  id,
                  label: `Segment ${prev.length + 1}`,
                  startSec: Number(currentTime.toFixed(2)),
                  endSec: Math.min(durationSec, Number((currentTime + 4).toFixed(2))),
                  keep: true,
                },
              ]);
              setSelectedClipId(id);
            }}
            onToggleKeepClip={(id) =>
              setClips((prev) => prev.map((c) => (c.id === id ? { ...c, keep: !c.keep } : c)))
            }
          />

          <div className="shrink-0 flex flex-col">
            <VideoBottomToolbar
              activePanel={activePanel}
              onSelectPanel={setActivePanel}
              selectedClip={selectedClip}
              clipsCount={clips.length}
              durationSec={durationSec}
              onUpdateClip={(id, patch) =>
                setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
              }
              onDeleteClip={(id) => setClips((prev) => prev.filter((c) => c.id !== id))}
              overlayText={overlayText}
              onChangeOverlayText={setOverlayText}
              muteAudio={muteAudio}
              onToggleMute={() => setMuteAudio((m) => !m)}
              audioGain={audioGain}
              onChangeAudioGain={setAudioGain}
              aspectGuide={aspectGuide}
              onChangeAspectGuide={setAspectGuide}
              playbackSpeed={playbackSpeed}
              onChangePlaybackSpeed={setPlaybackSpeed}
              transcriptLines={transcriptLines}
              transcribing={transcribing}
              onSyncTranscript={() => void handleSyncTranscript()}
              onSeekTo={seekTo}
              onAddTranscriptSegment={(line, i) => {
                const id = `tx-${i}-${Date.now()}`;
                setClips((prev) => [
                  ...prev,
                  { id, label: `Quote ${i + 1}`, startSec: line.startSec, endSec: line.endSec, keep: true },
                ]);
                setSelectedClipId(id);
              }}
            />
          </div>
        </div>
      </div>

      {/* Deterministic Render Progress & Result Sheet */}
      <BottomSheet
        open={exportOpen}
        onClose={() => {
          if (!rendering) setExportOpen(false);
        }}
        overlayId="v2-video-export-sheet"
        title="MP4 Render & Export"
        subtitle={`${keptClips.length} active segment(s)`}
      >
        <div className="space-y-4">
          {rendering && (
            <ExecutionTimeline
              running
              title="Encoding local MP4 via FFmpeg"
              progressPct={progress}
              steps={[
                { id: 'ff-init', label: 'Initialized FFmpeg WebAssembly engine', status: 'done' },
                { id: 'ff-exec', label: `Rendering ${keptClips.length} segment(s) (${progress}%)`, status: 'active' },
              ]}
            />
          )}

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl border border-error/30 bg-error-bg text-error text-xs">
              {errorMsg}
            </div>
          )}

          {result && (
            <ArtifactResultCard
              fileName={result.fileName}
              sizeBytes={result.sizeBytes}
              elapsedMs={result.elapsedMs}
              summary={result.summary}
              statusLabel="Browser Timeline Export"
              onDownload={(name) => void saveOrShareArtifact(result.blob, name, name)}
              onReset={() => {
                setResult(null);
                setExportOpen(false);
              }}
              chainTargets={[
                { href: '/tools/video-compressor', label: 'Compress' },
                { href: '/tools/subtitle-burner', label: 'Burn Subtitles' },
                { href: '/tools/audio-extractor', label: 'Extract Audio' },
              ]}
            />
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
