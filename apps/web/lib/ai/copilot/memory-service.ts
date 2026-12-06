/**
 * MUXARO Copilot — Persistent Scoped Memory Service (Parts 3.4, 4, & 6)
 * Implements:
 *  - Scoped isolation: user | project | conversation | workspace
 *  - Categories: semantic | episodic | procedural | project | user
 *  - Provenance & Evidence classification
 *  - Sensitivity / Secret filtering (never dumps credentials/PII into durable memory)
 *  - Hybrid retrieval (exact identifier + lexical BM25-like overlap + recency + evidence quality)
 *  - Conflict resolution & superseding (`supersedesMemoryId`)
 *  - Strict `memoryEnabled` policy enforcement
 */

import type { ICopilotPersistenceStore } from './persistence-store.ts';
import type {
  MemoryCategory,
  MemoryEvidenceType,
  MemoryScopeType,
  MemorySensitivity,
  ScopedMemoryRecord,
} from './types.ts';

const SENSITIVE_MEMORY_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'AWS Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'API Secret Key', regex: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{12,}\b/ },
  { label: 'Google API Key', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { label: 'GitHub Token', regex: /\bgh[ps]_[A-Za-z0-9]{20,}\b/ },
  { label: 'Private Key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: 'JWT Token', regex: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/ },
  { label: 'Password Literal', regex: /\b(?:my\s+)?password\s+(?:is|=|:)\s*\S+/i },
  { label: 'SSN', regex: /\b\d{3}-\d{2}-\d{4}\b/ },
  { label: 'Aadhaar', regex: /\b\d{4}\s?\d{4}\s?\d{4}\b/ },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
  'where', 'which', 'will', 'would', 'should', 'could', 'about', 'into', 'your',
  'user', 'project', 'make', 'always', 'prefer', 'remember', 'please',
]);

export function tokenizeMemoryText(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9_.-]+/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    )
  );
}

export function detectSensitiveMemoryContent(text: string): {
  sensitive: boolean;
  reason?: string;
  classification: MemorySensitivity;
} {
  for (const pat of SENSITIVE_MEMORY_PATTERNS) {
    if (pat.regex.test(text)) {
      return {
        sensitive: true,
        reason: `Blocked durable memory retention of sensitive material (${pat.label}).`,
        classification: 'restricted',
      };
    }
  }
  if (/\b(medical|diagnosis|health|salary|bank account|iban)\b/i.test(text)) {
    return {
      sensitive: false,
      classification: 'personal',
    };
  }
  return {
    sensitive: false,
    classification: 'internal',
  };
}

function jaccardSimilarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

const EVIDENCE_WEIGHT: Record<MemoryEvidenceType, number> = {
  explicitly_stated: 1.0,
  externally_verified: 0.95,
  directly_observed: 0.9,
  derived_behavior: 0.72,
  inferred: 0.55,
  unverified: 0.35,
};

export interface CreateMemoryInput {
  ownerUserId: string;
  scopeType: MemoryScopeType;
  scopeId: string;
  memoryType: MemoryCategory;
  content: string;
  structuredValue?: Record<string, unknown>;
  sourceMessageIds?: string[];
  sourceArtifactIds?: string[];
  evidenceType: MemoryEvidenceType;
  confidence?: number;
  importance?: number;
  expiresAt?: number;
  userConfirmed?: boolean;
  conflictTopicKey?: string;
  memoryEnabled?: boolean;
}

export interface RetrieveMemoryQuery {
  ownerUserId: string;
  query: string;
  conversationId?: string;
  projectId?: string;
  memoryEnabled?: boolean;
  topK?: number;
}

export interface ScoredMemoryItem {
  record: ScopedMemoryRecord;
  score: number;
  matchedTerms: string[];
}

export class CopilotMemoryService {
  private store: ICopilotPersistenceStore;

  constructor(store: ICopilotPersistenceStore) {
    this.store = store;
  }

