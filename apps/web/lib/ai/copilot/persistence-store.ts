/**
 * MUXARO Copilot — Canonical Persistence Store (Phases 1 & 2)
 * Provides a unified async repository interface for:
 *  - Projects, Conversations, Canonical Messages (Layer A)
 *  - Working Context (Layer B) & Derived Summaries (Layer C)
 *  - Scoped Memories (Layer D)
 *  - Artifacts & Optimistic-Concurrency Revisions
 *  - Tasks, Steps, Approvals & Execution Traces
 *
 * Implementations:
 *  1. InMemoryCopilotStore (deterministic tests & SSR fallback)
 *  2. IndexedDbCopilotStore (browser offline-first persistence surviving refresh)
 *  3. ApiCopilotSyncStore (authenticated backend sync with local IndexedDB cache)
 */

import type {
  ArtifactVerificationReport,
  CanonicalConversation,
  CanonicalMessage,
  CanonicalProject,
  CopilotApproval,
  CopilotArtifact,
  CopilotArtifactRevision,
  CopilotExecutionTrace,
  CopilotTask,
  CopilotTaskStep,
  ScopedMemoryRecord,
  StructuredConversationSummary,
  TaskStatus,
  WorkingContextState,
} from './types.ts';

export class CopilotConflictError extends Error {
  public readonly code = 'REVISION_CONFLICT';
  constructor(message: string) {
    super(message);
    this.name = 'CopilotConflictError';
  }
}

export class CopilotAuthorizationError extends Error {
  public readonly code = 'FORBIDDEN';
  constructor(message: string) {
    super(message);
    this.name = 'CopilotAuthorizationError';
  }
}

export class CopilotInvalidTransitionError extends Error {
  public readonly code = 'INVALID_STATE_TRANSITION';
  constructor(message: string) {
    super(message);
    this.name = 'CopilotInvalidTransitionError';
  }
}

export interface CopilotStoreSnapshot {
  projects: CanonicalProject[];
  conversations: CanonicalConversation[];
  messages: CanonicalMessage[];
  workingContexts: WorkingContextState[];
  summaries: StructuredConversationSummary[];
  memories: ScopedMemoryRecord[];
  artifacts: CopilotArtifact[];
  revisions: CopilotArtifactRevision[];
  tasks: CopilotTask[];
  taskSteps: CopilotTaskStep[];
  approvals: CopilotApproval[];
  traces: CopilotExecutionTrace[];
}

export function createEmptyCopilotSnapshot(): CopilotStoreSnapshot {
  return {
    projects: [],
    conversations: [],
    messages: [],
    workingContexts: [],
    summaries: [],
    memories: [],
    artifacts: [],
    revisions: [],
    tasks: [],
    taskSteps: [],
    approvals: [],
    traces: [],
  };
}

export interface ICopilotPersistenceStore {
  // Projects
  createOrUpdateProject(project: CanonicalProject): Promise<CanonicalProject>;
  getProject(userId: string, projectId: string): Promise<CanonicalProject | null>;
  listProjects(userId: string): Promise<CanonicalProject[]>;

  // Conversations (Layer A)
  createOrUpdateConversation(conv: CanonicalConversation): Promise<CanonicalConversation>;
  getConversation(userId: string, conversationId: string): Promise<CanonicalConversation | null>;
  listConversations(userId: string): Promise<CanonicalConversation[]>;
  deleteConversation(userId: string, conversationId: string): Promise<boolean>;

  // Canonical Messages (Layer A)
  appendMessage(msg: Omit<CanonicalMessage, 'sequenceNumber'> & { sequenceNumber?: number }): Promise<CanonicalMessage>;
  /** Optional atomic bulk append used for cold-start history hydration. */
  appendMessagesBatch?(
    messages: Array<Omit<CanonicalMessage, 'sequenceNumber'> & { sequenceNumber?: number }>
  ): Promise<CanonicalMessage[]>;
  listMessages(
    userId: string,
    conversationId: string,
    opts?: { limit?: number; offset?: number; aroundSequence?: number }
  ): Promise<CanonicalMessage[]>;
  updateMessage(
    userId: string,
    messageId: string,
    patch: Partial<Pick<CanonicalMessage, 'content' | 'contentParts' | 'messageStatus' | 'artifactIds' | 'metadata'>>
  ): Promise<CanonicalMessage | null>;

