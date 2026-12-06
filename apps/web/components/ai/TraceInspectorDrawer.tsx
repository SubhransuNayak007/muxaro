'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearAllTraces,
  exportTracesAsJsonl,
  listTraces,
  rateTrace,
  type AgentTraceRecord,
} from '@/lib/ai/v3/trace-store';
import type { ContextDebugDiagnostics } from '@/lib/ai/copilot/types';

type TraceFilter = 'all' | 'verified' | 'partial';

export default function TraceInspectorDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [traces, setTraces] = useState<AgentTraceRecord[]>([]);
  const [filter, setFilter] = useState<TraceFilter>('all');
  const [contextDiag, setContextDiag] = useState<ContextDebugDiagnostics | null>(null);

  const reload = () => {
    setTraces(listTraces());
    try {
      const raw = localStorage.getItem('muxaro_last_context_diag_v1');
      setContextDiag(raw ? (JSON.parse(raw) as ContextDebugDiagnostics) : null);
    } catch {
      setContextDiag(null);
    }
  };

  useEffect(() => {
    if (open) reload();
  }, [open]);

  const filtered = useMemo(() => {
    if (filter === 'verified') return traces.filter((t) => t.verificationPassed);
    if (filter === 'partial') return traces.filter((t) => !t.verificationPassed);
    return traces;
  }, [traces, filter]);

  const maxLatency = useMemo(
    () => Math.max(100, ...traces.map((t) => t.elapsedMs || 0)),
    [traces]
  );

  if (!open) return null;

  const handleExport = () => {
    const jsonl = exportTracesAsJsonl();
    const blob = new Blob([jsonl || ''], { type: 'application/x-ndjson;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `muxaro-agent-traces-${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const passRate = traces.length
    ? Math.round((traces.filter((t) => t.verificationPassed).length / traces.length) * 100)
    : null;
  const avgMs = traces.length
    ? Math.round(traces.reduce((acc, t) => acc + t.elapsedMs, 0) / traces.length)
    : null;

  return (
    <aside
      aria-label="Agent Trace & Evaluation Inspector"
      className="w-full lg:w-[340px] xl:w-[380px] border-t lg:border-t-0 lg:border-l border-black/[0.08] dark:border-white/[0.09] bg-base flex flex-col h-full shrink-0"
    >
      <div className="h-11 px-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-content truncate">
            Traces ({traces.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleExport}
            disabled={!traces.length}
            title="Export redacted JSONL traces"
            aria-label="Export redacted JSONL traces"
            className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              clearAllTraces();
              reload();
            }}
            disabled={!traces.length}
            title="Clear traces"
            aria-label="Clear recorded traces"
            className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-error hover:bg-black/[0.045] dark:hover:bg-white/[0.06] disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="w-7 h-7 rounded-md flex items-center justify-center text-content-secondary hover:text-content hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Telemetry Summary Strip */}
      <div className="p-3 border-b border-black/[0.06] dark:border-white/[0.08] space-y-2.5 shrink-0">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-surface px-2.5 py-2 text-center">
            <div className="text-[10px] font-medium text-content-tertiary">Runs</div>
            <div className="text-sm font-mono font-semibold text-content tabular-nums mt-0.5">
              {traces.length}
            </div>
          </div>
          <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-surface px-2.5 py-2 text-center">
            <div className="text-[10px] font-medium text-content-tertiary">Pass rate</div>
            <div className="text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {passRate !== null ? `${passRate}%` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-black/[0.08] dark:border-white/[0.09] bg-surface px-2.5 py-2 text-center">
            <div className="text-[10px] font-medium text-content-tertiary">Avg latency</div>
            <div className="text-sm font-mono font-semibold text-content tabular-nums mt-0.5">
              {avgMs !== null ? `${avgMs}ms` : '—'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-surface">
          {(['all', 'verified', 'partial'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`flex-1 py-1 rounded-md text-[11px] font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                filter === tab
                  ? 'bg-base text-content border border-black/[0.08] dark:border-white/[0.1]'
                  : 'text-content-tertiary hover:text-content'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {contextDiag && (
          <div className="rounded-xl border border-brand/25 bg-brand/[0.04] p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-content">Context Compiler Diagnostics</span>
              <span className="text-[10px] font-mono text-content-secondary tabular-nums">
                {contextDiag.usedBudgetChars}/{contextDiag.totalBudgetChars} chars
              </span>
            </div>
            <div className="text-[11px] text-content-secondary space-y-0.5 font-mono">
              <div>Msgs selected: {contextDiag.selectedMessageIds.length} (older recalled: {contextDiag.retrievedOlderMessageIds.length})</div>
              <div>Summary: {contextDiag.summaryVersion ? `v${contextDiag.summaryVersion}` : 'none'} · Memories: {contextDiag.retrievedMemoryIds.length}</div>
              <div>
                Active artifact: {contextDiag.activeArtifactId ? `${contextDiag.activeArtifactId} (rev ${contextDiag.activeArtifactRevision ?? 1})` : 'none'}
              </div>
              {contextDiag.omittedItems.length > 0 && (
                <div className="text-amber-600 dark:text-amber-400">
                  Omitted by budget: {contextDiag.omittedItems.length}
                </div>
              )}
              {contextDiag.unresolvedReferences.length > 0 && (
                <div className="text-amber-600 dark:text-amber-400">
                  Unresolved refs: {contextDiag.unresolvedReferences.join('; ')}
                </div>
              )}
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-surface p-5 text-center text-content-secondary leading-relaxed">
            {traces.length === 0
              ? 'No execution traces yet. Run a turn or slash command to inspect latency, tool steps, and postcondition checks.'
              : 'No traces match the selected filter.'}
          </div>
        ) : (
          filtered.map((tr) => {
            const pct = Math.min(100, Math.max(8, Math.round((tr.elapsedMs / maxLatency) * 100)));
            return (
              <div
                key={tr.id}
                className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-surface p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-content line-clamp-2 leading-snug">
                    {tr.userQueryRedacted}
                  </p>
                  <span className="text-[10px] font-mono text-content-secondary shrink-0 tabular-nums px-1.5 py-0.5 rounded border border-line bg-base">
                    {tr.elapsedMs}ms
                  </span>
                </div>

                <div className="h-1 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.07] overflow-hidden" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${
                      tr.verificationPassed ? 'bg-emerald-500/80' : 'bg-amber-500/80'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-content-secondary">
                  <span className="px-2 py-0.5 rounded border border-line bg-base font-mono">
                    {tr.engineLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded border border-line bg-base tabular-nums">
                    {tr.turnsUsed} turn{tr.turnsUsed === 1 ? '' : 's'}
                  </span>
                  {tr.verificationPassed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                      <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                      Partial
                    </span>
                  )}
                  {tr.tainted && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                      Taint-guarded
                    </span>
                  )}
                </div>

                {tr.steps.length > 0 && (
                  <div className="pl-2.5 border-l-2 border-brand/30 space-y-1 text-[11px] text-content-secondary">
                    {tr.steps.map((st, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="font-mono text-content truncate">{st.toolName}</span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            st.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-error'
                          }`}
                        >
                          {st.ok ? 'pass' : 'fail'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <span className="text-[10px] font-mono text-content-tertiary tabular-nums">
                    {new Date(tr.createdAt).toLocaleTimeString()}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Mark trace good"
                      onClick={() => {
                        rateTrace(tr.id, 'up');
                        reload();
                      }}
                      className={`p-1 rounded border transition-colors ${
                        tr.rating === 'up'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'border-line text-content-secondary hover:text-content'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mark trace failed"
                      onClick={() => {
                        rateTrace(tr.id, 'down');
                        reload();
                      }}
                      className={`p-1 rounded border transition-colors ${
                        tr.rating === 'down'
                          ? 'border-error/40 bg-error-bg text-error'
                          : 'border-line text-content-secondary hover:text-content'
                      }`}
                    >
                      <ThumbsDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
