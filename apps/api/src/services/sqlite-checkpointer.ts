/**
 * Persistent SQLite-backed LangGraph Checkpointer (`BaseCheckpointSaver`).
 * Survives Fastify restarts using WAL `node:sqlite` tables (`langgraph_checkpoints`, `langgraph_writes`)
 * and preserves exact `(task_path, task_id, idx)` replay order.
 */

import type { RunnableConfig } from '@langchain/core/runnables';
import {
  BaseCheckpointSaver,
  type Checkpoint,
  type CheckpointMetadata,
  type CheckpointTuple,
} from '@langchain/langgraph';
import { getDb, runInTransaction } from '../db/database.js';

type CheckpointListOptions = Parameters<BaseCheckpointSaver['list']>[1];
type PendingWrite = Parameters<BaseCheckpointSaver['putWrites']>[1][number];
type ChannelVersions = Parameters<BaseCheckpointSaver['put']>[3];
type CheckpointPendingWrite = NonNullable<CheckpointTuple['pendingWrites']>[number];

const WRITES_IDX_MAP: Record<string, number> = {
  __error__: -1,
  __scheduled__: -2,
  __interrupt__: -3,
  __resume__: -4,
};

function compareCodePointStrings(a: string, b: string): number {
  const iterA = a[Symbol.iterator]();
  const iterB = b[Symbol.iterator]();
  while (true) {
    const nextA = iterA.next();
    const nextB = iterB.next();
    if (nextA.done && nextB.done) return 0;
    if (nextA.done) return -1;
    if (nextB.done) return 1;
    const cpA = nextA.value.codePointAt(0) ?? 0;
    const cpB = nextB.value.codePointAt(0) ?? 0;
    if (cpA !== cpB) return cpA - cpB;
  }
}

export class SqliteCheckpointSaver extends BaseCheckpointSaver {
  private async serializeValueAsync(val: unknown): Promise<{ type: string; data: string }> {
    const [type, bytes] = await this.serde.dumpsTyped(val);
    return {
      type,
      data: Buffer.from(bytes).toString('base64'),
    };
  }

  private async deserializeValueAsync<T = unknown>(type: string | null, data: string): Promise<T> {
    const bytes = new Uint8Array(Buffer.from(data, 'base64'));
    return (await this.serde.loadsTyped(type || 'json', bytes)) as T;
  }

