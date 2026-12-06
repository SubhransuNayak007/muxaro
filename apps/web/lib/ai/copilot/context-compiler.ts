/**
 * MUXARO Copilot — Context Compiler (`buildContext()`) (Parts 3, 5, & 6)
 *
 * Deterministically assembles the model's exact context package from:
 *  - Layer A: Canonical Conversation History (full DB records + search over older turns)
 *  - Layer B: Active Working Context (active task, goal, constraints, active artifact revision)
 *  - Layer C: Derived Structured Summaries (with source sequence range & provenance)
 *  - Layer D: Persistent Scoped Memory (via CopilotMemoryService)
 *
 * Enforces:
 *  - Scope & authorization before assembly
 *  - Reference resolution ("it", "that", "make the introduction shorter", "what did I ask earlier?")
 *  - Conflict resolution (explicit correction > latest scoped constraint > older instructions)
 *  - Epistemic tagging (every item carries its provenance tag)
 *  - Token/char budget allocation + structured debugging diagnostics
 */

import type { ICopilotPersistenceStore } from './persistence-store.ts';
import { CopilotMemoryService, tokenizeMemoryText } from './memory-service.ts';
import type {
  CanonicalMessage,
  CompiledContextPackage,
  CopilotArtifact,
  CopilotArtifactRevision,
  StructuredConversationSummary,
  TaggedContextItem,
  WorkingContextState,
} from './types.ts';

export interface BuildContextParams {
  userId: string;
  conversationId: string;
  newMessage: string;
  maxBudgetChars?: number;
  recentWindowCount?: number;
  compactionThreshold?: number;
}

const DEFAULT_MAX_BUDGET_CHARS = 24_000;
const DEFAULT_RECENT_WINDOW = 8;
const DEFAULT_COMPACTION_THRESHOLD = 12;

export function isHistoricalRecallQuestion(text: string): boolean {
  return /\b(what\s+(?:[a-z]+\s+){0,2}did\s+i\s+(?:say|ask|tell|request|change)|earlier|before|previously|last\s+time|history\s+of\s+changes)\b/i.test(
    text
  );
}

export function extractConstraintsFromMessages(messages: CanonicalMessage[]): string[] {
  const constraints: string[] = [];
  for (const m of messages) {
    if (m.role !== 'user') continue;
    const text = m.content.trim();
    if (
      /\b(keep\s+it|concise|shorter|brief|formal|casual|include\s+a|comparison\s+table|for\s+students|export\s+as|only\s+change|larger|bigger)\b/i.test(
        text
      )
    ) {
      constraints.push(`[msg#${m.sequenceNumber}] ${text.slice(0, 180)}`);
    }
  }
  return constraints.slice(-12);
}

