'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  GitBranch,
  Globe,
  Paperclip,
  Play,
  RotateCcw,
  ScanText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import AssistantMarkdown from '@/components/ai/AssistantMarkdown';
import {
  ArtifactResultCard,
  ExecutionTimeline,
  type ExecutionStepItem,
} from '@/components/ds';
import { allTablesToJson, tableToCsv } from '@/lib/ai/table-extractor';
import { registerExternalAudioElement } from '@/lib/ai/speech-engine';
import type {
  AgentRecipeStep,
  AiRuntimeStatus,
  CitationRef,
  HarnessTelemetrySummary,
  PiiFinding,
  SmartSuggestionChip,
} from '@/lib/ai/types';
import { formatBytes } from '@/lib/formatters';
import { saveOrShareArtifact } from '@/lib/native-bridge';
import type { ProcessingJob } from '@/lib/types';
import type { ChatCardMessage } from './types';

const AdaptiveMediaCard = dynamic(() => import('@/components/AdaptiveMediaCard'), { ssr: false });
const JobProgress = dynamic(() => import('@/components/JobProgress'), { ssr: false });

export interface ChatMessageStreamProps {
  variant: 'embedded' | 'split' | 'sheet';
  compactMobile: boolean;
  messages: ChatCardMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatCardMessage[]>>;
  targetFile: File | null;
  isPdfTarget: boolean;
  scannedCount: number;
  busy: boolean;
  indexing: boolean;
  busyLabel: string;
  indexNotice: string;
  liveSteps: ExecutionStepItem[];
  harnessState?: HarnessTelemetrySummary | null;
  smartChips: SmartSuggestionChip[];
  runtime: AiRuntimeStatus | null;
  onStopGeneration: () => void;
  onIndexOcr: () => void;
  onDetachFile: () => void;
  onPickFiles: () => void;
  onLoadSample?: (kind: 'pdf' | 'csv' | 'json') => void;
  onOpenDrive?: () => void;
  onOpenSettings: () => void;
  onOpenCitation: (cit: CitationRef) => void;
  onJumpToCitation?: (pageNumber: number, rects: CitationRef['rects']) => void;
  onSendPrompt: (text: string) => void;
  onRunChip: (chip: SmartSuggestionChip) => void;
  onRunRecipe: (msgId: string, steps: AgentRecipeStep[]) => void;
  onExecutePlan?: (
    msgId: string,
    plan: NonNullable<NonNullable<ChatCardMessage['handshakeAction']>['multiPhasePlan']>,
    planPrompt?: string
  ) => void;
  onConfirmPii: (msgId: string, hits: PiiFinding[]) => void;
  onResolveApproval: (
    msgId: string,
    approval: NonNullable<ChatCardMessage['haltedApproval']>,
    approve: boolean
  ) => void;
  onRateTrace: (msgId: string, traceId: string, rating: 'up' | 'down') => void;
  onAppendInlineJob: (manifestTitle: string, job: ProcessingJob) => void;
  emptyComposerSlot?: React.ReactNode;
}

