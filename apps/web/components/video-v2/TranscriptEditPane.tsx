'use client';

import React from 'react';
import { Loader2, MessageSquareText, Plus } from 'lucide-react';
import type { TranscriptSegment } from './types';

export interface TranscriptEditPaneProps {
  lines: TranscriptSegment[];
  transcribing: boolean;
  onSyncTranscript: () => void;
  onSeekTo: (sec: number) => void;
  onAddSegment: (seg: TranscriptSegment, idx: number) => void;
}

export default function TranscriptEditPane({
  lines,
  transcribing,
  onSyncTranscript,
  onSeekTo,
  onAddSegment,
}: TranscriptEditPaneProps) {
  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-content">
          <MessageSquareText className="w-4 h-4 text-brand" aria-hidden="true" />
          <span>Script-Driven Edit (Whisper)</span>
        </div>
        <button
          type="button"
          disabled={transcribing}
          onClick={onSyncTranscript}
          className="min-h-[34px] px-3 py-1 rounded-xl bg-brand text-brand-fg font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {transcribing && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />}
          <span>{transcribing ? 'Transcribing…' : lines.length ? 'Re-sync Script' : 'Generate Script'}</span>
        </button>
      </div>

      {lines.length === 0 ? (
        <p className="text-content-secondary leading-relaxed">
          Tap Generate Script to extract spoken sentences locally. Tap any sentence timestamp to seek immediately or add it as a clip segment.
        </p>
      ) : (
        <div className="max-h-44 overflow-y-auto divide-y divide-line rounded-xl border border-line bg-surface-elevated">
          {lines.map((line, i) => (
            <div key={i} className="p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSeekTo(line.startSec)}
                  className="font-mono text-[11px] text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                >
                  {line.startSec.toFixed(1)}s - {line.endSec.toFixed(1)}s
                </button>
                <button
                  type="button"
                  onClick={() => onAddSegment(line, i)}
                  className="px-2 py-0.5 rounded-lg border border-line bg-surface text-[11px] font-medium text-content hover:border-brand inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Clip Quote</span>
                </button>
              </div>
              <p className="text-content leading-relaxed">{line.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