  private readPendingWrites = async (
    threadId: string,
    checkpointNs: string,
    checkpointId: string
  ): Promise<CheckpointPendingWrite[]> => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT task_id, task_path, idx, channel, type, value_blob
         FROM langgraph_writes
         WHERE thread_id = ? AND checkpoint_ns = ? AND checkpoint_id = ?`
      )
      .all(threadId, checkpointNs, checkpointId) as Array<{
      task_id: string;
      task_path: string;
      idx: number;
      channel: string;
      type: string | null;
      value_blob: string;
    }>;

    rows.sort((a, b) => {
      const pCmp = compareCodePointStrings(a.task_path || '', b.task_path || '');
      if (pCmp !== 0) return pCmp;
      const tCmp = compareCodePointStrings(a.task_id, b.task_id);
      if (tCmp !== 0) return tCmp;
      return a.idx - b.idx;
    });

    const out: CheckpointPendingWrite[] = [];
    for (const r of rows) {
      const value = await this.deserializeValueAsync(r.type, r.value_blob);
      out.push([r.task_id, r.channel, value]);
    }
    return out;
  };

  async getTuple(config: RunnableConfig): Promise<CheckpointTuple | undefined> {
    const threadId = String(config.configurable?.thread_id || '').trim();
    if (!threadId) return undefined;
    const checkpointNs = String(config.configurable?.checkpoint_ns || '');
    const checkpointId = config.configurable?.checkpoint_id
      ? String(config.configurable.checkpoint_id)
      : undefined;

    const db = getDb();
    const row = (
      checkpointId
        ? db
            .prepare(
              `SELECT * FROM langgraph_checkpoints
               WHERE thread_id = ? AND checkpoint_ns = ? AND checkpoint_id = ?`
            )
            .get(threadId, checkpointNs, checkpointId)
        : db
            .prepare(
              `SELECT * FROM langgraph_checkpoints
               WHERE thread_id = ? AND checkpoint_ns = ?
               ORDER BY created_at DESC, checkpoint_id DESC LIMIT 1`
            )
            .get(threadId, checkpointNs)
    ) as
      | {
          thread_id: string;
          checkpoint_ns: string;
          checkpoint_id: string;
          parent_checkpoint_id: string | null;
          type: string | null;
          checkpoint_blob: string;
          metadata_blob: string;
        }
      | undefined;

    if (!row) return undefined;

    const checkpoint = await this.deserializeValueAsync<Checkpoint>(row.type, row.checkpoint_blob);
    const metadata = await this.deserializeValueAsync<CheckpointMetadata>(row.type, row.metadata_blob);
    const pendingWrites = await this.readPendingWrites(row.thread_id, row.checkpoint_ns, row.checkpoint_id);

    return {
      config: {
        configurable: {
          thread_id: row.thread_id,
          checkpoint_ns: row.checkpoint_ns,
          checkpoint_id: row.checkpoint_id,
        },
      },
      checkpoint,
      metadata,
      ...(row.parent_checkpoint_id
        ? {
            parentConfig: {
              configurable: {
                thread_id: row.thread_id,
                checkpoint_ns: row.checkpoint_ns,
                checkpoint_id: row.parent_checkpoint_id,
              },
            },
          }
        : {}),
      pendingWrites,
    };
  }

  async *list(config: RunnableConfig, options?: CheckpointListOptions): AsyncGenerator<CheckpointTuple> {
    const threadId = String(config.configurable?.thread_id || '').trim();
    const checkpointNs =
      config.configurable?.checkpoint_ns !== undefined ? String(config.configurable.checkpoint_ns) : undefined;
    const beforeId = options?.before?.configurable?.checkpoint_id
      ? String(options.before.configurable.checkpoint_id)
      : undefined;
    const limit = Math.min(200, Math.max(1, options?.limit ?? 50));

    const db = getDb();
    const where: string[] = [];
    const args: Array<string | number> = [];
    if (threadId) {
      where.push('thread_id = ?');
      args.push(threadId);
    }
    if (checkpointNs !== undefined) {
      where.push('checkpoint_ns = ?');
      args.push(checkpointNs);
    }
    if (beforeId) {
      where.push('checkpoint_id < ?');
      args.push(beforeId);
    }

    const sql = `SELECT * FROM langgraph_checkpoints ${
      where.length ? `WHERE ${where.join(' AND ')}` : ''
    } ORDER BY created_at DESC, checkpoint_id DESC LIMIT ?`;
    args.push(limit);

    const rows = db.prepare(sql).all(...args) as Array<{
      thread_id: string;
      checkpoint_ns: string;
      checkpoint_id: string;
      parent_checkpoint_id: string | null;
      type: string | null;
      checkpoint_blob: string;
      metadata_blob: string;
    }>;

    for (const row of rows) {
      const checkpoint = await this.deserializeValueAsync<Checkpoint>(row.type, row.checkpoint_blob);
      const metadata = await this.deserializeValueAsync<CheckpointMetadata>(row.type, row.metadata_blob);
      if (options?.filter) {
        const matches = Object.entries(options.filter).every(
          ([k, v]) => (metadata as Record<string, unknown>)?.[k] === v
        );
        if (!matches) continue;
      }
      const pendingWrites = await this.readPendingWrites(row.thread_id, row.checkpoint_ns, row.checkpoint_id);
      yield {
        config: {
          configurable: {
            thread_id: row.thread_id,
            checkpoint_ns: row.checkpoint_ns,
            checkpoint_id: row.checkpoint_id,
          },
        },
        checkpoint,
        metadata,
        ...(row.parent_checkpoint_id
          ? {
              parentConfig: {
                configurable: {
                  thread_id: row.thread_id,
                  checkpoint_ns: row.checkpoint_ns,
                  checkpoint_id: row.parent_checkpoint_id,
                },
              },
            }
          : {}),
        pendingWrites,
      };
    }
  }

  async put(
    config: RunnableConfig,
    checkpoint: Checkpoint,
    metadata: CheckpointMetadata,
    _newVersions: ChannelVersions
  ): Promise<RunnableConfig> {
    const threadId = String(config.configurable?.thread_id || '').trim();
    if (!threadId) {
      throw new Error('thread_id is required in configurable for SqliteCheckpointSaver.');
    }
    const checkpointNs = String(config.configurable?.checkpoint_ns || '');
    const parentId = config.configurable?.checkpoint_id ? String(config.configurable.checkpoint_id) : null;

    const cpSer = await this.serializeValueAsync(checkpoint);
    const mdSer = await this.serializeValueAsync(metadata);

    const db = getDb();
    db.prepare(
      `INSERT OR REPLACE INTO langgraph_checkpoints
       (thread_id, checkpoint_ns, checkpoint_id, parent_checkpoint_id, type, checkpoint_blob, metadata_blob, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(threadId, checkpointNs, checkpoint.id, parentId, cpSer.type, cpSer.data, mdSer.data, Date.now());

    return {
      configurable: {
        thread_id: threadId,
        checkpoint_ns: checkpointNs,
        checkpoint_id: checkpoint.id,
      },
    };
  }

  async putWrites(
    config: RunnableConfig,
    writes: PendingWrite[],
    taskId: string,
    taskPath = ''
  ): Promise<void> {
    const threadId = String(config.configurable?.thread_id || '').trim();
    const checkpointNs = String(config.configurable?.checkpoint_ns || '');
    const checkpointId = String(config.configurable?.checkpoint_id || '').trim();
    if (!threadId || !checkpointId || !writes.length) return;

    const encoded = await Promise.all(
      writes.map(async ([channel, value], idx) => {
        const ser = await this.serializeValueAsync(value);
        const mappedIdx = WRITES_IDX_MAP[String(channel)] ?? idx;
        return { channel: String(channel), idx: mappedIdx, ser };
      })
    );

    runInTransaction((tx) => {
      const stmt = tx.prepare(
        `INSERT OR REPLACE INTO langgraph_writes
         (thread_id, checkpoint_ns, checkpoint_id, task_id, task_path, idx, channel, type, value_blob)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of encoded) {
        stmt.run(
          threadId,
          checkpointNs,
          checkpointId,
          taskId,
          taskPath,
          item.idx,
          item.channel,
          item.ser.type,
          item.ser.data
        );
      }
    });
  }

  async deleteThread(threadId: string): Promise<void> {
    runInTransaction((tx) => {
      tx.prepare('DELETE FROM langgraph_writes WHERE thread_id = ?').run(threadId);
      tx.prepare('DELETE FROM langgraph_checkpoints WHERE thread_id = ?').run(threadId);
    });
  }
}

export const sharedSqliteCheckpointer = new SqliteCheckpointSaver();
