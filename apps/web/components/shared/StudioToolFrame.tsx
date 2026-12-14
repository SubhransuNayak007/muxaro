'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Pin,
} from 'lucide-react';
import {
  getPinnedToolHrefs,
  recordRecentTool,
  togglePinnedTool,
} from '@/lib/recent-tools';

export interface StudioSiblingLink {
  href: string;
  title: string;
  tag?: string;
}

export interface StudioToolFrameProps {
  categoryLabel: string;
  categoryHref: string;
  title: string;
  description: string;
  toolHref: string;
  badges?: string[];
  siblings?: StudioSiblingLink[];
  steps?: [string, string, string];
  limitationNote?: string;
  children: React.ReactNode;
}

export default function StudioToolFrame({
  categoryLabel,
  categoryHref,
  title,
  description,
  toolHref,
  badges = [],
  siblings = [],
  steps = [
    'Paste input text or drop a file directly into the browser workspace.',
    'Configure options or switch views with instant local recalculation.',
    'Copy results or download directly from browser memory.',
  ],
  limitationNote = 'All computation happens locally inside your browser tab. Very large files depend on device RAM.',
  children,
}: StudioToolFrameProps) {
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isPinned = pinnedHrefs.includes(toolHref);

  useEffect(() => {
    setPinnedHrefs(getPinnedToolHrefs());
    recordRecentTool(toolHref);
  }, [toolHref]);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      /* clipboard permission unavailable */
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-8 pt-5 sm:pt-8 pb-16 sm:pb-20 space-y-6 sm:space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/85 px-3 py-2 shadow-sm">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-content-secondary">
            <Link
              href="/tools"
              className="inline-flex items-center gap-1 hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              All tools
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={categoryHref}
              className="hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
            >
              {categoryLabel}
            </Link>
            <span aria-hidden="true">/</span>
              <span aria-current="page" className="text-content font-medium truncate max-w-[220px]">{title}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {badges.map((b) => (
              <span
                key={b}
                className="px-2.5 py-1 rounded-full border border-line bg-surface-elevated/70 text-[11px] font-medium text-content-secondary"
              >
                {b}
              </span>
            ))}
            <button
              type="button"
              onClick={() => setPinnedHrefs(togglePinnedTool(toolHref))}
              aria-pressed={isPinned}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                isPinned
                  ? 'border-brand/40 bg-brand/10 text-brand'
                  : 'border-line bg-surface text-content-secondary hover:text-content'
              }`}
            >
              <Pin className="w-3 h-3" aria-hidden="true" />
              {isPinned ? 'Pinned' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface text-[11px] font-medium text-content-secondary hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {copiedUrl ? <Check className="w-3 h-3 text-success" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
              {copiedUrl ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>

        <header className="space-y-2 pb-5 border-b border-line">
          <p className="text-xs font-medium text-content-tertiary">
            {categoryLabel} tools
          </p>
          <h1 className="text-[clamp(1.9rem,4vw,2.75rem)] font-display font-medium leading-[1.08] text-content tracking-[-0.035em] break-words text-balance">
            {title}
          </h1>
          <p className="text-sm sm:text-[15px] leading-relaxed text-content-secondary max-w-3xl">
            {description}
          </p>
        </header>

        <section aria-label="How this tool works" className="rounded-2xl border border-line bg-surface/75 p-2.5 sm:p-3 shadow-sm">
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {steps.map((step, index) => (
              <li key={`${index}-${step}`} className="flex items-start gap-3 rounded-xl px-3 py-3 sm:px-3.5 sm:py-3.5">
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand/5 font-mono text-[10px] font-medium text-brand">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-xs leading-relaxed text-content-secondary">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <div>{children}</div>

        {siblings.length > 0 && (
          <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-content">Related tools in {categoryLabel}</h2>
              <Link
                href={categoryHref}
                className="text-xs font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
              >
                Browse all
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {siblings.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="rounded-xl border border-line bg-surface-elevated/55 px-3.5 py-3 hover:border-brand/30 hover:bg-surface transition-[border-color,background-color] duration-200 flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <span className="text-xs font-medium text-content truncate">{s.title}</span>
                  {s.tag && (
                    <span className="text-[10px] font-mono text-content-tertiary shrink-0">{s.tag}</span>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        <footer className="rounded-2xl border border-line bg-surface/75 px-4 py-3.5 text-xs leading-relaxed text-content-secondary">
          <span>{limitationNote}</span>
        </footer>
      </div>
    </div>
  );
}
