/**
 * MUXARO Agent Harness v4 — Scientific Outer-Loop Governance Kernel
 * Grounded in:
 *  - Anthropic "Effective Harnesses for Long-Running Agents" (structured checklists + durable checkpoints)
 *  - Plan-and-Solve (Wang et al., ACL 2023)
 *  - Reflexion: Language Agents with Verbal Reinforcement Learning (Shinn et al., NeurIPS 2023)
 *  - Self-Refine / Independent Generator-Evaluator Loops (Madaan et al., NeurIPS 2023)
 */

import type { AgentEvent } from './event-stream.ts';

export type HarnessPhase =
  | 'planning'
  | 'executing'
  | 'verifying'
  | 'refining'
  | 'completed'
  | 'halted_hitl'
  | 'failed_budget';

export interface HarnessPlanItem {
  id: string;
  label: string;
  done: boolean;
}

export interface HarnessVerificationRecord {
  checkName: string;
  passed: boolean;
  detail: string;
  score: number;
}

export interface HarnessCheckpoint {
  id: string;
  sessionId?: string;
  phase: HarnessPhase;
  userInput: string;
  planItems: HarnessPlanItem[];
  reflexionLessons: string[];
  verifications: HarnessVerificationRecord[];
  turnsUsed: number;
  updatedAt: number;
}

export interface HarnessTelemetrySummary {
  phase: HarnessPhase;
  planItems: HarnessPlanItem[];
  reflexionLessons: string[];
  verifications: HarnessVerificationRecord[];
  qualityScore: number;
  stagnationBlockedCount: number;
  checkpointId: string;
  metrics?: {
    elapsedMs: number;
    modelTurns: number;
    modelTurnMs: number;
    toolCalls: number;
    toolExecutionMs: number;
    timeoutCount: number;
  };
}

const CHECKPOINT_STORAGE_KEY = 'muxaro_agent_checkpoints_v1';
const MAX_CHECKPOINTS = 20;

const FILE_OPERATION_PATTERN =
  /\b(compress|convert|merge|split|rotate|redact|sign|protect|watermark|extract|create|generate|export|save|transcribe|caption|trim|crop|resize|reorder|repair|ocr|scan|clean|enhance|summari[sz]e|review|analy[sz]e|calculate|inspect|compare|identify|find|remove|delete|sanitize|optimi[sz]e|encrypt|decrypt|fill|flatten)\b/i;

