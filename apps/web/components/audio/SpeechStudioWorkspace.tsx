'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  FileAudio,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Square,
  FolderOpen,
  Volume2,
} from 'lucide-react';
import { decodeAudioFile, createStandaloneAudioBuffer } from '@/lib/audio/audio-engine';
import {
  getBrowserOfflineWhisper,
  getLastBrowserWhisperError,
  interruptAssistantSpeech,
  probeVoiceCapabilities,
  speakAssistantConfirmation,
  startVoiceCapture,
  type VoiceCapabilities,
  type VoiceSessionController,
} from '@/lib/ai/speech-engine';
import { detectAiRuntimeStatus, executeUnifiedModelTurn, getSavedAiMode } from '@/lib/ai/model-router';
import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { saveWorkspaceOutput } from '@/lib/pdf/workspace';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { isDesktopApp } from '@/lib/native-bridge';
import { formatBytes } from '@/lib/formatters';

interface TranscriptSegment {
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

const FILLER_REGEX = /\b(um+|uh+|er+|ah+|you know|basically|actually|sort of|kind of|literally)\b/gi;

function fmtSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = Math.floor(s % 60);
  const ms = Math.floor((s - Math.floor(s)) * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(rem)},${pad(ms, 3)}`;
}

function fmtVttTime(sec: number): string {
  return fmtSrtTime(sec).replace(',', '.');
}

function segmentsToSrt(segs: TranscriptSegment[]): string {
  return segs
    .map((s) => `${s.index}\n${fmtSrtTime(s.startSec)} --> ${fmtSrtTime(s.endSec)}\n${s.text}`)
    .join('\n\n');
}

function segmentsToVtt(segs: TranscriptSegment[]): string {
  return `WEBVTT\n\n${segs
    .map((s) => `${fmtVttTime(s.startSec)} --> ${fmtVttTime(s.endSec)}\n${s.text}`)
    .join('\n\n')}`;
}

async function resampleTo16kMono(buffer: AudioBuffer): Promise<Float32Array> {
  const targetSr = 16000;
  const outLen = Math.max(1, Math.floor(buffer.duration * targetSr));
  const off = new OfflineAudioContext(1, outLen, targetSr);
  const mono = createStandaloneAudioBuffer(1, buffer.length, buffer.sampleRate);
  const dst = mono.getChannelData(0);
  for (let s = 0; s < buffer.length; s += 1) {
    let sum = 0;
    for (let c = 0; c < buffer.numberOfChannels; c += 1) {
      sum += buffer.getChannelData(c)[s];
    }
    dst[s] = sum / buffer.numberOfChannels;
  }
  const src = off.createBufferSource();
  src.buffer = mono;
  src.connect(off.destination);
  src.start(0);
  const rendered = await off.startRendering();
  return rendered.getChannelData(0);
}

export default function SpeechStudioWorkspace() {
  const { artifact } = useOpenedArtifact();
  const [tab, setTab] = useState<'stt' | 'tts'>('stt');
  const [file, setFile] = useState<File | null>(null);
  const [caps, setCaps] = useState<VoiceCapabilities | null>(null);

  const [transcribing, setTranscribing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [stripFillers, setStripFillers] = useState(false);
  const [aiNotes, setAiNotes] = useState('');
  const [summarizingAi, setSummarizingAi] = useState(false);

  // Live microphone dictation state
  const [listening, setListening] = useState(false);
  const [liveInterim, setLiveInterim] = useState('');
  const voiceCtrlRef = useRef<VoiceSessionController | null>(null);

  // TTS studio state
  const [ttsScript, setTtsScript] = useState(
    'Welcome to MUXARO Studio. All local audio enhancement, waveform editing, and transcription happen directly on your device.'
  );
  const [speaking, setSpeaking] = useState(false);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [ttsGeneratingWav, setTtsGeneratingWav] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void probeVoiceCapabilities().then(setCaps).catch(() => {});
    return () => {
      voiceCtrlRef.current?.stop();
      interruptAssistantSpeech();
    };
  }, []);

  useEffect(() => {
    if (!file && artifact?.file && (artifact.domain === 'audio' || artifact.domain === 'video')) {
      setFile(artifact.file);
    }
  }, [artifact, file]);

  const displaySegments = useMemo(() => {
    if (!stripFillers) return segments;
    return segments
      .map((s) => ({
        ...s,
        text: s.text.replace(FILLER_REGEX, '').replace(/\s{2,}/g, ' ').trim(),
      }))
      .filter((s) => s.text.length > 0);
  }, [segments, stripFillers]);

  const fillerHitCount = useMemo(() => {
    return segments.reduce((sum, s) => sum + (s.text.match(FILLER_REGEX)?.length || 0), 0);
  }, [segments]);

  const fullPlainText = useMemo(
    () => displaySegments.map((s) => s.text).join(' ').trim(),
    [displaySegments]
  );

  const handleTranscribeFile = async () => {
    if (!file || transcribing) return;
    setTranscribing(true);
    setErrorMsg(null);
    setProgressText('Decoding audio track to 16 kHz mono PCM…');
    try {
      const audioBuf = await decodeAudioFile(file);
      const pcm16k = await resampleTo16kMono(audioBuf);
      setProgressText('Loading local Whisper model (Xenova/whisper-tiny)…');
      const whisper = await getBrowserOfflineWhisper();
      if (!whisper) {
        throw new Error(
          getLastBrowserWhisperError() ||
            'Unable to initialize offline Whisper model. Check internet on first download to cache weights.'
        );
      }

      const chunkSec = 25;
      const chunkSamples = chunkSec * 16000;
      const totalChunks = Math.max(1, Math.ceil(pcm16k.length / chunkSamples));
      const nextSegs: TranscriptSegment[] = [];

      for (let i = 0; i < totalChunks; i += 1) {
        const startSample = i * chunkSamples;
        const endSample = Math.min(pcm16k.length, startSample + chunkSamples);
        const slice = pcm16k.subarray(startSample, endSample);
        setProgressText(`Transcribing chunk ${i + 1} of ${totalChunks}…`);
        const txt = await whisper(slice);
        if (txt.trim()) {
          nextSegs.push({
            index: nextSegs.length + 1,
            startSec: Number((startSample / 16000).toFixed(2)),
            endSec: Number((endSample / 16000).toFixed(2)),
            text: txt.trim(),
          });
        }
      }

      if (!nextSegs.length) {
        setErrorMsg('No recognizable speech detected in this recording.');
      }
      setSegments(nextSegs);
      if (nextSegs.length > 0) {
        const srtContent = segmentsToSrt(nextSegs);
        const outName = `${sanitizeFilenameStem(file.name)}-transcript.srt`;
        await saveWorkspaceOutput({
          fileName: outName,
          toolName: 'Speech Studio',
          toolHref: '/tools/speech-studio',
          domain: 'audio',
          mimeType: 'application/x-subrip',
          sizeBytes: new Blob([srtContent]).size,
          blob: new Blob([srtContent], { type: 'application/x-subrip' }),
        }).catch(() => {});
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transcription failed.');
    } finally {
      setTranscribing(false);
      setProgressText('');
    }
  };

  const toggleLiveDictation = async () => {
    if (listening) {
      voiceCtrlRef.current?.finishAndTranscribe?.();
      voiceCtrlRef.current?.stop();
      voiceCtrlRef.current = null;
      setListening(false);
      return;
    }
    setErrorMsg(null);
    const ctrl = await startVoiceCapture(true, {
      onInterim: (t) => setLiveInterim(t),
      onFinal: (t) => {
        setLiveInterim('');
        if (!t.trim()) return;
        setSegments((prev) => [
          ...prev,
          {
            index: prev.length + 1,
            startSec: prev.length * 5,
            endSec: (prev.length + 1) * 5,
            text: t.trim(),
          },
        ]);
      },
      onError: (msg) => setErrorMsg(msg),
      onStateChange: (active) => setListening(active),
    });
    voiceCtrlRef.current = ctrl;
  };

  const handleSummarizeTranscript = async () => {
    if (!fullPlainText || summarizingAi) return;
    setSummarizingAi(true);
    try {
      const status = await detectAiRuntimeStatus().catch(() => null);
      const mode = getSavedAiMode();
      const ready = Boolean(
        status &&
          (status.ollamaAvailable ||
            status.lmStudioAvailable ||
            status.llamaServerAvailable ||
            status.lanMeshReachable ||
            status.byokConfigured ||
            status.androidLocalSlmReady ||
            status.connectionState === 'connected')
      );
      if (ready && mode !== 'tier0-offline') {
        const res = await executeUnifiedModelTurn({
          mode,
          systemPrompt:
            'Summarize the transcript cleanly into concise topic chapters, action items, and key takeaways. Never invent spoken facts not in the transcript.',
          messages: [{ role: 'user', content: fullPlainText.slice(0, 14000) }],
          tools: [],
          maskPii: mode === 'byok-cloud',
        });
        if (res.text?.trim()) {
          setAiNotes(res.text.trim());
          return;
        }
      }
      // Honest extractive offline summary fallback
      const sentences = fullPlainText.split(/(?<=[.!?])\s+/).filter(Boolean);
      setAiNotes(
        `Extractive Summary (${sentences.length} sentences, ~${fullPlainText.split(/\s+/).length} words):\n${sentences
          .slice(0, 5)
          .map((s) => `- ${s}`)
          .join('\n')}`
      );
    } finally {
      setSummarizingAi(false);
    }
  };

  const downloadFormat = (kind: 'txt' | 'srt' | 'vtt') => {
    const content =
      kind === 'srt' ? segmentsToSrt(displaySegments) : kind === 'vtt' ? segmentsToVtt(displaySegments) : fullPlainText;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFilenameStem(file?.name || 'dictation')}.${kind}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSpeakVoiceover = async () => {
    if (speaking) {
      interruptAssistantSpeech();
      setSpeaking(false);
      return;
    }
    if (!ttsScript.trim()) return;
    await speakAssistantConfirmation(ttsScript, false, (s) => setSpeaking(s));
  };

  const handleDownloadDesktopTtsWav = async () => {
    if (!isDesktopApp() || !window.muxaroDesktop?.localPort || !ttsScript.trim()) return;
    setTtsGeneratingWav(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: ttsScript.trim() }),
      });
      if (!resp.ok) throw new Error(`TTS service returned HTTP ${resp.status}`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      setTtsAudioUrl(url);
      await saveWorkspaceOutput({
        fileName: 'voiceover-tts.wav',
        toolName: 'Speech Studio TTS',
        toolHref: '/tools/speech-studio',
        domain: 'audio',
        mimeType: 'audio/wav',
        sizeBytes: blob.size,
        blob,
      }).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate TTS WAV.');
    } finally {
      setTtsGeneratingWav(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools/audio-editor"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary hover:text-content rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Audio Studio</span>
        </Link>

        {caps && (
          <span className="text-xs font-mono text-content-secondary">
            {caps.offlineSttReady ? 'Offline Speech Ready' : 'Web Speech + Downloadable Whisper'}
          </span>
        )}
      </div>

      <header className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface-elevated text-xs font-medium text-content-secondary">
          <FileAudio className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
          <span>Whisper WASM + Live Speech Engine</span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-content tracking-tight">
          Speech-to-Text &amp; Voiceover Studio
        </h1>
        <p className="text-sm text-content-secondary max-w-3xl">
          Transcribe audio and video files locally with Whisper timestamps, remove filler words (um/uh/like), export SRT/VTT captions, or generate spoken voiceover previews.
        </p>
      </header>

      <div className="flex items-center gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setTab('stt')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
            tab === 'stt' ? 'bg-brand text-brand-fg border-brand' : 'bg-surface border-line text-content-secondary'
          }`}
        >
          Transcribe Audio / Mic (STT)
        </button>
        <button
          type="button"
          onClick={() => setTab('tts')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
            tab === 'tts' ? 'bg-brand text-brand-fg border-brand' : 'bg-surface border-line text-content-secondary'
          }`}
        >
          Voiceover Reader (TTS)
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl border border-error/30 bg-error-bg text-error text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {tab === 'stt' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="md:col-span-2 p-5 rounded-2xl border-2 border-dashed border-line bg-surface hover:border-line-hover cursor-pointer flex items-center gap-3">
              <FolderOpen className="w-6 h-6 text-brand shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-content truncate">
                  {file ? file.name : 'Drop audio or video file for Whisper transcription'}
                </div>
                <div className="text-xs text-content-secondary">
                  {file ? `${formatBytes(file.size)} — extracts 16 kHz mono locally` : 'Supports MP3, WAV, M4A, MP4, WebM'}
                </div>
              </div>
              <input
                type="file"
                accept="audio/*,video/*"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>

            <div className="p-5 rounded-2xl border border-line bg-surface flex flex-col justify-between gap-3">
              <div className="text-xs font-semibold text-content">Or Dictate Live via Microphone</div>
              <button
                type="button"
                onClick={() => void toggleLiveDictation()}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                  listening ? 'bg-error text-white' : 'bg-surface-elevated border border-line text-content'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-brand" />}
                <span>{listening ? 'Stop Recording' : 'Start Mic Dictation'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={!file || transcribing}
              onClick={() => void handleTranscribeFile()}
              className="px-5 py-2.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-45"
            >
              {transcribing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{progressText || 'Transcribing…'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Run Local Whisper Transcription</span>
                </>
              )}
            </button>

            {segments.length > 0 && (
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={stripFillers}
                  onChange={(e) => setStripFillers(e.target.checked)}
                />
                <span className="font-medium text-content">
                  Strip filler words ({fillerHitCount} detected)
                </span>
              </label>
            )}
          </div>

          {liveInterim && (
            <div className="p-3 rounded-xl border border-brand/30 bg-surface-elevated text-xs text-content-secondary italic">
              Listening: {liveInterim}
            </div>
          )}

          {displaySegments.length > 0 && (
            <div className="p-5 rounded-2xl border border-line bg-surface space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-content">
                  Timestamped Transcript ({displaySegments.length} segment(s))
                </span>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleSummarizeTranscript()}
                    disabled={summarizingAi}
                    className="px-3 py-1.5 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{summarizingAi ? 'Summarizing…' : 'AI Summary & Notes'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(fullPlainText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copied ? 'Copied' : 'Copy Text'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFormat('srt')}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFormat('vtt')}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.VTT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFormat('txt')}
                    className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.TXT</span>
                  </button>
                </div>
              </div>

              {aiNotes && (
                <div className="p-4 rounded-xl border border-brand/25 bg-surface-elevated text-xs space-y-1">
                  <div className="font-semibold text-content">Transcript Summary</div>
                  <pre className="whitespace-pre-wrap font-sans text-content-secondary leading-relaxed">
                    {aiNotes}
                  </pre>
                </div>
              )}

              <div className="max-h-80 overflow-y-auto divide-y divide-line border border-line rounded-xl">
                {displaySegments.map((seg) => (
                  <div key={seg.index} className="p-3 flex items-start gap-3 text-xs">
                    <span className="font-mono text-[11px] text-content-secondary shrink-0 w-24">
                      {fmtVttTime(seg.startSec).slice(3, 8)} - {fmtVttTime(seg.endSec).slice(3, 8)}
                    </span>
                    <span className="text-content leading-relaxed">{seg.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 rounded-2xl border border-line bg-surface space-y-4 text-xs">
          <label className="space-y-1.5 block">
            <span className="font-bold text-sm text-content block">Voiceover Script</span>
            <textarea
              rows={6}
              value={ttsScript}
              onChange={(e) => setTtsScript(e.target.value)}
              placeholder="Paste script to speak aloud or export..."
              className="w-full p-3 rounded-xl border border-line bg-surface-elevated text-xs text-content"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleSpeakVoiceover()}
              className="px-4 py-2 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-2"
            >
              {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-4 h-4" />}
              <span>{speaking ? 'Stop Playback' : 'Speak Preview'}</span>
            </button>

            {isDesktopApp() && (
              <button
                type="button"
                disabled={ttsGeneratingWav || !ttsScript.trim()}
                onClick={() => void handleDownloadDesktopTtsWav()}
                className="px-4 py-2 rounded-xl border border-line bg-surface-elevated font-semibold inline-flex items-center gap-2 disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{ttsGeneratingWav ? 'Rendering WAV…' : 'Export Desktop Piper/SAPI .WAV'}</span>
              </button>
            )}
          </div>
          {ttsAudioUrl && (
            <div className="pt-2 space-y-2">
              <audio controls src={ttsAudioUrl} className="w-full" />
              <a
                href={ttsAudioUrl}
                download="voiceover-tts.wav"
                className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download voiceover-tts.wav</span>
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
