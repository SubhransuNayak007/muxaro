'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, FileText, Pin, Search, X } from 'lucide-react';
import { GlassButton, GlassTabs } from '@/components/liquid-glass';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import { getPinnedToolHrefs, getRecentToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { useBackOverlay } from '@/lib/native-navigation';

export interface StudioCommandLauncherProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (href: string) => void;
}

type DomainScope = 'all' | 'pdf' | 'video' | 'audio' | 'image' | 'dev';

const SCOPE_OPTIONS: Array<{ value: DomainScope; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pdf', label: 'PDF' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'image', label: 'Images' },
  { value: 'dev', label: 'Dev' },
];

/**
 * Raycast / Spotlight Liquid Glass Command Launcher for Desktop & Mobile Apps.
 * Uses website's `mac-glass-box` specular frosted surface + WebGL2 `GlassTabs` scope lens.
 */
export default function StudioCommandLauncher({
  open,
  onClose,
  onNavigate,
}: StudioCommandLauncherProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<DomainScope>('all');
  const [cursor, setCursor] = useState(0);
  const [pinned, setPinned] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);

  useBackOverlay(open, 'v2-app-command-launcher', onClose);

  useEffect(() => {
    if (!open) return;
    setPinned(getPinnedToolHrefs());
    setRecent(getRecentToolHrefs());
    setQuery('');
    setScope('all');
    setCursor(0);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const matches = useMemo<StudioToolMeta[]>(() => {
    const scoped =
      scope === 'all'
        ? ALL_STUDIO_TOOLS
        : ALL_STUDIO_TOOLS.filter((tool) => tool.domain === scope);

    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      const priorityHrefs = [...new Set([...pinned, ...recent])];
      const preferred = priorityHrefs
        .map((h) => scoped.find((t) => t.href === h))
        .filter((x): x is StudioToolMeta => Boolean(x));
      const fallback = scoped.filter((t) => !priorityHrefs.includes(t.href));
      return [...preferred, ...fallback].slice(0, 18);
    }

    return scoped
      .filter((tool) => {
        const hay = `${tool.title} ${tool.description} ${tool.tag} ${tool.domain} ${tool.category || ''}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 24);
  }, [query, scope, pinned, recent]);

  useEffect(() => {
    setCursor(0);
  }, [query, scope]);

  const openHref = (href: string) => {
    recordRecentTool(href);
    onClose();
    if (onNavigate) onNavigate(href);
    else router.push(href);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio command launcher"
      className="fixed inset-0 z-[var(--v2-z-palette)] bg-black/50 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 pt-[7vh] sm:pt-[11vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="v2-sheet-enter mac-glass-box w-full max-w-2xl rounded-[26px] overflow-hidden flex flex-col max-h-[78dvh]">
        {/* Search Input Header (40px row) */}
        <div className="px-4 py-3 border-b border-line flex items-center gap-2.5">
          <Search className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(Math.max(0, matches.length - 1), c + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              } else if (e.key === 'Enter' && matches[cursor]) {
                e.preventDefault();
                openHref(matches[cursor].href);
              }
            }}
            placeholder={`Search ${ALL_STUDIO_TOOLS.length} local tools (PDF, Video, Audio, Image, Dev)…`}
            aria-label="Search studio commands and tools"
            className="muxaro-bare-input flex-1 min-w-0 bg-transparent text-sm text-content placeholder:text-content-tertiary focus:outline-none"
          />
          <GlassButton
            size="sm"
            material="clear"
            onClick={onClose}
            aria-label="Close launcher"
            className="w-8 !px-0 shrink-0"
          >
            <X aria-hidden="true" />
          </GlassButton>
        </div>

        {/* Optical Scope Filter Strip */}
        <div className="px-3 py-2 border-b border-line-subtle overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <GlassTabs<DomainScope>
            aria-label="Filter launcher by domain"
            size="sm"
            value={scope}
            onValueChange={setScope}
            options={SCOPE_OPTIONS}
            className="bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.09]"
            highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/[0.12]"
          />
        </div>

        {/* Results List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {matches.length === 0 ? (
            <div className="py-10 text-center text-xs text-content-secondary">
              No matching tools found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            matches.map((tool, idx) => {
              const Icon = getToolIcon(tool.href) || FileText;
              const tone = TOOL_ICON_TONE[tool.accentKind];
              const isSelected = idx === cursor;
              const isPinned = pinned.includes(tool.href);
              return (
                <button
                  key={tool.href}
                  type="button"
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => openHref(tool.href)}
                  className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    isSelected
                      ? 'bg-brand/12 border border-brand/30'
                      : 'border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${tone}`}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-content truncate">{tool.title}</span>
                        {isPinned && <Pin className="w-3 h-3 text-brand shrink-0" aria-hidden="true" />}
                      </div>
                      <div className="text-[11px] text-content-secondary truncate">{tool.description}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline px-2 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] border border-line text-[10px] font-medium text-content-secondary">
                      {tool.tag}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-content-tertiary" aria-hidden="true" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