export function buildStructuredSummaryFromMessages(params: {
  conversationId: string;
  ownerUserId: string;
  projectId?: string;
  messages: CanonicalMessage[];
  artifacts: Array<{ artifact: CopilotArtifact; latestRevision: CopilotArtifactRevision }>;
  prevSummary?: StructuredConversationSummary | null;
}): StructuredConversationSummary {
  const userMsgs = params.messages.filter((m) => m.role === 'user');
  const firstUser = userMsgs[0];
  const constraints = extractConstraintsFromMessages(params.messages);
  const importantCorrections: Array<{ messageId: string; correction: string }> = [];
  const decisions: string[] = [];
  const completedActions: string[] = [];

  for (const m of params.messages) {
    if (m.role === 'user' && /\b(actually|instead|change|make\s+the|wrong|replace|no\s+wait)\b/i.test(m.content)) {
      importantCorrections.push({
        messageId: m.id,
        correction: m.content.trim().slice(0, 180),
      });
    }
    if (m.role === 'user' && /\b(use|export|include|target|for\s+students)\b/i.test(m.content)) {
      decisions.push(`seq#${m.sequenceNumber}: ${m.content.trim().slice(0, 140)}`);
    }
    for (const part of m.contentParts || []) {
      if (part.type === 'tool_result' && part.ok && part.verified) {
        completedActions.push(`${part.toolId}: ${part.outputSummary.slice(0, 120)}`);
      }
    }
  }

  const fromSeq = params.messages[0]?.sequenceNumber ?? 1;
  const toSeq = params.messages[params.messages.length - 1]?.sequenceNumber ?? fromSeq;

  return {
    id: `sum_${params.conversationId}_v${(params.prevSummary?.version || 0) + 1}`,
    conversationId: params.conversationId,
    ownerUserId: params.ownerUserId,
    version: (params.prevSummary?.version || 0) + 1,
    overallGoal: firstUser?.content.trim().slice(0, 220) || params.prevSummary?.overallGoal || 'Active task',
    activeProjectId: params.projectId,
    userDecisions: decisions.slice(-10),
    explicitRequirements: constraints,
    constraints,
    artifactRefs: params.artifacts.map((a) => ({
      artifactId: a.artifact.id,
      revision: a.latestRevision.revision,
      title: a.artifact.title,
    })),
    completedActions: completedActions.slice(-12),
    outstandingWork: [],
    unresolvedQuestions: [],
    importantCorrections: importantCorrections.slice(-10),
    coveredFromSequence: fromSeq,
    coveredToSequence: toSeq,
    sourceMessageIds: params.messages.map((m) => m.id),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export class CopilotContextCompiler {
  private store: ICopilotPersistenceStore;
  private memoryService: CopilotMemoryService;

  constructor(store: ICopilotPersistenceStore, memoryService?: CopilotMemoryService) {
    this.store = store;
    this.memoryService = memoryService || new CopilotMemoryService(store);
  }

  /**
   * Executes the 14-step deterministic Context Selection & Compilation algorithm (Part 5.3).
   */
  async buildContext(params: BuildContextParams): Promise<CompiledContextPackage> {
    const maxBudget = params.maxBudgetChars ?? DEFAULT_MAX_BUDGET_CHARS;
    const recentCount = params.recentWindowCount ?? DEFAULT_RECENT_WINDOW;
    const compactionThreshold = params.compactionThreshold ?? DEFAULT_COMPACTION_THRESHOLD;

    // 1. Authorize access to conversation
    const conv = await this.store.getConversation(params.userId, params.conversationId);
    if (!conv) {
      throw new Error(`Conversation ${params.conversationId} not found or not owned by user.`);
    }

    // 2. Load canonical messages & 3. Load working context + artifacts
    const allMessages = await this.store.listMessages(params.userId, params.conversationId);
    const existingWorking = await this.store.getWorkingContext(params.userId, params.conversationId);
    const convArtifactsLocal = await this.store.listConversationArtifacts(params.userId, params.conversationId);
    const projectArtifacts =
      conv.projectId && this.store.listProjectArtifacts
        ? await this.store.listProjectArtifacts(params.userId, conv.projectId)
        : [];
    const seenArtIds = new Set(convArtifactsLocal.map((a) => a.artifact.id));
    const convArtifacts = [
      ...convArtifactsLocal,
      ...projectArtifacts.filter((a) => !seenArtIds.has(a.artifact.id)),
    ];
    const project = conv.projectId ? await this.store.getProject(params.userId, conv.projectId) : null;

    // Resolve active artifact via conversation pointer, working context, or explicit filename/reference
    const newLower = params.newMessage.toLowerCase();
    const namedArtifact = convArtifacts.find((entry) => {
      const titleLow = entry.artifact.title.toLowerCase();
      const fileLow = entry.latestRevision.filename.toLowerCase();
      return (
        (titleLow.length >= 4 && newLower.includes(titleLow)) ||
        (fileLow.length >= 4 && newLower.includes(fileLow)) ||
        newLower.includes(entry.artifact.id.toLowerCase())
      );
    });

    const activeArtifact =
      namedArtifact ||
      convArtifacts.find((a) => a.artifact.id === (existingWorking?.activeArtifactId || conv.activeArtifactId)) ||
      convArtifacts[0];

    const workingContext: WorkingContextState = existingWorking || {
      conversationId: conv.id,
      projectId: conv.projectId,
      activeTaskId: conv.activeTaskId,
      goal: allMessages.find((m) => m.role === 'user')?.content.slice(0, 200) || params.newMessage.slice(0, 200),
      activeArtifactId: activeArtifact?.artifact.id,
      activeArtifactRevision: activeArtifact?.latestRevision.revision,
      requiredOutputs: [],
      constraints: extractConstraintsFromMessages(allMessages),
      completedSteps: [],
      pendingSteps: [],
      blockers: [],
      status: 'idle',
      updatedAt: Date.now(),
    };

    if (activeArtifact) {
      workingContext.activeArtifactId = activeArtifact.artifact.id;
      workingContext.activeArtifactRevision = activeArtifact.latestRevision.revision;
    }

    // 4 & 5. Recent window + Long-conversation compaction + Retrieval of older supporting messages
    const splitIdx = Math.max(0, allMessages.length - recentCount);
    const olderMessages = allMessages.slice(0, splitIdx);
    const recentMessages = allMessages.slice(splitIdx);

    let summary = await this.store.getLatestSummary(params.userId, params.conversationId);
    if (
      allMessages.length >= compactionThreshold &&
      (!summary || summary.coveredToSequence < (olderMessages[olderMessages.length - 1]?.sequenceNumber || 0))
    ) {
      const nextSummary = buildStructuredSummaryFromMessages({
        conversationId: conv.id,
        ownerUserId: params.userId,
        projectId: conv.projectId,
        messages: olderMessages.length > 0 ? olderMessages : allMessages.slice(0, Math.max(1, allMessages.length - 4)),
        artifacts: convArtifacts,
        prevSummary: summary,
      });
      summary = await this.store.saveSummary(nextSummary);
    }

    // Retrieve older messages when user asks about earlier changes/instructions or references older terms
    const queryTokens = tokenizeMemoryText(params.newMessage);
    const isRecall = isHistoricalRecallQuestion(params.newMessage);
    const retrievedOlderMessages = olderMessages
      .filter((m) => {
        if (isRecall && m.role === 'user') return true;
        const mTokens = tokenizeMemoryText(m.content);
        const overlap = mTokens.filter((t) => queryTokens.includes(t)).length;
        return overlap >= 1 || (m.artifactIds.length > 0 && activeArtifact && m.artifactIds.includes(activeArtifact.artifact.id));
      })
      .slice(-8);

    // 6. Retrieve relevant scoped persistent memories (if memoryEnabled)
    const scoredMemories = await this.memoryService.retrieveRelevantMemories({
      ownerUserId: params.userId,
      query: `${params.newMessage} ${workingContext.goal}`,
      conversationId: conv.id,
      projectId: conv.projectId,
      memoryEnabled: conv.memoryEnabled,
      topK: 8,
    });
    const memories = scoredMemories.map((s) => s.record);

    // 7 & 8. Unresolved reference check
    const unresolvedReferences: string[] = [];
    const usesPronounRef = /\b(it|that|this\s+report|the\s+report|the\s+document|the\s+pdf|the\s+previous\s+one|introduction|conclusion|table)\b/i.test(
      params.newMessage
    );
    if (usesPronounRef && !activeArtifact && allMessages.length === 0) {
      unresolvedReferences.push('Pronoun/document reference detected with no prior artifact or message in conversation.');
    }

    // 9 & 10. Build prioritized tagged context items within budget
    const candidates: TaggedContextItem[] = [];

    if (project?.instructions) {
      candidates.push({
        id: `proj:${project.id}`,
        sourceTag: 'persistent_memory',
        content: `[Project Instructions | ${project.name}] ${project.instructions}`,
        sourceRef: `project:${project.id}`,
        priority: 85,
        estimatedChars: project.instructions.length + 40,
      });
    }

    candidates.push({
      id: `wc:${conv.id}`,
      sourceTag: 'task_state',
      content: JSON.stringify({
        goal: workingContext.goal,
        status: workingContext.status,
        activeArtifactId: workingContext.activeArtifactId,
        activeArtifactRevision: workingContext.activeArtifactRevision,
        constraints: workingContext.constraints,
        completedSteps: workingContext.completedSteps,
        pendingSteps: workingContext.pendingSteps,
      }),
      sourceRef: `working_context:${conv.id}`,
      priority: 95,
      estimatedChars: 450,
    });

    if (activeArtifact) {
      const ir = activeArtifact.latestRevision.documentIr;
      const irDigest = ir
        ? `Title: "${ir.title}" | Tone: ${ir.tone} | Sections: ${ir.sections
            .map((s) => `${s.id}(${s.role}: "${s.heading}")`)
            .join(', ')}`
        : `File: ${activeArtifact.latestRevision.filename} (${activeArtifact.latestRevision.mediaType})`;
      candidates.push({
        id: `art:${activeArtifact.artifact.id}:r${activeArtifact.latestRevision.revision}`,
        sourceTag: 'verified_tool_result',
        content: `[Active Artifact ${activeArtifact.artifact.id} rev ${activeArtifact.latestRevision.revision}] ${irDigest}`,
        sourceRef: `artifact:${activeArtifact.artifact.id}@rev${activeArtifact.latestRevision.revision}`,
        artifactId: activeArtifact.artifact.id,
        revision: activeArtifact.latestRevision.revision,
        priority: 92,
        estimatedChars: irDigest.length + 64,
      });
    }

    if (summary) {
      const sumText = [
        `[Summary v${summary.version} covering seq ${summary.coveredFromSequence}..${summary.coveredToSequence}]`,
        `Goal: ${summary.overallGoal}`,
        summary.explicitRequirements.length ? `Requirements: ${summary.explicitRequirements.join(' | ')}` : '',
        summary.importantCorrections.length
          ? `Corrections: ${summary.importantCorrections.map((c) => c.correction).join(' | ')}`
          : '',
        summary.completedActions.length ? `Completed: ${summary.completedActions.join(' | ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      candidates.push({
        id: `sum:${summary.id}`,
        sourceTag: 'derived_summary',
        content: sumText,
        sourceRef: `summary:${summary.id}(msgs:${summary.sourceMessageIds.length})`,
        priority: 72,
        estimatedChars: sumText.length,
      });
    }

    for (const m of retrievedOlderMessages) {
      const text = `[msg#${m.sequenceNumber} | ${m.role}] ${m.content}`;
      candidates.push({
        id: `old:${m.id}`,
        sourceTag: 'recorded_message',
        content: text,
        sourceRef: `message:${m.id}#seq${m.sequenceNumber}`,
        sequenceNumber: m.sequenceNumber,
        priority: isRecall ? 90 : 78,
        estimatedChars: text.length,
      });
    }

    for (const m of recentMessages) {
      const text = `[msg#${m.sequenceNumber} | ${m.role}] ${m.content}`;
      candidates.push({
        id: `rec:${m.id}`,
        sourceTag: 'recorded_message',
        content: text,
        sourceRef: `message:${m.id}#seq${m.sequenceNumber}`,
        sequenceNumber: m.sequenceNumber,
        priority: 88,
        estimatedChars: text.length,
      });
    }

    for (const mem of memories) {
      const text = `[Memory (${mem.scopeType}:${mem.memoryType} | evidence:${mem.evidenceType} | v${mem.version})] ${mem.content}`;
      candidates.push({
        id: `mem:${mem.id}`,
        sourceTag: 'persistent_memory',
        content: text,
        sourceRef: `memory:${mem.id}(sources:${mem.sourceMessageIds.join(',') || 'none'})`,
        memoryId: mem.id,
        priority: 68,
        estimatedChars: text.length,
      });
    }

    // Budget packing sorted by priority descending
    const sorted = [...candidates].sort((a, b) => b.priority - a.priority);
    const selected: TaggedContextItem[] = [];
    const omitted: Array<{ id: string; reason: string }> = [];
    let usedChars = params.newMessage.length;

    for (const item of sorted) {
      if (usedChars + item.estimatedChars <= maxBudget) {
        selected.push(item);
        usedChars += item.estimatedChars;
      } else {
        omitted.push({ id: item.id, reason: 'Exceeded context character budget' });
      }
    }

    // Re-order selected items chronologically for recorded messages
    selected.sort((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0));

    const renderedContextText = selected
      .map((item) => `<context_item tag="${item.sourceTag}" ref="${item.sourceRef}">\n${item.content}\n</context_item>`)
      .join('\n\n');

    return {
      conversationId: conv.id,
      ownerUserId: params.userId,
      projectId: conv.projectId,
      currentUserMessage: params.newMessage,
      workingContext,
      summary: summary || undefined,
      items: selected,
      recentMessages,
      retrievedOlderMessages,
      memories,
      activeArtifact,
      referencedArtifacts: convArtifacts,
      diagnostics: {
        conversationId: conv.id,
        ownerUserId: params.userId,
        selectedMessageIds: recentMessages.map((m) => m.id),
        retrievedOlderMessageIds: retrievedOlderMessages.map((m) => m.id),
        summaryId: summary?.id,
        summaryVersion: summary?.version,
        retrievedMemoryIds: memories.map((m) => m.id),
        referencedArtifactIds: convArtifacts.map((a) => a.artifact.id),
        activeArtifactId: activeArtifact?.artifact.id,
        activeArtifactRevision: activeArtifact?.latestRevision.revision,
        activeConstraints: workingContext.constraints,
        omittedItems: omitted,
        unresolvedReferences,
        totalBudgetChars: maxBudget,
        usedBudgetChars: usedChars,
      },
      renderedContextText,
    };
  }
}