  // Working Context (Layer B)
  getWorkingContext(userId: string, conversationId: string): Promise<WorkingContextState | null>;
  saveWorkingContext(userId: string, state: WorkingContextState): Promise<WorkingContextState>;

  // Derived Summaries (Layer C)
  getLatestSummary(userId: string, conversationId: string): Promise<StructuredConversationSummary | null>;
  saveSummary(summary: StructuredConversationSummary): Promise<StructuredConversationSummary>;

  // Persistent Scoped Memory (Layer D)
  saveMemory(record: ScopedMemoryRecord): Promise<ScopedMemoryRecord>;
  getMemory(userId: string, memoryId: string): Promise<ScopedMemoryRecord | null>;
  listMemories(
    userId: string,
    opts?: { scopeType?: ScopedMemoryRecord['scopeType']; scopeId?: string; includeInactive?: boolean }
  ): Promise<ScopedMemoryRecord[]>;
  updateMemory(
    userId: string,
    memoryId: string,
    patch: Partial<ScopedMemoryRecord>
  ): Promise<ScopedMemoryRecord | null>;
  deleteMemory(userId: string, memoryId: string): Promise<boolean>;

  // Artifacts & Revisions (with optimistic concurrency)
  createArtifactWithRevision(params: {
    artifact: Omit<CopilotArtifact, 'currentRevision'>;
    revision: Omit<CopilotArtifactRevision, 'revision'>;
  }): Promise<{ artifact: CopilotArtifact; revision: CopilotArtifactRevision }>;
  appendArtifactRevision(params: {
    userId: string;
    artifactId: string;
    expectedBaseRevision: number;
    revision: Omit<CopilotArtifactRevision, 'revision'>;
  }): Promise<{ artifact: CopilotArtifact; revision: CopilotArtifactRevision }>;
  updateRevisionVerification(params: {
    userId: string;
    revisionId: string;
    verification: ArtifactVerificationReport;
    binaryBase64?: string;
    sizeBytes?: number;
    checksumSha256?: string;
  }): Promise<CopilotArtifactRevision | null>;
  getArtifact(userId: string, artifactId: string): Promise<{
    artifact: CopilotArtifact;
    revisions: CopilotArtifactRevision[];
    latestRevision: CopilotArtifactRevision;
  } | null>;
  listConversationArtifacts(userId: string, conversationId: string): Promise<Array<{
    artifact: CopilotArtifact;
    latestRevision: CopilotArtifactRevision;
  }>>;
  listProjectArtifacts?(userId: string, projectId: string): Promise<Array<{
    artifact: CopilotArtifact;
    latestRevision: CopilotArtifactRevision;
  }>>;

  // Tasks, Steps, Approvals & Traces (Phase 2 & 6)
  createTask(task: CopilotTask, steps: CopilotTaskStep[]): Promise<{ task: CopilotTask; steps: CopilotTaskStep[] }>;
  findTaskByIdempotencyKey(userId: string, conversationId: string, idempotencyKey: string): Promise<{
    task: CopilotTask;
    steps: CopilotTaskStep[];
  } | null>;
  getTask(userId: string, taskId: string): Promise<{ task: CopilotTask; steps: CopilotTaskStep[] } | null>;
  listConversationTasks(userId: string, conversationId: string): Promise<CopilotTask[]>;
  updateTask(
    userId: string,
    taskId: string,
    patch: Partial<CopilotTask>
  ): Promise<CopilotTask | null>;
  updateTaskStep(
    userId: string,
    taskId: string,
    stepId: string,
    patch: Partial<CopilotTaskStep>
  ): Promise<CopilotTaskStep | null>;
  createApproval(approval: CopilotApproval): Promise<CopilotApproval>;
  resolveApproval(
    userId: string,
    approvalId: string,
    decision: 'approved' | 'rejected'
  ): Promise<CopilotApproval | null>;
  listPendingApprovals(userId: string, conversationId?: string): Promise<CopilotApproval[]>;
  saveTrace(trace: CopilotExecutionTrace): Promise<CopilotExecutionTrace>;
  listTraces(userId: string, conversationId?: string): Promise<CopilotExecutionTrace[]>;
}

