/**
 * MUXARO Copilot — Canonical State, Memory, Context, Harness & Verification Types
 * Covers Layers A–D, Task State Machine, Scoped Memory Provenance, Document IR,
 * Strict Tool Contracts, and Context Compiler Diagnostics.
 */

export type EpistemicSourceTag =
  | 'recorded_message'
  | 'task_state'
  | 'derived_summary'
  | 'persistent_memory'
  | 'verified_tool_result'
  | 'model_assumption'
  | 'external_source'
  | 'superseded';

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';
export type CanonicalMessageStatus = 'queued' | 'streaming' | 'completed' | 'interrupted' | 'failed';
export type RedactionStatus = 'none' | 'masked_for_cloud' | 'redacted_pii';

export type MessageContentPart =
  | { type: 'text'; text: string }
  | { type: 'file_ref'; attachmentId: string; name: string; mimeType: string; sizeBytes: number }
  | { type: 'tool_call'; callId: string; toolId: string; input: Record<string, unknown> }
  | { type: 'tool_result'; callId: string; toolId: string; ok: boolean; outputSummary: string; verified: boolean }
  | { type: 'artifact_ref'; artifactId: string; revision: number; mediaType: string; filename: string };

export interface CanonicalProject {
  id: string;
  ownerUserId: string;
  name: string;
  description?: string;
  instructions?: string;
  activeArtifactId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CanonicalConversation {
  id: string;
  ownerUserId: string;
  projectId?: string;
  title: string;
  pinned: boolean;
  activeArtifactId?: string;
  activeTaskId?: string;
  memoryEnabled: boolean;
  lastSequenceNumber: number;
  createdAt: number;
  updatedAt: number;
}

/**
 * Layer A: Canonical Conversation History record.
 */
export interface CanonicalMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: MessageRole;
  content: string;
  contentParts: MessageContentPart[];
  createdAt: number;
  sequenceNumber: number;
  replyToMessageId?: string;
  attachmentIds: string[];
  artifactIds: string[];
  messageStatus: CanonicalMessageStatus;
  idempotencyKey?: string;
  redactionStatus: RedactionStatus;
  metadata: Record<string, unknown>;
}

/**
 * Layer B: Active Working Context (authoritative runtime view, not model prose).
 */
export interface WorkingContextState {
  conversationId: string;
  projectId?: string;
  activeTaskId?: string;
  goal: string;
  activeArtifactId?: string;
  activeArtifactRevision?: number;
  requiredOutputs: string[];
  constraints: string[];
  completedSteps: string[];
  pendingSteps: string[];
  blockers: string[];
  status: TaskStatus | 'idle';
  updatedAt: number;
}

/**
 * Layer C: Derived Conversation Summary (convenience compression with provenance).
 */
export interface StructuredConversationSummary {
  id: string;
  conversationId: string;
  ownerUserId: string;
  version: number;
  overallGoal: string;
  activeProjectId?: string;
  userDecisions: string[];
  explicitRequirements: string[];
  constraints: string[];
  artifactRefs: Array<{ artifactId: string; revision: number; title: string }>;
  completedActions: string[];
  outstandingWork: string[];
  unresolvedQuestions: string[];
  importantCorrections: Array<{ messageId: string; correction: string }>;
  coveredFromSequence: number;
  coveredToSequence: number;
  sourceMessageIds: string[];
  createdAt: number;
  updatedAt: number;
}

/**
 * Layer D: Persistent Long-Term Scoped Memory.
 */
export type MemoryScopeType = 'user' | 'project' | 'conversation' | 'workspace';
export type MemoryCategory = 'semantic' | 'episodic' | 'procedural' | 'project' | 'user';
export type MemoryEvidenceType =
  | 'explicitly_stated'
  | 'directly_observed'
  | 'derived_behavior'
  | 'inferred'
  | 'externally_verified'
  | 'unverified';
