'use client';

export interface LocalWorkspaceOutputItem {
  id: string;
  fileName: string;
  toolName: string;
  toolHref: string;
  domain: 'pdf' | 'video' | 'audio' | 'image' | 'utility';
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  contentHash?: string;
  blob?: Blob;
}

const DB_NAME = 'muxaro-local-workspace';
const DB_VERSION = 1;
const STORE_NAME = 'outputs';
const MAX_ITEMS = 50;
const MAX_TOTAL_BYTES = 180 * 1024 * 1024;
export const WORKSPACE_UPDATED_EVENT = 'muxaro-workspace-updated';

function dispatchWorkspaceUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORKSPACE_UPDATED_EVENT));
  }
}

export async function computeBlobSha256(blob?: Blob): Promise<string | undefined> {
  if (!blob || typeof crypto === 'undefined' || !crypto.subtle) return undefined;
  try {
    // Hash up to full buffer cleanly; skip hashing enormous multi-GB files in memory
    if (blob.size > 150 * 1024 * 1024) {
      return `size:${blob.size}:${blob.type || 'bin'}`;
    }
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return undefined;
  }
}

function nextVersionedFileName(desired: string, existingNames: Set<string>): string {
  if (!existingNames.has(desired.toLowerCase())) return desired;
  const dotIdx = desired.lastIndexOf('.');
  const stem = dotIdx > 0 ? desired.slice(0, dotIdx) : desired;
  const ext = dotIdx > 0 ? desired.slice(dotIdx) : '';
  let n = 2;
  while (n < 500) {
    const candidate = `${stem} (${n})${ext}`;
    if (!existingNames.has(candidate.toLowerCase())) return candidate;
    n += 1;
  }
  return `${stem}-${Date.now().toString(36).slice(-4)}${ext}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not available.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local workspace DB.'));
  });
}

export async function saveWorkspaceOutput(
  entry: Omit<LocalWorkspaceOutputItem, 'id' | 'createdAt'>
): Promise<LocalWorkspaceOutputItem | null> {
  let db: IDBDatabase | null = null;
  try {
    const contentHash = entry.contentHash || (await computeBlobSha256(entry.blob));
    db = await openDb();

    const all = await new Promise<LocalWorkspaceOutputItem[]>((resolve) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () =>
        resolve(((req.result as LocalWorkspaceOutputItem[]) || []).sort((a, b) => b.createdAt - a.createdAt));
      req.onerror = () => resolve([]);
    });

    // Deduplicate identical file outputs produced by repeated clicks/runs
    const duplicate = all.find((item) => {
      if (contentHash && item.contentHash) {
        return item.contentHash === contentHash && item.toolHref === entry.toolHref;
      }
      return (
        item.fileName === entry.fileName &&
        item.sizeBytes === entry.sizeBytes &&
        item.toolHref === entry.toolHref
      );
    });

    if (duplicate) {
      const refreshed: LocalWorkspaceOutputItem = {
        ...duplicate,
        ...entry,
        id: duplicate.id,
        fileName: duplicate.fileName,
        contentHash: contentHash || duplicate.contentHash,
        createdAt: Date.now(),
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(refreshed);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      dispatchWorkspaceUpdated();
      return refreshed;
    }

    const existingNames = new Set(all.map((item) => item.fileName.toLowerCase()));
    const versionedName = nextVersionedFileName(entry.fileName, existingNames);

    const record: LocalWorkspaceOutputItem = {
      ...entry,
      fileName: versionedName,
      contentHash,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const combined = [record, ...all];
    let totalBytes = 0;
    const toDelete: LocalWorkspaceOutputItem[] = [];
    for (let i = 0; i < combined.length; i += 1) {
      const item = combined[i];
      totalBytes += Math.max(0, item.sizeBytes || 0);
      if (i >= MAX_ITEMS || (i > 0 && totalBytes > MAX_TOTAL_BYTES)) {
        toDelete.push(item);
      }
    }
    if (toDelete.length > 0) {
      await new Promise<void>((resolve) => {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of toDelete) store.delete(item.id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    dispatchWorkspaceUpdated();
    return record;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function listWorkspaceOutputs(): Promise<LocalWorkspaceOutputItem[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    const items = await new Promise<LocalWorkspaceOutputItem[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as LocalWorkspaceOutputItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    const sorted = items.sort((a, b) => b.createdAt - a.createdAt);
    const seen = new Set<string>();
    const deduped: LocalWorkspaceOutputItem[] = [];
    for (const item of sorted) {
      const key = item.contentHash
        ? `${item.contentHash}:${item.toolHref}`
        : `${item.fileName.toLowerCase()}:${item.sizeBytes}:${item.toolHref}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    return deduped;
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function deleteWorkspaceOutput(id: string): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    dispatchWorkspaceUpdated();
  } catch {
  } finally {
    db?.close();
  }
}

export async function clearAllWorkspaceOutputs(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    dispatchWorkspaceUpdated();
  } catch {
  } finally {
    db?.close();
  }
}
