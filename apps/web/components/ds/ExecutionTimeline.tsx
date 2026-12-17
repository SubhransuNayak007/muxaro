'use client';

import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, Circle, AlertCircle, Sparkles, Square } from 'lucide-react';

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
  defaultCollapsedWhileRunning?: boolean;
}

/**
 * Gemini-inspired progressive step transparency capsule:
 * streams live active operations cleanly and collapses into a sleek disclosure pill.
 */
export default function ExecutionTimeline({
  title,
  steps,
  running,
  progressPct = null,
  elapsedLabel,
  onCancel,
  defaultCollapsedWhenDone = true,
  defaultCollapsedWhileRunning = false,
}: ExecutionTimelineProps) {
  const [expanded, setExpanded] = useState(
    running ? !defaultCollapsedWhileRunning : !defaultCollapsedWhenDone
  );

  if (steps.length === 0 && !running) return null;

  const isExpanded = running ? (defaultCollapsedWhileRunning ? expanded : true) : expanded;
  const doneCount = steps.filter((s) => s.status === 'done').length;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-2 py-0.5 min-w-0 text-left text-xs text-content-secondary hover:text-content transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-md"
        >
          {running ? (
            <span className="inline-flex items-center gap-[2px] shrink-0" aria-hidden="true">
              <span className="w-[3px] h-[3px] rounded-full bg-content-secondary muxaro-dot-1" />
              <span className="w-[3px] h-[3px] rounded-full bg-content-secondary muxaro-dot-2" />
              <span className="w-[3px] h-[3px] rounded-full bg-content-secondary muxaro-dot-3" />
            </span>
          ) : (
            <Sparkles className="w-3 h-3 text-content-tertiary shrink-0" aria-hidden="true" />
          )}
          <span className={`truncate ${running ? 'text-content text-[13px]' : 'font-medium text-content-secondary'}`}>
            {title}
          </span>
          {!running && (
            <span className="text-[11px] text-content-tertiary shrink-0 tabular-nums">
              · {doneCount} {doneCount === 1 ? 'step' : 'steps'}
              {elapsedLabel ? ` · ${elapsedLabel}` : ''}
            </span>
          )}
          {(defaultCollapsedWhileRunning || !running) && (
            <ChevronDown
              className={`w-3.5 h-3.5 text-content-tertiary shrink-0 transition-transform duration-150 motion-reduce:transition-none ${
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
            className="text-[11px] font-medium text-content-tertiary hover:text-error inline-flex items-center gap-1 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded px-1.5 py-0.5"
          >
            <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="pl-3.5 ml-1.5 py-1 space-y-1.5 border-l border-line">
          {steps.map((step) => (
            <div key={step.id} className="flex items-start gap-2 text-xs">
              {step.status === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" aria-hidden="true" />
              ) : step.status === 'active' ? (
                <span className="mt-1.5 inline-flex items-center gap-[2px] shrink-0" aria-hidden="true">
                  <span className="w-[3px] h-[3px] rounded-full bg-brand muxaro-dot-1" />
                  <span className="w-[3px] h-[3px] rounded-full bg-brand muxaro-dot-2" />
                  <span className="w-[3px] h-[3px] rounded-full bg-brand muxaro-dot-3" />
                </span>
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
