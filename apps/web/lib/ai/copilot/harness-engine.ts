/**
 * MUXARO Copilot — Controlled Agent Harness Engine (Parts 7, 8, 9, 10, & 11)
 *
 * Implements the bounded execution runtime:
 *  - Explicit Task State Machine with enforced transition guards
 *  - Structured Plan Validator (registered tools, Zod schemas, dependency graph, budget)
 *  - Deterministic Permission & Policy Gate (enforced outside the model)
 *  - Step-by-Step Execution with Idempotency, Cancellation, Retry, & Output Verification
 *  - Grounded Completion Predicate & Honest Partial/Failure Reporting
 */

import type { CopilotMemoryService } from './memory-service.ts';
import {
  CopilotConflictError,
  type ICopilotPersistenceStore,
} from './persistence-store.ts';
import {
  getRegisteredTool,
  type AuthorizedExecutionContext,
  type ToolExecutionOutcome,
} from './tool-contracts.ts';
import type {
  CompiledContextPackage,
  CopilotApproval,
  CopilotExecutionTrace,
  CopilotTask,
  CopilotTaskStep,
  TaskSpecification,
  TaskStatus,
} from './types.ts';

export interface ProposedPlanStep {
  purpose: string;
  toolId: string;
  input: Record<string, unknown>;
  dependsOnIndexes?: number[];
  expectedOutputType?: string;
}

export interface HarnessActivityEvent {
  ts: number;
  phase: TaskStatus;
  stepId?: string;
  toolId?: string;
  message: string;
}

export interface HarnessRunOptions {
  userId: string;
  conversationId: string;
  projectId?: string;
  initiatingMessageId: string;
  requestId: string;
  idempotencyKey: string;
  context: CompiledContextPackage;
  spec: TaskSpecification;
  proposedSteps: ProposedPlanStep[];
  permissions?: Partial<AuthorizedExecutionContext['permissions']>;
  maxSteps?: number;
  memoryEnabled?: boolean;
  simulatePdfRenderFailure?: boolean;
  externalExecutor?: AuthorizedExecutionContext['externalExecutor'];
  signal?: AbortSignal;
  onActivity?: (evt: HarnessActivityEvent) => void;
}

export interface HarnessExecutionResult {
  task: CopilotTask;
  steps: CopilotTaskStep[];
  approvals: CopilotApproval[];
  trace: CopilotExecutionTrace;
  groundedAnswer: string;
  verifiedArtifacts: Array<{
    artifactId: string;
    revision: number;
    filename: string;
    mediaType: string;
  }>;
}

const DEFAULT_PERMISSIONS: AuthorizedExecutionContext['permissions'] = {
  allowLocalArtifacts: true,
  allowMemoryWrite: true,
  allowDestructiveLocal: true,
  allowExternalNetwork: true,
  allowExternalSideEffect: false,
};

export class CopilotHarnessEngine {
  private store: ICopilotPersistenceStore;
  private memoryService: CopilotMemoryService;

  constructor(store: ICopilotPersistenceStore, memoryService: CopilotMemoryService) {
    this.store = store;
    this.memoryService = memoryService;
  }

  private emit(
    onActivity: HarnessRunOptions['onActivity'],
    phase: TaskStatus,
    message: string,
    extra?: { stepId?: string; toolId?: string }
  ) {
    onActivity?.({ ts: Date.now(), phase, message, ...extra });
  }