export type MemoryRecordStatus = 'active' | 'superseded' | 'expired' | 'deleted';
export type MemorySensitivity = 'public' | 'internal' | 'personal' | 'restricted';

export interface ScopedMemoryRecord {
  id: string;
  ownerUserId: string;
  scopeType: MemoryScopeType;
  scopeId: string;
  memoryType: MemoryCategory;
  content: string;
  structuredValue?: Record<string, unknown>;
  sourceMessageIds: string[];
  sourceArtifactIds: string[];
  evidenceType: MemoryEvidenceType;
  confidence: number;
  importance: number;
  createdAt: number;
  updatedAt: number;
  lastAccessedAt: number;
  validFrom?: number;
  invalidAt?: number;
  expiresAt?: number;
  status: MemoryRecordStatus;
  supersedesMemoryId?: string;
  supersededBy?: string;
  userConfirmed: boolean;
  sensitivityClassification: MemorySensitivity;
  version: number;
}

/**
 * Editable Document Artifact IR + Binary Revision Verification
 */
export interface DocumentTableBlock {
  headers: string[];
  rows: string[][];
}

export interface DocumentSectionIR {
  id: string;
  heading: string;
  role: 'introduction' | 'body' | 'comparison_table' | 'conclusion' | 'appendix';
  paragraphs: string[];
  table?: DocumentTableBlock;
}

export interface DocumentArtifactIR {
  title: string;
  subtitle?: string;
  audience?: string;
  tone: 'professional' | 'casual' | 'academic' | 'executive';
  sections: DocumentSectionIR[];
}

export interface ArtifactVerificationReport {
  passed: boolean;
  mediaType: string;
  byteLength: number;
  pageCount?: number;
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  verifiedAt: number;
}

export interface CopilotArtifact {
  id: string;
  ownerUserId: string;
  conversationId: string;
  projectId?: string;
  title: string;
  kind: 'document_ir' | 'pdf' | 'xlsx' | 'docx' | 'csv' | 'image' | 'audio' | 'video' | 'other';
  currentRevision: number;
  createdAt: number;
  updatedAt: number;
}

export interface CopilotArtifactRevision {
  id: string;
  artifactId: string;
  ownerUserId: string;
  conversationId: string;
  taskId?: string;
  revision: number;
  filename: string;
  mediaType: string;
  sizeBytes: number;
  checksumSha256?: string;
  documentIr?: DocumentArtifactIR;
  binaryBase64?: string;
  downloadUrl?: string;
  verification?: ArtifactVerificationReport;
  createdByMessageId?: string;
  createdAt: number;
}

/**
 * Task & Agent Harness State Machine (Part 7 & 8)
 */
export type TaskStatus =
  | 'received'
  | 'resolving_context'
  | 'planning'
  | 'awaiting_approval'
  | 'ready'
  | 'executing'
  | 'verifying'
  | 'completed'
  | 'partially_completed'
  | 'blocked'
  | 'failed'
  | 'cancelled';

export type TaskStepStatus =
  | 'pending'
  | 'ready'
  | 'awaiting_approval'
  | 'running'
  | 'completed'
  | 'failed'
  | 'skipped'
  | 'cancelled';

export type ToolRiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type ToolSideEffectKind =
  | 'read_only'
  | 'workspace_write'
  | 'destructive_local'
  | 'external_network'
  | 'external_side_effect';

export interface TaskRequirement {
  id: string;
  description: string;
  required: boolean;
  satisfied?: boolean;
}

export interface TaskExpectedOutput {
  id: string;
  mediaType: string;
  required: boolean;
  artifactId?: string;
  verified?: boolean;
}

export interface TaskSpecification {
  schemaVersion: '1.0.0';
  goal: string;
  scope: {
    conversationId: string;
    projectId?: string;
    sourceArtifactIds: string[];
  };
  requirements: TaskRequirement[];
  expectedOutputs: TaskExpectedOutput[];
  successConditions: string[];
  constraints: {
    noUnrelatedActions: boolean;
    preserveOriginalFiles: boolean;
    custom: string[];
  };
}

