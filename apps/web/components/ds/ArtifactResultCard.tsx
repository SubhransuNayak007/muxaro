'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Download,
  RotateCcw,
  Pencil,
  Check,
  ArrowRight,
  Share2,
} from 'lucide-react';
import { formatBytes } from '@/lib/formatters';
import { isNativeAppRuntime } from '@/lib/native-bridge';

export interface ArtifactChainTarget {
  href: string;
  label: string;
}

export interface ArtifactResultCardProps {
  fileName: string;
  sizeBytes: number;
  elapsedMs?: number;
  summary?: string;
  statusLabel?: string;
  onDownload: (customFileName: string) => void;
  onReset?: () => void;
  chainTargets?: ArtifactChainTarget[];
}

export default function ArtifactResultCard({
  fileName,
  sizeBytes,
  elapsedMs,
  summary,
  statusLabel = 'Completed locally',
  onDownload,
  onReset,
  chainTargets = [],
}: ArtifactResultCardProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(fileName);
  const effectiveName = nameDraft.trim() || fileName;
  const native = typeof window !== 'undefined' && isNativeAppRuntime();

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-surface p-4 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span className="w-8 h-8 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {statusLabel}
            </div>
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setEditingName(false);
                }}
                className="flex items-center gap-1.5 mt-1"
              >
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  aria-label="Edit output filename"
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-brand bg-surface-elevated text-xs text-content focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Save filename"
                  className="p-1.5 rounded-lg bg-brand text-brand-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span className="text-sm font-semibold text-content truncate">{effectiveName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(effectiveName);
                    setEditingName(true);
                  }}
                  aria-label="Rename output file"
                  className="p-1 rounded-md text-content-tertiary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand shrink-0"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="text-[11px] font-mono text-content-secondary mt-0.5 tabular-nums">
              {formatBytes(sizeBytes)}
              {typeof elapsedMs === 'number' ? ` in ${(elapsedMs / 1000).toFixed(2)}s` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content-secondary hover:text-content inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDownload(effectiveName)}
            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {native ? (
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{native ? 'Save or Share' : 'Download'}</span>
          </button>
        </div>
      </div>

      {summary && <p className="text-xs text-content-secondary leading-relaxed">{summary}</p>}

      {chainTargets.length > 0 && (
        <div className="pt-2.5 border-t border-line-subtle flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-medium text-content-tertiary mr-1">Continue:</span>
          {chainTargets.map((target) => (
            <Link
              key={target.href}
              href={`${target.href}?handoff=1`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] font-medium text-content hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span>{target.label}</span>
              <ArrowRight className="w-3 h-3 text-content-tertiary" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
