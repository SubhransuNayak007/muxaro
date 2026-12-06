'use client';

import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, Loader2, Circle, AlertCircle, Sparkles, Square } from 'lucide-react';

export type StepStatus = 'pending' | 'active' | 'done' | 'error';

export interface ExecutionStepItem {
  id: string;
  label: string;
  detail?: string;
  status: StepStatus;
}

export interface ExecutionTimelineProps {
  title: string;
  steps: ExecutionStepItem[];
  running: boolean;
  progressPct?: number | null;
  elapsedLabel?: string;
  onCancel?: () => void;
  defaultCollapsedWhenDone?: boolean;
}

/**
 * Gemini-inspired progressive step transparency capsule:
 * streams live active operations cleanly and collapses into an inspectable pill when finished.
 */
export default function ExecutionTimeline({
  title,
  steps,
  running,
  progressPct = null,
  elapsedLabel,
  onCancel,
  defaultCollapsedWhenDone = true,
}: ExecutionTimelineProps) {
  const [expanded, setExpanded] = useState(!defaultCollapsedWhenDone);

  if (steps.length === 0 && !running) return null;

  const isExpanded = running || expanded;
  const doneCount = steps.filter((s) => s.status === 'done').length;

  return (
    <div className="rounded-2xl border border-brand/25 bg-surface overflow-hidden shadow-sm">
      {running && (
        <div className="h-[2px] w-full overflow-hidden bg-surface-elevated" aria-hidden="true">
          {typeof progressPct === 'number' && progressPct > 0 ? (
            <div
              className="h-full bg-brand origin-left motion-reduce:transition-none"
              style={{
                transform: `scaleX(${Math.max(0.03, Math.min(1, progressPct / 100))})`,
                transition: 'transform 160ms linear',
              }}
            />
          ) : (
            <div className="h-full v2-bezel-beam" />
          )}
        </div>
      )}

      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={isExpanded}
          className="flex items-center gap-2 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
        >
          {running ? (
            <Sparkles className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
          )}
          <span className="text-xs font-semibold text-content truncate">{title}</span>
          <span className="text-[11px] font-mono text-content-secondary shrink-0 tabular-nums">
            {running
              ? typeof progressPct === 'number'
                ? `${Math.round(progressPct)}%`
                : 'Live'
              : `${doneCount} steps${elapsedLabel ? ` (${elapsedLabel})` : ''}`}
          </span>
          {!running && (
            <ChevronDown
              className={`w-3.5 h-3.5 text-content-tertiary shrink-0 motion-reduce:transition-none ${
                isExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          )}
        </button>

        {running && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[30px] px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-[11px] font-medium text-content-secondary hover:text-error hover:border-error/40 inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="px-3.5 pb-3 pt-0.5 space-y-2 border-t border-line-subtle">
          {steps.map((step) => (
            <div key={step.id} className="flex items-start gap-2.5 text-xs pt-1.5">
              {step.status === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" aria-hidden="true" />
              ) : step.status === 'active' ? (
                <Loader2 className="w-3.5 h-3.5 text-brand mt-0.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
              ) : step.status === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-error mt-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-content-tertiary mt-0.5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <div
                  className={
                    step.status === 'active'
                      ? 'font-medium text-content'
                      : step.status === 'error'
                        ? 'font-medium text-error'
                        : 'text-content-secondary'
                  }
                >
                  {step.label}
                </div>
                {step.detail && (
                  <div className="text-[11px] text-content-tertiary truncate">{step.detail}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
