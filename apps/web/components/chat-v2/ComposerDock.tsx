'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  Camera,
  Cloud,
  FileCode2,
  FileText,
  Film,
  Globe,
  Monitor,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { BottomSheet, SegmentedSwitch } from '@/components/ds';
import {
  AdaptiveGlassButton,
  AdaptiveGlassButtonGroup,
  AdaptiveGlassButtonGroupItem,
} from '@/components/glass/AdaptiveGlass';
import { DooAudioBarsIcon, DooMicIcon } from '@/components/icons/DooIcons';
import { ALL_STUDIO_TOOLS, CREATOR_TOOLS_CATALOG, PDF_TOOLS_CATALOG } from '@/lib/tools-catalog';
import { getToolIcon } from '@/lib/tool-icons';
import { formatBytes } from '@/lib/formatters';
import type { AttachedComposerItem, QuickToolActionId } from './types';

type ToolFilterTab = 'popular' | 'pdf' | 'media' | 'create';

const SLASH_COMMANDS: Array<{ cmd: string; label: string; desc: string; template: string }> = [
  { cmd: '/pdf-excel', label: 'PDF to Excel', desc: 'Extract tables & workbook locally', template: 'Extract all tables to an Excel workbook' },
  { cmd: '/python', label: 'Python Sandbox', desc: 'Analyze data or render matplotlib chart', template: '```python\nimport pandas as pd, matplotlib.pyplot as plt\nprint("Ready in browser Pyodide")\n```' },
  { cmd: '/secrets', label: 'Scan Secrets', desc: 'Detect AWS, JWT, API keys offline', template: '/secrets ' },
  { cmd: '/zod', label: 'JSON -> Zod', desc: 'Generate TypeScript Zod schema from JSON', template: '/zod {"id": 1, "name": "muxaro", "active": true}' },
  { cmd: '/cron', label: 'Cron Check', desc: 'Inspect 5-field cron schedules', template: '/cron */15 * * * *' },
  { cmd: '/csp', label: 'Audit CSP', desc: 'Flag unsafe Content-Security-Policy flags', template: "/csp default-src 'self'; script-src 'self' 'unsafe-inline'" },
  { cmd: '/summarize', label: 'Summarize Doc', desc: 'Key points with exact page citations', template: 'Summarize this document with page citations' },
];

export interface ComposerDockProps {
  prompt: string;
  onChangePrompt: (next: string) => void;
  composerFiles: AttachedComposerItem[];
  onToggleFileActive: (id: string) => void;
  onRemoveFile: (id: string) => void;
  onPickFileClick: () => void;
  onOpenCamera?: () => void;
  onOpenDrive?: () => void;
  onCaptureScreen?: () => void;
  isDesktop: boolean;
  nativeAppSurface?: boolean;
  deepResearchMode: boolean;
  onToggleResearch: () => void;
  deepVerifyMode?: boolean;
  onToggleDeepVerify?: () => void;
  busy: boolean;
  listening: boolean;
  onSend: () => void;
  onStop: () => void;
  onToggleMic: (live: boolean, openOrb: boolean) => void;
  onRunQuickAction: (action: QuickToolActionId) => void;
}

