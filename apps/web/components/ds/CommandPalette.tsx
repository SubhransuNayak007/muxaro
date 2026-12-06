'use client';

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, FileText, Pin, Search, X } from 'lucide-react';
import { AdaptiveGlassButton } from '@/components/glass/AdaptiveGlass';
import { ALL_STUDIO_TOOLS, type StudioToolMeta } from '@/lib/tools-catalog';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import { getPinnedToolHrefs, getRecentToolHrefs, recordRecentTool } from '@/lib/recent-tools';
import { useBackOverlay } from '@/lib/native-navigation';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (href: string) => void;
}

/**
 * Raycast-grade instant launcher indexing all 96 MUXARO studio tools with keyboard navigation.
 */
export default function CommandPalette({ open, onClose, onNavigate }: CommandPaletteProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [cursor, setCursor] = useState(0);
  const [pinned, setPinned] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);

  useBackOverlay(open, 'v2-command-palette', onClose);

  const indexedTools = useMemo(
    () =>
      ALL_STUDIO_TOOLS.map((tool) => ({
        tool,
        hay: `${tool.title} ${tool.description} ${tool.tag} ${tool.domain} ${tool.category || ''}`.toLowerCase(),
      })),
    []
  );

  useEffect(() => {
    if (!open) return;
    setPinned(getPinnedToolHrefs());
    setRecent(getRecentToolHrefs());
    setQuery('');
    setCursor(0);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const matches = useMemo<StudioToolMeta[]>(() => {
    const tokens = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      const priorityHrefs = [...new Set([...pinned, ...recent])];
      const preferred = priorityHrefs
        .map((h) => ALL_STUDIO_TOOLS.find((t) => t.href === h))
        .filter((x): x is StudioToolMeta => Boolean(x));
      const fallback = ALL_STUDIO_TOOLS.filter((t) => !priorityHrefs.includes(t.href));
      return [...preferred, ...fallback].slice(0, 14);
    }
    return indexedTools
      .filter(({ hay }) => tokens.every((tok) => hay.includes(tok)))
      .slice(0, 20)
      .map(({ tool }) => tool);
  }, [deferredQuery, indexedTools, pinned, recent]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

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
      aria-label="Command palette search"
      className="fixed inset-0 z-[var(--v2-z-palette)] bg-black/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-4 pt-[8vh] sm:pt-[12vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="v2-sheet-enter w-full max-w-xl rounded-2xl bg-surface border border-line shadow-2xl overflow-hidden flex flex-col max-h-[76dvh]">
        <div className="px-3.5 py-2.5 border-b border-line flex items-center gap-2.5">
          <Search className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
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
            placeholder={`Jump to any of ${ALL_STUDIO_TOOLS.length} tools (PDF, Video, Audio, Image, Dev)…`}
            aria-label="Search studio commands and tools"
            className="muxaro-bare-input flex-1 min-w-0 bg-transparent text-sm text-content placeholder:text-content-tertiary focus:outline-none"
          />
          <AdaptiveGlassButton
            size="sm"
            material="clear"
            onClick={onClose}
            aria-label="Close search"
            className="w-8 !px-0 shrink-0"
          >
            <X aria-hidden="true" />
          </AdaptiveGlassButton>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5">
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
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    isSelected
                      ? 'bg-brand/12 border border-brand/25'
                      : 'border border-transparent hover:bg-surface-elevated'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${tone}`}>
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
                    <span className="hidden sm:inline px-2 py-0.5 rounded-md bg-surface-elevated border border-line text-[10px] font-medium text-content-secondary">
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
