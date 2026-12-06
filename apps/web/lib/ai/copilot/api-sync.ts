/**
 * MUXARO Copilot — Authenticated Server Sync Adapter
 * Wraps SnapshotCopilotStore so canonical conversations, messages, scoped memories,
 * artifacts, revisions, and tasks replicate to `/api/v1/copilot/*` whenever a backend
 * API is reachable, while staying 100% functional offline via IndexedDB.
 */

import type {
  CanonicalConversation,
  CanonicalMessage,
  CopilotArtifact,
  CopilotArtifactRevision,
  CopilotTask,
  ScopedMemoryRecord,
} from './types.ts';

function getCopilotApiBase(): string {
  if (typeof window !== 'undefined') {
    try {
      const custom = (window.localStorage.getItem('muxaro_custom_worker_url') || '').trim().replace(/\/+$/, '');
      if (custom) return /\/api\/v1$/i.test(custom) ? custom : `${custom}/api/v1`;
    } catch {}
    const envUrl = (
      (window as any).__MUXARO_VERIFIED_API_URL__ ||
      process.env.NEXT_PUBLIC_VERIFIED_API_URL ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    if (envUrl) return /\/api\/v1$/i.test(envUrl) ? envUrl : `${envUrl}/api/v1`;
  }
  return '/api/v1';
}

async function tryApiFetch(path: string, init?: RequestInit): Promise<Response | null> {
  if (typeof window === 'undefined') return null;
  try {
    const base = getCopilotApiBase();
    const res = await fetch(`${base}${path}`, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      ...init,
    });
    return res;
  } catch {
    return null;
  }
}

export async function syncConversationToServer(conv: CanonicalConversation): Promise<boolean> {
  const res = await tryApiFetch('/copilot/conversations', {
    method: 'POST',
    body: JSON.stringify({
      id: conv.id,
      projectId: conv.projectId,
      title: conv.title,
      pinned: conv.pinned,
      activeArtifactId: conv.activeArtifactId,
      activeTaskId: conv.activeTaskId,
      memoryEnabled: conv.memoryEnabled,
    }),
  });
  return Boolean(res?.ok);
}

export async function syncMessageToServer(msg: CanonicalMessage): Promise<boolean> {
  const res = await tryApiFetch(`/copilot/conversations/${encodeURIComponent(msg.conversationId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      id: msg.id,
      role: msg.role,
      content: msg.content,
      contentParts: msg.contentParts,
      replyToMessageId: msg.replyToMessageId,
      attachmentIds: msg.attachmentIds,
      artifactIds: msg.artifactIds,
      messageStatus: msg.messageStatus,
      idempotencyKey: msg.idempotencyKey,
      redactionStatus: msg.redactionStatus,
      metadata: msg.metadata,
    }),
  });
  return Boolean(res?.ok);
}

export async function syncMemoryToServer(mem: ScopedMemoryRecord): Promise<boolean> {
  const res = await tryApiFetch('/copilot/memories', {
    method: 'POST',
    body: JSON.stringify({
      id: mem.id,
      scopeType: mem.scopeType,
      scopeId: mem.scopeId,
      memoryType: mem.memoryType,
      content: mem.content,
      structuredValue: mem.structuredValue,
      sourceMessageIds: mem.sourceMessageIds,
      sourceArtifactIds: mem.sourceArtifactIds,
      evidenceType: mem.evidenceType,
      confidence: mem.confidence,
      importance: mem.importance,
      supersedesMemoryId: mem.supersedesMemoryId,
      userConfirmed: mem.userConfirmed,
      sensitivityClassification: mem.sensitivityClassification,
      expiresAt: mem.expiresAt,
    }),
  });
  return Boolean(res?.ok);
}

export async function deleteMemoryFromServer(memoryId: string): Promise<boolean> {
  const res = await tryApiFetch(`/copilot/memories/${encodeURIComponent(memoryId)}`, {
    method: 'DELETE',
  });
  return Boolean(res?.ok);
}

export async function syncArtifactToServer(
  artifact: CopilotArtifact,
  revision: CopilotArtifactRevision
): Promise<boolean> {
  if (revision.revision === 1) {
    const res = await tryApiFetch('/copilot/artifacts', {
      method: 'POST',
      body: JSON.stringify({
        artifact: {
          id: artifact.id,
          conversationId: artifact.conversationId,
          projectId: artifact.projectId,
          title: artifact.title,
          kind: artifact.kind,
        },
        revision: {
          id: revision.id,
          taskId: revision.taskId,
          filename: revision.filename,
          mediaType: revision.mediaType,
          sizeBytes: revision.sizeBytes,
          checksumSha256: revision.checksumSha256,
          documentIr: revision.documentIr,
          binaryBase64: revision.binaryBase64,
          verification: revision.verification,
          createdByMessageId: revision.createdByMessageId,
        },
      }),
    });
    return Boolean(res?.ok);
  }
  const res = await tryApiFetch(`/copilot/artifacts/${encodeURIComponent(artifact.id)}/revisions`, {
    method: 'POST',
    body: JSON.stringify({
      expectedBaseRevision: revision.revision - 1,
      revision: {
        id: revision.id,
        taskId: revision.taskId,
        filename: revision.filename,
        mediaType: revision.mediaType,
        sizeBytes: revision.sizeBytes,
        checksumSha256: revision.checksumSha256,
        documentIr: revision.documentIr,
        binaryBase64: revision.binaryBase64,
        verification: revision.verification,
        createdByMessageId: revision.createdByMessageId,
      },
    }),
  });
  return Boolean(res?.ok);
}

export async function syncTaskToServer(task: CopilotTask): Promise<boolean> {
  const res = await tryApiFetch('/copilot/tasks', {
    method: 'POST',
    body: JSON.stringify({
      id: task.id,
      conversationId: task.conversationId,
      projectId: task.projectId,
      initiatingMessageId: task.initiatingMessageId,
      idempotencyKey: task.idempotencyKey,
      status: task.status,
      spec: task.spec,
      activeArtifactId: task.activeArtifactId,
      baseArtifactRevision: task.baseArtifactRevision,
    }),
  });
  return Boolean(res?.ok);
}