  /**
   * Validates every proposed step against the canonical registry, Zod input schemas,
   * dependency DAG, resource budget, and security policy BEFORE execution.
   */
  public validatePlan(params: {
    taskId: string;
    proposedSteps: ProposedPlanStep[];
    permissions: AuthorizedExecutionContext['permissions'];
    contextTainted: boolean;
    maxSteps: number;
  }): { valid: boolean; errors: string[]; builtSteps: CopilotTaskStep[] } {
    const errors: string[] = [];
    const builtSteps: CopilotTaskStep[] = [];

    if (params.proposedSteps.length > params.maxSteps) {
      errors.push(`Plan exceeds maximum allowed steps (${params.proposedSteps.length} > ${params.maxSteps}).`);
      return { valid: false, errors, builtSteps };
    }

    for (let idx = 0; idx < params.proposedSteps.length; idx += 1) {
      const rawStep = params.proposedSteps[idx];
      const tool = getRegisteredTool(rawStep.toolId);
      if (!tool) {
        errors.push(`Step ${idx + 1}: Tool "${rawStep.toolId}" is not registered.`);
        continue;
      }

      // Permission boundary checks outside the model
      if (tool.sideEffectKind === 'external_side_effect' && !params.permissions.allowExternalSideEffect) {
        errors.push(`Step ${idx + 1}: External side-effect tool "${tool.id}" is not permitted.`);
        continue;
      }
      if (tool.sideEffectKind === 'external_network' && !params.permissions.allowExternalNetwork) {
        errors.push(`Step ${idx + 1}: External network tool "${tool.id}" is disabled.`);
        continue;
      }
      if (tool.sideEffectKind === 'destructive_local' && !params.permissions.allowDestructiveLocal) {
        errors.push(`Step ${idx + 1}: Destructive local tool "${tool.id}" is disabled.`);
        continue;
      }

      // Zod runtime input schema validation
      const parsed = tool.inputSchema.safeParse(rawStep.input);
      if (!parsed.success) {
        errors.push(
          `Step ${idx + 1} (${tool.id}) invalid input: ${parsed.error.issues
            .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
            .join('; ')}`
        );
        continue;
      }

      const stepId = `step_${params.taskId}_${idx + 1}`;
      const depIds = (rawStep.dependsOnIndexes || [])
        .filter((d) => d >= 0 && d < idx)
        .map((d) => `step_${params.taskId}_${d + 1}`);

      const needsApproval =
        tool.requiresApprovalByDefault ||
        tool.riskLevel === 'high' ||
        tool.riskLevel === 'critical' ||
        (params.contextTainted &&
          (tool.sideEffectKind === 'destructive_local' ||
            tool.sideEffectKind === 'external_side_effect'));

      builtSteps.push({
        id: stepId,
        taskId: params.taskId,
        stepIndex: idx,
        purpose: rawStep.purpose,
        toolId: tool.id,
        validatedInput: parsed.data as Record<string, unknown>,
        inputProvenance: 'recorded_message',
        expectedOutputType: rawStep.expectedOutputType,
        dependsOnStepIds: depIds,
        riskLevel: tool.riskLevel,
        sideEffectKind: tool.sideEffectKind,
        requiresApproval: needsApproval,
        timeoutMs: tool.timeoutMs,
        maxRetries: tool.maxRetries,
        attemptCount: 0,
        idempotencyKey: `${params.taskId}:s${idx + 1}:${tool.id}`,
        status: needsApproval ? 'awaiting_approval' : 'pending',
        outputArtifactIds: [],
        verificationChecks: [],
      });
    }

    return { valid: errors.length === 0, errors, builtSteps };
  }