export default function ComposerDock({
  prompt,
  onChangePrompt,
  composerFiles,
  onToggleFileActive,
  onRemoveFile,
  onPickFileClick,
  onOpenCamera,
  onOpenDrive,
  onCaptureScreen,
  isDesktop,
  nativeAppSurface = false,
  deepResearchMode,
  onToggleResearch,
  deepVerifyMode = false,
  onToggleDeepVerify,
  busy,
  listening,
  onSend,
  onStop,
  onToggleMic,
  onRunQuickAction,
}: ComposerDockProps) {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);
  const [toolsTab, setToolsTab] = useState<ToolFilterTab>('popular');
  const [toolsSearch, setToolsSearch] = useState('');
  const [slashIdx, setSlashIdx] = useState(0);

  const slashMatches = useMemo(() => {
    if (!prompt.startsWith('/') || prompt.includes(' ')) return [];
    const q = prompt.slice(1).toLowerCase();
    return SLASH_COMMANDS.filter((c) => c.cmd.slice(1).includes(q) || c.label.toLowerCase().includes(q));
  }, [prompt]);

  const filteredTools = useMemo(() => {
    const tokens = toolsSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const base =
      tokens.length > 0
        ? ALL_STUDIO_TOOLS
        : toolsTab === 'pdf'
          ? PDF_TOOLS_CATALOG
          : toolsTab === 'media'
            ? CREATOR_TOOLS_CATALOG
            : toolsTab === 'create'
              ? PDF_TOOLS_CATALOG.filter((t) => t.category === 'Create')
              : [
                  ...PDF_TOOLS_CATALOG.filter((t) =>
                    ['/tools/pdf/view', '/tools/pdf/compress', '/tools/pdf/redact', '/tools/pdf/sign', '/tools/pdf/ocr', '/tools/pdf/merge'].includes(t.href)
                  ),
                  ...CREATOR_TOOLS_CATALOG.slice(0, 6),
                ];

    if (tokens.length === 0) return base;
    return base.filter((t) => {
      const hay = `${t.title} ${t.description} ${t.tag} ${t.category || ''}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [toolsTab, toolsSearch]);

  const canSend = prompt.trim().length > 0 || composerFiles.some((f) => f.active);

  return (
    <div className="shrink-0 px-3 sm:px-5 pt-1 pb-3 relative">
      {/* Raycast / Coss Command Palette */}
      {slashMatches.length > 0 && (
        <div
          role="listbox"
          aria-label="Slash commands"
          className="max-w-3xl mx-auto mb-2 rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-white dark:bg-[#131620] shadow-xl overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.08]"
        >
          <div className="px-3 py-1.5 bg-base/80 flex items-center justify-between text-[11px] font-mono text-content-tertiary">
            <span>Slash commands</span>
            <span>↑↓ Navigate · Tab or ↵ Insert</span>
          </div>
          <div className="p-1 space-y-0.5">
            {slashMatches.map((item, idx) => {
              const selected = idx === slashIdx % slashMatches.length;
              return (
                <button
                  key={item.cmd}
                  type="button"
                  onClick={() => {
                    onChangePrompt(item.template);
                    textareaRef.current?.focus();
                  }}
                  className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-black/[0.055] dark:bg-white/[0.08] text-content'
                      : 'text-content-secondary hover:bg-black/[0.035] dark:hover:bg-white/[0.05] hover:text-content'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <code className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] font-mono text-[11px] text-brand shrink-0">
                      {item.cmd}
                    </code>
                    <span className="font-semibold text-content truncate">{item.label}</span>
                  </span>
                  <span className="text-[11px] text-content-tertiary truncate hidden sm:inline">
                    {item.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Single-Surface Architectural Composer (Zero nested box-in-box, sharp 1px border on focus) */}
      <div className="max-w-3xl mx-auto">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSend();
          }}
          className="rounded-xl border border-[#DDD5C7] dark:border-white/[0.12] bg-white dark:bg-[#11131B] shadow-[0_8px_30px_-14px_rgba(26,22,18,0.12)] dark:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.65)] transition-[border-color,box-shadow] duration-150 focus-within:border-[#1A1612]/55 dark:focus-within:border-white/35 focus-within:shadow-[0_10px_32px_-14px_rgba(26,22,18,0.18)]"
        >
          {/* Flush Attached Files Bar */}
          {composerFiles.length > 0 && (
            <div className="px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap gap-1.5">
              {composerFiles.map((item) => {
                const isStructured = /\.(csv|json|txt|ts|js|py|md|docx?|xlsx?)$/i.test(item.file.name);
                return (
                  <div
                    key={item.id}
                    className={`inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded-md border text-xs transition-colors ${
                      item.active
                        ? 'border-black/[0.14] dark:border-white/[0.18] bg-[#F7F3EA] dark:bg-white/[0.06] text-content'
                        : 'border-black/[0.06] dark:border-white/[0.07] text-content-tertiary opacity-65'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleFileActive(item.id)}
                      className="inline-flex items-center gap-1.5 max-w-[200px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                    >
                      {item.isPdf ? (
                        <FileText className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                      ) : isStructured ? (
                        <FileCode2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <Film className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{item.file.name}</span>
                      <span className="text-[10px] font-mono text-content-tertiary shrink-0 tabular-nums">
                        {formatBytes(item.file.size)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFile(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="p-0.5 rounded text-content-tertiary hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Direct Clean Editor Field (No inner gray box) */}
          <div className="px-3.5 pt-3 pb-1.5">
            <textarea
              ref={textareaRef}
              rows={2}
              value={prompt}
              onChange={(e) => {
                onChangePrompt(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`;
              }}
              onKeyDown={(e) => {
                if (slashMatches.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSlashIdx((i) => (i + 1) % slashMatches.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSlashIdx((i) => (i - 1 + slashMatches.length) % slashMatches.length);
                    return;
                  }
                  if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                    e.preventDefault();
                    onChangePrompt(slashMatches[slashIdx % slashMatches.length].template);
                    return;
                  }
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              placeholder="Ask anything, type / for commands, or drop a file…"
              aria-label="Message MUXARO Copilot"
              className="muxaro-bare-input w-full bg-transparent text-[14.5px] text-content placeholder:text-content-tertiary focus:outline-none resize-none leading-relaxed max-h-[160px] overflow-y-auto"
            />
          </div>

          {/* Precision Control Strip (Liquid Glass on Native Desktop/APK Apps, Flat Architectural on Web) */}
          {nativeAppSurface ? (
            <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <AdaptiveGlassButtonGroup size="sm" material="clear" aria-label="Workspace input tools">
                  <AdaptiveGlassButtonGroupItem
                    onClick={() => setAttachSheetOpen(true)}
                    aria-label="Attach document, camera scan, or Drive file"
                  >
                    <Plus aria-hidden="true" />
                  </AdaptiveGlassButtonGroupItem>
                  <AdaptiveGlassButtonGroupItem
                    onClick={() => setToolsSheetOpen(true)}
                    aria-label="Browse studio tools"
                  >
                    <SlidersHorizontal aria-hidden="true" />
                    <span className="hidden xs:inline">Tools</span>
                  </AdaptiveGlassButtonGroupItem>
                  <AdaptiveGlassButtonGroupItem
                    onClick={onToggleResearch}
                    aria-pressed={deepResearchMode}
                    aria-label="Toggle web research"
                    className={deepResearchMode ? 'text-brand font-semibold' : ''}
                  >
                    <Globe aria-hidden="true" />
                    <span className="hidden sm:inline">Research</span>
                  </AdaptiveGlassButtonGroupItem>
                  {onToggleDeepVerify && (
                    <AdaptiveGlassButtonGroupItem
                      onClick={onToggleDeepVerify}
                      aria-pressed={deepVerifyMode}
                      aria-label="Toggle deep Plan & Verify agent harness"
                      className={deepVerifyMode ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''}
                    >
                      <ShieldCheck aria-hidden="true" />
                      <span className="hidden md:inline">Plan · Verify</span>
                    </AdaptiveGlassButtonGroupItem>
                  )}
                </AdaptiveGlassButtonGroup>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <AdaptiveGlassButtonGroup size="sm" material="clear" aria-label="Voice controls">
                  <AdaptiveGlassButtonGroupItem
                    onClick={() => onToggleMic(true, true)}
                    aria-label="Live voice conversation"
                  >
                    <DooAudioBarsIcon aria-hidden="true" />
                  </AdaptiveGlassButtonGroupItem>
                  <AdaptiveGlassButtonGroupItem
                    onClick={() => onToggleMic(false, false)}
                    aria-label={listening ? 'Stop voice dictation' : 'Voice dictation'}
                    className={listening ? 'text-error font-semibold motion-safe:animate-pulse' : ''}
                  >
                    <DooMicIcon aria-hidden="true" />
                  </AdaptiveGlassButtonGroupItem>
                </AdaptiveGlassButtonGroup>

                {busy ? (
                  <AdaptiveGlassButton
                    size="sm"
                    material="tinted"
                    onClick={onStop}
                    aria-label="Stop generation"
                    className="bg-rose-600 text-white"
                  >
                    <Square className="fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </AdaptiveGlassButton>
                ) : (
                  <AdaptiveGlassButton
                    type="submit"
                    size="sm"
                    material="tinted"
                    disabled={!canSend}
                    aria-label="Send message"
                    className="bg-[#1A1612] text-[#FCF9F2] dark:bg-[#F5F2EB] dark:text-[#11131B]"
                  >
                    <ArrowUp aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Send</span>
                  </AdaptiveGlassButton>
                )}
              </div>
            </div>
          ) : (
            <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5 sm:gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setAttachSheetOpen(true)}
                  aria-label="Attach document, camera scan, or Drive file"
                  className="h-7 w-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setToolsSheetOpen(true)}
                  aria-label="Browse studio tools"
                  className="h-7 px-2 rounded-md text-xs font-medium text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tools</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleResearch}
                  aria-pressed={deepResearchMode}
                  aria-label="Toggle web research"
                  className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    deepResearchMode
                      ? 'bg-brand/10 text-brand'
                      : 'text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Research</span>
                </button>

                {onToggleDeepVerify && (
                  <button
                    type="button"
                    onClick={onToggleDeepVerify}
                    aria-pressed={deepVerifyMode}
                    aria-label="Toggle deep Plan & Verify agent harness"
                    className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                      deepVerifyMode
                        ? 'bg-emerald-600/12 text-emerald-700 dark:text-emerald-300'
                        : 'text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden md:inline">Plan · Verify</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleMic(true, true)}
                  aria-label="Live voice conversation"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <DooAudioBarsIcon className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onToggleMic(false, false)}
                  aria-label={listening ? 'Stop voice dictation' : 'Voice dictation'}
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    listening
                      ? 'bg-error/15 text-error motion-safe:animate-pulse'
                      : 'text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <DooMicIcon className="w-4 h-4" aria-hidden="true" />
                </button>

                {busy ? (
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label="Stop generation"
                    className="h-7 px-2.5 rounded-lg bg-error text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 active:translate-y-[1px] transition-[opacity,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label="Send message"
                    className="h-7 px-2.5 rounded-lg bg-[#1A1612] text-[#FCF9F2] dark:bg-[#F5F2EB] dark:text-[#11131B] text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 disabled:bg-black/[0.06] disabled:text-content-tertiary dark:disabled:bg-white/[0.08] dark:disabled:text-content-tertiary active:translate-y-[1px] transition-[background-color,color,opacity,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Send</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Attachment Action Sheet */}
      <BottomSheet
        open={attachSheetOpen}
        onClose={() => setAttachSheetOpen(false)}
        overlayId="v2-chat-attach-sheet"
        title="Add to Workspace"
        subtitle="All parsing, OCR, and media work runs privately in your browser"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setAttachSheetOpen(false);
              onPickFileClick();
            }}
            className="p-3 rounded-xl border border-line bg-surface hover:border-brand text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Paperclip className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs font-semibold text-content">Choose Local File</div>
              <div className="text-[11px] text-content-secondary">PDF, DOCX, CSV, JSON, video, or audio</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setAttachSheetOpen(false);
              if (onOpenCamera) onOpenCamera();
              else router.push('/tools/pdf/make-pdf');
            }}
            className="p-3 rounded-xl border border-line bg-surface hover:border-brand text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Camera className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs font-semibold text-content">Scan Paper to PDF</div>
              <div className="text-[11px] text-content-secondary">Camera capture with crisp filters</div>
            </div>
          </button>

          {onOpenDrive && (
            <button
              type="button"
              onClick={() => {
                setAttachSheetOpen(false);
                onOpenDrive();
              }}
              className="p-3 rounded-xl border border-line bg-surface hover:border-brand text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Cloud className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-content">Google Drive Link</div>
                <div className="text-[11px] text-content-secondary">Import remote files directly</div>
              </div>
            </button>
          )}

          {isDesktop && onCaptureScreen && (
            <button
              type="button"
              onClick={() => {
                setAttachSheetOpen(false);
                onCaptureScreen();
              }}
              className="p-3 rounded-xl border border-line bg-surface hover:border-brand text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Monitor className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-content">Capture Screen</div>
                <div className="text-[11px] text-content-secondary">Save window capture into chat</div>
              </div>
            </button>
          )}
        </div>
      </BottomSheet>

      {/* Studio Tools Picker Sheet */}
      <BottomSheet
        open={toolsSheetOpen}
        onClose={() => setToolsSheetOpen(false)}
        overlayId="v2-chat-tools-sheet"
        title="Copilot Tools & Actions"
        subtitle={`${ALL_STUDIO_TOOLS.length} local offline workflows`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'pdf-to-excel', label: 'PDF to Excel' },
                { id: 'convert-to-pdf', label: 'Convert to PDF' },
                { id: 'summarize', label: 'Summarize PDF' },
                { id: 'hide-info', label: 'Hide PII' },
                { id: 'tables', label: 'Extract Tables' },
                { id: 'mindmap', label: 'Topic Outline' },
                { id: 'audio', label: 'Voice Summary' },
              ] as const
            ).map((qa) => (
              <button
                key={qa.id}
                type="button"
                onClick={() => {
                  setToolsSheetOpen(false);
                  onRunQuickAction(qa.id);
                }}
                className="px-2.5 py-1 rounded-md border border-line bg-surface hover:border-brand text-xs font-medium text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {qa.label}
              </button>
            ))}
          </div>

          <SegmentedSwitch<ToolFilterTab>
            ariaLabel="Filter studio tool categories"
            value={toolsTab}
            onChange={setToolsTab}
            size="sm"
            className="w-full"
            options={[
              { id: 'popular', label: 'Popular' },
              { id: 'pdf', label: 'PDF' },
              { id: 'media', label: 'Media' },
              { id: 'create', label: 'Create' },
            ]}
          />

          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-line bg-surface">
            <Search className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={toolsSearch}
              onChange={(e) => setToolsSearch(e.target.value)}
              placeholder={`Search all ${ALL_STUDIO_TOOLS.length} tools…`}
              aria-label="Filter tools in picker"
              className="muxaro-bare-input flex-1 min-w-0 bg-transparent text-xs text-content placeholder:text-content-tertiary focus:outline-none"
            />
          </div>

          <div className="space-y-1 max-h-64 overflow-y-auto">
            {filteredTools.slice(0, 24).map((tool) => {
              const Icon = getToolIcon(tool.href);
              return (
                <button
                  key={tool.href}
                  type="button"
                  onClick={() => {
                    setToolsSheetOpen(false);
                    router.push(tool.href);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-line bg-surface hover:border-brand flex items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-content truncate">{tool.title}</div>
                      <div className="text-[11px] text-content-secondary truncate">{tool.description}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-content-tertiary shrink-0">{tool.tag}</span>
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
