'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  FileText,
  Link2,
  ClipboardPaste,
  Download,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Search,
  Clock,
  ArrowRight,
  Upload,
} from 'lucide-react';
import { api, getApiBaseUrl } from '@/lib/api-client';
import { normalizeMediaUrl } from '@/lib/url-utils';
import { decodeAudioFile, createStandaloneAudioBuffer } from '@/lib/audio/audio-engine';
import { getBrowserOfflineWhisper, getLastBrowserWhisperError } from '@/lib/ai/speech-engine';

interface TrackInfo {
  lang: string;
  name: string;
  isAuto: boolean;
}

interface InspectResponse {
  title: string;
  uploader?: string | null;
  durationSeconds?: number;
  thumbnailUrl?: string | null;
  manualTracks: TrackInfo[];
  autoTracks: TrackInfo[];
}

interface CueItem {
  index: number;
  startMs: number;
  endMs: number;
  startTime: string;
  text: string;
}

interface ExtractedTranscript {
  lang: string;
  isAuto: boolean;
  cues: CueItem[];
  plainText: string;
  cleanText?: string;
  srt: string;
  vtt: string;
}

function fmtSrtLocal(sec: number): string {
  const s = Math.max(0, sec);
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const rem = String(Math.floor(s % 60)).padStart(2, '0');
  const ms = String(Math.floor((s - Math.floor(s)) * 1000)).padStart(3, '0');
  return `${h}:${m}:${rem},${ms}`;
}

