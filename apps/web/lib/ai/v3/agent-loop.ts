import type { ChatToolCall, ChatToolDef, NormalizedChatMessage } from '../server/provider-adapters.ts';
import { AgentEventStream } from './event-stream.ts';
import {
  canonicalCallSignature,
  deriveInitialPlanChecklist,
  evaluateFinalResponseQuality,
  evaluateToolPostcondition,
  hasVerifiedFileOperationEvidence,
  requiresVerifiedFileOperation,
  saveHarnessCheckpoint,
  synthesizeReflexionLesson,
  type HarnessPhase,
  type HarnessPlanItem,
  type HarnessTelemetrySummary,
  type HarnessVerificationRecord,
} from './agent-harness.ts';

export interface ReActTurnResponse {
  text: string;
  reasoning?: string;
  toolCalls?: ChatToolCall[];
  engineLabel?: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface ReActToolOutcome {
  ok: boolean;
  observation: string;
  taintSource: 'trusted_user' | 'untrusted_doc' | 'untrusted_web' | 'untrusted_mcp';
  requiresApprovalReason?: string;
}

export interface ReActLoopResult {
  finalText: string;
  reasoningSteps: string[];
  events: ReturnType<AgentEventStream['getAll']>;
  tainted: boolean;
  haltedForApproval?: {
    toolName: string;
    args: Record<string, unknown>;
    reason: string;
  };
  turnsUsed: number;
  engineLabel?: string;
  harnessState: HarnessTelemetrySummary;
}

interface ReActModelTurnArgs {
  systemPrompt: string;
  messages: NormalizedChatMessage[];
  tools: ChatToolDef[];
  onToken?: (partial: string) => void;
  signal?: AbortSignal;
}

/**
 * Bounded Plan-Execute-Observe-Verify ReAct kernel cleanly decoupled from transport.
 * Works identically across WebGPU, Desktop Ollama/LM Studio, Cloud BYOK SSE, and deterministic tests.
 */
export async function runBoundedReActLoop(params: {
  userInput: string;
  fileNames?: string[];
  sessionId?: string;
  systemPrompt: string;
  tools: ChatToolDef[];
  priorMessages?: NormalizedChatMessage[];
  maxTurns?: number;
  maxConsecutiveErrors?: number;
  modelTurn: (args: {
    systemPrompt: string;
    messages: NormalizedChatMessage[];
    tools: ChatToolDef[];
    onToken?: (partial: string) => void;
    signal?: AbortSignal;
  }) => Promise<ReActTurnResponse>;
  executeTool: (
    toolName: string,
    args: Record<string, unknown>,
    stream: AgentEventStream
  ) => Promise<ReActToolOutcome>;
  checkApprovalRequired?: (
    toolName: string,
    args: Record<string, unknown>,
    contextTainted: boolean
  ) => string | null;
  onToken?: (partialText: string) => void;
  onStepTrace?: (label: string) => void;
  onHarnessUpdate?: (snapshot: HarnessTelemetrySummary) => void;
  signal?: AbortSignal;
  /** Hard wall-clock budget for one bounded agent run. */
  maxRuntimeMs?: number;
  /** Per-model-turn budget. The parent abort signal still wins immediately. */
  modelTimeoutMs?: number;
}): Promise<ReActLoopResult> {
  const maxTurns = Math.min(16, Math.max(1, params.maxTurns || 8));
  const maxErrs = params.maxConsecutiveErrors || 3;
  const startedAt = Date.now();
  const maxRuntimeMs = Math.max(10_000, params.maxRuntimeMs ?? 120_000);
  const modelTimeoutMs = Math.max(2_000, params.modelTimeoutMs ?? 45_000);
  const stream = new AgentEventStream();
  const checkpointId = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Plan-and-Solve initialization (Anthropic outer harness checklist)
  const planItems: HarnessPlanItem[] = deriveInitialPlanChecklist(params.userInput, params.fileNames);
  const reflexionLessons: string[] = [];
  const verifications: HarnessVerificationRecord[] = [];
  const seenCallCounts = new Map<string, number>();
  let phase: HarnessPhase = 'planning';
  let stagnationBlockedCount = 0;
  let refinedOnce = false;
  let modelTurns = 0;
  let modelTurnMs = 0;
  let toolCalls = 0;
  let toolExecutionMs = 0;
  let timeoutCount = 0;

  const metrics = () => ({
    elapsedMs: Math.max(0, Date.now() - startedAt),
    modelTurns,
    modelTurnMs,
    toolCalls,
    toolExecutionMs,
    timeoutCount,
  });

  const emitHarness = (nextPhase: HarnessPhase, detail: string) => {
    phase = nextPhase;
    stream.append({ kind: 'harness_phase', phase: nextPhase, detail });
    const snap: HarnessTelemetrySummary = {
      phase,
      planItems: planItems.map((p) => ({ ...p })),
      reflexionLessons: [...reflexionLessons],
      verifications: [...verifications],
      qualityScore:
        verifications.length > 0
          ? Number(
              (verifications.filter((v) => v.passed).length / verifications.length).toFixed(2)
            )
          : 1,
      stagnationBlockedCount,
      checkpointId,
      metrics: metrics(),
    };
    params.onHarnessUpdate?.(snap);
    return snap;
  };

  // Seed prior concise turn history BEFORE appending current turn to keep prompt prefix cache-friendly
  const prior = (params.priorMessages || []).slice(-8);
  stream.append({
    kind: 'user_turn',
    text: params.userInput,
    fileNames: params.fileNames,
  });
  stream.append({ kind: 'plan_update', items: planItems });
  emitHarness('planning', `Initialized ${planItems.length}-step verification checklist.`);

  const reasoningSteps: string[] = [];
  let consecutiveErrors = 0;
  let lastEngineLabel: string | undefined;
  let finalText = '';

  for (let turn = 1; turn <= maxTurns; turn += 1) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (Date.now() - startedAt >= maxRuntimeMs) {
      const budgetSnap = emitHarness('failed_budget', `Stopped at the ${maxRuntimeMs}ms run budget.`);
      return {
        finalText: `Stopped safely after reaching the ${maxRuntimeMs}ms agent-run budget. Review the verified steps and continue when ready.`,
        reasoningSteps,
        events: stream.getAll(),
        tainted: stream.tainted,
        turnsUsed: turn - 1,
        engineLabel: lastEngineLabel,
        harnessState: budgetSnap,
      };
    }

    emitHarness('executing', `Executing reasoning turn ${turn}/${maxTurns}…`);
    const activeMessages: NormalizedChatMessage[] = [...prior, ...stream.toChatMessages()];
    const turnController = new AbortController();
    let timedOut = false;
    const parentAbort = () => turnController.abort(params.signal?.reason);
    if (params.signal?.aborted) parentAbort();
    else params.signal?.addEventListener('abort', parentAbort, { once: true });
    const remainingMs = Math.max(1, maxRuntimeMs - (Date.now() - startedAt));
    const timeoutMs = Math.min(modelTimeoutMs, remainingMs);
    const timeoutId = setTimeout(() => {
      timedOut = true;
      turnController.abort();
    }, timeoutMs);
    let modelRes: ReActTurnResponse;
    const modelStartedAt = Date.now();
    modelTurns += 1;
    try {
      modelRes = await params.modelTurn({
        systemPrompt: params.systemPrompt,
        messages: activeMessages,
        tools: params.tools,
        onToken: params.onToken,
        signal: turnController.signal,
      } satisfies ReActModelTurnArgs);
    } catch (err) {
      if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (timedOut) timeoutCount += 1;
      const reason = timedOut
        ? `Model turn timed out after ${timeoutMs}ms.`
        : `Model turn failed: ${err instanceof Error ? err.message : String(err)}`;
      consecutiveErrors += 1;
      const lesson = `[Harness] ${reason} No completion is claimed; the run remains bounded and retryable.`;
      reflexionLessons.push(lesson);
      stream.append({ kind: 'reflexion', toolName: 'model_turn', lesson });
      stream.append({ kind: 'verification', ok: false, checkName: 'model_turn', detail: reason });
      params.onStepTrace?.(reason);
      if (consecutiveErrors >= maxErrs || timedOut) {
        const failedSnap = emitHarness('failed_budget', reason);
        return {
          finalText: `${reason} No unverified result was returned.`,
          reasoningSteps,
          events: stream.getAll(),
          tainted: stream.tainted,
          turnsUsed: turn,
          engineLabel: lastEngineLabel,
          harnessState: failedSnap,
        };
      }
      continue;
    } finally {
      clearTimeout(timeoutId);
      params.signal?.removeEventListener('abort', parentAbort);
      modelTurnMs += Math.max(0, Date.now() - modelStartedAt);
    }

    if (modelRes.engineLabel) lastEngineLabel = modelRes.engineLabel;
    if (modelRes.reasoning) reasoningSteps.push(modelRes.reasoning);

    const calls = modelRes.toolCalls || [];
    if (calls.length === 0) {
      finalText = modelRes.text.trim();
      emitHarness('verifying', 'Running final answer postcondition evaluation…');
      const evalGate = evaluateFinalResponseQuality({
        userInput: params.userInput,
        finalText,
        events: stream.getAll(),
        verifications,
        fileNames: params.fileNames,
      });

      const taskNeedsFileEvidence = requiresVerifiedFileOperation(
        params.userInput,
        params.fileNames
      );
      const hasSuccessfulToolResult = hasVerifiedFileOperationEvidence({
        userInput: params.userInput,
        events: stream.getAll(),
        verifications,
      });
      const taskVerified = !taskNeedsFileEvidence || hasSuccessfulToolResult;

      if (!evalGate.passed && !refinedOnce && turn < maxTurns) {
        refinedOnce = true;
        const lesson = `[Self-Refine Evaluator] ${evalGate.issues.join(' ')} Provide an accurate grounded response before finishing.`;
        reflexionLessons.push(lesson);
        stream.append({ kind: 'reflexion', toolName: 'self_evaluator', lesson });
        emitHarness('refining', 'Evaluator requested 1 Self-Refine correction pass.');
        continue;
      }

      // A text-only model response is not proof that every planned action ran.
      // Only close the checklist when the independent final-quality gate passes;
      // unresolved items remain visible to the user instead of becoming green by
      // assertion.
      if (evalGate.passed && taskVerified) {
        planItems.forEach((p) => {
          p.done = true;
        });
      }
      const responseText = taskVerified
        ? finalText
        : `I couldn't complete this file operation because no tool returned a verified result.\n\n${finalText}`;
      stream.append({ kind: 'plan_update', items: planItems });
      stream.append({ kind: 'assistant_final', text: responseText });
      const finalSnap = emitHarness(
        taskVerified ? 'completed' : 'failed_budget',
        taskVerified
          ? 'Verification checks completed.'
          : 'No successful tool result verified the requested file operation.'
      );
      finalSnap.qualityScore = taskVerified ? evalGate.score : 0;
      if (params.sessionId) {
        saveHarnessCheckpoint({
          id: checkpointId,
          sessionId: params.sessionId,
          phase: taskVerified ? 'completed' : 'failed_budget',
          userInput: params.userInput,
          planItems,
          reflexionLessons,
          verifications,
          turnsUsed: turn,
          updatedAt: Date.now(),
        });
      }
      return {
        finalText: responseText,
        reasoningSteps,
        events: stream.getAll(),
        tainted: stream.tainted,
        turnsUsed: turn,
        engineLabel: lastEngineLabel,
        harnessState: finalSnap,
      };
    }

    for (const call of calls) {
      toolCalls += 1;
      const approvalReason = params.checkApprovalRequired?.(
        call.name,
        call.arguments || {},
        stream.tainted
      );
      if (approvalReason) {
        stream.append({ kind: 'hitl_request', toolName: call.name, reason: approvalReason });
        const haltedSnap = emitHarness('halted_hitl', `Paused for approval on ${call.name}.`);
        if (params.sessionId) {
          saveHarnessCheckpoint({
            id: checkpointId,
            sessionId: params.sessionId,
            phase: 'halted_hitl',
            userInput: params.userInput,
            planItems,
            reflexionLessons,
            verifications,
            turnsUsed: turn,
            updatedAt: Date.now(),
          });
        }
        return {
          finalText:
            modelRes.text.trim() ||
            `Approval required before running **${call.name}**: ${approvalReason}`,
          reasoningSteps,
          events: stream.getAll(),
          tainted: stream.tainted,
          haltedForApproval: {
            toolName: call.name,
            args: call.arguments || {},
            reason: approvalReason,
          },
          turnsUsed: turn,
          engineLabel: lastEngineLabel,
          harnessState: haltedSnap,
        };
      }

      // Duplicate / stagnation loop detector
      const sig = canonicalCallSignature(call.name, call.arguments || {});
      const prevHits = seenCallCounts.get(sig) || 0;
      seenCallCounts.set(sig, prevHits + 1);
      if (prevHits >= 1) {
        stagnationBlockedCount += 1;
        const lesson = synthesizeReflexionLesson({
          toolName: call.name,
          observation: 'Duplicate call blocked',
          duplicateDetected: true,
        });
        reflexionLessons.push(lesson);
        stream.append({ kind: 'tool_call', call });
        stream.append({
          kind: 'tool_result',
          callId: call.id,
          toolName: call.name,
          ok: false,
          summary: lesson,
          taintSource: 'trusted_user',
        });
        stream.append({ kind: 'reflexion', toolName: call.name, lesson });
        verifications.push({
          checkName: `${call.name}:stagnation_guard`,
          passed: false,
          detail: 'Intercepted duplicate identical tool invocation.',
          score: 0,
        });
        consecutiveErrors += 1;
        if (consecutiveErrors >= maxErrs) {
          const budgetSnap = emitHarness('failed_budget', 'Stopped on repeated duplicate errors.');
          return {
            finalText: `Stopped after repeated identical attempts of **${call.name}**.\n\n${lesson}`,
            reasoningSteps,
            events: stream.getAll(),
            tainted: stream.tainted,
            turnsUsed: turn,
            engineLabel: lastEngineLabel,
            harnessState: budgetSnap,
          };
        }
        continue;
      }

      stream.append({ kind: 'tool_call', call });
      params.onStepTrace?.(`Running ${call.name}…`);

      const toolStartedAt = Date.now();
      const outcome = await params.executeTool(call.name, call.arguments || {}, stream);
      toolExecutionMs += Math.max(0, Date.now() - toolStartedAt);
      stream.append({
        kind: 'tool_result',
        callId: call.id,
        toolName: call.name,
        ok: outcome.ok,
        summary: outcome.observation,
        taintSource: outcome.taintSource,
      });

      const postCheck = evaluateToolPostcondition(call.name, outcome);
      verifications.push(postCheck);

      if (!outcome.ok || !postCheck.passed) {
        consecutiveErrors += 1;
        const lesson = synthesizeReflexionLesson({
          toolName: call.name,
          observation: outcome.observation,
        });
        reflexionLessons.push(lesson);
        stream.append({ kind: 'reflexion', toolName: call.name, lesson });
        stream.append({
          kind: 'verification',
          ok: false,
          checkName: postCheck.checkName,
          detail: postCheck.detail,
        });
        params.onStepTrace?.(`${call.name} hit an error — reflecting & adjusting…`);
        if (consecutiveErrors >= maxErrs) {
          stream.append({
            kind: 'verification',
            ok: false,
            checkName: 'error_budget',
            detail: `Stopped after ${consecutiveErrors} consecutive tool errors.`,
          });
          const budgetSnap = emitHarness('failed_budget', 'Error budget exhausted.');
          return {
            finalText:
              `Stopped after ${consecutiveErrors} tool failures while trying **${call.name}**:\n\n` +
              `${outcome.observation}`,
            reasoningSteps,
            events: stream.getAll(),
            tainted: stream.tainted,
            turnsUsed: turn,
            engineLabel: lastEngineLabel,
            harnessState: budgetSnap,
          };
        }
      } else {
        consecutiveErrors = 0;
        const pendingItem = planItems.find((p) => !p.done && p.id !== 'p-verify');
        if (pendingItem) pendingItem.done = true;
        stream.append({ kind: 'plan_update', items: planItems });
        stream.append({
          kind: 'verification',
          ok: true,
          checkName: postCheck.checkName,
          detail: postCheck.detail,
        });
        emitHarness('verifying', `Verified ${call.name}: ${postCheck.detail}`);
      }
    }
  }

  const maxSnap = emitHarness('failed_budget', 'Reached maximum step budget.');
  return {
    finalText:
      finalText ||
      'Reached step budget cleanly before final summary. Expand Trace Inspector to inspect all verified tool outputs.',
    reasoningSteps,
    events: stream.getAll(),
    tainted: stream.tainted,
    turnsUsed: maxTurns,
    engineLabel: lastEngineLabel,
    harnessState: maxSnap,
  };
}
