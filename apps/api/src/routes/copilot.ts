/**
 * Project MUXARO — Authenticated Canonical Copilot Persistence API (/api/v1/copilot/*)
 * Enforces strict per-actor authorization isolation (`resolveRequestAuth`),
 * atomic SQLite transactions (`runInTransaction`), optimistic concurrency checks,
 * idempotency deduplication, and task state-machine transition validation.
 */

import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getDb, runInTransaction } from '../db/database.js';
import { resolveRequestAuth } from '../middleware/auth.middleware.js';

const ALLOWED_TASK_TRANSITIONS: Record<string, Set<string>> = {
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

const ConversationUpsertSchema = z.object({
  id: z.string().min(1).max(128),
  projectId: z.string().max(128).optional(),
  title: z.string().min(1).max(255),
  pinned: z.boolean().optional(),
  activeArtifactId: z.string().max(128).optional(),
  activeTaskId: z.string().max(128).optional(),
  memoryEnabled: z.boolean().optional(),
});

const MessageAppendSchema = z.object({
  id: z.string().min(1).max(128),
  role: z.enum(['user', 'assistant', 'system', 'tool']),
  content: z.string().max(200_000),
  contentParts: z.array(z.record(z.string(), z.unknown())).optional(),
  replyToMessageId: z.string().optional(),
  attachmentIds: z.array(z.string()).optional(),
  artifactIds: z.array(z.string()).optional(),
  messageStatus: z.enum(['queued', 'streaming', 'completed', 'interrupted', 'failed']).optional(),
  idempotencyKey: z.string().max(255).optional(),
  redactionStatus: z.enum(['none', 'masked_for_cloud', 'redacted_pii']).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const MemoryCreateSchema = z.object({
  id: z.string().min(1).max(128),
  scopeType: z.enum(['user', 'project', 'conversation', 'workspace']),
  scopeId: z.string().min(1).max(128),
  memoryType: z.enum(['semantic', 'episodic', 'procedural', 'project', 'user']),
  content: z.string().min(1).max(600),
  structuredValue: z.record(z.string(), z.unknown()).optional(),
  sourceMessageIds: z.array(z.string()).optional(),
  sourceArtifactIds: z.array(z.string()).optional(),
  evidenceType: z.enum([
    'explicitly_stated',
    'directly_observed',
    'derived_behavior',
    'inferred',
    'externally_verified',
    'unverified',
  ]),
  confidence: z.number().min(0).max(1).optional(),
  importance: z.number().min(0).max(1).optional(),
  supersedesMemoryId: z.string().optional(),
  userConfirmed: z.boolean().optional(),
  sensitivityClassification: z.enum(['public', 'internal', 'personal', 'restricted']).optional(),
  expiresAt: z.number().optional(),
});

const ArtifactCreateSchema = z.object({
  artifact: z.object({
    id: z.string().min(1).max(128),
    conversationId: z.string().min(1).max(128),
    projectId: z.string().optional(),
    title: z.string().min(1).max(255),
    kind: z.enum(['document_ir', 'pdf', 'xlsx', 'docx', 'csv', 'image', 'audio', 'video', 'other']),
  }),
  revision: z.object({
    id: z.string().min(1).max(128),
    taskId: z.string().optional(),
    filename: z.string().min(1).max(255),
    mediaType: z.string().min(1).max(128),
    sizeBytes: z.number().int().nonnegative(),
    checksumSha256: z.string().optional(),
    documentIr: z.record(z.string(), z.unknown()).optional(),
    binaryBase64: z.string().optional(),
    verification: z.record(z.string(), z.unknown()).optional(),
    createdByMessageId: z.string().optional(),
  }),
});

const RevisionAppendSchema = z.object({
  expectedBaseRevision: z.number().int().positive(),
  revision: z.object({
    id: z.string().min(1).max(128),
    taskId: z.string().optional(),
    filename: z.string().min(1).max(255),
    mediaType: z.string().min(1).max(128),
    sizeBytes: z.number().int().nonnegative(),
    checksumSha256: z.string().optional(),
    documentIr: z.record(z.string(), z.unknown()).optional(),
    binaryBase64: z.string().optional(),
    verification: z.record(z.string(), z.unknown()).optional(),
    createdByMessageId: z.string().optional(),
  }),
});

const TaskCreateSchema = z.object({
  id: z.string().min(1).max(128),
  conversationId: z.string().min(1).max(128),
  projectId: z.string().optional(),
  initiatingMessageId: z.string().min(1),
  idempotencyKey: z.string().min(1).max(255),
  status: z.string().min(1),
  spec: z.record(z.string(), z.unknown()),
  activeArtifactId: z.string().optional(),
  baseArtifactRevision: z.number().optional(),
});

export const copilotRoutes: FastifyPluginAsync = async (app) => {
  // Projects
  app.get('/copilot/projects', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM copilot_projects WHERE owner_user_id = ? ORDER BY updated_at DESC')
      .all(auth.actorId);
    return reply.send({ ok: true, projects: rows });
  });

  app.post('/copilot/projects', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const body = z
      .object({
        id: z.string().min(1).max(128),
        name: z.string().min(1).max(255),
        description: z.string().optional(),
        instructions: z.string().optional(),
      })
      .safeParse(request.body);
    if (!body.success) return reply.code(400).send({ ok: false, error: 'Invalid project payload.' });
    const db = getDb();
    const existing = db
      .prepare('SELECT owner_user_id FROM copilot_projects WHERE id = ?')
      .get(body.data.id) as { owner_user_id: string } | undefined;
    if (existing && existing.owner_user_id !== auth.actorId) {
      return reply.code(403).send({ ok: false, error: 'Forbidden' });
    }
    const now = Date.now();
    db.prepare(
      `INSERT INTO copilot_projects (id, owner_user_id, name, description, instructions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, instructions = excluded.instructions, updated_at = excluded.updated_at`
    ).run(
      body.data.id,
      auth.actorId,
      body.data.name,
      body.data.description || null,
      body.data.instructions || null,
      now,
      now
    );
    return reply.code(201).send({ ok: true, id: body.data.id });
  });

  // Conversations
  app.get('/copilot/conversations', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    const rows = db
      .prepare(
        'SELECT * FROM copilot_conversations WHERE owner_user_id = ? ORDER BY pinned DESC, updated_at DESC LIMIT 100'
      )
      .all(auth.actorId);
    return reply.send({ ok: true, conversations: rows });
  });

  app.post('/copilot/conversations', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const parsed = ConversationUpsertSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid conversation payload.' });
    const d = parsed.data;
    const db = getDb();
    const existing = db
      .prepare('SELECT owner_user_id FROM copilot_conversations WHERE id = ?')
      .get(d.id) as { owner_user_id: string } | undefined;
    if (existing && existing.owner_user_id !== auth.actorId) {
      return reply.code(403).send({ ok: false, error: 'Forbidden' });
    }
    const now = Date.now();
    db.prepare(
      `INSERT INTO copilot_conversations (id, owner_user_id, project_id, title, pinned, active_artifact_id, active_task_id, memory_enabled, last_sequence_number, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         project_id = COALESCE(excluded.project_id, copilot_conversations.project_id),
         title = excluded.title,
         pinned = excluded.pinned,
         active_artifact_id = COALESCE(excluded.active_artifact_id, copilot_conversations.active_artifact_id),
         active_task_id = COALESCE(excluded.active_task_id, copilot_conversations.active_task_id),
         memory_enabled = excluded.memory_enabled,
         updated_at = excluded.updated_at`
    ).run(
      d.id,
      auth.actorId,
      d.projectId || null,
      d.title,
      d.pinned ? 1 : 0,
      d.activeArtifactId || null,
      d.activeTaskId || null,
      d.memoryEnabled === false ? 0 : 1,
      now,
      now
    );
    const row = db.prepare('SELECT * FROM copilot_conversations WHERE id = ?').get(d.id);
    return reply.send({ ok: true, conversation: row });
  });

  app.get<{ Params: { id: string } }>('/copilot/conversations/:id', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    const row = db.prepare('SELECT * FROM copilot_conversations WHERE id = ?').get(request.params.id) as any;
    if (!row) return reply.code(404).send({ ok: false, error: 'Conversation not found.' });
    if (row.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });
    return reply.send({ ok: true, conversation: row });
  });

  // Canonical Messages (with atomic sequence numbers & idempotency)
  app.get<{ Params: { id: string }; Querystring: { limit?: string; offset?: string; aroundSequence?: string } }>(
    '/copilot/conversations/:id/messages',
    async (request, reply) => {
      const auth = resolveRequestAuth(request, reply);
      const db = getDb();
      const conv = db.prepare('SELECT owner_user_id FROM copilot_conversations WHERE id = ?').get(request.params.id) as
        | { owner_user_id: string }
        | undefined;
      if (!conv) return reply.code(404).send({ ok: false, error: 'Conversation not found.' });
      if (conv.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });

      const limit = Math.min(200, Math.max(1, Number(request.query.limit || 100)));
      const offset = Math.max(0, Number(request.query.offset || 0));
      const around = request.query.aroundSequence ? Number(request.query.aroundSequence) : null;

      const rows =
        around !== null && Number.isFinite(around)
          ? db
              .prepare(
                `SELECT * FROM copilot_messages
                 WHERE conversation_id = ? AND user_id = ? AND sequence_number BETWEEN ? AND ?
                 ORDER BY sequence_number ASC`
              )
              .all(request.params.id, auth.actorId, Math.max(1, around - Math.floor(limit / 2)), around + Math.floor(limit / 2))
          : db
              .prepare(
                `SELECT * FROM copilot_messages
                 WHERE conversation_id = ? AND user_id = ?
                 ORDER BY sequence_number ASC LIMIT ? OFFSET ?`
              )
              .all(request.params.id, auth.actorId, limit, offset);

      return reply.send({ ok: true, messages: rows });
    }
  );

  app.post<{ Params: { id: string } }>('/copilot/conversations/:id/messages', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const parsed = MessageAppendSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid message payload.' });
    const d = parsed.data;
    const db = getDb();

    const conv = db.prepare('SELECT owner_user_id FROM copilot_conversations WHERE id = ?').get(request.params.id) as
      | { owner_user_id: string }
      | undefined;
    if (!conv) return reply.code(404).send({ ok: false, error: 'Conversation not found.' });
    if (conv.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });

    const saved = runInTransaction((tx) => {
      if (d.idempotencyKey) {
        const existing = tx
          .prepare(
            'SELECT * FROM copilot_messages WHERE conversation_id = ? AND user_id = ? AND idempotency_key = ?'
          )
          .get(request.params.id, auth.actorId, d.idempotencyKey);
        if (existing) return existing;
      }
      const curConv = tx
        .prepare('SELECT last_sequence_number FROM copilot_conversations WHERE id = ?')
        .get(request.params.id) as { last_sequence_number: number };
      const nextSeq = (curConv?.last_sequence_number || 0) + 1;
      const now = Date.now();
      tx.prepare('UPDATE copilot_conversations SET last_sequence_number = ?, updated_at = ? WHERE id = ?').run(
        nextSeq,
        now,
        request.params.id
      );
      tx.prepare(
        `INSERT INTO copilot_messages (
           id, conversation_id, user_id, role, content, content_parts_json,
           sequence_number, reply_to_message_id, attachment_ids_json, artifact_ids_json,
           message_status, idempotency_key, redaction_status, metadata_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        d.id,
        request.params.id,
        auth.actorId,
        d.role,
        d.content,
        JSON.stringify(d.contentParts || []),
        nextSeq,
        d.replyToMessageId || null,
        JSON.stringify(d.attachmentIds || []),
        JSON.stringify(d.artifactIds || []),
        d.messageStatus || 'completed',
        d.idempotencyKey || null,
        d.redactionStatus || 'none',
        JSON.stringify(d.metadata || {}),
        now
      );
      return tx.prepare('SELECT * FROM copilot_messages WHERE id = ?').get(d.id);
    }, db);

    return reply.code(201).send({ ok: true, message: saved });
  });

  // Scoped Memories
  app.get<{ Querystring: { scopeType?: string; scopeId?: string } }>('/copilot/memories', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    let sql = "SELECT * FROM copilot_memories WHERE owner_user_id = ? AND status = 'active'";
    const args: any[] = [auth.actorId];
    if (request.query.scopeType) {
      sql += ' AND scope_type = ?';
      args.push(request.query.scopeType);
    }
    if (request.query.scopeId) {
      sql += ' AND scope_id = ?';
      args.push(request.query.scopeId);
    }
    sql += ' ORDER BY updated_at DESC LIMIT 100';
    const rows = db.prepare(sql).all(...args);
    return reply.send({ ok: true, memories: rows });
  });

  app.post('/copilot/memories', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const parsed = MemoryCreateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid memory payload.' });
    const d = parsed.data;
    const db = getDb();
    const now = Date.now();

    const saved = runInTransaction((tx) => {
      if (d.supersedesMemoryId) {
        const old = tx.prepare('SELECT owner_user_id FROM copilot_memories WHERE id = ?').get(d.supersedesMemoryId) as
          | { owner_user_id: string }
          | undefined;
        if (old && old.owner_user_id !== auth.actorId) {
          throw new Error('FORBIDDEN_MEMORY');
        }
        tx.prepare("UPDATE copilot_memories SET status = 'superseded', updated_at = ? WHERE id = ? AND owner_user_id = ?").run(
          now,
          d.supersedesMemoryId,
          auth.actorId
        );
      }

      tx.prepare(
        `INSERT INTO copilot_memories (
           id, owner_user_id, scope_type, scope_id, memory_type, content, structured_value_json,
           source_message_ids_json, source_artifact_ids_json, evidence_type, confidence, importance,
           status, supersedes_memory_id, user_confirmed, sensitivity_classification, version,
           created_at, updated_at, last_accessed_at, expires_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, 1, ?, ?, ?, ?)`
      ).run(
        d.id,
        auth.actorId,
        d.scopeType,
        d.scopeId,
        d.memoryType,
        d.content,
        d.structuredValue ? JSON.stringify(d.structuredValue) : null,
        JSON.stringify(d.sourceMessageIds || []),
        JSON.stringify(d.sourceArtifactIds || []),
        d.evidenceType,
        d.confidence ?? 0.9,
        d.importance ?? 0.75,
        d.supersedesMemoryId || null,
        d.userConfirmed ? 1 : 0,
        d.sensitivityClassification || 'internal',
        now,
        now,
        now,
        d.expiresAt ?? null
      );
      return tx.prepare('SELECT * FROM copilot_memories WHERE id = ?').get(d.id);
    }, db);

    return reply.code(201).send({ ok: true, memory: saved });
  });

  app.delete<{ Params: { id: string } }>('/copilot/memories/:id', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    const existing = db.prepare('SELECT owner_user_id FROM copilot_memories WHERE id = ?').get(request.params.id) as
      | { owner_user_id: string }
      | undefined;
    if (!existing) return reply.code(404).send({ ok: false, error: 'Memory not found.' });
    if (existing.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });
    db.prepare('DELETE FROM copilot_memories WHERE id = ? AND owner_user_id = ?').run(request.params.id, auth.actorId);
    return reply.send({ ok: true, deleted: true });
  });

  // Artifacts & Optimistic Concurrency Revisions
  app.post('/copilot/artifacts', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const parsed = ArtifactCreateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid artifact payload.' });
    const { artifact: a, revision: r } = parsed.data;
    const db = getDb();

    const conv = db.prepare('SELECT owner_user_id FROM copilot_conversations WHERE id = ?').get(a.conversationId) as
      | { owner_user_id: string }
      | undefined;
    if (!conv || conv.owner_user_id !== auth.actorId) {
      return reply.code(403).send({ ok: false, error: 'Forbidden conversation scope.' });
    }

    const now = Date.now();
    runInTransaction((tx) => {
      tx.prepare(
        `INSERT INTO copilot_artifacts (id, owner_user_id, conversation_id, project_id, title, kind, current_revision, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(a.id, auth.actorId, a.conversationId, a.projectId || null, a.title, a.kind, now, now);

      tx.prepare(
        `INSERT INTO copilot_artifact_revisions (
           id, artifact_id, owner_user_id, conversation_id, task_id, revision, filename, media_type,
           size_bytes, checksum_sha256, document_ir_json, binary_base64, verification_json, created_by_message_id, created_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        r.id,
        a.id,
        auth.actorId,
        a.conversationId,
        r.taskId || null,
        r.filename,
        r.mediaType,
        r.sizeBytes,
        r.checksumSha256 || null,
        r.documentIr ? JSON.stringify(r.documentIr) : null,
        r.binaryBase64 || null,
        r.verification ? JSON.stringify(r.verification) : null,
        r.createdByMessageId || null,
        now
      );

      tx.prepare('UPDATE copilot_conversations SET active_artifact_id = ?, updated_at = ? WHERE id = ?').run(
        a.id,
        now,
        a.conversationId
      );
    }, db);

    return reply.code(201).send({ ok: true, artifactId: a.id, revision: 1 });
  });

  app.post<{ Params: { id: string } }>('/copilot/artifacts/:id/revisions', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const parsed = RevisionAppendSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid revision payload.' });
    const db = getDb();
    const art = db.prepare('SELECT * FROM copilot_artifacts WHERE id = ?').get(request.params.id) as any;
    if (!art) return reply.code(404).send({ ok: false, error: 'Artifact not found.' });
    if (art.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });
    if (art.current_revision !== parsed.data.expectedBaseRevision) {
      return reply.code(409).send({
        ok: false,
        code: 'REVISION_CONFLICT',
        error: `Expected revision ${parsed.data.expectedBaseRevision}, current is ${art.current_revision}.`,
      });
    }
    const nextRev = art.current_revision + 1;
    const now = Date.now();
    const r = parsed.data.revision;
    runInTransaction((tx) => {
      tx.prepare(
        `INSERT INTO copilot_artifact_revisions (
           id, artifact_id, owner_user_id, conversation_id, task_id, revision, filename, media_type,
           size_bytes, checksum_sha256, document_ir_json, binary_base64, verification_json, created_by_message_id, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        r.id,
        art.id,
        auth.actorId,
        art.conversation_id,
        r.taskId || null,
        nextRev,
        r.filename,
        r.mediaType,
        r.sizeBytes,
        r.checksumSha256 || null,
        r.documentIr ? JSON.stringify(r.documentIr) : null,
        r.binaryBase64 || null,
        r.verification ? JSON.stringify(r.verification) : null,
        r.createdByMessageId || null,
        now
      );
      tx.prepare('UPDATE copilot_artifacts SET current_revision = ?, updated_at = ? WHERE id = ?').run(nextRev, now, art.id);
    }, db);
    return reply.code(201).send({ ok: true, artifactId: art.id, revision: nextRev });
  });

  app.get<{ Params: { id: string } }>('/copilot/artifacts/:id', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    const art = db.prepare('SELECT * FROM copilot_artifacts WHERE id = ?').get(request.params.id) as any;
    if (!art) return reply.code(404).send({ ok: false, error: 'Artifact not found.' });
    if (art.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });
    const revisions = db
      .prepare('SELECT * FROM copilot_artifact_revisions WHERE artifact_id = ? ORDER BY revision ASC')
      .all(art.id);
    return reply.send({ ok: true, artifact: art, revisions });
  });

  app.get<{ Params: { id: string }; Querystring: { rev?: string } }>(
    '/copilot/artifacts/:id/download',
    async (request, reply) => {
      const auth = resolveRequestAuth(request, reply);
      const db = getDb();
      const art = db.prepare('SELECT * FROM copilot_artifacts WHERE id = ?').get(request.params.id) as any;
      if (!art) return reply.code(404).send({ ok: false, error: 'Artifact not found.' });
      if (art.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });

      const targetRev = request.query.rev ? Number(request.query.rev) : art.current_revision;
      const rev = db
        .prepare('SELECT * FROM copilot_artifact_revisions WHERE artifact_id = ? AND revision = ?')
        .get(art.id, targetRev) as any;
      if (!rev || !rev.binary_base64) {
        return reply.code(404).send({ ok: false, error: 'Binary artifact revision not found.' });
      }
      const buf = Buffer.from(rev.binary_base64, 'base64');
      reply.header('Content-Type', rev.media_type);
      reply.header('Content-Disposition', `attachment; filename="${rev.filename}"`);
      return reply.send(buf);
    }
  );

  // Tasks & Transitions
  app.post('/copilot/tasks', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const parsed = TaskCreateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid task payload.' });
    const d = parsed.data;
    const db = getDb();
    const conv = db.prepare('SELECT owner_user_id FROM copilot_conversations WHERE id = ?').get(d.conversationId) as
      | { owner_user_id: string }
      | undefined;
    if (!conv || conv.owner_user_id !== auth.actorId) {
      return reply.code(403).send({ ok: false, error: 'Forbidden' });
    }
    const existing = db
      .prepare('SELECT * FROM copilot_tasks WHERE owner_user_id = ? AND conversation_id = ? AND idempotency_key = ?')
      .get(auth.actorId, d.conversationId, d.idempotencyKey);
    if (existing) {
      return reply.send({ ok: true, deduplicated: true, task: existing });
    }
    const now = Date.now();
    db.prepare(
      `INSERT INTO copilot_tasks (
         id, owner_user_id, conversation_id, project_id, initiating_message_id, idempotency_key,
         status, spec_json, active_artifact_id, base_artifact_revision, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      d.id,
      auth.actorId,
      d.conversationId,
      d.projectId || null,
      d.initiatingMessageId,
      d.idempotencyKey,
      d.status,
      JSON.stringify(d.spec),
      d.activeArtifactId || null,
      d.baseArtifactRevision ?? null,
      now,
      now
    );
    const created = db.prepare('SELECT * FROM copilot_tasks WHERE id = ?').get(d.id);
    return reply.code(201).send({ ok: true, deduplicated: false, task: created });
  });

  app.patch<{ Params: { id: string } }>('/copilot/tasks/:id', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const body = z
      .object({
        status: z.string().optional(),
        cancelRequested: z.boolean().optional(),
        errorCode: z.string().optional(),
        errorMessage: z.string().optional(),
      })
      .safeParse(request.body);
    if (!body.success) return reply.code(400).send({ ok: false, error: 'Invalid task patch.' });
    const db = getDb();
    const task = db.prepare('SELECT * FROM copilot_tasks WHERE id = ?').get(request.params.id) as any;
    if (!task) return reply.code(404).send({ ok: false, error: 'Task not found.' });
    if (task.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });

    if (body.data.status && body.data.status !== task.status) {
      const allowed = ALLOWED_TASK_TRANSITIONS[task.status];
      if (!allowed || !allowed.has(body.data.status)) {
        return reply.code(409).send({
          ok: false,
          code: 'INVALID_STATE_TRANSITION',
          error: `Cannot transition task from ${task.status} to ${body.data.status}.`,
        });
      }
    }
    const now = Date.now();
    db.prepare(
      `UPDATE copilot_tasks
       SET status = COALESCE(?, status),
           cancel_requested = COALESCE(?, cancel_requested),
           error_code = COALESCE(?, error_code),
           error_message = COALESCE(?, error_message),
           updated_at = ?
       WHERE id = ?`
    ).run(
      body.data.status || null,
      typeof body.data.cancelRequested === 'boolean' ? (body.data.cancelRequested ? 1 : 0) : null,
      body.data.errorCode || null,
      body.data.errorMessage || null,
      now,
      task.id
    );
    const updated = db.prepare('SELECT * FROM copilot_tasks WHERE id = ?').get(task.id);
    return reply.send({ ok: true, task: updated });
  });

  app.get<{ Params: { id: string } }>('/copilot/tasks/:id', async (request, reply) => {
    const auth = resolveRequestAuth(request, reply);
    const db = getDb();
    const task = db.prepare('SELECT * FROM copilot_tasks WHERE id = ?').get(request.params.id) as any;
    if (!task) return reply.code(404).send({ ok: false, error: 'Task not found.' });
    if (task.owner_user_id !== auth.actorId) return reply.code(403).send({ ok: false, error: 'Forbidden' });
    return reply.send({ ok: true, task });
  });
};
