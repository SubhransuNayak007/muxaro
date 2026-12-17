'use client';

import React, { useState } from 'react';
import {
  Download,
  Globe,
  Loader2,
  MessageSquareText,
  Plus,
  Scissors,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CaptionPosition, CaptionStylePreset, TranscriptSegment } from './types';
import { cuesToSrt, cuesToTxt, cuesToVtt, hasFillerPhrase } from '@/lib/video/video-studio-engine';

export interface TranscriptEditPaneProps {
  lines: TranscriptSegment[];
  transcribing: boolean;
  translating: boolean;
  showCaptions: boolean;
  burnCaptionsOnExport: boolean;
  captionStyle: CaptionStylePreset;
  captionPosition: CaptionPosition;
  onToggleShowCaptions: () => void;
  onToggleBurnCaptions: () => void;
  onChangeCaptionStyle: (s: CaptionStylePreset) => void;
  onChangeCaptionPosition: (p: CaptionPosition) => void;
  onSyncTranscript: () => void;
  onImportSubtitleText: (raw: string) => void;
  onEditLineText: (idx: number, nextText: string) => void;
  onCutTranscriptSegment: (idx: number) => void;
  onStripAllFillers: () => void;
  onTranslateLines: (targetLang: string) => void;
  onSeekTo: (sec: number) => void;
  onAddSegment: (seg: TranscriptSegment, idx: number) => void;
}

const TRANSLATE_LANGUAGES = [
  'Spanish',
  'Hindi',
  'French',
  'German',
  'Portuguese',
  'Japanese',
  'Arabic',
] as const;