export default function ChatMessageStream({
  variant,
  compactMobile,
  messages,
  setMessages,
  targetFile,
  scannedCount,
  busy,
  indexing,
  busyLabel,
  indexNotice,
  liveSteps,
  harnessState,
  smartChips,
  onStopGeneration,
  onIndexOcr,
  onDetachFile,
  onPickFiles,
  onLoadSample,
  onOpenDrive,
  onOpenSettings,
  onOpenCitation,
  onJumpToCitation,
  onSendPrompt,
  onRunChip,
  onRunRecipe,
  onExecutePlan,
  onConfirmPii,
  onResolveApproval,
  onRateTrace,
  onAppendInlineJob,
  emptyComposerSlot,
}: ChatMessageStreamProps) {
  const router = useRouter();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!userScrolledUp) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, busy, indexing, liveSteps.length, userScrolledUp]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distance > 96);
  };

  const isEmpty = messages.length === 0;
  const activeStepTitle = busyLabel || indexNotice || 'Working on your request';

  return (
    <div className="flex-1 min-h-0 relative flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pt-3 pb-8 flex flex-col"
      >
        <div className="w-full max-w-[740px] mx-auto flex-1 flex flex-col gap-7">
          {scannedCount > 0 && !indexing && (
            <div className="p-3 rounded-2xl border border-amber-500/30 bg-surface flex items-center justify-between gap-2 text-xs shrink-0">
              <span className="text-content font-medium">
                {scannedCount} scanned page(s) found. Extract text to quote exact pages.
              </span>
              <button
                type="button"
                onClick={onIndexOcr}
                className="min-h-[32px] px-3 py-1 rounded-full bg-brand text-brand-fg text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <ScanText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Run OCR</span>
              </button>
            </div>
          )}

          {targetFile && !isEmpty && (
            <div className="flex justify-center shrink-0">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-line/80 bg-surface/85 text-xs max-w-full">
                <Paperclip className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                <span className="font-medium text-content truncate">{targetFile.name}</span>
                <span className="text-[11px] font-mono text-content-tertiary shrink-0 tabular-nums">
                  {formatBytes(targetFile.size)}
                </span>
                <button
                  type="button"
                  onClick={onDetachFile}
                  aria-label="Detach active file"
                  className="p-0.5 rounded-full text-content-tertiary hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Calm Centered Flagship AI Empty State (ChatGPT / Gemini Serenity) */}
          {isEmpty && (
            <div className="muxaro-stage-enter flex-1 flex flex-col justify-center py-6 sm:py-10 pb-12 sm:pb-16 space-y-6">
              <div className="space-y-2.5 text-center max-w-xl mx-auto">
                <h1
                  className={`${
                    compactMobile || variant !== 'embedded'
                      ? 'text-2xl leading-tight font-serif font-normal'
                      : 'text-3xl sm:text-[40px] leading-[1.12] font-serif font-normal'
                  } tracking-[-0.025em] text-content`}
                >
                  {targetFile ? (
                    <span className="inline-flex flex-wrap items-center justify-center gap-2.5">
                      <span>{targetFile.name}</span>
                      <span className="text-sm font-mono font-normal text-content-tertiary tabular-nums">
                        {formatBytes(targetFile.size)}
                      </span>
                      <button
                        type="button"
                        onClick={onDetachFile}
                        aria-label={`Detach ${targetFile.name}`}
                        className="p-1.5 rounded-full border border-line bg-surface text-content-tertiary hover:text-error transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ) : (
                    'What can I help with?'
                  )}
                </h1>
                <p className="text-sm sm:text-[15px] text-content-secondary leading-relaxed">
                  {targetFile
                    ? 'Ask questions, pull tables into spreadsheets, or summarize privately on your device.'
                    : 'Analyze documents, extract tables, or edit media privately without leaving your device.'}
                </p>
              </div>

              {emptyComposerSlot && <div className="w-full">{emptyComposerSlot}</div>}

              {/* Sleek Pill Suggestions (Zero Heavy Box Grid) */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {smartChips.slice(0, 4).map((chip, idx) => {
                  const Icon = /video|8k|trim|clip|audio|mp3|loudness/i.test(chip.label)
                    ? Film
                    : /excel|table|csv|py|sql/i.test(chip.label)
                      ? FileSpreadsheet
                      : /zod|json|schema/i.test(chip.label)
                        ? FileCode2
                        : /pdf|doc|word|ocr|summarize|rewrite|proofread/i.test(chip.label)
                          ? FileText
                          : idx === 3
                            ? ShieldCheck
                            : Sparkles;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onRunChip(chip)}
                      className="h-9 px-3.5 rounded-full border border-line/80 bg-surface/80 hover:bg-surface hover:border-line-hover inline-flex items-center gap-2 text-xs font-medium text-content-secondary hover:text-content motion-safe:transition-[border-color,background-color,color,transform] motion-safe:duration-200 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <Icon className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                      <span>{chip.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Minimal Sample Fixtures Row */}
              {!targetFile && onLoadSample && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-content-tertiary mr-0.5">Try sample:</span>
                  <button
                    type="button"
                    onClick={() => onLoadSample('pdf')}
                    className="h-7 px-2.5 rounded-full hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-content-secondary hover:text-content font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <FileText className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                    <span>Report PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadSample('csv')}
                    className="h-7 px-2.5 rounded-full hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-content-secondary hover:text-content font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                    <span>Revenue CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadSample('json')}
                    className="h-7 px-2.5 rounded-full hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-content-secondary hover:text-content font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-warning" aria-hidden="true" />
                    <span>API JSON</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Flagship Editorial Conversation Stream */}
          {messages.map((msg, msgIdx) => {
            if (msg.role === 'user') {
              return (
                <div
                  key={msg.id}
                  className="muxaro-stage-enter ml-auto max-w-[78%] rounded-[22px] bg-black/[0.045] dark:bg-white/[0.08] px-4 py-2.5 space-y-2 text-[15px] text-content shrink-0"
                >
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.attachments.map((att) => (
                        <span
                          key={att.id}
                          className="px-2.5 py-0.5 rounded-full bg-surface/85 text-[11px] font-medium text-content-secondary inline-flex items-center gap-1.5"
                        >
                          {att.isPdf ? (
                            <FileText className="w-3 h-3 text-brand" aria-hidden="true" />
                          ) : (
                            <FileCode2 className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                          )}
                          <span className="truncate max-w-[180px]">{att.name}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">{msg.text}</div>
                </div>
              );
            }

            const isStreamingMsg = msg.status === 'streaming';
            const hasStreamedText = Boolean(msg.text && msg.text.trim() !== '' && msg.text.trim() !== '…');
            const liveThinkingSteps: ExecutionStepItem[] = isStreamingMsg
              ? liveSteps.length > 0
                ? liveSteps
                : [{ id: 'init', label: activeStepTitle, status: 'active' as const }]
              : [];

            return (
              <article
                key={msg.id}
                className="muxaro-stage-enter group/msg w-full py-1 space-y-2.5 text-[15px] text-content shrink-0"
              >
                {isStreamingMsg ? (
                  <ExecutionTimeline
                    running
                    defaultCollapsedWhileRunning
                    title={activeStepTitle}
                    steps={liveThinkingSteps}
                    onCancel={onStopGeneration}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-[13px] text-content truncate">
                        {msg.sublabel || 'MUXARO AI'}
                      </span>
                      {msg.harnessSummary &&
                        msg.harnessSummary.verifications.length > 0 &&
                        (() => {
                          const passedCount = msg.harnessSummary.verifications.filter((v) => v.passed).length;
                          const totalCount = msg.harnessSummary.verifications.length;
                          const isHealthy =
                            msg.status !== 'failed' &&
                            msg.harnessSummary.phase !== 'failed_budget' &&
                            passedCount === totalCount;
                          const metricsTip = msg.harnessSummary.metrics
                            ? `${msg.harnessSummary.metrics.elapsedMs}ms · ${msg.harnessSummary.metrics.modelTurns} model / ${msg.harnessSummary.metrics.toolCalls} tools`
                            : undefined;
                          return (
                            <span
                              title={metricsTip}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 tabular-nums ${
                                isHealthy
                                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
                                  : 'text-amber-700 dark:text-amber-300 bg-amber-500/12'
                              }`}
                            >
                              {isHealthy ? (
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                              )}
                              <span>{isHealthy ? `Verified` : `Unverified (${passedCount}/${totalCount})`}</span>
                            </span>
                          );
                        })()}
                    </div>
                  </div>
                )}

                {!isStreamingMsg &&
                  msg.trace &&
                  msg.trace.length > 0 && (
                    <ExecutionTimeline
                      running={false}
                      title="Show thinking"
                      steps={msg.trace.map((st, idx) => ({
                        id: `${msg.id}-tr-${idx}`,
                        label: st.label,
                        status: st.status === 'running' ? 'active' : 'done',
                      }))}
                      defaultCollapsedWhenDone
                    />
                  )}

                {!(isStreamingMsg && !hasStreamedText) && (
                  <div className="text-[15px] leading-[1.7] max-w-[72ch]">
                    <AssistantMarkdown content={msg.text} streaming={isStreamingMsg} />
                  </div>
                )}

                {/* Clarification & Quick Tool Action Cards */}
                {msg.clarificationOptions && msg.clarificationOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.clarificationOptions.map((opt) =>
                      opt.href ? (
                        <Link
                          key={opt.id}
                          href={opt.href}
                          className="min-h-[32px] px-3 py-1 rounded-md border border-line bg-surface hover:border-brand text-xs font-semibold text-brand inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <span>{opt.label}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      ) : (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSendPrompt(opt.promptText)}
                          className="min-h-[32px] px-3 py-1 rounded-md border border-line bg-surface hover:border-brand text-xs font-medium text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          {opt.label}
                        </button>
                      )
                    )}
                  </div>
                )}

                {/* Multi-Phase / Voice / Destructive Handshake Confirm */}
                {msg.handshakeAction && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const action = msg.handshakeAction!;
                        setMessages((prev) =>
                          prev.map((m) => (m.id === msg.id ? { ...m, handshakeAction: undefined } : m))
                        );
                        if (action.multiPhasePlan && onExecutePlan) {
                          onExecutePlan(msg.id, action.multiPhasePlan, action.planPrompt);
                        } else if (action.steps?.length) {
                          onRunRecipe(msg.id, action.steps);
                        } else {
                          onSendPrompt(action.promptText);
                        }
                      }}
                      className="min-h-[34px] px-3.5 py-1 rounded-lg bg-btn-bg text-btn-fg text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{msg.handshakeAction.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMessages((prev) =>
                          prev.map((m) => (m.id === msg.id ? { ...m, handshakeAction: undefined } : m))
                        )
                      }
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-line bg-surface text-xs font-medium text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {/* HITL Tool Confirmation */}
                {msg.haltedApproval && (
                  <div className="rounded-xl border border-amber-500/40 bg-surface p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-content">Confirmation required</div>
                        <div className="text-content-secondary mt-0.5">{msg.haltedApproval.reason}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onResolveApproval(msg.id, msg.haltedApproval!, true)}
                        className="min-h-[32px] px-3 py-1 rounded-md bg-brand text-brand-fg font-semibold inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveApproval(msg.id, msg.haltedApproval!, false)}
                        className="min-h-[32px] px-3 py-1 rounded-md border border-line bg-base text-content-secondary font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Classified Source Fallback */}
                {msg.classifiedSource && msg.classifiedSource.alternatives.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.classifiedSource.alternatives.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => {
                          if (alt.id === 'upload') onPickFiles();
                          else if (alt.id === 'drive' && onOpenDrive) onOpenDrive();
                          else if (alt.id === 'open_source' && msg.classifiedSource?.normalizedUrl) {
                            window.open(msg.classifiedSource.normalizedUrl, '_blank', 'noopener,noreferrer');
                          } else if (alt.id === 'worker_settings') {
                            onOpenSettings();
                          }
                        }}
                        className="min-h-[30px] px-2.5 py-1 rounded-md border border-line bg-surface hover:border-brand text-[11px] font-medium text-content inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <span>{alt.label}</span>
                        <ArrowUpRight className="w-3 h-3 text-brand" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}

                {/* PII Selector Card */}
                {msg.piiHits && msg.piiHits.length > 0 && (
                  <div className="rounded-xl border border-line bg-surface p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-content inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                        <span>Review &amp; Redact ({msg.piiHits.filter((h) => h.selected).length})</span>
                      </span>
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-1">
                      {msg.piiHits.map((hit) => (
                        <label
                          key={hit.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-line bg-base text-xs cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={hit.selected}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id
                                      ? {
                                          ...m,
                                          piiHits: m.piiHits?.map((p) =>
                                            p.id === hit.id ? { ...p, selected: checked } : p
                                          ),
                                        }
                                      : m
                                  )
                                );
                              }}
                            />
                            <span className="truncate font-medium">{hit.category}</span>
                          </span>
                          <span className="font-mono text-[11px] text-content-secondary shrink-0">
                            p.{hit.pageNumber}
                          </span>
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={busy || !targetFile}
                      onClick={() => onConfirmPii(msg.id, msg.piiHits!)}
                      className="w-full min-h-[36px] py-2 rounded-lg bg-error text-white text-xs font-semibold disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      Black Out Permanently
                    </button>
                  </div>
                )}

                {/* Structured Recipe Runner */}
                {msg.recipeSteps && msg.recipeSteps.length > 0 && (
                  <div className="rounded-xl border border-line bg-surface p-3.5 space-y-2.5 text-xs">
                    <div className="font-semibold text-content">
                      Planned Workflow ({msg.recipeFileName || 'PDF'})
                    </div>
                    {msg.recipeSteps.map((st, idx) => (
                      <div key={st.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-content">
                            {idx + 1}. {st.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface-elevated text-[10px] font-mono text-content-secondary">
                            {st.status || 'ready'}
                          </span>
                        </div>
                        {st.requiresInput === 'password' && (
                          <input
                            type="password"
                            value={String(st.params.password || '')}
                            onChange={(e) =>
                              setMessages((prev) =>
                                prev.map((m) =>
                                  m.id === msg.id
                                    ? {
                                        ...m,
                                        recipeSteps: m.recipeSteps?.map((step) =>
                                          step.id === st.id
                                            ? { ...step, params: { ...step.params, password: e.target.value } }
                                            : step
                                        ),
                                      }
                                    : m
                                )
                              )
                            }
                            placeholder="Enter lock password (min 4 chars)"
                            className="w-full px-2.5 py-1.5 rounded-md border border-line bg-base text-xs text-content focus:outline-none focus:border-brand"
                          />
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRunRecipe(msg.id, msg.recipeSteps!)}
                      className="min-h-[32px] px-3.5 py-1 rounded-full bg-content text-base text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Run Steps</span>
                    </button>
                  </div>
                )}

                {/* Tables Card */}
                {msg.tables && msg.tables.length > 0 && (
                  <div className="space-y-2.5">
                    {msg.tables.slice(0, 3).map((t) => (
                      <div key={t.id} className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-surface overflow-hidden">
                        <div className="px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs">
                          <span className="font-semibold text-content">{t.title}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const csv = tableToCsv(t);
                              void saveOrShareArtifact(
                                new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                                `${t.id}.csv`,
                                `${t.id}.csv`
                              );
                            }}
                            className="px-2 py-0.5 rounded border border-line bg-base hover:border-brand text-brand text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          >
                            Save CSV
                          </button>
                        </div>
                        <div className="overflow-x-auto max-h-40">
                          <table className="w-full text-[11px] text-left border-collapse">
                            <thead>
                              <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-base/50">
                                {t.headers.map((h, i) => (
                                  <th key={i} className="px-3 py-1.5 font-semibold whitespace-nowrap text-content">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {t.rows.slice(0, 5).map((r, ri) => (
                                <tr key={ri} className="border-b last:border-b-0 border-black/[0.05] dark:border-white/[0.06]">
                                  {r.map((c, ci) => (
                                    <td key={ci} className="px-3 py-1.5 text-content-secondary whitespace-nowrap font-mono">
                                      {c}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                    {msg.tables.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const json = allTablesToJson(msg.tables!);
                          void saveOrShareArtifact(
                            new Blob([json], { type: 'application/json' }),
                            'tables.json',
                            'tables.json'
                          );
                        }}
                        className="px-3 py-1.5 rounded-md border border-line bg-surface text-xs font-medium text-content"
                      >
                        Save All Tables (JSON)
                      </button>
                    )}
                  </div>
                )}

                {/* Adaptive SVG Charts (Bar & Line Graphs from Real PDF Data) */}
                {msg.charts && msg.charts.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {msg.charts.map((chart) => {
                      const vals = chart.series.map((s) => s.value);
                      const maxVal = Math.max(...vals, 1);
                      const minVal = Math.min(...vals, 0);
                      const span = Math.max(1e-6, maxVal - minVal);
                      const w = 340;
                      const h = 152;
                      const padX = 24;
                      const padTop = 20;
                      const padBottom = 30;
                      const plotW = w - padX * 2;
                      const plotH = h - padTop - padBottom;

                      return (
                        <div
                          key={chart.id}
                          className="rounded-xl border border-line bg-surface p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-content inline-flex items-center gap-1.5 truncate">
                                <BarChart3 className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                                <span className="truncate">{chart.title}</span>
                              </div>
                              {chart.subtitle && (
                                <div className="text-[11px] text-content-tertiary truncate">
                                  {chart.subtitle}
                                </div>
                              )}
                            </div>
                            {chart.unit && (
                              <span className="px-2 py-0.5 rounded-full bg-surface-elevated text-[10px] font-mono text-content-secondary shrink-0">
                                {chart.unit}
                              </span>
                            )}
                          </div>

                          <svg
                            viewBox={`0 0 ${w} ${h}`}
                            role="img"
                            aria-label={`${chart.title} ${chart.kind} chart`}
                            className="w-full h-auto overflow-visible"
                          >
                            {[0, 0.5, 1].map((t) => {
                              const gy = padTop + plotH * t;
                              return (
                                <line
                                  key={t}
                                  x1={padX}
                                  x2={w - padX}
                                  y1={gy}
                                  y2={gy}
                                  stroke="currentColor"
                                  className="text-line-subtle"
                                  strokeDasharray="2 3"
                                  strokeWidth="1"
                                />
                              );
                            })}

                            {chart.kind === 'line' ? (
                              (() => {
                                const stepX =
                                  chart.series.length > 1 ? plotW / (chart.series.length - 1) : 0;
                                const coords = chart.series.map((pt, i) => ({
                                  ...pt,
                                  x: padX + i * stepX,
                                  y: padTop + plotH - ((pt.value - minVal) / span) * plotH,
                                }));
                                const linePath = coords
                                  .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
                                  .join(' ');
                                const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
                                  padTop + plotH
                                ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

                                return (
                                  <g>
                                    <path d={areaPath} className="fill-brand/12" />
                                    <path
                                      d={linePath}
                                      fill="none"
                                      className="stroke-brand"
                                      strokeWidth="2.2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                    {coords.map((pt, i) => (
                                      <g key={`${chart.id}-pt-${i}`}>
                                        <circle
                                          cx={pt.x}
                                          cy={pt.y}
                                          r="3.5"
                                          className="fill-surface stroke-brand"
                                          strokeWidth="2"
                                        >
                                          <title>{`${pt.label}: ${pt.formattedValue ?? pt.value}`}</title>
                                        </circle>
                                        <text
                                          x={pt.x}
                                          y={pt.y - 8}
                                          textAnchor="middle"
                                          className="fill-content text-[9px] font-mono tabular-nums"
                                        >
                                          {pt.formattedValue ?? pt.value}
                                        </text>
                                        <text
                                          x={pt.x}
                                          y={h - 8}
                                          textAnchor="middle"
                                          className="fill-content-tertiary text-[9px]"
                                        >
                                          {pt.label.slice(0, 10)}
                                        </text>
                                      </g>
                                    ))}
                                  </g>
                                );
                              })()
                            ) : (
                              <g>
                                {chart.series.map((pt, i) => {
                                  const slotW = plotW / Math.max(1, chart.series.length);
                                  const barW = Math.min(34, Math.max(12, slotW * 0.54));
                                  const bx = padX + i * slotW + (slotW - barW) / 2;
                                  const ratio = maxVal > 0 ? Math.max(0.06, pt.value / maxVal) : 0.06;
                                  const bh = ratio * plotH;
                                  const by = padTop + plotH - bh;
                                  return (
                                    <g key={`${chart.id}-bar-${i}`}>
                                      <rect
                                        x={bx}
                                        y={by}
                                        width={barW}
                                        height={bh}
                                        rx="5"
                                        className="fill-brand/85 hover:fill-brand transition-colors"
                                      >
                                        <title>{`${pt.label}: ${pt.formattedValue ?? pt.value}`}</title>
                                      </rect>
                                      <text
                                        x={bx + barW / 2}
                                        y={by - 6}
                                        textAnchor="middle"
                                        className="fill-content text-[9px] font-mono tabular-nums"
                                      >
                                        {pt.formattedValue ?? pt.value}
                                      </text>
                                      <text
                                        x={bx + barW / 2}
                                        y={h - 8}
                                        textAnchor="middle"
                                        className="fill-content-tertiary text-[9px]"
                                      >
                                        {pt.label.slice(0, 10)}
                                      </text>
                                    </g>
                                  );
                                })}
                              </g>
                            )}
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Visual Hierarchical Mind Map */}
                {msg.mindMap && (
                  <div className="rounded-xl border border-line bg-surface p-3.5 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand/12 text-brand font-semibold">
                        <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{msg.mindMap.label}</span>
                      </span>
                      <span className="text-[10px] font-mono text-content-tertiary tabular-nums">
                        {msg.mindMap.children.length} branches
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {msg.mindMap.children.map((sec) => (
                        <div
                          key={sec.id}
                          className="rounded-lg border border-line-subtle bg-base/70 p-2.5 space-y-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (sec.pageNumber && onJumpToCitation) onJumpToCitation(sec.pageNumber, []);
                              else router.push('/tools/pdf/view?handoff=1');
                            }}
                            className="w-full text-left font-semibold text-content hover:text-brand flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                          >
                            <span className="truncate">{sec.label}</span>
                            {sec.pageNumber && (
                              <span className="text-[10px] font-mono text-brand shrink-0 tabular-nums">
                                p.{sec.pageNumber}
                              </span>
                            )}
                          </button>
                          {sec.children && sec.children.length > 0 && (
                            <ul className="space-y-1 text-[11px] text-content-secondary list-disc pl-3.5">
                              {sec.children.slice(0, 3).map((leaf) => (
                                <li key={leaf.id} className="truncate leading-snug">
                                  {leaf.label}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Audio Briefing */}
                {msg.audioScript && (
                  <div className="rounded-xl border border-line bg-surface p-3 space-y-2">
                    {msg.audioUrl && (
                      <audio
                        ref={(el) => {
                          if (el) registerExternalAudioElement(el);
                        }}
                        controls
                        src={msg.audioUrl}
                        className="w-full h-9"
                      />
                    )}
                    <div className="text-xs text-content-secondary leading-relaxed">{msg.audioScript}</div>
                  </div>
                )}

                {/* Inline Media Stream Manifest / Job Progress */}
                {msg.inlineManifest && (
                  <div className="pt-1">
                    <AdaptiveMediaCard
                      manifest={msg.inlineManifest}
                      onJobStarted={(job) => onAppendInlineJob(msg.inlineManifest?.title || 'Media', job)}
                      onReset={() => {}}
                    />
                  </div>
                )}

                {msg.inlineJob && (
                  <div className="pt-1">
                    <JobProgress
                      initialJob={msg.inlineJob}
                      sourceUrl={msg.inlineJob.sourceUrl}
                      onDismiss={() => {}}
                    />
                  </div>
                )}

                {/* Pyodide Plots */}
                {msg.plotDataUrls && msg.plotDataUrls.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {msg.plotDataUrls.map((src, pi) => (
                      <img
                        key={pi}
                        src={src}
                        alt={`Generated chart ${pi + 1}`}
                        className="rounded-xl border border-line bg-white max-h-60 w-auto object-contain"
                      />
                    ))}
                  </div>
                )}

                {/* Generated File Output Card */}
                {msg.recipeResultFile && (
                  <ArtifactResultCard
                    fileName={msg.recipeResultFile.name}
                    sizeBytes={msg.recipeResultFile.size}
                    statusLabel="Ready locally"
                    onDownload={(name) =>
                      void saveOrShareArtifact(msg.recipeResultFile!, name, name)
                    }
                    chainTargets={
                      /\.pdf$/i.test(msg.recipeResultFile.name)
                        ? [
                            { href: '/tools/pdf/view', label: 'Open Reader' },
                            { href: '/tools/pdf/compress', label: 'Compress PDF' },
                            { href: '/tools/pdf/pdf-to-excel', label: 'PDF to Excel' },
                          ]
                        : /\.(xlsx?|csv)$/i.test(msg.recipeResultFile.name)
                          ? [
                              { href: '/tools/pdf/excel-to-pdf', label: 'Excel to PDF' },
                              { href: '/tools/data/csv-studio', label: 'CSV SQL Studio' },
                            ]
                          : [
                              { href: '/tools/video-compressor', label: 'Compress Video' },
                              { href: '/tools/video-trimmer', label: 'Trim Video' },
                            ]
                    }
                  />
                )}

                {/* Clickable Grounded Citation Chips */}
                {msg.citations && msg.citations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.citations.map((cit, ci) => (
                      <button
                        key={`${msg.id}-cit-${cit.id}-${ci}`}
                        type="button"
                        onClick={() => onOpenCitation(cit)}
                        className="px-2 py-1 rounded-md border border-line bg-surface hover:border-brand text-[11px] font-medium text-brand inline-flex items-center gap-1.5 tabular-nums max-w-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <span className="font-mono">[{ci + 1}]</span>
                        <span className="truncate max-w-[140px]">{cit.fileName}</span>
                        <span className="font-mono text-content-tertiary">p.{cit.pageNumber}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Grounded Web Sources */}
                {msg.webSources && msg.webSources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.webSources.slice(0, 6).map((src) => (
                      <a
                        key={`${src.id}-${src.url}`}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-md border border-line bg-surface hover:border-brand text-[11px] font-medium text-content-secondary hover:text-brand inline-flex items-center gap-1.5 max-w-full transition-colors"
                      >
                        <Globe className="w-3 h-3 text-brand shrink-0" aria-hidden="true" />
                        <span className="font-mono text-content">{src.id}</span>
                        <span className="truncate max-w-[140px]">{src.domain}</span>
                      </a>
                    ))}
                  </div>
                )}

                {/* Turn Footer Controls */}
                {msg.status !== 'streaming' && (
                  <div className="flex items-center gap-1 pt-0.5 text-content-tertiary">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(msg.text).catch(() => {});
                        setCopiedId(msg.id);
                        setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1500);
                      }}
                      aria-label="Copy response"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-content-tertiary hover:text-content hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {copiedId === msg.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    {msg.traceId && (
                      <>
                        <button
                          type="button"
                          onClick={() => onRateTrace(msg.id, msg.traceId!, 'up')}
                          aria-label="Helpful answer"
                          className={`w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                            msg.traceRating === 'up' ? 'text-emerald-500' : 'text-content-tertiary hover:text-content'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRateTrace(msg.id, msg.traceId!, 'down')}
                          aria-label="Unhelpful answer"
                          className={`w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                            msg.traceRating === 'down' ? 'text-error' : 'text-content-tertiary hover:text-content'
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    {msgIdx === messages.length - 1 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const prevUser = [...messages.slice(0, msgIdx)]
                            .reverse()
                            .find((m) => m.role === 'user' && m.text.trim());
                          if (prevUser) onSendPrompt(prevUser.text);
                        }}
                        aria-label="Regenerate response"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-content-tertiary hover:text-content hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          {/* Background indexing fallback only when no active streaming message holds the capsule */}
          {(busy || indexing) && !messages.some((m) => m.status === 'streaming') && (
            <ExecutionTimeline
              running
              defaultCollapsedWhileRunning
              title={activeStepTitle}
              steps={
                liveSteps.length > 0
                  ? liveSteps
                  : [{ id: 'init', label: activeStepTitle, status: 'active' }]
              }
              onCancel={onStopGeneration}
            />
          )}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {userScrolledUp && (
        <button
          type="button"
          onClick={() => {
            setUserScrolledUp(false);
            scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
          }}
          aria-label="Scroll to latest message"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-8 h-8 rounded-full border border-line bg-surface shadow-md flex items-center justify-center text-content hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <ArrowUp className="w-4 h-4 rotate-180" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
