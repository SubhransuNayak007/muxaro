'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Cpu,
  Cloud,
  Search,
  LayoutGrid,
  List,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import {
  ALL_STUDIO_TOOLS,
  type StudioToolMeta,
} from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import { getRecentToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { useWorkspacePrefs } from '@/lib/workspace-prefs';

type DomainTab =
  | 'featured'
  | 'video'
  | 'pdf'
  | 'image'
  | 'audio'
  | 'data'
  | 'dev'
  | 'design'
  | 'social'
  | 'text'
  | 'calculators'
  | 'utilities'
  | 'files'
  | 'business'
  | 'security'
  | 'career';

const FEATURED_HREFS = [
  '/tools/video-compressor',
  '/tools/video-trimmer',
  '/tools/media-converter',
  '/tools/audio-extractor',
  '/tools/pdf/compress',
  '/tools/pdf/edit',
  '/tools/pdf/ocr',
  '/tools/pdf/compare',
  '/tools/pdf/verify-signatures',
];

const INTENT_TERMS: Partial<Record<DomainTab, string[]>> = {
  files: ['file', 'archive', 'zip', 'folder', 'duplicate', 'checksum', 'hash', 'metadata', 'rename'],
  business: ['invoice', 'receipt', 'purchase order', 'quote', 'expense', 'business', 'payroll', 'profit', 'margin', 'tax', 'vat', 'gst', 'loan', 'interest'],
  security: ['security', 'secure', 'encrypt', 'decrypt', 'password', 'secret', 'crypto', 'redact', 'pii', 'jwt', 'totp', 'hash', 'checksum', 'metadata'],
  career: ['resume', 'résumé', 'cv', 'career', 'ats', 'cover letter', 'job match'],
};

const DOMAIN_TABS: Array<{ id: DomainTab; label: string }> = [
  { id: 'featured', label: 'Featured' },
  { id: 'video', label: 'Video' },
  { id: 'pdf', label: 'PDF' },
  { id: 'image', label: 'Images' },
  { id: 'audio', label: 'Audio' },
  { id: 'data', label: 'Data' },
  { id: 'dev', label: 'Developer' },
  { id: 'design', label: 'Design' },
  { id: 'social', label: 'Social' },
  { id: 'text', label: 'Text' },
  { id: 'calculators', label: 'Calculators' },
  { id: 'utilities', label: 'Utilities' },
  { id: 'files', label: 'Files' },
  { id: 'business', label: 'Business' },
  { id: 'security', label: 'Security' },
  { id: 'career', label: 'Career' },
];

function toolsForTab(tab: DomainTab): StudioToolMeta[] {
  if (tab === 'featured') {
    return FEATURED_HREFS.map((href) => ALL_STUDIO_TOOLS.find((tool) => tool.href === href))
      .filter((tool): tool is StudioToolMeta => Boolean(tool));
  }
  if (tab === 'files' || tab === 'business' || tab === 'security' || tab === 'career') {
    const terms = INTENT_TERMS[tab] ?? [];
    return ALL_STUDIO_TOOLS.filter((tool) => {
      const text = [tool.href, tool.title, tool.description, tool.category, ...tool.keywords].join(' ').toLowerCase();
      return terms.some((term) => text.includes(term));
    });
  }
  return ALL_STUDIO_TOOLS.filter((tool) => tool.domain === tab);
}

export default function HomeToolsDirectory() {
  const { prefs, updatePrefs } = useWorkspacePrefs();
  const [tab, setTab] = useState<DomainTab>('featured');
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [recentHrefs, setRecentHrefs] = useState<string[]>([]);
  const toolCounts = useMemo(
    () => new Map(DOMAIN_TABS.map((item) => [item.id, toolsForTab(item.id).length])),
    []
  );

  useEffect(() => {
    setRecentHrefs(getRecentToolHrefs());
  }, []);

  const recentTools = useMemo(() => {
    return recentHrefs
      .map((href) => ALL_STUDIO_TOOLS.find((t) => t.href === href))
      .filter((t): t is StudioToolMeta => Boolean(t))
      .slice(0, 4);
  }, [recentHrefs]);

  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    const basePool = q ? ALL_STUDIO_TOOLS : toolsForTab(tab);

    if (!q) return basePool;
    return basePool.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.includes(q))
    );
  }, [tab, query]);

  const displayedTools = visibleTools.slice(0, visibleLimit);

  return (
    <section
      className="max-w-sheet mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-line space-y-8"
      aria-labelledby="directory-heading"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h2
            id="directory-heading"
            className="text-3xl sm:text-4xl font-display font-medium text-content tracking-[-0.02em]"
          >
            Jump straight to a tool
          </h2>
          <p className="text-sm text-content-secondary">
            Filter by suite, switch to compact list density, or search all {ALL_STUDIO_TOOLS.length} utilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-line bg-surface text-xs text-content-secondary">
            <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
            <span>Runtime labels shown per tool</span>
          </span>
          <Link
            href="/tools"
            className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
          >
            <span>Open full {ALL_STUDIO_TOOLS.length}-tool directory</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Recently Used Row (only when user has history) */}
      {recentTools.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-content-secondary mr-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Recent:</span>
          </span>
          {recentTools.map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              className="px-3 py-1 rounded-full border border-line bg-surface hover:border-line-hover text-xs font-medium text-content transition-colors"
            >
              {tool.title}
            </Link>
          ))}
        </div>
      )}

      {/* Launcher Control Bar: Suite Tabs + Search + Card/Compact Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Browse tools by suite or job"
          className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-line bg-surface-elevated p-1 [scrollbar-width:thin]"
        >
          {DOMAIN_TABS.map((item) => {
            const count = item.id === 'featured' ? null : toolCounts.get(item.id);
            return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => { setTab(item.id); setVisibleLimit(12); }}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-surface text-content font-semibold shadow-sm'
                  : 'text-content-secondary hover:text-content'
              }`}
            >
              {item.label}{count === null ? '' : ` (${count})`}
            </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-content-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisibleLimit(12); }}
              placeholder={`Search ${ALL_STUDIO_TOOLS.length} tools…`}
              aria-label="Filter tools by keyword"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-line bg-surface text-xs text-content placeholder:text-content-secondary"
            />
          </div>

          <div
            role="group"
            aria-label="View density"
            className="inline-flex items-center p-1 rounded-xl border border-line bg-surface-elevated shrink-0"
          >
            <button
              type="button"
              onClick={() => updatePrefs({ viewMode: 'cards' })}
              aria-pressed={prefs.viewMode === 'cards'}
              aria-label="Card grid view"
              className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                prefs.viewMode === 'cards' ? 'bg-surface text-content' : 'text-content-secondary hover:text-content'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => updatePrefs({ viewMode: 'compact' })}
              aria-pressed={prefs.viewMode === 'compact'}
              aria-label="Compact list view"
              className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                prefs.viewMode === 'compact' ? 'bg-surface text-content' : 'text-content-secondary hover:text-content'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {visibleTools.length === 0 ? (
        <div className="p-8 rounded-2xl border border-line bg-surface text-center space-y-2">
          <p className="text-sm font-medium text-content">No matching tools found.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-xs font-semibold text-brand hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : prefs.viewMode === 'compact' ? (
        <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
          {displayedTools.map((tool) => {
            const Icon = getToolIcon(tool.href);
            const isLocal = tool.tierBadge === 'Local Instant' || tool.domain === 'pdf';
            return (
              <Link
                key={tool.href}
                href={tool.href}
                onClick={() => recordRecentTool(tool.href)}
                className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-surface-elevated/60 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <span
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${TOOL_ICON_TONE[tool.accentKind]}`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-content group-hover:text-brand truncate">
                    {tool.title}
                  </span>
                  <span className="hidden md:inline text-xs text-content-secondary truncate">
                    {tool.description}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-content-secondary">
                    {isLocal ? (
                      <Cpu className="w-3 h-3 text-success" aria-hidden="true" />
                    ) : (
                      <Cloud className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{tool.domain === 'pdf' ? 'Browser Local' : tool.tierBadge}</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-content-tertiary group-hover:text-brand" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedTools.map((tool) => {
            const Icon = getToolIcon(tool.href);
            const isLocal = tool.tierBadge === 'Local Instant' || tool.domain === 'pdf';
            return (
              <Link
                key={tool.href}
                href={tool.href}
                onClick={() => recordRecentTool(tool.href)}
                className="group flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-line bg-surface/90 p-5 shadow-sm transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-brand/35 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${TOOL_ICON_TONE[tool.accentKind]}`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-content-tertiary truncate">
                        {tool.category}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-content-tertiary shrink-0">
                      {tool.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-content group-hover:text-brand transition-colors">
                    {tool.title}
                  </h3>
                  <p className="text-xs text-content-secondary leading-relaxed line-clamp-2">
                    {tool.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-line-subtle flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-content-secondary">
                    {isLocal ? (
                      <Cpu className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{tool.domain === 'pdf' ? 'Browser Local' : tool.tierBadge}</span>
                  </span>
                  <ArrowUpRight
                    className="w-4 h-4 text-content-tertiary group-hover:text-brand shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {visibleTools.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-content-secondary">Showing {Math.min(displayedTools.length, visibleTools.length)} of {visibleTools.length} tools</p>
          {displayedTools.length < visibleTools.length && (
            <button
              type="button"
              onClick={() => setVisibleLimit((limit) => Math.min(limit + 12, visibleTools.length))}
              className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-content transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Show 12 more tools
            </button>
          )}
        </div>
      )}

      {/* Clean Execution Architecture Spec Table */}
      <div className="pt-4 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm border-y border-line">
          <caption className="sr-only">
            Comparison between 100% Offline WebAssembly engines, Network Stream Extractors, and BYO API Keys
          </caption>
          <thead>
            <tr className="border-b border-line text-content-secondary">
              <th scope="col" className="py-3 pr-4 font-medium">Execution tier</th>
              <th scope="col" className="py-3 px-4 font-medium">Network behavior</th>
              <th scope="col" className="py-3 px-4 font-medium">Supported suites</th>
              <th scope="col" className="py-3 pl-4 font-medium text-right">Retention &amp; access</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-subtle">
            <tr>
              <th scope="row" className="py-3.5 pr-4 font-semibold text-content">
                100% Offline (WASM / QPDF)
              </th>
              <td className="py-3.5 px-4 text-content-secondary">Runs locally in tab memory</td>
              <td className="py-3.5 px-4 text-content-secondary">PDF Studio, Image, Audio DAW, Dev &amp; Data</td>
              <td className="py-3.5 pl-4 font-mono text-success text-right">Local only</td>
            </tr>
            <tr>
              <th scope="row" className="py-3.5 pr-4 font-semibold text-content">
                Network Extractor / Worker
              </th>
              <td className="py-3.5 px-4 text-content-secondary">Remote stream lookup or heavy encode</td>
              <td className="py-3.5 px-4 text-content-secondary">8K URL resolution, 2-pass large video</td>
              <td className="py-3.5 pl-4 font-mono text-content text-right">Auto-purged in 60 min</td>
            </tr>
            <tr>
              <th scope="row" className="py-3.5 pr-4 font-semibold text-content">
                BYO API Key (Optional)
              </th>
              <td className="py-3.5 px-4 text-content-secondary">Direct from browser to chosen provider</td>
              <td className="py-3.5 px-4 text-content-secondary">Copilot cloud models (Gemini, OpenAI, Claude)</td>
              <td className="py-3.5 pl-4 font-mono text-content text-right">Key stays in your browser</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
