'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CircleDot,
  Download,
  Eye,
  Film,
  Layers,
  Mic,
  Monitor,
  Pause,
  Play,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { SpeakerCoachTracker, type SpeakerCoachMetrics } from '@/lib/video/speaker-coach';

export type RecorderMode = 'screen' | 'webcam' | 'dual' | 'voiceover';

export interface StudioRecorderModalProps {
  open: boolean;
  initialScript?: string;
  onClose: () => void;
  onInsertMainClip: (file: File, label: string) => void;
  onInsertPipLayer: (file: File) => void;
  onInsertAudioLayer: (file: File, label: string) => void;
}

export default function StudioRecorderModal({
  open,
  initialScript,
  onClose,
  onInsertMainClip,
  onInsertPipLayer,
  onInsertAudioLayer,
}: StudioRecorderModalProps) {
  const [mode, setMode] = useState<RecorderMode>('webcam');
  const [teleprompterOpen, setTeleprompterOpen] = useState(true);
  const [teleprompterText, setTeleprompterText] = useState(
    initialScript ||
      'Hey creators — today we are recording directly inside MUXARO Video Studio.\n\nKeep your eyes near the camera lens guide at the top edge, pause briefly between main ideas, and finish with one crisp call to action.'
  );
  const [promptWpmSpeed, setPromptWpmSpeed] = useState(32); // px per sec
  const [promptFontPx, setPromptFontPx] = useState(20);
  const [softLensBlur, setSoftLensBlur] = useState(false);
  const [eyeGuide, setEyeGuide] = useState(true);
  const [mirrorCam, setMirrorCam] = useState(true);
  const [countdownSec, setCountdownSec] = useState<0 | 3 | 5>(3);
  const [countdownLeft, setCountdownLeft] = useState(0);

  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [coachMetrics, setCoachMetrics] = useState<SpeakerCoachMetrics>({
    elapsedSec: 0,
    wordCount: 0,
    wpm: 0,
    fillerCount: 0,
    pauseCount: 0,
    micLevel01: 0,
    coachingTip: 'Choose a capture mode and press Start Recording.',
  });

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const promptScrollRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const promptRafRef = useRef<number | null>(null);
  const meterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<{ stop?: () => void } | null>(null);
  const coachRef = useRef<SpeakerCoachTracker>(new SpeakerCoachTracker());

  useEffect(() => {
    if (initialScript && initialScript.trim()) {
      setTeleprompterText(initialScript.trim());
    }
  }, [initialScript]);

  const cleanupCapture = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (promptRafRef.current) {
      cancelAnimationFrame(promptRafRef.current);
      promptRafRef.current = null;
    }
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (recognitionRef.current?.stop) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    for (const s of streamsRef.current) {
      s.getTracks().forEach((t) => t.stop());
    }
    streamsRef.current = [];
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      cleanupCapture();
      setRecording(false);
      setPaused(false);
    }
    return () => {
      cleanupCapture();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const stopRecording = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {}
    setRecording(false);
    setPaused(false);
    cleanupCapture();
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
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedFile(null);

    try {
      if (!navigator.mediaDevices) {
        throw new Error('Browser media capture API is unavailable in this context.');
      }

      if (countdownSec > 0) {
        for (let t = countdownSec; t > 0; t -= 1) {
          setCountdownLeft(t);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdownLeft(0);
      }

      let displayStream: MediaStream | null = null;
      let camStream: MediaStream | null = null;
      let micStream: MediaStream | null = null;

      if (mode === 'screen' || mode === 'dual') {
        if (!navigator.mediaDevices.getDisplayMedia) {
          throw new Error('Screen recording (getDisplayMedia) is unsupported.');
        }
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: true,
        });
        streamsRef.current.push(displayStream);
      }

      if (mode === 'webcam' || mode === 'dual') {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
        streamsRef.current.push(camStream);
      }

      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamsRef.current.push(micStream);
      } catch {
        if (mode === 'voiceover') {
          throw new Error('Microphone permission is required for voiceover recording.');
        }
      }

      const finalStream = new MediaStream();

      // Compose video tracks cleanly
      if (mode === 'dual' && displayStream && camStream) {
        const sVid = document.createElement('video');
        sVid.srcObject = displayStream;
        sVid.muted = true;
        await sVid.play();

        const cVid = document.createElement('video');
        cVid.srcObject = camStream;
        cVid.muted = true;
        await cVid.play();

        const canvas = document.createElement('canvas');
        canvas.width = sVid.videoWidth || 1280;
        canvas.height = sVid.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        const draw = () => {
          if (ctx) {
            ctx.drawImage(sVid, 0, 0, canvas.width, canvas.height);
            const pipW = Math.round(canvas.width * 0.22);
            const pipH = Math.round(pipW * 0.75);
            const x = canvas.width - pipW - 24;
            const y = canvas.height - pipH - 24;
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x, y, pipW, pipH, 16);
            ctx.clip();
            if (mirrorCam) {
              ctx.translate(x + pipW, y);
              ctx.scale(-1, 1);
              ctx.drawImage(cVid, 0, 0, pipW, pipH);
            } else {
              ctx.drawImage(cVid, x, y, pipW, pipH);
            }
            ctx.restore();
            ctx.strokeStyle = 'rgba(255,255,255,0.75)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(x, y, pipW, pipH, 16);
            ctx.stroke();
          }
          rafRef.current = requestAnimationFrame(draw);
        };
        draw();
        const capStream = canvas.captureStream(30);
        capStream.getVideoTracks().forEach((t) => finalStream.addTrack(t));
      } else if (mode === 'webcam' && camStream && softLensBlur) {
        const cVid = document.createElement('video');
        cVid.srcObject = camStream;
        cVid.muted = true;
        await cVid.play();
        const canvas = document.createElement('canvas');
        canvas.width = cVid.videoWidth || 1280;
        canvas.height = cVid.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        const draw = () => {
          if (ctx) {
            ctx.save();
            // Soft outer vignette glow while keeping center subject sharp
            ctx.filter = 'blur(8px) brightness(0.86)';
            ctx.drawImage(cVid, 0, 0, canvas.width, canvas.height);
            ctx.filter = 'none';
            ctx.beginPath();
            ctx.ellipse(canvas.width / 2, canvas.height / 2, canvas.width * 0.34, canvas.height * 0.44, 0, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(cVid, 0, 0, canvas.width, canvas.height);
            ctx.restore();
          }
          rafRef.current = requestAnimationFrame(draw);
        };
        draw();
        canvas.captureStream(30).getVideoTracks().forEach((t) => finalStream.addTrack(t));
      } else if (camStream) {
        camStream.getVideoTracks().forEach((t) => finalStream.addTrack(t));
      } else if (displayStream) {
        displayStream.getVideoTracks().forEach((t) => finalStream.addTrack(t));
      }

      // Mix microphone + optional system audio + Speaker Coach analyser
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const sysAud = displayStream?.getAudioTracks() || [];
      const micAud = micStream?.getAudioTracks() || [];

      if (AC && (sysAud.length || micAud.length)) {
        const audioCtx = new AC();
        audioCtxRef.current = audioCtx;
        const dest = audioCtx.createMediaStreamDestination();
        if (sysAud.length) {
          audioCtx.createMediaStreamSource(new MediaStream(sysAud)).connect(dest);
        }
        if (micAud.length) {
          const micNode = audioCtx.createMediaStreamSource(new MediaStream(micAud));
          micNode.connect(dest);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          micNode.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          coachRef.current.start(Date.now());
          meterTimerRef.current = setInterval(() => {
            analyser.getByteTimeDomainData(bins);
            let sq = 0;
            for (let i = 0; i < bins.length; i += 1) {
              const v = (bins[i] - 128) / 128;
              sq += v * v;
            }
            const rms = Math.sqrt(sq / bins.length);
            setCoachMetrics(coachRef.current.tickAudioLevel(rms));
          }, 250);
        }
        dest.stream.getAudioTracks().forEach((t) => finalStream.addTrack(t));
      } else {
        coachRef.current.start(Date.now());
        meterTimerRef.current = setInterval(() => {
          setCoachMetrics(coachRef.current.tickAudioLevel(0.06));
        }, 500);
      }

      // Optional browser live SpeechRecognition for Speaker Coach WPM & Filler tracking
      try {
        const w = window as unknown as {
          SpeechRecognition?: new () => {
            continuous: boolean;
            interimResults: boolean;
            onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            continuous: boolean;
            interimResults: boolean;
            onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
            start: () => void;
            stop: () => void;
          };
        };
        const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
        if (SR) {
          const sr = new SR();
          sr.continuous = true;
          sr.interimResults = true;
          sr.onresult = (ev) => {
            let txt = '';
            for (let i = 0; i < ev.results.length; i += 1) {
              txt += ` ${ev.results[i][0]?.transcript || ''}`;
            }
            coachRef.current.ingestTranscript(txt);
          };
          sr.start();
          recognitionRef.current = sr;
        }
      } catch {}

      if (liveVideoRef.current && mode !== 'voiceover') {
        liveVideoRef.current.srcObject = finalStream;
        void liveVideoRef.current.play().catch(() => {});
      }

      const isAudioOnly = mode === 'voiceover';
      const mimeType = isAudioOnly
        ? MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : 'video/webm';

      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(finalStream, {
        mimeType,
        ...(isAudioOnly ? {} : { videoBitsPerSecond: 3_800_000 }),
      });
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const cleanMime = mimeType.split(';')[0];
        const ext = isAudioOnly ? 'webm' : 'webm';
        const outFile = new File(chunks, `muxaro-${mode}-${Date.now()}.${ext}`, { type: cleanMime });
        setRecordedFile(outFile);
        setRecordedUrl(URL.createObjectURL(outFile));
      };
      rec.start(500);
      setRecording(true);

      // Start smooth teleprompter auto-scroll
      if (teleprompterOpen && promptScrollRef.current) {
        promptScrollRef.current.scrollTop = 0;
        let lastTs = performance.now();
        const stepScroll = (ts: number) => {
          const dt = (ts - lastTs) / 1000;
          lastTs = ts;
          if (promptScrollRef.current && recorderRef.current?.state === 'recording') {
            promptScrollRef.current.scrollTop += promptWpmSpeed * dt;
          }
          promptRafRef.current = requestAnimationFrame(stepScroll);
        };
        promptRafRef.current = requestAnimationFrame(stepScroll);
      }
    } catch (err) {
      cleanupCapture();
      setRecording(false);
      setCountdownLeft(0);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start studio capture.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Recorder, Teleprompter, and Speaker Coach"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-2xl bg-surface shadow-stage overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2 bg-surface-elevated/60">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-brand" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-content">
              Studio Capture, Teleprompter &amp; Speaker Coach
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (recording) stopRecording();
              onClose();
            }}
            aria-label="Close studio recorder"
            className="w-8 h-8 rounded-lg border border-line bg-surface flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 7 cols: Capture preview & controls */}
          <div className="lg:col-span-7 space-y-3">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(
                [
                  { id: 'webcam', label: 'Webcam', icon: Camera },
                  { id: 'screen', label: 'Screen', icon: Monitor },
                  { id: 'dual', label: 'Screen + Cam', icon: Layers },
                  { id: 'voiceover', label: 'Voiceover', icon: Mic },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={recording}
                    onClick={() => setMode(m.id)}
                    className={`px-2.5 py-2 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-brand text-brand-fg border-brand'
                        : 'bg-surface-elevated border-line text-content-secondary hover:text-content'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Stage Preview */}
            <div className="relative aspect-video rounded-2xl border border-line bg-cinema-canvas overflow-hidden flex items-center justify-center">
              {recordedUrl ? (
                mode === 'voiceover' ? (
                  <div className="p-6 text-center space-y-3">
                    <Volume2 className="w-8 h-8 text-brand mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-white">Voiceover take ready</p>
                    <audio src={recordedUrl} controls className="mx-auto" />
                  </div>
                ) : (
                  <video
                    src={recordedUrl}
                    poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3Crect width='16' height='9' fill='%230B0D12'/%3E%3C/svg%3E"
                    controls
                    className="w-full h-full object-contain"
                  />
                )
              ) : mode === 'voiceover' ? (
                <div className="text-center space-y-2 p-6 text-white/80">
                  <Mic className="w-8 h-8 text-brand mx-auto" aria-hidden="true" />
                  <p className="text-xs font-semibold">Studio Microphone Capture</p>
                  <p className="text-[11px] text-white/60">
                    Read along with the Teleprompter while Speaker Coach tracks pace and filler words.
                  </p>
                </div>
              ) : (
                <video
                  ref={liveVideoRef}
                  poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3Crect width='16' height='9' fill='%230B0D12'/%3E%3C/svg%3E"
                  muted
                  playsInline
                  className={`w-full h-full object-contain ${mode === 'webcam' && mirrorCam ? 'scale-x-[-1]' : ''}`}
                />
              )}

              {/* Eye-Contact Lens Guide */}
              {eyeGuide && mode !== 'voiceover' && !recordedUrl && (
                <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-brand/85 text-white text-[10px] font-medium flex items-center gap-1">
                  <Eye className="w-3 h-3" aria-hidden="true" />
                  <span>Camera Lens Eye Guide</span>
                </div>
              )}

              {countdownLeft > 0 && (
                <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-white text-5xl font-display font-bold">
                  {countdownLeft}
                </div>
              )}
            </div>

            {/* Options & Record CTA */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-content-secondary">
                  <input
                    type="checkbox"
                    checked={teleprompterOpen}
                    onChange={() => setTeleprompterOpen((v) => !v)}
                    className="accent-brand"
                  />
                  <span>Teleprompter</span>
                </label>
                {mode === 'webcam' && (
                  <>
                    <label className="inline-flex items-center gap-1.5 text-content-secondary">
                      <input
                        type="checkbox"
                        checked={softLensBlur}
                        onChange={() => setSoftLensBlur((v) => !v)}
                        className="accent-brand"
                      />
                      <span>Soft BG Blur</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-content-secondary">
                      <input
                        type="checkbox"
                        checked={mirrorCam}
                        onChange={() => setMirrorCam((v) => !v)}
                        className="accent-brand"
                      />
                      <span>Mirror</span>
                    </label>
                  </>
                )}
                <label className="inline-flex items-center gap-1.5 text-content-secondary">
                  <span>Timer</span>
                  <select
                    value={countdownSec}
                    onChange={(e) => setCountdownSec(Number(e.target.value) as 0 | 3 | 5)}
                    className="px-1.5 py-1 rounded border border-line bg-surface-elevated text-content"
                  >
                    <option value={0}>0s</option>
                    <option value={3}>3s</option>
                    <option value={5}>5s</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                {!recording ? (
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="px-3.5 py-2 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <CircleDot className="w-4 h-4" aria-hidden="true" />
                    <span>Start Recording</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={togglePause}
                      className="px-3 py-2 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1"
                    >
                      {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{paused ? 'Resume' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Stop</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="p-2.5 rounded-xl border border-error/30 bg-error-bg text-error text-xs">
                {errorMsg}
              </div>
            )}

            {/* Recorded Take Insert Actions */}
            {recordedFile && recordedUrl && (
              <div className="p-3 rounded-xl border border-brand/30 bg-brand/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-content">
                  <CheckCircle2 className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span>Recording ready ({Math.round(recordedFile.size / 1024)} KB)</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {mode !== 'voiceover' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertMainClip(recordedFile, `Take (${mode})`);
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold inline-flex items-center gap-1"
                      >
                        <Film className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add to Timeline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertPipLayer(recordedFile);
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-line bg-surface font-semibold text-content inline-flex items-center gap-1"
                      >
                        <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Insert as PiP</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertAudioLayer(recordedFile, 'Recorded Voiceover');
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold inline-flex items-center gap-1"
                    >
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add to Audio Track</span>
                    </button>
                  )}

                  <a
                    href={recordedUrl}
                    download={recordedFile.name}
                    className="px-2.5 py-1.5 rounded-lg border border-line bg-surface font-medium text-content inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Right 5 cols: Teleprompter + Live Speaker Coach */}
          <div className="lg:col-span-5 space-y-3 flex flex-col">
            {/* Speaker Coach HUD */}
            <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-content">Speaker Coach</span>
                <span className="font-mono text-[11px] text-content-secondary tabular-nums">
                  {coachMetrics.elapsedSec}s
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-lg bg-surface border border-line">
                  <div className="font-mono text-sm font-bold text-content tabular-nums">{coachMetrics.wpm}</div>
                  <div className="text-[10px] text-content-secondary">WPM Pace</div>
                </div>
                <div className="p-2 rounded-lg bg-surface border border-line">
                  <div className="font-mono text-sm font-bold text-content tabular-nums">{coachMetrics.fillerCount}</div>
                  <div className="text-[10px] text-content-secondary">Fillers</div>
                </div>
                <div className="p-2 rounded-lg bg-surface border border-line">
                  <div className="font-mono text-sm font-bold text-content tabular-nums">{coachMetrics.pauseCount}</div>
                  <div className="text-[10px] text-content-secondary">Long Pauses</div>
                </div>
              </div>

              {/* Mic Level Bar */}
              <div className="h-1.5 rounded-full bg-surface border border-line overflow-hidden">
                <div
                  className="h-full w-full origin-left bg-brand transition-transform duration-100"
                  style={{ transform: `scaleX(${Math.min(1, coachMetrics.micLevel01 * 4.2).toFixed(3)})` }}
                />
              </div>
              <p className="text-[11px] text-content-secondary leading-snug">{coachMetrics.coachingTip}</p>
            </div>

            {/* Teleprompter */}
            {teleprompterOpen && (
              <div className="flex-1 min-h-[210px] p-3 rounded-xl border border-line bg-surface-elevated flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-content">Scrolling Teleprompter</span>
                  <div className="flex items-center gap-2 text-[11px] text-content-secondary">
                    <label className="inline-flex items-center gap-1">
                      <span>Speed</span>
                      <input
                        type="range"
                        min={12}
                        max={80}
                        value={promptWpmSpeed}
                        onChange={(e) => setPromptWpmSpeed(Number(e.target.value))}
                        className="w-14 accent-brand"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <span>Size</span>
                      <input
                        type="range"
                        min={14}
                        max={30}
                        value={promptFontPx}
                        onChange={(e) => setPromptFontPx(Number(e.target.value))}
                        className="w-12 accent-brand"
                      />
                    </label>
                  </div>
                </div>

                {recording ? (
                  <div
                    ref={promptScrollRef}
                    style={{ fontSize: `${promptFontPx}px` }}
                    className="flex-1 max-h-56 overflow-y-auto p-3 rounded-lg bg-cinema-canvas text-white leading-relaxed font-medium select-none"
                  >
                    {teleprompterText}
                  </div>
                ) : (
                  <textarea
                    value={teleprompterText}
                    onChange={(e) => setTeleprompterText(e.target.value)}
                    placeholder="Paste your script here or generate one in the AI Script tool…"
                    rows={8}
                    className="flex-1 w-full p-2.5 rounded-lg border border-line bg-surface text-xs text-content leading-relaxed focus:outline-none focus:border-brand resize-none"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