  /**
   * Persists a scoped memory record after enforcing privacy/sensitivity rules,
   * provenance requirements, and optional conflict superseding within the same scope.
   */
  async createOrSupersedeMemory(input: CreateMemoryInput): Promise<{
    saved: boolean;
    record?: ScopedMemoryRecord;
    supersededIds: string[];
    rejectedReason?: string;
  }> {
    if (input.memoryEnabled === false && !input.userConfirmed) {
      return {
        saved: false,
        supersededIds: [],
        rejectedReason: 'Long-term memory is disabled for this session.',
      };
    }

    const cleanContent = input.content.trim().slice(0, 600);
    if (!cleanContent) {
      return {
        saved: false,
        supersededIds: [],
        rejectedReason: 'Memory content cannot be empty.',
      };
    }

    const sensitivity = detectSensitiveMemoryContent(cleanContent);
    if (sensitivity.sensitive) {
      return {
        saved: false,
        supersededIds: [],
        rejectedReason: sensitivity.reason,
      };
    }

    if (sensitivity.classification === 'personal' && !input.userConfirmed) {
      return {
        saved: false,
        supersededIds: [],
        rejectedReason: 'Personal sensitive details require explicit user confirmation before durable storage.',
      };
    }

    const existingSameScope = await this.store.listMemories(input.ownerUserId, {
      scopeType: input.scopeType,
      scopeId: input.scopeId,
    });

    const newTokens = tokenizeMemoryText(cleanContent);
    const supersededIds: string[] = [];
    let latestSupersededId: string | undefined;
    let nextVersion = 1;

    for (const ex of existingSameScope) {
      const sameTopicKey =
        Boolean(input.conflictTopicKey) &&
        ex.structuredValue?.topicKey === input.conflictTopicKey;
      const exTokens = tokenizeMemoryText(ex.content);
      const sim = jaccardSimilarity(newTokens, exTokens);
      if (sameTopicKey || (ex.memoryType === input.memoryType && sim >= 0.58)) {
        await this.store.updateMemory(input.ownerUserId, ex.id, { status: 'superseded' });
        supersededIds.push(ex.id);
        latestSupersededId = ex.id;
        nextVersion = Math.max(nextVersion, (ex.version || 1) + 1);
      }
    }

    const now = Date.now();
    const record: ScopedMemoryRecord = {
      id: `mem_${now}_${Math.random().toString(36).slice(2, 8)}`,
      ownerUserId: input.ownerUserId,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      memoryType: input.memoryType,
      content: cleanContent,
      structuredValue: input.conflictTopicKey
        ? { ...(input.structuredValue || {}), topicKey: input.conflictTopicKey }
        : input.structuredValue,
      sourceMessageIds: input.sourceMessageIds || [],
      sourceArtifactIds: input.sourceArtifactIds || [],
      evidenceType: input.evidenceType,
      confidence: Math.max(0, Math.min(1, input.confidence ?? (input.evidenceType === 'explicitly_stated' ? 0.95 : 0.7))),
      importance: Math.max(0, Math.min(1, input.importance ?? 0.75)),
      createdAt: now,
      updatedAt: now,
      lastAccessedAt: now,
      expiresAt: input.expiresAt,
      status: 'active',
      supersedesMemoryId: latestSupersededId,
      userConfirmed: Boolean(input.userConfirmed),
      sensitivityClassification: sensitivity.classification,
      version: nextVersion,
    };

    const saved = await this.store.saveMemory(record);
    return { saved: true, record: saved, supersededIds };
  }

  /**
   * Corrects a mistaken memory by creating a new superseding version with provenance
   * and marking the inaccurate memory as superseded.
   */
  async correctMemory(params: {
    ownerUserId: string;
    memoryId: string;
    correctedContent: string;
    sourceMessageId?: string;
    structuredValue?: Record<string, unknown>;
  }): Promise<{ ok: boolean; updated?: ScopedMemoryRecord; error?: string }> {
    const existing = await this.store.getMemory(params.ownerUserId, params.memoryId);
    if (!existing) {
      return { ok: false, error: 'Memory record not found.' };
    }
    const sensitivity = detectSensitiveMemoryContent(params.correctedContent);
    if (sensitivity.sensitive) {
      return { ok: false, error: sensitivity.reason };
    }

    await this.store.updateMemory(params.ownerUserId, existing.id, { status: 'superseded' });
    const now = Date.now();
    const replacement: ScopedMemoryRecord = {
      ...existing,
      id: `mem_${now}_${Math.random().toString(36).slice(2, 8)}`,
      content: params.correctedContent.trim().slice(0, 600),
      structuredValue: params.structuredValue ?? existing.structuredValue,
      sourceMessageIds: params.sourceMessageId
        ? Array.from(new Set([...existing.sourceMessageIds, params.sourceMessageId]))
        : existing.sourceMessageIds,
      evidenceType: 'explicitly_stated',
      confidence: 0.98,
      userConfirmed: true,
      supersedesMemoryId: existing.id,
      status: 'active',
      version: (existing.version || 1) + 1,
      createdAt: now,
      updatedAt: now,
      lastAccessedAt: now,
    };
    const saved = await this.store.saveMemory(replacement);
    return { ok: true, updated: saved };
  }

