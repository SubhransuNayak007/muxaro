'use client';

import React, { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search, X } from 'lucide-react';

export interface DirectoryToolItem {
  href: string;
  title: string;
  tag: string;
  description: string;
}

export interface DirectoryGroup {
  id: string;
  shortLabel?: string;
  title: string;
  subtitle: string;
  tools: DirectoryToolItem[];
}

export default function AllToolsDirectoryClient({
  platformTools,
  groups,
  totalCount,
}: {
  platformTools: DirectoryToolItem[];
  groups: DirectoryGroup[];
  totalCount: number;
}) {
  const [query, setQuery] = useState('');
  const [activeSuite, setActiveSuite] = useState<string>('all');
  const deferredQuery = useDeferredValue(query);

  const tokens = useMemo(
    () => deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [deferredQuery]
  );

  const filterTools = (items: DirectoryToolItem[]) => {
    if (tokens.length === 0) return items;
    return items.filter((tool) => {
      const hay = `${tool.title} ${tool.tag} ${tool.description} ${tool.href}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  };

  const filteredPlatformTools = useMemo(() => {
    if (activeSuite !== 'all' && activeSuite !== 'platform') return [];
    return filterTools(platformTools);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSuite, platformTools, tokens]);

  const filteredGroups = useMemo(() => {
    return groups
      .filter((g) => activeSuite === 'all' || activeSuite === g.id)
      .map((g) => ({
        ...g,
        tools: filterTools(g.tools),
      }))
      .filter((g) => g.tools.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSuite, groups, tokens]);

  const matchedCount =
    filteredPlatformTools.length +
    filteredGroups.reduce((acc, g) => acc + g.tools.length, 0);

  return (
    <div className="space-y-12">
      <div className="rounded-[24px] border border-line bg-surface/90 p-4 sm:p-5 space-y-4 shadow-workbench">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-content-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter all ${totalCount} website tools…`}
              aria-label="Filter all website tools"
              className="w-full pl-10 pr-9 py-2 rounded-xl border border-line bg-base text-xs sm:text-sm text-content placeholder:text-content-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-content-secondary">
            <span role="status" aria-live="polite" className="rounded-full border border-line bg-surface-elevated px-2.5 py-1 font-mono tabular-nums text-content">
              Showing {matchedCount} of {totalCount}
            </span>
            <Link
              href="/tools"
              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 font-semibold text-brand transition-colors hover:border-brand/35 hover:bg-brand/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span>Interactive Studio View</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter directory by suite"
          className="flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSuite === 'all'}
            onClick={() => setActiveSuite('all')}
            className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              activeSuite === 'all'
                ? 'bg-brand text-brand-fg shadow-sm'
                : 'border border-line bg-surface-elevated text-content-secondary hover:border-line-hover hover:text-content'
            }`}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSuite === 'platform'}
            onClick={() => setActiveSuite('platform')}
            className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              activeSuite === 'platform'
                ? 'bg-brand text-brand-fg shadow-sm'
                : 'border border-line bg-surface-elevated text-content-secondary hover:border-line-hover hover:text-content'
            }`}
          >
            Core &amp; AI ({platformTools.length})
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={activeSuite === g.id}
              onClick={() => setActiveSuite(g.id)}
              className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                activeSuite === g.id
                  ? 'bg-brand text-brand-fg shadow-sm'
                  : 'border border-line bg-surface-elevated text-content-secondary hover:border-line-hover hover:text-content'
              }`}
            >
              {g.shortLabel || g.title.split(' ')[0].replace(/,$/, '')} ({g.tools.length})
            </button>
          ))}
        </div>
      </div>

      {filteredPlatformTools.length > 0 && (
        <section id="suite-platform" className="muxaro-cv-section space-y-4">
          <div className="border-b border-line pb-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-medium text-content tracking-[-0.02em]">
                Core Hubs &amp; Assistant
              </h2>
              <p className="text-xs sm:text-sm text-content-secondary mt-1">
                Smart file opener, AI assistant, PDF tools hub, and batch saving tools.
              </p>
            </div>
            <span className="text-xs font-semibold text-brand shrink-0 tabular-nums">
              {filteredPlatformTools.length} tools
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {filteredPlatformTools.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                title={tool.description}
                className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface/90 px-3.5 py-3 transition-[border-color,background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-brand/35 hover:bg-surface hover:shadow-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-medium text-content group-hover:text-brand truncate">
                    {tool.title}
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-content-tertiary truncate">{tool.tag}</div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-content-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand motion-reduce:transition-none shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {filteredGroups.map((group) => (
        <section key={group.id} id={`suite-${group.id}`} className="muxaro-cv-section space-y-4">
          <div className="border-b border-line pb-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-display font-medium text-content tracking-[-0.02em]">
                {group.title}
              </h2>
              <p className="text-xs sm:text-sm text-content-secondary mt-1">{group.subtitle}</p>
            </div>
            <span className="text-xs font-semibold text-brand shrink-0 tabular-nums">
              {group.tools.length} tools
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {group.tools.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                title={tool.description}
                className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface/90 px-3.5 py-3 transition-[border-color,background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-brand/35 hover:bg-surface hover:shadow-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-xs sm:text-sm font-medium text-content group-hover:text-brand truncate">
                    {tool.title}
                  </span>
                  <span className="mt-1 block text-[10px] font-mono text-content-tertiary truncate">
                    {tool.tag}
                  </span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-content-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand motion-reduce:transition-none shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      ))}

      {matchedCount === 0 && (
        <div className="p-8 rounded-2xl border border-line bg-surface text-center space-y-3">
          <p className="text-sm font-medium text-content">
            No tools matched &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveSuite('all');
            }}
            className="px-4 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Reset filter
          </button>
        </div>
      )}
    </div>
  );
}
