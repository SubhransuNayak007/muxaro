'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Scissors,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  decodeAudioFile,
  detectAudioSilenceRegions,
  type AudioSilenceRegion,
} from '@/lib/audio/audio-engine';
import { FFmpegWorkerClient } from '@/lib/ffmpeg/ffmpeg-client';
import { probeLocalMediaDurationSec } from '@/lib/tier1-local';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import WorkspaceResultCard from '@/components/studio/WorkspaceResultCard';
import { formatBytes } from '@/lib/formatters';

interface KeepSpan {
  startSec: number;
  endSec: number;
}

interface JumpCutResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  elapsedMs: number;
  summary: string;
}

export default function VideoSilenceRemoverPage() {
  const { artifact, setArtifactFromFile } = useOpenedArtifact();
  const [file, setFile] = useState<File | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [audioBuf, setAudioBuf] = useState<AudioBuffer | null>(null);
  const [thresholdDb, setThresholdDb] = useState(-38);
  const [minSilenceSec, setMinSilenceSec] = useState(0.5);
  const [paddingSec, setPaddingSec] = useState(0.08);
  const [analyzing, setAnalyzing] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<JumpCutResult | null>(null);

  const loadVideo = async (f: File) => {
    setFile(f);
    setResult(null);
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const dur = (await probeLocalMediaDurationSec(f).catch(() => 0)) ?? 0;
      const buf = await decodeAudioFile(f);
      setDurationSec(dur > 0 ? dur : buf.duration);
      setAudioBuf(buf);
      setArtifactFromFile(f, 'video', '/tools/video-silence-remover');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not decode video audio track to scan for silent gaps.'
      );
      setAudioBuf(null);
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!file && artifact?.file && artifact.domain === 'video') {
      void loadVideo(artifact.file);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact]);

  const silenceRegions: AudioSilenceRegion[] = useMemo(() => {
    if (!audioBuf) return [];
    return detectAudioSilenceRegions(audioBuf, { thresholdDb, minSilenceSec });
  }, [audioBuf, thresholdDb, minSilenceSec]);

  const keepSpans: KeepSpan[] = useMemo(() => {
    if (!durationSec || !silenceRegions.length) {
      return durationSec > 0 ? [{ startSec: 0, endSec: durationSec }] : [];
    }
    const spans: KeepSpan[] = [];
    let cursor = 0;
    for (const reg of silenceRegions) {
      const cutStart = Math.min(durationSec, Math.max(cursor, reg.startSec + paddingSec));
      const cutEnd = Math.min(durationSec, Math.max(cutStart, reg.endSec - paddingSec));
      if (cutStart - cursor >= 0.12) {
        spans.push({ startSec: Number(cursor.toFixed(3)), endSec: Number(cutStart.toFixed(3)) });
      }
      cursor = Math.max(cursor, cutEnd);
    }
    if (durationSec - cursor >= 0.12) {
      spans.push({ startSec: Number(cursor.toFixed(3)), endSec: Number(durationSec.toFixed(3)) });
    }
    return spans.slice(0, 40);
  }, [durationSec, silenceRegions, paddingSec]);

  const totalRemovedSec = useMemo(() => {
    const kept = keepSpans.reduce((s, sp) => s + (sp.endSec - sp.startSec), 0);
    return Math.max(0, durationSec - kept);
  }, [keepSpans, durationSec]);

  const handleRenderJumpCut = async () => {
    if (!file || !keepSpans.length || rendering) return;
    setRendering(true);
    setProgress(10);
    setErrorMsg(null);
    const t0 = performance.now();
    try {
      const client = FFmpegWorkerClient.getInstance();
      await client.init();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
      const inName = `sil_in.${ext}`;
      const outName = `${sanitizeFilenameStem(file.name)}-jumpcut.mp4`;

      const filterParts: string[] = [];
      const concatInputs: string[] = [];
      keepSpans.forEach((sp, idx) => {
        filterParts.push(
          `[0:v]trim=start=${sp.startSec}:end=${sp.endSec},setpts=PTS-STARTPTS[v${idx}]`
        );
        filterParts.push(
          `[0:a]atrim=start=${sp.startSec}:end=${sp.endSec},asetpts=PTS-STARTPTS[a${idx}]`
        );
        concatInputs.push(`[v${idx}][a${idx}]`);
      });
      filterParts.push(`${concatInputs.join('')}concat=n=${keepSpans.length}:v=1:a=1[outv][outa]`);

      const keptDuration = keepSpans.reduce((s, k) => s + (k.endSec - k.startSec), 0);
      const ffmpegRes = await client.runTask({
        action: 'exec',
        inputFiles: [{ name: inName, data: file }],
        args: [
          '-y',
          '-i',
          inName,
          '-filter_complex',
          filterParts.join(';'),
          '-map',
          '[outv]',
          '-map',
          '[outa]',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-movflags',
          '+faststart',
          outName,
        ],
        outputFileName: outName,
        outputMimeType: 'video/mp4',
        durationSec: keptDuration,
        onProgress: (p) => setProgress(Math.min(98, 12 + Math.round(p.percent * 0.86))),
      });

      const localRes: JumpCutResult = {
        blob: ffmpegRes.blob,
        url: ffmpegRes.url,
        fileName: outName,
        mimeType: 'video/mp4',
        sizeBytes: ffmpegRes.sizeBytes,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        summary: `Removed ${silenceRegions.length} silent pause(s), saved ${totalRemovedSec.toFixed(1)}s across ${keepSpans.length} kept segment(s).`,
      };
      setResult(localRes);
      await saveWorkspaceOutput({
        fileName: outName,
        toolName: 'Video Silence Remover',
        toolHref: '/tools/video-silence-remover',
        domain: 'video',
        mimeType: 'video/mp4',
        sizeBytes: ffmpegRes.sizeBytes,
        blob: ffmpegRes.blob,
      }).catch(() => {});
      setProgress(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Jump-cut video render failed.');
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <Link
        href="/tools"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content rounded"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Tools</span>
      </Link>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <Sparkles className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>Web Audio Scan + FFmpeg Concat</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          Video Silence Remover &amp; Jump-Cut Editor
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">
          Automatically detect silent gaps and dead air inside talking-head or tutorial videos and concatenate speech-only segments cleanly in browser memory.
        </p>
      </header>

      <label className="p-5 rounded-2xl border-2 border-dashed border-line bg-surface hover:border-line-hover cursor-pointer flex items-center gap-3">
        <UploadCloud className="w-6 h-6 text-brand shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-content truncate">
            {file ? file.name : 'Choose a video file with spoken audio (.mp4, .mov, .webm)'}
          </div>
          <div className="text-xs text-content-secondary">
            {file
              ? `${formatBytes(file.size)} — ${durationSec.toFixed(1)}s total`
              : 'Click to browse or hand off a captured recording'}
          </div>
        </div>
        <input
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void loadVideo(f);
          }}
        />
      </label>

      {analyzing && (
        <div className="p-4 rounded-2xl border border-line bg-surface text-xs flex items-center gap-2 text-content-secondary">
          <Loader2 className="w-4 h-4 motion-safe:animate-spin text-brand" />
          <span>Analyzing audio waveform RMS frames for silent pauses…</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl border border-error/30 bg-error-bg text-error text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {audioBuf && (
        <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1">
              <span className="font-semibold text-content block">
                Silence Threshold ({thresholdDb} dB)
              </span>
              <input
                type="range"
                min={-60}
                max={-18}
                step={1}
                value={thresholdDb}
                onChange={(e) => setThresholdDb(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-content block">
                Min Pause Length ({minSilenceSec.toFixed(2)}s)
              </span>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.05}
                value={minSilenceSec}
                onChange={(e) => setMinSilenceSec(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-content block">
                Speech Padding ({paddingSec.toFixed(2)}s)
              </span>
              <input
                type="range"
                min={0}
                max={0.25}
                step={0.02}
                value={paddingSec}
                onChange={(e) => setPaddingSec(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-line font-mono tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-warning-bg border border-warning/30 text-warning">
              {silenceRegions.length} silent pause(s)
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-line text-content">
              {keepSpans.length} kept segment(s)
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-success-bg border border-success/30 text-success">
              Saves {totalRemovedSec.toFixed(1)}s of dead air
            </span>
          </div>

          <button
            type="button"
            disabled={rendering || silenceRegions.length === 0 || !keepSpans.length}
            onClick={() => void handleRenderJumpCut()}
            className="px-5 py-2.5 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-2 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {rendering ? (
              <>
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
                <span>Cutting &amp; Joining ({progress}%)…</span>
              </>
            ) : (
              <>
                <Scissors className="w-4 h-4" />
                <span>Cut Silence &amp; Render MP4</span>
              </>
            )}
          </button>
        </div>
      )}

      {result && (
        <WorkspaceResultCard
          fileName={result.fileName}
          sizeBytes={result.sizeBytes}
          elapsedMs={result.elapsedMs}
          summary={result.summary}
          statusLabel="Browser Jump-Cut"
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
            { href: '/tools/video-editor', label: 'Video Timeline' },
            { href: '/tools/speech-studio', label: 'Transcribe Speech' },
            { href: '/tools/video-compressor', label: 'Compress Video' },
          ]}
        />
      )}
    </div>
  );
}