  /**
   * Executes a full task from specification & plan validation through verified completion.
   */
  async executeTask(opts: HarnessRunOptions): Promise<HarnessExecutionResult> {
    const tStart = Date.now();

    // Idempotency deduplication (Part 8 Step 1 & Part 17 Test 9)
    const existing = await this.store.findTaskByIdempotencyKey(
      opts.userId,
      opts.conversationId,
      opts.idempotencyKey
    );
    if (existing) {
      const traces = await this.store.listTraces(opts.userId, opts.conversationId);
      const existingTrace = traces.find((tr) => tr.taskId === existing.task.id) || {
        id: `tr_dedup_${Date.now()}`,
        taskId: existing.task.id,
        ownerUserId: opts.userId,
        conversationId: opts.conversationId,
        contextSelection: opts.context.diagnostics,
        selectedTools: existing.steps.map((s) => s.toolId),
        steps: [],
        approvals: [],
        finalStatus: existing.task.status,
        totalDurationMs: 0,
        createdAt: Date.now(),
      };
      const verifiedArtifacts = await this.collectVerifiedArtifacts(opts.userId, existing.task.resultArtifactIds);
      return {
        task: existing.task,
        steps: existing.steps,
        approvals: [],
        trace: existingTrace,
        groundedAnswer: this.buildGroundedResponse(existing.task, existing.steps, verifiedArtifacts),
        verifiedArtifacts,
      };
    }

    const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const permissions = { ...DEFAULT_PERMISSIONS, ...(opts.permissions || {}) };
    const maxSteps = opts.maxSteps ?? 10;

    this.emit(opts.onActivity, 'planning', 'Validating structured execution plan...');
    const validation = this.validatePlan({
      taskId,
      proposedSteps: opts.proposedSteps,
      permissions,
      contextTainted: false,
      maxSteps,
    });

    const initialTask: CopilotTask = {
      id: taskId,
      ownerUserId: opts.userId,
      conversationId: opts.conversationId,
      projectId: opts.projectId,
      initiatingMessageId: opts.initiatingMessageId,
      idempotencyKey: opts.idempotencyKey,
      status: validation.valid ? 'planning' : 'failed',
      spec: opts.spec,
      activeArtifactId: opts.context.activeArtifact?.artifact.id,
      baseArtifactRevision: opts.context.activeArtifact?.latestRevision.revision,
      resultArtifactIds: [],
      cancelRequested: false,
      errorCode: validation.valid ? undefined : 'PLAN_VALIDATION_FAILED',
      errorMessage: validation.valid ? undefined : validation.errors.join(' | '),
      totalTokensUsed: 0,
      toolCallCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      completedAt: validation.valid ? undefined : Date.now(),
    };

    const { task, steps } = await this.store.createTask(initialTask, validation.builtSteps);

    if (!validation.valid) {
      const trace = await this.recordTrace(opts, task, steps, [], Date.now() - tStart);
      return {
        task,
        steps,
        approvals: [],
        trace,
        groundedAnswer: `Unable to validate task plan: ${validation.errors.join(' ')}`,
        verifiedArtifacts: [],
      };
    }

    return await this.runCreatedTask({
      task,
      steps,
      opts,
      permissions,
      tStart,
    });
  }

  /**
   * Resumes a paused, interrupted, or approved task without duplicating completed steps.
   */
  async resumeTask(params: {
    userId: string;
    taskId: string;
    opts: Omit<HarnessRunOptions, 'idempotencyKey' | 'spec' | 'proposedSteps'>;
  }): Promise<HarnessExecutionResult> {
    const loaded = await this.store.getTask(params.userId, params.taskId);
    if (!loaded) {
      throw new Error(`Task ${params.taskId} not found.`);
    }
    const permissions = { ...DEFAULT_PERMISSIONS, ...(params.opts.permissions || {}) };
    return await this.runCreatedTask({
      task: loaded.task,
      steps: loaded.steps,
      opts: {
        ...params.opts,
        idempotencyKey: loaded.task.idempotencyKey,
        spec: loaded.task.spec,
        proposedSteps: [],
      },
      permissions,
      tStart: Date.now(),
    });
  }

  private async runCreatedTask(params: {
    task: CopilotTask;
    steps: CopilotTaskStep[];
    opts: HarnessRunOptions;
    permissions: AuthorizedExecutionContext['permissions'];
    tStart: number;
  }): Promise<HarnessExecutionResult> {
    let task = params.task;
    const steps = params.steps;
    const approvals: CopilotApproval[] = [];
    const resultArtifactIds = new Set<string>(task.resultArtifactIds || []);
    let contextTainted = false;
    const taintSources: string[] = [];

    if (task.status === 'planning' || task.status === 'awaiting_approval' || task.status === 'blocked') {
      task = (await this.store.updateTask(task.ownerUserId, task.id, { status: 'ready' }))!;
    }

    if (steps.length === 0) {
      task = (await this.store.updateTask(task.ownerUserId, task.id, { status: 'executing' }))!;
      task = (await this.store.updateTask(task.ownerUserId, task.id, { status: 'verifying' }))!;
      task = (await this.store.updateTask(task.ownerUserId, task.id, {
        status: 'completed',
        completedAt: Date.now(),
      }))!;
      const trace = await this.recordTrace(params.opts, task, steps, approvals, Date.now() - params.tStart);
      return {
        task,
        steps,
        approvals,
        trace,
        groundedAnswer: 'No external tool steps were required.',
        verifiedArtifacts: [],
      };
    }

    task = (await this.store.updateTask(task.ownerUserId, task.id, { status: 'executing' }))!;

    // Track step-produced artifacts so downstream steps (e.g. doc.create -> doc.render_pdf) bind automatically
    let lastCreatedDocArtifactId = task.activeArtifactId;
    let lastCreatedDocRevision = task.baseArtifactRevision;

    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];