const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, Set<TaskStatus>> = {
  received: new Set(['resolving_context', 'failed', 'cancelled']),
  resolving_context: new Set(['planning', 'blocked', 'failed', 'cancelled']),
  planning: new Set(['ready', 'awaiting_approval', 'blocked', 'failed', 'cancelled']),
  awaiting_approval: new Set(['ready', 'executing', 'blocked', 'cancelled', 'failed']),
  ready: new Set(['executing', 'awaiting_approval', 'blocked', 'cancelled', 'failed']),
  executing: new Set(['verifying', 'awaiting_approval', 'partially_completed', 'blocked', 'failed', 'cancelled']),
  verifying: new Set(['completed', 'partially_completed', 'executing', 'blocked', 'failed', 'cancelled']),
  completed: new Set([]),
  partially_completed: new Set(['executing', 'completed', 'cancelled']),
  blocked: new Set(['resolving_context', 'planning', 'ready', 'cancelled', 'failed']),
  failed: new Set(['planning', 'ready']),
  cancelled: new Set([]),
};

export function assertValidTaskTransition(from: TaskStatus, to: TaskStatus): void {
  if (from === to) return;
  const allowed = ALLOWED_TASK_TRANSITIONS[from];
  if (!allowed || !allowed.has(to)) {
    throw new CopilotInvalidTransitionError(`Invalid task state transition: ${from} -> ${to}`);
  }
}

/**
 * Shared snapshot-backed store implementation used by both InMemoryCopilotStore
 * and IndexedDbCopilotStore (surviving server/browser restarts).
 */
export class SnapshotCopilotStore implements ICopilotPersistenceStore {
  protected state: CopilotStoreSnapshot;
  private onPersist?: (snap: CopilotStoreSnapshot) => Promise<void> | void;

  constructor(
    initial?: CopilotStoreSnapshot,
    onPersist?: (snap: CopilotStoreSnapshot) => Promise<void> | void
  ) {
    this.state = initial ? structuredClone(initial) : createEmptyCopilotSnapshot();
    this.onPersist = onPersist;
  }

  public exportSnapshot(): CopilotStoreSnapshot {
    return structuredClone(this.state);
  }

  private async commit(): Promise<void> {
    if (this.onPersist) {
      await this.onPersist(this.state);
    }
  }