export interface CopilotTaskStep {
  id: string;
  taskId: string;
  stepIndex: number;
  purpose: string;
  toolId: string;
  validatedInput: Record<string, unknown>;
  inputProvenance: EpistemicSourceTag;
  expectedOutputType?: string;
  dependsOnStepIds: string[];
  riskLevel: ToolRiskLevel;
  sideEffectKind: ToolSideEffectKind;
  requiresApproval: boolean;
  approvalId?: string;
  timeoutMs: number;
  maxRetries: number;
  attemptCount: number;
  idempotencyKey: string;
  status: TaskStepStatus;
  outputSummary?: string;
  outputArtifactIds: string[];
  verificationPassed?: boolean;
  verificationChecks: Array<{ name: string; passed: boolean; detail: string }>;
  errorCode?: string;
  errorMessage?: string;
  startedAt?: number;
  completedAt?: number;
}

export interface CopilotTask {
  id: string;
  ownerUserId: string;
  conversationId: string;
  projectId?: string;
  initiatingMessageId: string;
  idempotencyKey: string;
  status: TaskStatus;
  spec: TaskSpecification;
  activeArtifactId?: string;
  baseArtifactRevision?: number;
  resultArtifactIds: string[];
  cancelRequested: boolean;
  errorCode?: string;
  errorMessage?: string;
  totalTokensUsed: number;
  toolCallCount: number;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface CopilotApproval {
  id: string;
  taskId: string;
  stepId: string;
  ownerUserId: string;
  toolId: string;
  reason: string;
  proposedInputRedacted: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  decidedAt?: number;
  createdAt: number;
}

export interface CopilotExecutionTrace {
  id: string;
  taskId: string;
  ownerUserId: string;
  conversationId: string;
  contextSelection: ContextDebugDiagnostics;
  selectedTools: string[];
  steps: Array<{
    stepId: string;
    toolId: string;
    status: TaskStepStatus;
    attemptCount: number;
    durationMs: number;
    verificationPassed: boolean;
    errorCode?: string;
  }>;
  approvals: Array<{ approvalId: string; toolId: string; status: string }>;
  finalStatus: TaskStatus;
  totalDurationMs: number;
  createdAt: number;
}

/**
 * Context Compiler Output (Part 5)
 */
export interface TaggedContextItem {
  id: string;
  sourceTag: EpistemicSourceTag;
  content: string;
  sourceRef: string;
  sequenceNumber?: number;
  artifactId?: string;
  revision?: number;
  memoryId?: string;
  priority: number;
  estimatedChars: number;
}

export interface ContextDebugDiagnostics {
  conversationId: string;
  ownerUserId: string;
  selectedMessageIds: string[];
  retrievedOlderMessageIds: string[];
  summaryId?: string;
  summaryVersion?: number;
  retrievedMemoryIds: string[];
  referencedArtifactIds: string[];
  activeArtifactId?: string;
  activeArtifactRevision?: number;
  activeConstraints: string[];
  omittedItems: Array<{ id: string; reason: string }>;
  unresolvedReferences: string[];
  totalBudgetChars: number;
  usedBudgetChars: number;
}

export interface CompiledContextPackage {
  conversationId: string;
  ownerUserId: string;
  projectId?: string;
  currentUserMessage: string;
  workingContext: WorkingContextState;
  summary?: StructuredConversationSummary;
  items: TaggedContextItem[];
  recentMessages: CanonicalMessage[];
  retrievedOlderMessages: CanonicalMessage[];
  memories: ScopedMemoryRecord[];
  activeArtifact?: {
    artifact: CopilotArtifact;
    latestRevision: CopilotArtifactRevision;
  };
  referencedArtifacts: Array<{
    artifact: CopilotArtifact;
    latestRevision: CopilotArtifactRevision;
  }>;
  diagnostics: ContextDebugDiagnostics;
  renderedContextText: string;
}