const COMPLETION_CLAIM_PATTERN =
  /\b(done|completed|created|converted|compressed|merged|exported|saved|generated|redacted|signed|extracted|transcribed|repaired|updated successfully|here(?:'s| is) (?:the|your))\b/i;

export function requiresVerifiedFileOperation(userInput: string, fileNames: string[] = []): boolean {
  return fileNames.length > 0 && FILE_OPERATION_PATTERN.test(userInput);
}

export function hasVerifiedFileOperationEvidence(params: {
  userInput: string;
  events: AgentEvent[];
  verifications: HarnessVerificationRecord[];
}): boolean {
  const transformIntent =
    /\b(compress|convert|merge|split|rotate|redact|sign|protect|watermark|create|generate|export|save|transcribe|caption|trim|crop|resize|reorder|repair|scan|clean|enhance|remove|delete|sanitize|optimi[sz]e|encrypt|decrypt|fill|flatten)\b/i.test(
      params.userInput
    );
  const allowedTools = transformIntent
    ? new Set([
        'run_pdf_tool',
        'run_media_tool',
        'convert_document_to_pdf',
        'compress_document',
        'python_exec',
        'run_utility_tool',
      ])
    : new Set(['query_workspace_docs', 'run_pdf_tool', 'python_exec', 'run_utility_tool']);

  if (
    !transformIntent &&
    params.verifications.some((v) => v.checkName === 'hybrid_rag_retrieval' && v.passed)
  ) {
    return true;
  }

  return params.events.some(
    (event) =>
      event.kind === 'tool_result' &&
      event.ok &&
      allowedTools.has(event.toolName) &&
      params.verifications.some(
        (verification) => verification.checkName === event.toolName && verification.passed
      )
  );
}

export function deriveInitialPlanChecklist(
  userInput: string,
  fileNames: string[] = []
): HarnessPlanItem[] {
  const clean = userInput.trim();
  if (!clean) return [{ id: 'p-1', label: 'Clarify objective with user', done: false }];

  // Split compound user requests cleanly ("... then ...", "... and ...")
  const segments = clean
    .split(/\s*(?:\bthen\b|\band then\b|;|\n)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const items: HarnessPlanItem[] = [];
  if (fileNames.length > 0) {
    items.push({
      id: 'p-ingest',
      label: `Inspect workspace context (${fileNames.slice(0, 2).join(', ')})`,
      done: false,
    });
  }

  if (segments.length > 1) {
    segments.slice(0, 4).forEach((seg, idx) => {
      items.push({
        id: `p-step-${idx + 1}`,
        label: seg.length > 72 ? `${seg.slice(0, 69)}…` : seg,
        done: false,
      });
    });
  } else {
    items.push({
      id: 'p-exec',
      label: clean.length > 72 ? `Execute: ${clean.slice(0, 64)}…` : `Execute: ${clean}`,
      done: false,
    });
  }

  items.push({
    id: 'p-verify',
    label: 'Verify output postconditions and accuracy',
    done: false,
  });

  return items;
}

function stableSortValue(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(stableSortValue);
  if (val && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      sorted[k] = stableSortValue((val as Record<string, unknown>)[k]);
    }
    return sorted;
  }
  return val;
}

export function canonicalCallSignature(toolName: string, args: Record<string, unknown>): string {
  return `${toolName}:${JSON.stringify(stableSortValue(args || {}))}`;
}

export function synthesizeReflexionLesson(params: {
  toolName: string;
  observation: string;
  duplicateDetected?: boolean;
}): string {
  const trimmedObs = params.observation.replace(/\s+/g, ' ').trim().slice(0, 180);
  if (params.duplicateDetected) {
    return `[Stagnation Guard] Repeated identical "${params.toolName}" call was blocked. Change parameters, inspect workspace state, or pick a different tool instead of looping.`;
  }
  if (/no pdf|not attached|missing/i.test(trimmedObs)) {
    return `[Reflexion] "${params.toolName}" failed because a required input file is missing (${trimmedObs}). Ask the user cleanly or inspect existing files instead of retrying blind.`;
  }
  if (/traceback|error|syntax|exception/i.test(trimmedObs)) {
    return `[Reflexion] "${params.toolName}" raised a runtime error: ${trimmedObs}. Fix the root bug in the code/arguments before calling again.`;
  }
  return `[Reflexion] "${params.toolName}" did not succeed (${trimmedObs}). Adjust arguments or try an alternative verification path.`;
}

export function evaluateToolPostcondition(
  toolName: string,
  outcome: { ok: boolean; observation: string; verificationDetail?: string }
): HarnessVerificationRecord {
  if (!outcome.ok) {
    return {
      checkName: toolName,
      passed: false,
      detail: outcome.verificationDetail || 'Tool returned error status.',
      score: 0,
    };
  }

  const obs = outcome.observation.trim();
  if (!obs) {
    return {
      checkName: toolName,
      passed: false,
      detail: 'Empty observation returned by tool.',
      score: 0.25,
    };
  }

  if (toolName === 'run_pdf_tool' && /\bsize:\s*0\s*bytes\b/i.test(obs)) {
    return {
      checkName: toolName,
      passed: false,
      detail: 'PDF transform completed without a non-zero output file.',
      score: 0.3,
    };
  }

  if (toolName === 'python_exec' && /Traceback|SyntaxError|NameError/i.test(obs)) {
    return {
      checkName: toolName,
      passed: false,
      detail: 'Python output contains unhandled error trace.',
      score: 0.2,
    };
  }

  return {
    checkName: toolName,
    passed: true,
    detail: outcome.verificationDetail || 'Postcondition check passed.',
    score: 1,
  };
}

export function evaluateFinalResponseQuality(params: {
  userInput: string;
  finalText: string;
  events: AgentEvent[];
  verifications: HarnessVerificationRecord[];
  fileNames?: string[];
}): { passed: boolean; score: number; issues: string[] } {
  const issues: string[] = [];
  const text = params.finalText.trim();

  if (!text) {
    issues.push('Final response text is empty.');
  }

  const failedChecks = params.verifications.filter((v) => !v.passed);
  const passedChecks = params.verifications.filter((v) => v.passed);
  const needsFileEvidence = requiresVerifiedFileOperation(params.userInput, params.fileNames);
  const hasSuccessfulToolResult = hasVerifiedFileOperationEvidence({
    userInput: params.userInput,
    events: params.events,
    verifications: params.verifications,
  });

  if (
    needsFileEvidence &&
    !hasSuccessfulToolResult &&
    COMPLETION_CLAIM_PATTERN.test(text)
  ) {
    issues.push('The response claims a file operation finished, but no tool returned a successful result.');
  }

  if (failedChecks.length > 0 && passedChecks.length === 0) {
    // Only flag as quality issue when every tool failed and response claims fake success
    if (/\b(successfully completed|done!|everything worked)\b/i.test(text)) {
      issues.push('Response claimed completion despite unresolved tool verification failures.');
    }
  }

  const totalVerifications = params.verifications.length;
  const passRate = totalVerifications > 0 ? passedChecks.length / totalVerifications : 1;
  const issuePenalty = issues.length * 0.35;
  const score = Math.max(0, Math.min(1, Number((passRate - issuePenalty).toFixed(2))));

  return {
    passed: issues.length === 0 && (totalVerifications === 0 || passRate >= 0.5 || !text.includes('successfully')),
    score,
    issues,
  };
}

export function saveHarnessCheckpoint(checkpoint: HarnessCheckpoint): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = listHarnessCheckpoints().filter((c) => c.id !== checkpoint.id);
    const next = [checkpoint, ...existing].slice(0, MAX_CHECKPOINTS);
    window.localStorage.setItem(CHECKPOINT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota exceptions gracefully
  }
}

export function listHarnessCheckpoints(): HarnessCheckpoint[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHECKPOINT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HarnessCheckpoint[]) : [];
  } catch {
    return [];
  }
}

export function loadLatestCheckpointForSession(sessionId: string): HarnessCheckpoint | null {
  return listHarnessCheckpoints().find((c) => c.sessionId === sessionId) || null;
}

export function clearHarnessCheckpoint(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    const next = listHarnessCheckpoints().filter((c) => c.id !== id);
    window.localStorage.setItem(CHECKPOINT_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}
