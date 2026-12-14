'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Bookmark, FileText, Film, PinOff, Scissors } from 'lucide-react';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getPinnedToolHrefs, recordRecentTool, togglePinnedTool } from '@/lib/recent-tools';
import { getToolIcon } from '@/lib/tool-icons';

const SUGGESTED_SHORTCUTS = [
  { href: '/tools/pdf/compress', title: 'Compress PDF', note: 'Shrink PDFs for email', icon: FileText },
  { href: '/tools/image/background-remove', title: 'Remove Background', note: 'Clean transparent cutouts', icon: Scissors },
  { href: '/tools/video-compressor', title: 'Shrink Video', note: 'Fit Discord & WhatsApp caps', icon: Film },
] as const;

export default function FavoritesToolsPage() {
  const [pinnedTools, setPinnedTools] = useState<StudioToolMeta[]>([]);

  const reloadPinned = (hrefs: string[]) => {
    setPinnedTools(
      hrefs
        .map((h) => ALL_STUDIO_TOOLS.find((t) => t.href === h))
        .filter((x): x is StudioToolMeta => Boolean(x))
    );
  };

  useEffect(() => {
    const sync = () => reloadPinned(getPinnedToolHrefs());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('muxaro:prefs-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('muxaro:prefs-updated', sync);
    };
  }, []);

  return (
    <div className="w-full min-h-[100dvh] bg-main">
      <section className="muxaro-hero-surface border-b border-line">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-4">
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All tools</span>
          </Link>

          <div className="space-y-1.5">
            <h1 className="text-3xl sm:text-4xl font-display font-semibold tracking-[-0.035em] text-content">
              Favorite tools
            </h1>
            <p className="text-sm text-content-secondary">
              Pin the tools you use most often so they stay one click away in your sidebar.
            </p>
          </div>
        </div>
      </section>

      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {pinnedTools.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-8 sm:p-10 space-y-6">
            <div className="max-w-md space-y-2">
              <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-tertiary">
                <Bookmark className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-content">No favorite tools pinned yet</h2>
              <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                Tap the pin button on any tool card in the catalog to keep your daily tools right here.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {SUGGESTED_SHORTCUTS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="p-4 rounded-xl border border-line bg-main hover:border-line-hover transition-colors flex items-start justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-content group-hover:text-brand">
                        <Icon className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                        <span>{item.title}</span>
                      </div>
                      <p className="text-xs text-content-secondary">{item.note}</p>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-content-tertiary group-hover:text-brand shrink-0 mt-0.5" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>

            <div>
              <Link
                href="/tools"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-brand-fg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>Browse all {ALL_STUDIO_TOOLS.length} tools</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pinnedTools.map((tool) => {
              const Icon = getToolIcon(tool.href);
              return (
                <div
                  key={tool.href}
                  className="rounded-2xl border border-line bg-surface p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={tool.href}
                      onClick={() => recordRecentTool(tool.href)}
                      className="flex items-center gap-2.5 text-sm font-semibold text-content hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded min-w-0"
                    >
                      <span className="w-8 h-8 rounded-xl border border-line bg-surface-elevated flex items-center justify-center text-brand shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="truncate">{tool.title}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => reloadPinned(togglePinnedTool(tool.href))}
                      aria-label={`Unpin ${tool.title}`}
                      className="p-1.5 rounded-lg text-brand hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus shrink-0"
                    >
                      <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-xs text-content-secondary line-clamp-2 leading-relaxed">
                    {tool.description}
                  </p>
                  <Link
                    href={tool.href}
                    onClick={() => recordRecentTool(tool.href)}
                    className="flex items-center justify-between pt-2.5 border-t border-line-subtle text-xs text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                  >
                    <span>Open tool</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