      // Skip already completed verified steps on task resumption (idempotency!)
      if (step.status === 'completed' && step.verificationPassed) {
        if (step.outputArtifactIds.length > 0) {
          step.outputArtifactIds.forEach((aid) => resultArtifactIds.add(aid));
          lastCreatedDocArtifactId = step.outputArtifactIds[0];
        }
        continue;
      }

      // 1. Check persisted or signal cancellation
      const freshTask = await this.store.getTask(task.ownerUserId, task.id);
      if (freshTask?.task.cancelRequested || params.opts.signal?.aborted) {
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, { status: 'cancelled' });
        step.status = 'cancelled';
        task = (await this.store.updateTask(task.ownerUserId, task.id, {
          status: 'cancelled',
          errorCode: 'TASK_CANCELLED',
          errorMessage: 'Task cancelled by user or signal.',
          completedAt: Date.now(),
        }))!;
        this.emit(params.opts.onActivity, 'cancelled', 'Task cancelled; remaining steps halted.');
        const trace = await this.recordTrace(params.opts, task, steps, approvals, Date.now() - params.tStart);
        const verifiedArtifacts = await this.collectVerifiedArtifacts(task.ownerUserId, Array.from(resultArtifactIds));
        return {
          task,
          steps,
          approvals,
          trace,
          groundedAnswer: this.buildGroundedResponse(task, steps, verifiedArtifacts),
          verifiedArtifacts,
        };
      }

      // 2. Check dependencies
      const failedDep = step.dependsOnStepIds.find((depId) => {
        const dep = steps.find((s) => s.id === depId);
        return !dep || dep.status !== 'completed' || !dep.verificationPassed;
      });
      if (failedDep) {
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
          status: 'skipped',
          errorCode: 'DEPENDENCY_NOT_SATISFIED',
          errorMessage: `Skipped because prerequisite step ${failedDep} did not complete cleanly.`,
        });
        step.status = 'skipped';
        step.errorCode = 'DEPENDENCY_NOT_SATISFIED';
        continue;
      }

      // 3. Approval check (explicit or escalated due to untrusted taint)
      const tool = getRegisteredTool(step.toolId);
      if (!tool) {
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
          status: 'failed',
          errorCode: 'UNKNOWN_TOOL',
          errorMessage: `Tool ${step.toolId} is not registered.`,
        });
        step.status = 'failed';
        continue;
      }

      const taintedEscalation =
        contextTainted &&
        (tool.sideEffectKind === 'destructive_local' || tool.sideEffectKind === 'external_side_effect');

      if ((step.requiresApproval || taintedEscalation) && !step.approvalId) {
        const reason = taintedEscalation
          ? `Untrusted content (${taintSources.join(', ')}) is active in context; explicit approval required for "${tool.id}".`
          : `Approval required for "${tool.id}" (${tool.riskLevel} risk).`;
        const approval = await this.store.createApproval({
          id: `apr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          taskId: task.id,
          stepId: step.id,
          ownerUserId: task.ownerUserId,
          toolId: tool.id,
          reason,
          proposedInputRedacted: step.validatedInput,
          status: 'pending',
          createdAt: Date.now(),
        });
        approvals.push(approval);
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
          status: 'awaiting_approval',
          approvalId: approval.id,
        });
        task = (await this.store.updateTask(task.ownerUserId, task.id, { status: 'awaiting_approval' }))!;
        this.emit(params.opts.onActivity, 'awaiting_approval', reason, { stepId: step.id, toolId: tool.id });
        const trace = await this.recordTrace(params.opts, task, steps, approvals, Date.now() - params.tStart);
        const verifiedArtifacts = await this.collectVerifiedArtifacts(task.ownerUserId, Array.from(resultArtifactIds));
        return {
          task,
          steps,
          approvals,
          trace,
          groundedAnswer: `Paused awaiting your approval for **${tool.id}**: ${reason}`,
          verifiedArtifacts,
        };
      }

      // Bind dynamic artifactId / expectedBaseRevision from prior step if placeholder '$ACTIVE_ARTIFACT' used
      const resolvedInput: Record<string, unknown> = { ...step.validatedInput };
      if (resolvedInput.artifactId === '$ACTIVE_ARTIFACT' && lastCreatedDocArtifactId) {
        resolvedInput.artifactId = lastCreatedDocArtifactId;
      }
      if (resolvedInput.expectedBaseRevision === -1 && typeof lastCreatedDocRevision === 'number') {
        resolvedInput.expectedBaseRevision = lastCreatedDocRevision;
      }

      // 4. Revalidate input schema
      const revalidated = tool.inputSchema.safeParse(resolvedInput);
      if (!revalidated.success) {
        const msg = revalidated.error.issues.map((e) => e.message).join('; ');
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
          status: 'failed',
          errorCode: 'INPUT_VALIDATION_ERROR',
          errorMessage: msg,
        });
        step.status = 'failed';
        step.errorCode = 'INPUT_VALIDATION_ERROR';
        step.errorMessage = msg;
        continue;
      }

      // 5. Execute step with bounded retries for transient errors
      this.emit(params.opts.onActivity, 'executing', `Executing ${tool.id}: ${step.purpose}`, {
        stepId: step.id,
        toolId: tool.id,
      });

      const startedAt = Date.now();
      await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
        status: 'running',
        startedAt,
      });
      step.status = 'running';
      step.startedAt = startedAt;

      let outcome: ToolExecutionOutcome | null = null;
      const maxAttempts = 1 + (tool.retryable ? tool.maxRetries : 0);

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        step.attemptCount = attempt;
        task.toolCallCount += 1;

        const ctx: AuthorizedExecutionContext = {
          userId: task.ownerUserId,
          conversationId: task.conversationId,
          projectId: task.projectId,
          taskId: task.id,
          requestId: params.opts.requestId,
          initiatingMessageId: task.initiatingMessageId,
          toolCallId: `${step.id}_a${attempt}`,
          memoryEnabled: params.opts.memoryEnabled !== false,
          contextTainted,
          taintSources,
          permissions: params.permissions,
          signal: params.opts.signal,
          store: this.store,
          memoryService: this.memoryService,
          simulatePdfRenderFailure: params.opts.simulatePdfRenderFailure,
          externalExecutor: params.opts.externalExecutor,
        };

        try {
          outcome = await tool.execute(revalidated.data, ctx);
        } catch (err) {
          if (err instanceof CopilotConflictError) {
            outcome = {
              ok: false,
              toolId: tool.id,
              executionId: `err_${Date.now()}`,
              summary: err.message,
              verification: { passed: false, checks: [{ name: 'optimistic_concurrency', passed: false, detail: err.message }] },
              errorCode: 'REVISION_CONFLICT',
              errorMessage: err.message,
              retryable: false,
            };
          } else {
            const msg = err instanceof Error ? err.message : String(err);
            outcome = {
              ok: false,
              toolId: tool.id,
              executionId: `err_${Date.now()}`,
              summary: `Tool error: ${msg}`,
              verification: { passed: false, checks: [] },
              errorCode: 'TOOL_EXCEPTION',
              errorMessage: msg,
              retryable: false,
            };
          }
        }

        if (outcome.ok || !outcome.retryable || attempt >= maxAttempts) {
          break;
        }
        await new Promise((r) => setTimeout(r, 120 * attempt));
      }

      // 6. Validate tool output schema + verification predicate
      const parsedOut = tool.outputSchema.safeParse(outcome);
      const outputValid = Boolean(parsedOut.success && outcome && outcome.ok && outcome.verification.passed);

      if (outcome?.taintSource && outcome.taintSource !== 'trusted_user') {
        contextTainted = true;
        taintSources.push(outcome.taintSource);
      }

      const stepOutIds = (outcome?.outputs || []).map((o) => o.artifactId);
      stepOutIds.forEach((aid) => resultArtifactIds.add(aid));

      if (outputValid && outcome) {
        if (tool.id === 'doc.create' || tool.id === 'doc.edit' || tool.id === 'doc.summarize_or_flashcards') {
          if (outcome.outputs?.[0]) {
            lastCreatedDocArtifactId = outcome.outputs[0].artifactId;
            lastCreatedDocRevision = outcome.outputs[0].revision;
          }
        }
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
          status: 'completed',
          attemptCount: step.attemptCount,
          outputSummary: outcome.summary,
          outputArtifactIds: stepOutIds,
          verificationPassed: true,
          verificationChecks: outcome.verification.checks,
          completedAt: Date.now(),
        });
        step.status = 'completed';
        step.outputSummary = outcome.summary;
        step.outputArtifactIds = stepOutIds;
        step.verificationPassed = true;
        step.verificationChecks = outcome.verification.checks;
        step.completedAt = Date.now();
      } else {
        await this.store.updateTaskStep(task.ownerUserId, task.id, step.id, {
          status: 'failed',
          attemptCount: step.attemptCount,
          outputSummary: outcome?.summary || 'Output validation failed.',
          verificationPassed: false,
          verificationChecks: outcome?.verification.checks || [],
          errorCode: outcome?.errorCode || 'OUTPUT_VERIFICATION_FAILED',
          errorMessage: outcome?.errorMessage || outcome?.summary || 'Tool output did not pass verification.',
          completedAt: Date.now(),
        });
        step.status = 'failed';
        step.outputSummary = outcome?.summary;
        step.verificationPassed = false;
        step.verificationChecks = outcome?.verification.checks || [];
        step.errorCode = outcome?.errorCode || 'OUTPUT_VERIFICATION_FAILED';
        step.errorMessage = outcome?.errorMessage || outcome?.summary;
        step.completedAt = Date.now();
      }
    }

    // 7. Final Completion Verification Gate (Part 8 Step 12)
    task = (await this.store.updateTask(task.ownerUserId, task.id, {
      status: 'verifying',
      resultArtifactIds: Array.from(resultArtifactIds),
      toolCallCount: task.toolCallCount,
    }))!;
    this.emit(params.opts.onActivity, 'verifying', 'Verifying goal requirements and produced artifacts...');

    const completedSteps = steps.filter((s) => s.status === 'completed' && s.verificationPassed);
    const failedSteps = steps.filter((s) => s.status === 'failed' || s.status === 'skipped');

    let finalStatus: TaskStatus;
    if (failedSteps.length === 0 && completedSteps.length === steps.length) {
      finalStatus = 'completed';
    } else if (completedSteps.length > 0 && failedSteps.length > 0) {
      finalStatus = 'partially_completed';
    } else {
      finalStatus = 'failed';
    }

    const firstFailure = steps.find((s) => s.status === 'failed');
    task = (await this.store.updateTask(task.ownerUserId, task.id, {
      status: finalStatus,
      resultArtifactIds: Array.from(resultArtifactIds),
      errorCode: firstFailure?.errorCode,
      errorMessage: firstFailure?.errorMessage,
      completedAt: Date.now(),
    }))!;

    // Update Layer B Working Context atomically from verified task state
    const activeArt = lastCreatedDocArtifactId
      ? await this.store.getArtifact(task.ownerUserId, lastCreatedDocArtifactId)
      : params.opts.context.activeArtifact;

    await this.store.saveWorkingContext(task.ownerUserId, {
      conversationId: task.conversationId,
      projectId: task.projectId,
      activeTaskId: task.id,
      goal: task.spec.goal,
      activeArtifactId: activeArt?.artifact.id,
      activeArtifactRevision: activeArt?.latestRevision.revision,
      requiredOutputs: task.spec.expectedOutputs.map((o) => o.mediaType),
      constraints: task.spec.constraints.custom,
      completedSteps: completedSteps.map((s) => s.purpose),
      pendingSteps: failedSteps.map((s) => s.purpose),
      blockers: firstFailure?.errorMessage ? [firstFailure.errorMessage] : [],
      status: finalStatus,
      updatedAt: Date.now(),
    });

    const verifiedArtifacts = await this.collectVerifiedArtifacts(task.ownerUserId, Array.from(resultArtifactIds));
    const trace = await this.recordTrace(params.opts, task, steps, approvals, Date.now() - params.tStart);
    const groundedAnswer = this.buildGroundedResponse(task, steps, verifiedArtifacts);

    this.emit(params.opts.onActivity, finalStatus, groundedAnswer.slice(0, 140));

    return {
      task,
      steps,
      approvals,
      trace,
      groundedAnswer,
      verifiedArtifacts,
    };
  }

  private async collectVerifiedArtifacts(
    userId: string,
    artifactIds: string[]
  ): Promise<HarnessExecutionResult['verifiedArtifacts']> {
    const out: HarnessExecutionResult['verifiedArtifacts'] = [];
    for (const id of artifactIds) {
      const loaded = await this.store.getArtifact(userId, id).catch(() => null);
      if (loaded && loaded.latestRevision.verification?.passed) {
        out.push({
          artifactId: loaded.artifact.id,
          revision: loaded.latestRevision.revision,
          filename: loaded.latestRevision.filename,
          mediaType: loaded.latestRevision.mediaType,
        });
      }
    }
    return out;
  }

  private async recordTrace(
    opts: HarnessRunOptions,
    task: CopilotTask,
    steps: CopilotTaskStep[],
    approvals: CopilotApproval[],
    durationMs: number
  ): Promise<CopilotExecutionTrace> {
    return await this.store.saveTrace({
      id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      taskId: task.id,
      ownerUserId: task.ownerUserId,
      conversationId: task.conversationId,
      contextSelection: opts.context.diagnostics,
      selectedTools: steps.map((s) => s.toolId),
      steps: steps.map((s) => ({
        stepId: s.id,
        toolId: s.toolId,
        status: s.status,
        attemptCount: s.attemptCount,
        durationMs: s.completedAt && s.startedAt ? Math.max(0, s.completedAt - s.startedAt) : 0,
        verificationPassed: Boolean(s.verificationPassed),
        errorCode: s.errorCode,
      })),
      approvals: approvals.map((a) => ({ approvalId: a.id, toolId: a.toolId, status: a.status })),
      finalStatus: task.status,
      totalDurationMs: durationMs,
      createdAt: Date.now(),
    });
  }

  /**
   * Builds an evidence-grounded response strictly from verified task/step/artifact state.
   * Never reports a failed or partial run as fully completed.
   */
  public buildGroundedResponse(
    task: CopilotTask,
    steps: CopilotTaskStep[],
    verifiedArtifacts: HarnessExecutionResult['verifiedArtifacts']
  ): string {
    if (task.status === 'cancelled') {
      const done = steps.filter((s) => s.status === 'completed');
      return done.length
        ? `Task was cancelled. Completed before cancellation: ${done.map((s) => s.outputSummary || s.purpose).join(' ')}`
        : 'Task was cancelled before executing any steps.';
    }

    if (task.status === 'failed') {
      const errs = steps
        .filter((s) => s.status === 'failed')
        .map((s) => `- **${s.toolId}** failed (${s.errorCode || 'ERROR'}): ${s.errorMessage || s.outputSummary}`);
      return [
        `Task could not be completed (${task.errorCode || 'FAILED'}).`,
        ...(errs.length ? errs : task.errorMessage ? [`- ${task.errorMessage}`] : []),
      ].join('\n');
    }

    if (task.status === 'partially_completed') {
      const doneLines = steps
        .filter((s) => s.status === 'completed')
        .map((s) => `- Completed: ${s.outputSummary || s.purpose}`);
      const failLines = steps
        .filter((s) => s.status === 'failed' || s.status === 'skipped')
        .map((s) => `- Failed/Incomplete (${s.toolId} [${s.errorCode || 'ERROR'}]): ${s.errorMessage || s.outputSummary || s.status}`);
      return [
        `Task **partially completed** — some required steps did not succeed:`,
        ...doneLines,
        ...failLines,
      ].join('\n');
    }

    const stepSummaries = steps
      .filter((s) => s.status === 'completed' && s.outputSummary)
      .map((s) => s.outputSummary!);
    const artifactLines = verifiedArtifacts.map(
      (a) => `- Verified artifact: **${a.filename}** (\`${a.mediaType}\`, revision ${a.revision}, ID \`${a.artifactId}\`)`
    );

    return [
      ...stepSummaries,
      ...(artifactLines.length ? ['', ...artifactLines] : []),
    ].join('\n');
  }
}