export default function TranscriptEditPane({
  lines,
  transcribing,
  translating,
  showCaptions,
  burnCaptionsOnExport,
  captionStyle,
  captionPosition,
  onToggleShowCaptions,
  onToggleBurnCaptions,
  onChangeCaptionStyle,
  onChangeCaptionPosition,
  onSyncTranscript,
  onImportSubtitleText,
  onEditLineText,
  onCutTranscriptSegment,
  onStripAllFillers,
  onTranslateLines,
  onSeekTo,
  onAddSegment,
}: TranscriptEditPaneProps) {
  const [targetLang, setTargetLang] = useState<string>('Spanish');

  const downloadSubs = (fmt: 'srt' | 'vtt' | 'txt') => {
    const content =
      fmt === 'srt' ? cuesToSrt(lines) : fmt === 'vtt' ? cuesToVtt(lines) : cuesToTxt(lines);
    if (!content.trim()) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `captions.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fillerCount = lines.filter((l) => !l.excluded && hasFillerPhrase(l.text)).length;

  return (
    <div className="space-y-3 text-xs">
      {/* Header & Auto-Transcribe CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-content">
          <MessageSquareText className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span>Script &amp; Auto-Captions</span>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="min-h-[30px] px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] font-medium text-content cursor-pointer inline-flex items-center gap-1 hover:border-brand">
            <Upload className="w-3 h-3" aria-hidden="true" />
            <span>Import SRT</span>
            <input
              type="file"
              accept=".srt,.vtt,.txt"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) onImportSubtitleText(await f.text());
                e.currentTarget.value = '';
              }}
            />
          </label>

          <button
            type="button"
            disabled={transcribing}
            onClick={onSyncTranscript}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-brand text-brand-fg font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {transcribing && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />}
            <span>{transcribing ? 'Transcribing…' : lines.length ? 'Re-Sync' : 'Auto Captions'}</span>
          </button>
        </div>
      </div>

      {/* Caption Styling Bar */}
      <div className="p-2.5 rounded-xl border border-line bg-surface-elevated space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-content">
            <input
              type="checkbox"
              checked={showCaptions}
              onChange={onToggleShowCaptions}
              className="rounded border-line accent-brand"
            />
            <span>Preview Live</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-content">
            <input
              type="checkbox"
              checked={burnCaptionsOnExport}
              onChange={onToggleBurnCaptions}
              className="rounded border-line accent-brand"
            />
            <span>Burn in Export</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Caption visual style"
            value={captionStyle}
            onChange={(e) => onChangeCaptionStyle(e.target.value as CaptionStylePreset)}
            className="px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px] text-content"
          >
            <option value="boxed">Boxed Pop</option>
            <option value="karaoke">Karaoke Word Glow</option>
            <option value="minimal">Minimal Pill</option>
            <option value="classic">Classic Drop Shadow</option>
          </select>

          <select
            aria-label="Caption placement"
            value={captionPosition}
            onChange={(e) => onChangeCaptionPosition(e.target.value as CaptionPosition)}
            className="px-2 py-1.5 rounded-lg border border-line bg-surface text-[11px] text-content"
          >
            <option value="bottom">Bottom Safe</option>
            <option value="center">Center Reels</option>
            <option value="top">Top Headline</option>
          </select>
        </div>
      </div>

      {lines.length === 0 ? (
        <p className="text-content-secondary leading-relaxed text-[11px]">
          Run Whisper offline speech-to-text or import an .SRT/.VTT file. Edit text lines inline, strip filler phrases, or click Cut Phrase to remove dead sentences straight from the video timeline.
        </p>
      ) : (
        <>
          {/* Text-Based Editing Actions + Translate + Export */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {fillerCount > 0 && (
                <button
                  type="button"
                  onClick={onStripAllFillers}
                  className="px-2 py-1 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>Clean {fillerCount} Filler(s)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadSubs('srt')}
                className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] text-content hover:border-brand inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                <span>SRT</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSubs('vtt')}
                className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] text-content hover:border-brand inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                <span>VTT</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <select
                aria-label="Target subtitle language"
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="px-1.5 py-1 rounded-lg border border-line bg-surface text-[11px] text-content"
              >
                {TRANSLATE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={translating}
                onClick={() => onTranslateLines(targetLang)}
                className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] font-semibold text-content hover:border-brand inline-flex items-center gap-1 disabled:opacity-50"
              >
                {translating ? (
                  <Loader2 className="w-3 h-3 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Globe className="w-3 h-3 text-brand" aria-hidden="true" />
                )}
                <span>Translate</span>
              </button>
            </div>
          </div>

          {/* Editable Transcript Rows */}
          <div className="max-h-56 overflow-y-auto divide-y divide-line rounded-xl border border-line bg-surface-elevated">
            {lines.map((line, i) => {
              const hasFiller = !line.excluded && hasFillerPhrase(line.text);
              return (
                <div
                  key={line.id || i}
                  className={`p-2.5 space-y-1.5 ${line.excluded ? 'opacity-50 bg-error/5' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSeekTo(line.startSec)}
                      className="font-mono text-[11px] text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                    >
                      {line.startSec.toFixed(1)}s to {line.endSec.toFixed(1)}s
                    </button>

                    <div className="flex items-center gap-1">
                      {hasFiller && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          Filler
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onCutTranscriptSegment(i)}
                        title="Cut/Restore this spoken phrase from video timeline"
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 ${
                          line.excluded
                            ? 'border-brand/40 bg-brand/10 text-brand'
                            : 'border-line bg-surface text-content-secondary hover:text-error'
                        }`}
                      >
                        <Scissors className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>{line.excluded ? 'Restore' : 'Cut Video'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddSegment(line, i)}
                        className="px-2 py-0.5 rounded-md border border-line bg-surface text-[10px] font-medium text-content hover:border-brand inline-flex items-center gap-1"
                      >
                        <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>Quote</span>
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={line.text}
                    onChange={(e) => onEditLineText(i, e.target.value)}
                    aria-label={`Subtitle line ${i + 1}`}
                    className={`w-full px-2 py-1 rounded-lg border border-line bg-surface text-[11px] text-content focus:outline-none focus:border-brand ${
                      line.excluded ? 'line-through' : ''
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
