'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Bookmark, PinOff } from 'lucide-react';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getPinnedToolHrefs, recordRecentTool, togglePinnedTool } from '@/lib/recent-tools';
import { getToolIcon } from '@/lib/tool-icons';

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
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-3xl font-display font-semibold text-content tracking-[-0.03em]">
          Favorite tools
        </h1>
        <p className="text-sm text-content-secondary mt-1">
          Tools you pinned for instant one-click launch from the workspace sidebar.
        </p>
      </div>

      {pinnedTools.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface p-10 text-center space-y-3">
          <Bookmark className="w-7 h-7 text-content-tertiary mx-auto" aria-hidden="true" />
          <div className="text-sm font-semibold text-content">No favorite tools pinned yet</div>
          <p className="text-xs text-content-secondary max-w-md mx-auto">
            Click the pin toggle on any tool inside the catalog to save your daily shortcuts here.
          </p>
          <div className="pt-1">
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-brand hover:bg-brand-hover text-btn-fg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span>Explore all tools ({ALL_STUDIO_TOOLS.length})</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
    </div>
  );
}