async function resampleBufferTo16kMono(buffer: AudioBuffer): Promise<Float32Array> {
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

export default function TranscriptExtractorPage() {
  const [sourceTab, setSourceTab] = useState<'url' | 'local'>('url');
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [localStatus, setLocalStatus] = useState<string>('');
  const [urlInput, setUrlInput] = useState<string>('');
  const [inspecting, setInspecting] = useState<boolean>(false);
  const [extracting, setExtracting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [trackData, setTrackData] = useState<InspectResponse | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<TrackInfo | null>(null);
  const [transcript, setTranscript] = useState<ExtractedTranscript | null>(null);
  const [showTimestamps, setShowTimestamps] = useState<boolean>(false);
  const [cleanAiMode, setCleanAiMode] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) setUrlInput(text.trim());
    } catch {}
  };

  const fetchTranscriptForTrack = async (url: string, track: TrackInfo) => {
    setExtracting(true);
    setErrorMessage(null);
    try {
      const base = getApiBaseUrl().replace(/\/+$/, '');
      const res = await fetch(`${base}/tools/transcripts/extract`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ url, lang: track.lang, isAuto: track.isAuto }),
      });
      const ct = res.headers.get('content-type') || '';
      const json = ct.includes('application/json') ? await res.json().catch(() => null) : null;
      if (!res.ok || !json?.success || !json?.data) {
        if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
          throw new Error('Transcript text download requires Desktop Local Worker or a transcript-enabled backend.');
        }
        throw new Error(json?.error?.message || 'Could not extract transcript.');
      }
      setTranscript(json.data);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Transcript extraction failed.');
    } finally {
      setExtracting(false);
    }
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setTranscript(null);
    const normalized = normalizeMediaUrl(urlInput);
    if (!normalized) {
      setErrorMessage('Please enter a valid video URL.');
      return;
    }

    setInspecting(true);
    try {
      const base = getApiBaseUrl().replace(/\/+$/, '');
      const res = await fetch(`${base}/tools/transcripts/inspect`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ url: normalized }),
      });
      const ct = res.headers.get('content-type') || '';
      const json = ct.includes('application/json') ? await res.json().catch(() => null) : null;
      if (!res.ok || !json?.success || !json?.data) {
        if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
          const manifest = await api.probeUrl(normalized).catch(() => null);
          const discoveredSubs: TrackInfo[] = (manifest?.subtitles || []).map((s) => ({
            lang: s.language,
            name: s.language,
            isAuto: Boolean(s.isAutoGenerated),
          }));
          if (manifest && discoveredSubs.length > 0) {
            setTrackData({
              title: manifest.title || 'Media Transcript',
              uploader: manifest.author || null,
              durationSeconds: manifest.durationSeconds,
              thumbnailUrl: manifest.thumbnailUrl || null,
              manualTracks: discoveredSubs.filter((t) => !t.isAuto),
              autoTracks: discoveredSubs.filter((t) => t.isAuto),
            });
            setErrorMessage('Subtitle tracks detected; full transcript text download requires connecting Desktop Local Worker or a transcript-enabled backend.');
            return;
          }
          throw new Error('Standalone transcript extraction requires MUXARO Desktop Worker (or a transcript-enabled API endpoint).');
        }
        throw new Error(json?.error?.message || 'Failed to inspect video subtitles.');
      }
      const data: InspectResponse = json.data;
      setTrackData(data);

      const defaultTrack = data.manualTracks[0] || data.autoTracks[0] || null;
      setSelectedTrack(defaultTrack);
      if (defaultTrack) {
        await fetchTranscriptForTrack(normalized, defaultTrack);
      } else {
        setErrorMessage('No subtitles or auto-generated captions were found for this video.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not inspect subtitles.');
    } finally {
      setInspecting(false);
    }
  };

  const handleLocalTranscribe = async () => {
    if (!localFile) return;
    setErrorMessage(null);
    setTranscript(null);
    setExtracting(true);
    setLocalStatus('Decoding audio stream locally…');
    try {
      const audioBuf = await decodeAudioFile(localFile);
      setLocalStatus('Resampling to 16 kHz mono…');
      const pcm = await resampleBufferTo16kMono(audioBuf);
      setLocalStatus('Loading offline Whisper WASM model (cached after first use)…');
      const pipe = await getBrowserOfflineWhisper();
      if (!pipe) {
        throw new Error(getLastBrowserWhisperError() || 'Offline Whisper WASM runtime unavailable in this browser.');
      }
      const chunkSamples = 16000 * 25;
      const totalSegments = Math.max(1, Math.ceil(pcm.length / chunkSamples));
      const cues: CueItem[] = [];
      for (let seg = 0; seg < totalSegments; seg += 1) {
        setLocalStatus(`Transcribing speech locally (${seg + 1}/${totalSegments})…`);
        const startIdx = seg * chunkSamples;
        const endIdx = Math.min(pcm.length, startIdx + chunkSamples);
        const slice = pcm.subarray(startIdx, endIdx);
        const segText = String(await pipe(slice)).trim();
        if (!segText) continue;
        const sSec = startIdx / 16000;
        const eSec = Math.max(sSec + 0.5, endIdx / 16000);
        cues.push({
          index: cues.length + 1,
          startMs: Math.round(sSec * 1000),
          endMs: Math.round(eSec * 1000),
          startTime: fmtSrtLocal(sSec).replace(',', '.').slice(0, 8),
          text: segText,
        });
      }

      const plainText = cues.map((c) => c.text).join(' ');
      const srt = cues
        .map((c) => `${c.index}\n${fmtSrtLocal(c.startMs / 1000)} --> ${fmtSrtLocal(c.endMs / 1000)}\n${c.text}`)
        .join('\n\n');
      const vtt = `WEBVTT\n\n${cues
        .map((c) => `${fmtSrtLocal(c.startMs / 1000).replace(',', '.')} --> ${fmtSrtLocal(c.endMs / 1000).replace(',', '.')}\n${c.text}`)
        .join('\n\n')}`;

      setTrackData({
        title: localFile.name.replace(/\.[^.]+$/, ''),
        durationSeconds: Math.round(audioBuf.duration),
        manualTracks: [],
        autoTracks: [],
      });
      setTranscript({ lang: 'local-whisper', isAuto: true, cues, plainText, cleanText: plainText, srt, vtt });
      setLocalStatus('Transcription complete (100% local, zero upload).');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Local Whisper transcription failed.');
    } finally {
      setExtracting(false);
    }
  };

  const filteredCues = useMemo(() => {
    if (!transcript) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return transcript.cues;
    return transcript.cues.filter((c) => c.text.toLowerCase().includes(q));
  }, [transcript, searchQuery]);

  const copyContent = async () => {
    if (!transcript) return;
    const cleanOut =
      transcript.cleanText ||
      transcript.plainText.replace(/\[(?:Music|Applause|Laughter|Inaudible|Sound)\]/gi, '').replace(/\s+/g, ' ').trim();
    const text = showTimestamps
      ? filteredCues.map((c) => `[${c.startTime}] ${c.text}`).join('\n')
      : cleanAiMode
      ? cleanOut
      : transcript.plainText;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const downloadFile = (ext: 'txt' | 'srt' | 'vtt' | 'md') => {
    if (!transcript) return;
    const stem = (trackData?.title || 'transcript')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 60);
    let content = transcript.plainText;
    if (ext === 'srt') content = transcript.srt;
    else if (ext === 'vtt') content = transcript.vtt;
    else if (ext === 'md') {
      content = `# ${trackData?.title || 'Transcript'}\n\n${transcript.cues
        .map((c) => `- **${c.startTime}** ${c.text}`)
        .join('\n')}`;
    } else if (showTimestamps) {
      content = transcript.cues.map((c) => `[${c.startTime}] ${c.text}`).join('\n');
    }

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${stem}_${transcript.lang}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const allTracks = useMemo(() => {
    if (!trackData) return [];
    return [...trackData.manualTracks, ...trackData.autoTracks];
  }, [trackData]);

  return (
    <div className="w-full">
      <section className="muxaro-hero-surface muxaro-native-hide-website border-b border-line">
        <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="mb-5">
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-content-secondary hover:text-content transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>All media tools</span>
            </Link>
          </div>

          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-elevated border border-line text-xs font-medium font-mono text-content-secondary mb-3">
              <FileText className="w-3.5 h-3.5 text-content" aria-hidden="true" />
              <span>TXT / SRT / VTT / Markdown</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-content tracking-tight">
              Transcript &amp; subtitle extractor
            </h1>
            <p className="text-[1rem] leading-6 text-content-secondary mt-2.5 leading-relaxed">
              Extract clean, deduplicated transcripts and multi-language subtitles from any supported video without downloading the full video file.
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        <div className="max-w-4xl mx-auto flex flex-wrap gap-2" role="tablist" aria-label="Transcript source mode">
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'url'}
            onClick={() => setSourceTab('url')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              sourceTab === 'url'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                : 'bg-surface border-line text-content-secondary hover:text-content'
            }`}
          >
            Video URL (Cloud / Desktop)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'local'}
            onClick={() => setSourceTab('local')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              sourceTab === 'local'
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                : 'bg-surface border-line text-content-secondary hover:text-content'
            }`}
          >
            Local Video / Audio File (100% Offline Whisper)
          </button>
        </div>

        {sourceTab === 'local' ? (
          <div className="muxaro-media-card p-5 sm:p-6 space-y-4 max-w-4xl mx-auto">
            <label className="block text-xs font-semibold text-content-secondary">
              Select local audio or video file (MP4, WebM, MP3, WAV, M4A) — runs 100% offline via Whisper WASM
            </label>
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <label className="flex-1 flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-line bg-surface-elevated cursor-pointer hover:border-brand transition-colors">
                <Upload className="w-4 h-4 text-brand shrink-0" />
                <span className="text-xs font-medium text-content truncate">
                  {localFile ? `${localFile.name} (${(localFile.size / 1048576).toFixed(1)} MB)` : 'Choose local video or audio file…'}
                </span>
                <input
                  type="file"
                  accept="audio/*,video/*"
                  className="sr-only"
                  onChange={(e) => setLocalFile(e.target.files?.[0] || null)}
                />
              </label>
              <button
                type="button"
                disabled={!localFile || extracting}
                onClick={handleLocalTranscribe}
                className="muxaro-btn-primary px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {extracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Transcribing…</span>
                  </>
                ) : (
                  <>
                    <span>Transcribe Offline</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
            {localStatus && (
              <p className="text-xs font-mono text-content-secondary">{localStatus}</p>
            )}
            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-error-bg border border-error/20 text-error text-xs flex items-center gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        ) : (
        <form
          onSubmit={handleInspect}
          className="muxaro-media-card p-5 sm:p-6 space-y-4 max-w-4xl mx-auto"
        >
          <label
            htmlFor="transcript-url"
            className="block text-xs font-semibold text-content-secondary"
          >
            Video URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-content-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="transcript-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="muxaro-input w-full pl-10 pr-4 py-3 text-sm"
                required
              />
            </div>
            <button
              type="button"
              onClick={handlePaste}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-line-hover transition-colors"
            >
              <ClipboardPaste className="w-4 h-4 text-content-secondary" />
              <span>Paste</span>
            </button>
            <button
              type="submit"
              disabled={inspecting || !urlInput.trim()}
              className="muxaro-btn-primary px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {inspecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Scanning…</span>
                </>
              ) : (
                <>
                  <span>Get Transcript</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-error-bg border border-error/20 text-error text-xs flex items-center gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </form>
        )}

        {trackData && (
          <div className="max-w-4xl mx-auto space-y-5">
            <div className="muxaro-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[1rem] leading-6 sm:text-lg font-bold text-content truncate">
                    {trackData.title}
                  </h2>
                  <p className="text-xs text-content-secondary mt-0.5">
                    {trackData.uploader || 'Video'} · {allTracks.length} subtitle tracks available
                  </p>
                </div>

                {allTracks.length > 0 && (
                  <select
                    aria-label="Subtitle language track"
                    value={selectedTrack ? `${selectedTrack.lang}:${selectedTrack.isAuto}` : ''}
                    onChange={(e) => {
                      const [lang, autoStr] = e.target.value.split(':');
                      const found = allTracks.find(
                        (t) => t.lang === lang && String(t.isAuto) === autoStr
                      );
                      if (found) {
                        setSelectedTrack(found);
                        void fetchTranscriptForTrack(normalizeMediaUrl(urlInput) || urlInput, found);
                      }
                    }}
                    className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content"
                  >
                    {allTracks.map((t) => (
                      <option key={`${t.lang}:${t.isAuto}`} value={`${t.lang}:${t.isAuto}`}>
                        {t.name} ({t.lang}) {t.isAuto ? '· Auto-generated' : '· Official'}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {extracting && (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-content-secondary">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Extracting &amp; cleaning transcript cues…</span>
                </div>
              )}

              {transcript && !extracting && (
                <div className="space-y-4">
                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <div className="relative flex-1 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-content-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search transcript…"
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-line bg-base text-xs text-content"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTimestamps((p) => !p)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          showTimestamps
                            ? 'bg-content text-base border-content'
                            : 'bg-surface-elevated text-content-secondary border-line'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Timestamps</span>
                      </button>
                      {!showTimestamps && (
                        <button
                          type="button"
                          onClick={() => setCleanAiMode((v) => !v)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            cleanAiMode
                              ? 'bg-content text-base border-content'
                              : 'bg-surface-elevated text-content-secondary border-line'
                          }`}
                        >
                          <span>Clean text for AI / Notion</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={copyContent}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-line-hover"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      {(['txt', 'srt', 'vtt', 'md'] as const).map((ext) => (
                        <button
                          key={ext}
                          type="button"
                          onClick={() => downloadFile(ext)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-content text-base text-xs font-semibold font-mono hover:opacity-90"
                        >
                          <Download className="w-3 h-3" />
                          <span>.{ext}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Transcript Viewer */}
                  <div className="max-h-[480px] overflow-y-auto rounded-xl border border-line bg-base p-4 space-y-2.5 text-sm leading-relaxed">
                    {showTimestamps ? (
                      filteredCues.length > 0 ? (
                        filteredCues.map((cue) => (
                          <div
                            key={cue.index}
                            className="flex items-start gap-3 py-1 border-b border-line-subtle last:border-0"
                          >
                            <span className="font-mono text-xs text-content-secondary tabular-nums shrink-0 pt-0.5 select-none">
                              {cue.startTime}
                            </span>
                            <span className="text-content">{cue.text}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-content-secondary">No matching lines found.</p>
                      )
                    ) : (
                      <div className="whitespace-pre-wrap text-content">
                        {cleanAiMode
                          ? transcript.cleanText || transcript.plainText
                          : transcript.plainText}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
