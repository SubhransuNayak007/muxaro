'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  CircleDot,
  Download,
  Loader2,
  Mic,
  Monitor,
  Pause,
  Play,
  Square,
} from 'lucide-react';
import { FFmpegWorkerClient } from '@/lib/ffmpeg/ffmpeg-client';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { formatBytes } from '@/lib/formatters';

export default function ScreenRecorderPage() {
  const { setArtifactFromFile } = useOpenedArtifact();
  const [includeMic, setIncludeMic] = useState(true);
  const [includeCamPip, setIncludeCamPip] = useState(false);
  const [pipCorner, setPipCorner] = useState<'br' | 'bl' | 'tr' | 'tl'>('br');
  const [fpsChoice, setFpsChoice] = useState<30 | 60>(30);
  const [countdownSec, setCountdownSec] = useState<0 | 3 | 5>(0);
  const [countdownLeft, setCountdownLeft] = useState<number>(0);
  const [paused, setPaused] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [mp4Url, setMp4Url] = useState<string | null>(null);
  const [mp4Size, setMp4Size] = useState<number>(0);
  const [convertingMp4, setConvertingMp4] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const mixAudioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);

  const cleanupStreams = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    for (const s of streamsRef.current) {
      s.getTracks().forEach((t) => t.stop());
    }
    streamsRef.current = [];
    if (mixAudioCtxRef.current && mixAudioCtxRef.current.state !== 'closed') {
      void mixAudioCtxRef.current.close().catch(() => {});
      mixAudioCtxRef.current = null;
    }
  };

  useEffect(() => () => cleanupStreams(), []);

  const stopRecording = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {}
    setRecording(false);
    setPaused(false);
    cleanupStreams();
  };

  const togglePause = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording') {
      rec.pause();
      setPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      setPaused(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setMp4Url(null);
    setElapsedSec(0);
    setPaused(false);

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('Screen recording (getDisplayMedia) is unsupported in this environment.');
      }

      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: fpsChoice } },
        audio: true,
      });
      streamsRef.current.push(displayStream);

      if (countdownSec > 0) {
        for (let t = countdownSec; t > 0; t -= 1) {
          setCountdownLeft(t);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdownLeft(0);
      }

      let micStream: MediaStream | null = null;
      if (includeMic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamsRef.current.push(micStream);
        } catch {
          // Proceed cleanly without mic if denied
        }
      }

      let camStream: MediaStream | null = null;
      if (includeCamPip) {
        try {
          camStream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240 },
          });
          streamsRef.current.push(camStream);
        } catch {}
      }

      let outVideoTracks = displayStream.getVideoTracks();
      if (camStream && camStream.getVideoTracks().length > 0) {
        const screenVid = document.createElement('video');
        screenVid.srcObject = displayStream;
        screenVid.muted = true;
        await screenVid.play();

        const camVid = document.createElement('video');
        camVid.srcObject = camStream;
        camVid.muted = true;
        await camVid.play();

        const canvas = document.createElement('canvas');
        canvas.width = screenVid.videoWidth || 1280;
        canvas.height = screenVid.videoHeight || 720;
        const ctx = canvas.getContext('2d');

        const renderComposite = () => {
          if (ctx) {
            ctx.drawImage(screenVid, 0, 0, canvas.width, canvas.height);
            const pipW = Math.round(canvas.width * 0.2);
            const pipH = Math.round((pipW * 3) / 4);
            const pad = 20;
            const px = pipCorner === 'br' || pipCorner === 'tr' ? canvas.width - pipW - pad : pad;
            const py = pipCorner === 'br' || pipCorner === 'bl' ? canvas.height - pipH - pad : pad;
            ctx.save();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.strokeRect(px, py, pipW, pipH);
            ctx.drawImage(camVid, px, py, pipW, pipH);
            ctx.restore();
          }
          rafRef.current = requestAnimationFrame(renderComposite);
        };
        renderComposite();
        outVideoTracks = canvas.captureStream(fpsChoice).getVideoTracks();
      }

      // Mix screen system audio + microphone via AudioContext if multiple audio tracks exist
      const audioTracks = [
        ...displayStream.getAudioTracks(),
        ...(micStream ? micStream.getAudioTracks() : []),
      ];
      let finalAudioTracks: MediaStreamTrack[] = [];
      if (audioTracks.length > 1) {
        if (mixAudioCtxRef.current && mixAudioCtxRef.current.state !== 'closed') {
          await mixAudioCtxRef.current.close().catch(() => {});
        }
        const audioCtx = new AudioContext();
        mixAudioCtxRef.current = audioCtx;
        const dest = audioCtx.createMediaStreamDestination();
        for (const t of audioTracks) {
          const s = audioCtx.createMediaStreamSource(new MediaStream([t]));
          s.connect(dest);
        }
        finalAudioTracks = dest.stream.getAudioTracks();
      } else {
        finalAudioTracks = audioTracks;
      }

      const combinedStream = new MediaStream([...outVideoTracks, ...finalAudioTracks]);
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = combinedStream;
        previewVideoRef.current.muted = true;
        await previewVideoRef.current.play().catch(() => {});
      }

      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const rec = new MediaRecorder(combinedStream, { mimeType });
      recorderRef.current = rec;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedUrl(url);
        const recName = `screen-recording-${Date.now()}.webm`;
        const recFile = new File([blob], recName, {
          type: 'video/webm',
        });
        setArtifactFromFile(recFile, 'video', '/tools/screen-recorder');
        void saveWorkspaceOutput({
          fileName: recName,
          toolName: 'Screen Recorder',
          toolHref: '/tools/screen-recorder',
          domain: 'video',
          mimeType: 'video/webm',
          sizeBytes: blob.size,
          blob,
        }).catch(() => {});
        cleanupStreams();
        setRecording(false);
      };

      displayStream.getVideoTracks()[0].onended = () => stopRecording();

      rec.start(1000);
      setRecording(true);
      timerRef.current = setInterval(() => {
        if (recorderRef.current?.state === 'recording') setElapsedSec((s) => s + 1);
      }, 1000);
    } catch (err) {
      cleanupStreams();
      setRecording(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start screen capture.');
    }
  };

  const handleConvertToMp4 = async () => {
    if (!recordedBlob || convertingMp4) return;
    setConvertingMp4(true);
    setErrorMsg(null);
    try {
      const client = FFmpegWorkerClient.getInstance();
      await client.init();
      const res = await client.runTask({
        action: 'exec',
        inputFiles: [{ name: 'capture.webm', data: recordedBlob }],
        args: [
          '-y',
          '-i',
          'capture.webm',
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
          'recording.mp4',
        ],
        outputFileName: 'screen-recording.mp4',
        outputMimeType: 'video/mp4',
        durationSec: elapsedSec || 10,
      });
      setMp4Url(res.url);
      setMp4Size(res.sizeBytes);
      const mp4File = new File([res.blob], 'screen-recording.mp4', { type: 'video/mp4' });
      setArtifactFromFile(mp4File, 'video', '/tools/screen-recorder');
      await saveWorkspaceOutput({
        fileName: 'screen-recording.mp4',
        toolName: 'Screen Recorder',
        toolHref: '/tools/screen-recorder',
        domain: 'video',
        mimeType: 'video/mp4',
        sizeBytes: res.blob.size,
        blob: res.blob,
      }).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'MP4 conversion failed.');
    } finally {
      setConvertingMp4(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Tools</span>
        </Link>
        {recording && (
          <span className="px-2.5 py-1 rounded-full bg-error text-white font-mono text-xs font-semibold inline-flex items-center gap-1.5">
            <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />
            <span>REC {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}</span>
          </span>
        )}
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <Monitor className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>100% Client Capture + MP4 Export</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          Screen, Camera &amp; Mic Recorder
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">
          Capture your screen, window, or tab with optional microphone narration and picture-in-picture webcam overlay, then trim, annotate, or convert directly to MP4 in your workspace.
        </p>
      </header>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl border border-error/30 bg-error-bg text-error text-xs font-medium">
          {errorMsg}
        </div>
      )}

      <div className="p-5 rounded-2xl border border-line bg-surface space-y-4">
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={recording}
              checked={includeMic}
              onChange={(e) => setIncludeMic(e.target.checked)}
            />
            <Mic className="w-3.5 h-3.5 text-content-secondary" aria-hidden="true" />
            <span className="font-semibold text-content">Record Microphone Audio</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={recording}
              checked={includeCamPip}
              onChange={(e) => setIncludeCamPip(e.target.checked)}
            />
            <Camera className="w-3.5 h-3.5 text-content-secondary" aria-hidden="true" />
            <span className="font-semibold text-content">Overlay Webcam Corner (PiP)</span>
          </label>

          <label className="inline-flex items-center gap-2 text-content-secondary">
            <span>FPS</span>
            <select disabled={recording} value={fpsChoice} onChange={(e) => setFpsChoice(Number(e.target.value) as 30 | 60)} className="px-2 py-1 rounded-lg border border-line bg-base text-content">
              <option value={30}>30 fps</option>
              <option value={60}>60 fps</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-2 text-content-secondary">
            <span>Countdown</span>
            <select disabled={recording} value={countdownSec} onChange={(e) => setCountdownSec(Number(e.target.value) as 0 | 3 | 5)} className="px-2 py-1 rounded-lg border border-line bg-base text-content">
              <option value={0}>Instant</option>
              <option value={3}>3 sec</option>
              <option value={5}>5 sec</option>
            </select>
          </label>

          {includeCamPip && (
            <label className="inline-flex items-center gap-2 text-content-secondary">
              <span>PiP Corner</span>
              <select disabled={recording} value={pipCorner} onChange={(e) => setPipCorner(e.target.value as 'br' | 'bl' | 'tr' | 'tl')} className="px-2 py-1 rounded-lg border border-line bg-base text-content">
                <option value="br">Bottom Right</option>
                <option value="bl">Bottom Left</option>
                <option value="tr">Top Right</option>
                <option value="tl">Top Left</option>
              </select>
            </label>
          )}
        </div>

        {countdownLeft > 0 && (
          <div className="p-3 rounded-xl bg-brand/15 border border-brand/30 text-brand font-mono text-sm font-bold text-center">
            Starting capture in {countdownLeft}...
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {!recording ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="px-5 py-2.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <CircleDot className="w-4 h-4" aria-hidden="true" />
              <span>Start Screen Capture</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={togglePause}
                className="px-4 py-2.5 rounded-xl border border-line bg-surface-elevated text-content text-xs font-semibold inline-flex items-center gap-2"
              >
                {paused ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
                <span>{paused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="px-5 py-2.5 rounded-xl bg-error text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Stop &amp; Save Recording</span>
              </button>
            </>
          )}
        </div>

        <video
          ref={previewVideoRef}
          controls={!recording && Boolean(recordedUrl)}
          src={recordedUrl || undefined}
          className="w-full max-h-96 rounded-xl border border-line bg-black object-contain"
        />
      </div>

      {recordedBlob && recordedUrl && (
        <div className="p-5 rounded-2xl border border-success/35 bg-surface space-y-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-sm text-content">
            <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
            <span>Capture Saved to Active Workspace ({formatBytes(recordedBlob.size)})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={recordedUrl}
              download="screen-recording.webm"
              className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download WebM</span>
            </a>

            <button
              type="button"
              disabled={convertingMp4}
              onClick={() => void handleConvertToMp4()}
              className="px-3.5 py-2 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              {convertingMp4 ? <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> : null}
              <span>{convertingMp4 ? 'Converting to MP4…' : 'Transcode to H.264 MP4'}</span>
            </button>

            {mp4Url && (
              <a
                href={mp4Url}
                download="screen-recording.mp4"
                className="px-3.5 py-2 rounded-xl border border-brand text-brand font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download MP4 ({formatBytes(mp4Size)})</span>
              </a>
            )}

            <Link
              href="/tools/video-editor?handoff=1"
              className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated font-semibold"
            >
              Open in Video Editor
            </Link>
            <Link
              href="/tools/video-silence-remover?handoff=1"
              className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated font-semibold"
            >
              Remove Silent Pauses
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
