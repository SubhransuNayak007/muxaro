'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Clock, FileText, Film, Scissors, Trash2 } from 'lucide-react';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getRecentToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { getToolIcon } from '@/lib/tool-icons';

const STARTER_TOOLS = [
  {
    href: '/tools/pdf/compress',
    title: 'Compress PDF',
    note: 'Make large PDFs easy to email',
    icon: FileText,
  },
  {
    href: '/tools/image/background-remove',
    title: 'Remove Background',
    note: 'Cut out products or portraits cleanly',
    icon: Scissors,
  },
  {
    href: '/tools/video-compressor',
    title: 'Shrink Video',
    note: 'Fit Discord (10 MB) or WhatsApp limits',
    icon: Film,
  },
] as const;

export default function RecentToolsPage() {
  const [recentTools, setRecentTools] = useState<StudioToolMeta[]>([]);

  useEffect(() => {
    const sync = () => {
      const hrefs = getRecentToolHrefs();
      const mapped = hrefs
        .map((h) => ALL_STUDIO_TOOLS.find((t) => t.href === h))
        .filter((x): x is StudioToolMeta => Boolean(x));
      setRecentTools(mapped);
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('muxaro:prefs-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('muxaro:prefs-updated', sync);
    };
  }, []);

  const clearHistory = () => {
    try {
      window.localStorage.removeItem('muxaro_recent_tools_v1');
      window.dispatchEvent(new Event('muxaro:prefs-updated'));
    } catch {}
    setRecentTools([]);
  };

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

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-3xl sm:text-4xl font-display font-semibold tracking-[-0.035em] text-content">
                Recent tools
              </h1>
              <p className="text-sm text-content-secondary">
                Tools you opened recently on this device, saved privately in your browser.
              </p>
            </div>
            {recentTools.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-line bg-surface text-xs font-medium text-content-secondary hover:text-error hover:border-error/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear history</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {recentTools.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-8 sm:p-10 space-y-6">
            <div className="max-w-md space-y-2">
              <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-tertiary">
                <Clock className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-content">No recent tools yet</h2>
              <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                Any tool you open will show up here for one-click access next time. Start with a popular task below:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {STARTER_TOOLS.map((item) => {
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
            {recentTools.map((tool) => {
              const Icon = getToolIcon(tool.href);
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  onClick={() => recordRecentTool(tool.href)}
                  className="rounded-2xl border border-line bg-surface hover:border-line-hover p-5 flex flex-col justify-between gap-3 group transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl border border-line bg-surface-elevated flex items-center justify-center text-brand shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="text-sm font-semibold text-content group-hover:text-brand truncate">
                        {tool.title}
                      </div>
                    </div>
                    <p className="text-xs text-content-secondary line-clamp-2 leading-relaxed">
                      {tool.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-line-subtle text-xs text-brand font-medium">
                    <span>Open tool</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