  private assertConversationOwner(userId: string, conversationId: string): CanonicalConversation {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) {
      throw new CopilotAuthorizationError(`Conversation ${conversationId} not found or inaccessible.`);
    }
    if (conv.ownerUserId !== userId) {
      throw new CopilotAuthorizationError(`User ${userId} is not authorized to access conversation ${conversationId}.`);
    }
    return conv;
  }

  async createOrUpdateProject(project: CanonicalProject): Promise<CanonicalProject> {
    const idx = this.state.projects.findIndex((p) => p.id === project.id);
    if (idx >= 0) {
      if (this.state.projects[idx].ownerUserId !== project.ownerUserId) {
        throw new CopilotAuthorizationError('Cannot modify project owned by another user.');
      }
      this.state.projects[idx] = { ...project, updatedAt: Date.now() };
    } else {
      this.state.projects.push({ ...project });
    }
    await this.commit();
    return { ...project };
  }

  async getProject(userId: string, projectId: string): Promise<CanonicalProject | null> {
    const p = this.state.projects.find((item) => item.id === projectId && item.ownerUserId === userId);
    return p ? { ...p } : null;
  }

  async listProjects(userId: string): Promise<CanonicalProject[]> {
    return this.state.projects
      .filter((p) => p.ownerUserId === userId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => ({ ...p }));
  }

  async createOrUpdateConversation(conv: CanonicalConversation): Promise<CanonicalConversation> {
    const idx = this.state.conversations.findIndex((c) => c.id === conv.id);
    if (idx >= 0) {
      if (this.state.conversations[idx].ownerUserId !== conv.ownerUserId) {
        throw new CopilotAuthorizationError('Cannot overwrite conversation owned by another user.');
      }
      this.state.conversations[idx] = { ...conv };
    } else {
      this.state.conversations.push({ ...conv });
    }
    await this.commit();
    return { ...conv };
  }

  async getConversation(userId: string, conversationId: string): Promise<CanonicalConversation | null> {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return null;
    if (conv.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Access denied to conversation.');
    }
    return { ...conv };
  }

  async listConversations(userId: string): Promise<CanonicalConversation[]> {
    return this.state.conversations
      .filter((c) => c.ownerUserId === userId)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
      .map((c) => ({ ...c }));
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return false;
    if (conv.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Cannot delete another user conversation.');
    }
    this.state.conversations = this.state.conversations.filter((c) => c.id !== conversationId);
    this.state.messages = this.state.messages.filter((m) => m.conversationId !== conversationId);
    this.state.workingContexts = this.state.workingContexts.filter((w) => w.conversationId !== conversationId);
    this.state.summaries = this.state.summaries.filter((s) => s.conversationId !== conversationId);
    await this.commit();
    return true;
  }

  async appendMessage(
    msg: Omit<CanonicalMessage, 'sequenceNumber'> & { sequenceNumber?: number }
  ): Promise<CanonicalMessage> {
    const conv = this.assertConversationOwner(msg.userId, msg.conversationId);
    if (msg.idempotencyKey) {
      const existing = this.state.messages.find(
        (m) =>
          m.conversationId === msg.conversationId &&
          m.userId === msg.userId &&
          m.idempotencyKey === msg.idempotencyKey
      );
      if (existing) {
        return structuredClone(existing);
      }
    }
    const nextSeq = (conv.lastSequenceNumber || 0) + 1;
    const saved: CanonicalMessage = {
      ...structuredClone(msg),
      sequenceNumber: msg.sequenceNumber ?? nextSeq,
    };
    conv.lastSequenceNumber = Math.max(conv.lastSequenceNumber || 0, saved.sequenceNumber);
    conv.updatedAt = Date.now();
    this.state.messages.push(saved);
    await this.commit();
    return structuredClone(saved);
  }

  async appendMessagesBatch(
    messages: Array<Omit<CanonicalMessage, 'sequenceNumber'> & { sequenceNumber?: number }>
  ): Promise<CanonicalMessage[]> {
    if (messages.length === 0) return [];
    const first = messages[0];
    const conv = this.assertConversationOwner(first.userId, first.conversationId);
    const saved: CanonicalMessage[] = [];
    let nextSeq = conv.lastSequenceNumber || 0;

    for (const msg of messages) {
      if (msg.userId !== first.userId || msg.conversationId !== first.conversationId) {
        throw new CopilotAuthorizationError('Bulk message append cannot cross conversation or owner boundaries.');
      }
      if (msg.idempotencyKey) {
        const existing = this.state.messages.find(
          (m) =>
            m.conversationId === msg.conversationId &&
            m.userId === msg.userId &&
            m.idempotencyKey === msg.idempotencyKey
        );
        if (existing) {
          saved.push(structuredClone(existing));
          continue;
        }
      }
      nextSeq += 1;
      saved.push({
        ...structuredClone(msg),
        sequenceNumber: msg.sequenceNumber ?? nextSeq,
      });
    }

    this.state.messages.push(...saved);
    conv.lastSequenceNumber = Math.max(conv.lastSequenceNumber || 0, ...saved.map((m) => m.sequenceNumber));
    conv.updatedAt = Date.now();
    await this.commit();
    return structuredClone(saved);
  }

  async listMessages(
    userId: string,
    conversationId: string,
    opts?: { limit?: number; offset?: number; aroundSequence?: number }
  ): Promise<CanonicalMessage[]> {
    this.assertConversationOwner(userId, conversationId);
    const ordered = this.state.messages
      .filter((m) => m.conversationId === conversationId && m.userId === userId)
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber);

    if (typeof opts?.aroundSequence === 'number') {
      const radius = Math.max(2, Math.floor((opts.limit || 10) / 2));
      return ordered
        .filter(
          (m) =>
            m.sequenceNumber >= opts.aroundSequence! - radius &&
            m.sequenceNumber <= opts.aroundSequence! + radius
        )
        .map((m) => structuredClone(m));
    }

    const offset = Math.max(0, opts?.offset || 0);
    const limit = typeof opts?.limit === 'number' ? Math.max(1, opts.limit) : ordered.length;
    return ordered.slice(offset, offset + limit).map((m) => structuredClone(m));
  }

  async updateMessage(
    userId: string,
    messageId: string,
    patch: Partial<Pick<CanonicalMessage, 'content' | 'contentParts' | 'messageStatus' | 'artifactIds' | 'metadata'>>
  ): Promise<CanonicalMessage | null> {
    const idx = this.state.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return null;
    if (this.state.messages[idx].userId !== userId) {
      throw new CopilotAuthorizationError('Cannot edit another user message.');
    }
    this.state.messages[idx] = {
      ...this.state.messages[idx],
      ...structuredClone(patch),
    };
    await this.commit();
    return structuredClone(this.state.messages[idx]);
  }

  async getWorkingContext(userId: string, conversationId: string): Promise<WorkingContextState | null> {
    this.assertConversationOwner(userId, conversationId);
    const wc = this.state.workingContexts.find((w) => w.conversationId === conversationId);
    return wc ? structuredClone(wc) : null;
  }

  async saveWorkingContext(userId: string, state: WorkingContextState): Promise<WorkingContextState> {
    this.assertConversationOwner(userId, state.conversationId);
    const idx = this.state.workingContexts.findIndex((w) => w.conversationId === state.conversationId);
    const next = { ...structuredClone(state), updatedAt: Date.now() };
    if (idx >= 0) this.state.workingContexts[idx] = next;
    else this.state.workingContexts.push(next);
    await this.commit();
    return structuredClone(next);
  }

  async getLatestSummary(userId: string, conversationId: string): Promise<StructuredConversationSummary | null> {
    this.assertConversationOwner(userId, conversationId);
    const list = this.state.summaries
      .filter((s) => s.conversationId === conversationId && s.ownerUserId === userId)
      .sort((a, b) => b.version - a.version);
    return list[0] ? structuredClone(list[0]) : null;
  }

  async saveSummary(summary: StructuredConversationSummary): Promise<StructuredConversationSummary> {
    this.assertConversationOwner(summary.ownerUserId, summary.conversationId);
    this.state.summaries.push(structuredClone(summary));
    await this.commit();
    return structuredClone(summary);
  }

  async saveMemory(record: ScopedMemoryRecord): Promise<ScopedMemoryRecord> {
    const idx = this.state.memories.findIndex((m) => m.id === record.id);
    if (idx >= 0) {
      if (this.state.memories[idx].ownerUserId !== record.ownerUserId) {
        throw new CopilotAuthorizationError('Cannot modify another user memory.');
      }
      this.state.memories[idx] = structuredClone(record);
    } else {
      this.state.memories.push(structuredClone(record));
    }
    await this.commit();
    return structuredClone(record);
  }

  async getMemory(userId: string, memoryId: string): Promise<ScopedMemoryRecord | null> {
    const found = this.state.memories.find((m) => m.id === memoryId);
    if (!found) return null;
    if (found.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Access denied to memory record.');
    }
    return structuredClone(found);
  }

  async listMemories(
    userId: string,
    opts?: { scopeType?: ScopedMemoryRecord['scopeType']; scopeId?: string; includeInactive?: boolean }
  ): Promise<ScopedMemoryRecord[]> {
    const now = Date.now();
    return this.state.memories
      .filter((m) => {
        if (m.ownerUserId !== userId) return false;
        if (m.status === 'deleted') return false;
        if (m.expiresAt && m.expiresAt <= now && m.status === 'active') {
          m.status = 'expired';
        }
        if (!opts?.includeInactive && m.status !== 'active') return false;
        if (opts?.scopeType && m.scopeType !== opts.scopeType) return false;
        if (opts?.scopeId && m.scopeId !== opts.scopeId) return false;
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((m) => structuredClone(m));
  }

  async updateMemory(
    userId: string,
    memoryId: string,
    patch: Partial<ScopedMemoryRecord>
  ): Promise<ScopedMemoryRecord | null> {
    const idx = this.state.memories.findIndex((m) => m.id === memoryId);
    if (idx < 0) return null;
    if (this.state.memories[idx].ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Cannot update another user memory.');
    }
    this.state.memories[idx] = {
      ...this.state.memories[idx],
      ...structuredClone(patch),
      ownerUserId: userId,
      updatedAt: Date.now(),
    };
    await this.commit();
    return structuredClone(this.state.memories[idx]);
  }

  async deleteMemory(userId: string, memoryId: string): Promise<boolean> {
    const idx = this.state.memories.findIndex((m) => m.id === memoryId);
    if (idx < 0) return false;
    if (this.state.memories[idx].ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Cannot delete another user memory.');
    }
    // Hard-remove content while preserving minimal audit status if needed, or remove cleanly
    this.state.memories.splice(idx, 1);
    await this.commit();
    return true;
  }

  async createArtifactWithRevision(params: {
    artifact: Omit<CopilotArtifact, 'currentRevision'>;
    revision: Omit<CopilotArtifactRevision, 'revision'>;
  }): Promise<{ artifact: CopilotArtifact; revision: CopilotArtifactRevision }> {
    const conv = this.assertConversationOwner(params.artifact.ownerUserId, params.artifact.conversationId);
    const artifact: CopilotArtifact = {
      ...structuredClone(params.artifact),
      currentRevision: 1,
    };
    const revision: CopilotArtifactRevision = {
      ...structuredClone(params.revision),
      artifactId: artifact.id,
      revision: 1,
    };
    this.state.artifacts.push(artifact);
    this.state.revisions.push(revision);
    conv.activeArtifactId = artifact.id;
    conv.updatedAt = Date.now();
    await this.commit();
    return { artifact: structuredClone(artifact), revision: structuredClone(revision) };
  }

  async appendArtifactRevision(params: {
    userId: string;
    artifactId: string;
    expectedBaseRevision: number;
    revision: Omit<CopilotArtifactRevision, 'revision'>;
  }): Promise<{ artifact: CopilotArtifact; revision: CopilotArtifactRevision }> {
    const idx = this.state.artifacts.findIndex((a) => a.id === params.artifactId);
    if (idx < 0) {
      throw new CopilotAuthorizationError(`Artifact ${params.artifactId} not found.`);
    }
    const art = this.state.artifacts[idx];
    if (art.ownerUserId !== params.userId) {
      throw new CopilotAuthorizationError('Cannot modify artifact owned by another user.');
    }
    if (art.currentRevision !== params.expectedBaseRevision) {
      throw new CopilotConflictError(
        `Stale artifact revision: expected base revision ${params.expectedBaseRevision}, but current revision is ${art.currentRevision}.`
      );
    }
    const nextRevNum = art.currentRevision + 1;
    const rev: CopilotArtifactRevision = {
      ...structuredClone(params.revision),
      artifactId: art.id,
      ownerUserId: params.userId,
      revision: nextRevNum,
    };
    art.currentRevision = nextRevNum;
    art.updatedAt = Date.now();
    if (rev.documentIr?.title) {
      art.title = rev.documentIr.title;
    }
    this.state.revisions.push(rev);
    await this.commit();
    return { artifact: structuredClone(art), revision: structuredClone(rev) };
  }

  async updateRevisionVerification(params: {
    userId: string;
    revisionId: string;
    verification: ArtifactVerificationReport;
    binaryBase64?: string;
    sizeBytes?: number;
    checksumSha256?: string;
  }): Promise<CopilotArtifactRevision | null> {
    const rev = this.state.revisions.find((r) => r.id === params.revisionId);
    if (!rev) return null;
    if (rev.ownerUserId !== params.userId) {
      throw new CopilotAuthorizationError('Cannot update revision owned by another user.');
    }
    rev.verification = structuredClone(params.verification);
    if (params.binaryBase64 !== undefined) rev.binaryBase64 = params.binaryBase64;
    if (params.sizeBytes !== undefined) rev.sizeBytes = params.sizeBytes;
    if (params.checksumSha256 !== undefined) rev.checksumSha256 = params.checksumSha256;
    await this.commit();
    return structuredClone(rev);
  }

  async getArtifact(userId: string, artifactId: string): Promise<{
    artifact: CopilotArtifact;
    revisions: CopilotArtifactRevision[];
    latestRevision: CopilotArtifactRevision;
  } | null> {
    const art = this.state.artifacts.find((a) => a.id === artifactId);
    if (!art) return null;
    if (art.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Access denied to artifact.');
    }
    const revs = this.state.revisions
      .filter((r) => r.artifactId === artifactId)
      .sort((a, b) => a.revision - b.revision);
    if (!revs.length) return null;
    return {
      artifact: structuredClone(art),
      revisions: revs.map((r) => structuredClone(r)),
      latestRevision: structuredClone(revs[revs.length - 1]),
    };
  }

  async listConversationArtifacts(userId: string, conversationId: string): Promise<Array<{
    artifact: CopilotArtifact;
    latestRevision: CopilotArtifactRevision;
  }>> {
    this.assertConversationOwner(userId, conversationId);
    const arts = this.state.artifacts
      .filter((a) => a.ownerUserId === userId && a.conversationId === conversationId)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const out: Array<{ artifact: CopilotArtifact; latestRevision: CopilotArtifactRevision }> = [];
    for (const art of arts) {
      const revs = this.state.revisions
        .filter((r) => r.artifactId === art.id)
        .sort((a, b) => a.revision - b.revision);
      if (revs.length) {
        out.push({
          artifact: structuredClone(art),
          latestRevision: structuredClone(revs[revs.length - 1]),
        });
      }
    }
    return out;
  }

  async listProjectArtifacts(userId: string, projectId: string): Promise<Array<{
    artifact: CopilotArtifact;
    latestRevision: CopilotArtifactRevision;
  }>> {
    const arts = this.state.artifacts
      .filter((a) => a.ownerUserId === userId && a.projectId === projectId)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const out: Array<{ artifact: CopilotArtifact; latestRevision: CopilotArtifactRevision }> = [];
    for (const art of arts) {
      const revs = this.state.revisions
        .filter((r) => r.artifactId === art.id)
        .sort((a, b) => a.revision - b.revision);
      if (revs.length) {
        out.push({
          artifact: structuredClone(art),
          latestRevision: structuredClone(revs[revs.length - 1]),
        });
      }
    }
    return out;
  }

  async createTask(
    task: CopilotTask,
    steps: CopilotTaskStep[]
  ): Promise<{ task: CopilotTask; steps: CopilotTaskStep[] }> {
    this.assertConversationOwner(task.ownerUserId, task.conversationId);
    const existing = await this.findTaskByIdempotencyKey(
      task.ownerUserId,
      task.conversationId,
      task.idempotencyKey
    );
    if (existing) {
      return existing;
    }
    const savedTask = structuredClone(task);
    const savedSteps = steps.map((s) => structuredClone(s));
    this.state.tasks.push(savedTask);
    this.state.taskSteps.push(...savedSteps);
    await this.commit();
    return { task: structuredClone(savedTask), steps: savedSteps.map((s) => structuredClone(s)) };
  }

  async findTaskByIdempotencyKey(
    userId: string,
    conversationId: string,
    idempotencyKey: string
  ): Promise<{ task: CopilotTask; steps: CopilotTaskStep[] } | null> {
    if (!idempotencyKey) return null;
    const found = this.state.tasks.find(
      (t) =>
        t.ownerUserId === userId &&
        t.conversationId === conversationId &&
        t.idempotencyKey === idempotencyKey
    );
    if (!found) return null;
    const steps = this.state.taskSteps
      .filter((s) => s.taskId === found.id)
      .sort((a, b) => a.stepIndex - b.stepIndex);
    return { task: structuredClone(found), steps: steps.map((s) => structuredClone(s)) };
  }

  async getTask(userId: string, taskId: string): Promise<{ task: CopilotTask; steps: CopilotTaskStep[] } | null> {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return null;
    if (task.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Access denied to task.');
    }
    const steps = this.state.taskSteps
      .filter((s) => s.taskId === taskId)
      .sort((a, b) => a.stepIndex - b.stepIndex);
    return { task: structuredClone(task), steps: steps.map((s) => structuredClone(s)) };
  }

  async listConversationTasks(userId: string, conversationId: string): Promise<CopilotTask[]> {
    this.assertConversationOwner(userId, conversationId);
    return this.state.tasks
      .filter((t) => t.ownerUserId === userId && t.conversationId === conversationId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((t) => structuredClone(t));
  }

  async updateTask(
    userId: string,
    taskId: string,
    patch: Partial<CopilotTask>
  ): Promise<CopilotTask | null> {
    const idx = this.state.tasks.findIndex((t) => t.id === taskId);
    if (idx < 0) return null;
    const cur = this.state.tasks[idx];
    if (cur.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Cannot update another user task.');
    }
    if (patch.status && patch.status !== cur.status) {
      assertValidTaskTransition(cur.status, patch.status);
    }
    this.state.tasks[idx] = {
      ...cur,
      ...structuredClone(patch),
      ownerUserId: userId,
      updatedAt: Date.now(),
    };
    await this.commit();
    return structuredClone(this.state.tasks[idx]);
  }

  async updateTaskStep(
    userId: string,
    taskId: string,
    stepId: string,
    patch: Partial<CopilotTaskStep>
  ): Promise<CopilotTaskStep | null> {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return null;
    if (task.ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Cannot update step on another user task.');
    }
    const idx = this.state.taskSteps.findIndex((s) => s.taskId === taskId && s.id === stepId);
    if (idx < 0) return null;
    this.state.taskSteps[idx] = {
      ...this.state.taskSteps[idx],
      ...structuredClone(patch),
    };
    await this.commit();
    return structuredClone(this.state.taskSteps[idx]);
  }

  async createApproval(approval: CopilotApproval): Promise<CopilotApproval> {
    const saved = structuredClone(approval);
    this.state.approvals.push(saved);
    await this.commit();
    return structuredClone(saved);
  }

  async resolveApproval(
    userId: string,
    approvalId: string,
    decision: 'approved' | 'rejected'
  ): Promise<CopilotApproval | null> {
    const idx = this.state.approvals.findIndex((a) => a.id === approvalId);
    if (idx < 0) return null;
    if (this.state.approvals[idx].ownerUserId !== userId) {
      throw new CopilotAuthorizationError('Cannot resolve another user approval.');
    }
    this.state.approvals[idx] = {
      ...this.state.approvals[idx],
      status: decision,
      decidedAt: Date.now(),
    };
    await this.commit();
    return structuredClone(this.state.approvals[idx]);
  }

  async listPendingApprovals(userId: string, conversationId?: string): Promise<CopilotApproval[]> {
    return this.state.approvals
      .filter((a) => {
        if (a.ownerUserId !== userId || a.status !== 'pending') return false;
        if (!conversationId) return true;
        const task = this.state.tasks.find((t) => t.id === a.taskId);
        return task?.conversationId === conversationId;
      })
      .map((a) => structuredClone(a));
  }

  async saveTrace(trace: CopilotExecutionTrace): Promise<CopilotExecutionTrace> {
    const saved = structuredClone(trace);
    this.state.traces = [saved, ...this.state.traces.filter((t) => t.id !== trace.id)].slice(0, 100);
    await this.commit();
    return structuredClone(saved);
  }

  async listTraces(userId: string, conversationId?: string): Promise<CopilotExecutionTrace[]> {
    return this.state.traces
      .filter((t) => t.ownerUserId === userId && (!conversationId || t.conversationId === conversationId))
      .map((t) => structuredClone(t));
  }
}

const IDB_NAME = 'muxaro_copilot_canonical_v1';
const IDB_STORE = 'state';
const IDB_KEY = 'snapshot';

async function openCopilotIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) return null;
  return await new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function createBrowserIndexedDbCopilotStore(): Promise<SnapshotCopilotStore> {
  let initial: CopilotStoreSnapshot | undefined;
  const db = await openCopilotIdb();
  if (db) {
    initial = await new Promise<CopilotStoreSnapshot | undefined>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result as CopilotStoreSnapshot | undefined);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  }

  return new SnapshotCopilotStore(initial, async (snap) => {
    const activeDb = await openCopilotIdb();
    if (!activeDb) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = activeDb.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(snap, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  });
}
