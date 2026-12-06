'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, ArrowUpRight, Trash2 } from 'lucide-react';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getRecentToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { getToolIcon } from '@/lib/tool-icons';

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
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <div>
          <h1 className="text-3xl font-display font-semibold text-content tracking-[-0.03em]">
            Recent tools
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            Tools opened recently in this browser, stored locally on your device.
          </p>
        </div>
        {recentTools.length > 0 && (
          <button
            type="button"
            onClick={clearHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-line bg-surface text-xs font-medium text-content-secondary hover:text-error hover:border-error/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear history</span>
          </button>
        )}
      </div>

      {recentTools.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface p-10 text-center space-y-3">
          <Clock className="w-7 h-7 text-content-tertiary mx-auto" aria-hidden="true" />
          <div className="text-sm font-semibold text-content">No recently opened tools yet</div>
          <p className="text-xs text-content-secondary max-w-md mx-auto">
            Browse the catalog and launch any PDF, image, video, audio, or developer tool to keep it handy here.
          </p>
          <div className="pt-1">
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-btn-fg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span>Browse all tools ({ALL_STUDIO_TOOLS.length})</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                  <span>{tool.tag}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