  /**
   * Retrieves relevant memories filtered by authorization and strict scope boundaries BEFORE scoring.
   * Project A memories are never leaked into Project B.
   */
  async retrieveRelevantMemories(query: RetrieveMemoryQuery): Promise<ScoredMemoryItem[]> {
    if (query.memoryEnabled === false) {
      return [];
    }

    const allOwned = await this.store.listMemories(query.ownerUserId, { includeInactive: false });
    const authorizedInScope = allOwned.filter((m) => {
      if (m.scopeType === 'user' || m.scopeType === 'workspace') {
        return m.scopeId === query.ownerUserId || m.scopeId === 'global';
      }
      if (m.scopeType === 'project') {
        return Boolean(query.projectId) && m.scopeId === query.projectId;
      }
      if (m.scopeType === 'conversation') {
        return Boolean(query.conversationId) && m.scopeId === query.conversationId;
      }
      return false;
    });

    const queryTokens = tokenizeMemoryText(query.query);
    const queryLower = query.query.toLowerCase();
    const now = Date.now();

    const scored: ScoredMemoryItem[] = authorizedInScope.map((m) => {
      const memTokens = tokenizeMemoryText(m.content);
      const matchedTerms = memTokens.filter((t) => queryTokens.includes(t) || queryLower.includes(t));
      const lexicalScore = queryTokens.length > 0 ? matchedTerms.length / Math.sqrt(queryTokens.length * Math.max(1, memTokens.length)) : 0.25;
      const scopeBoost =
        m.scopeType === 'conversation'
          ? 0.35
          : m.scopeType === 'project'
            ? 0.28
            : 0.15;
      const evidenceScore = EVIDENCE_WEIGHT[m.evidenceType] * 0.25;
      const ageDays = Math.max(0, (now - m.updatedAt) / 86_400_000);
      const recencyBoost = Math.exp(-ageDays / 45) * 0.12;
      const confirmBoost = m.userConfirmed ? 0.12 : 0;

      const totalScore = Number(
        (lexicalScore * 0.65 + scopeBoost + evidenceScore + recencyBoost + confirmBoost * m.confidence).toFixed(4)
      );
      return { record: m, score: totalScore, matchedTerms };
    });

    const topK = query.topK ?? 8;
    const picked = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    // Update access timestamps asynchronously without altering confidence
    for (const item of picked) {
      await this.store.updateMemory(query.ownerUserId, item.record.id, { lastAccessedAt: now });
    }

    return picked;
  }

  /**
   * Detects explicit user "remember ..." requests so the harness/copilot can persist them
   * only through the verified memory store (never pretending it saved when it didn't).
   */
  extractExplicitSaveDirective(userText: string): {
    isExplicitSave: boolean;
    scopeHint: 'project' | 'user';
    ruleContent: string;
    topicKey?: string;
  } | null {
    const clean = userText.trim();
    const isSave =
      /\b(remember\s+(?:this|that)|save\s+(?:this\s+)?(?:preference|rule)|for\s+future\s+projects|always\s+use|from\s+now\s+on)\b/i.test(
        clean
      );
    if (!isSave) return null;

    const scopeHint: 'project' | 'user' = /\b(this\s+project|for\s+project|in\s+this\s+project)\b/i.test(clean)
      ? 'project'
      : 'user';

    const topicKey = /\b(pdf|docx|format|export)\b/i.test(clean)
      ? 'export_format'
      : /\b(tone|formal|casual|style)\b/i.test(clean)
        ? 'writing_tone'
        : /\b(table|compact|concise|summary)\b/i.test(clean)
          ? 'layout_preference'
          : undefined;

    return {
      isExplicitSave: true,
      scopeHint,
      ruleContent: clean.slice(0, 240),
      topicKey,
    };
  }
}
