import { computeBlobSha256 } from '@/lib/pdf/workspace';

export type WorkspaceAssetDomain = 'pdf' | 'video' | 'audio' | 'image' | 'utility';

export interface WorkspaceAssetRecord {
  fileId: string;
  ownerId: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  domain: WorkspaceAssetDomain;
  sha256Hash: string;
  storageKind: 'idb' | 'opfs';
  storageRef: string;
  parentAssetId?: string;
  derivedOutputIds: string[];
  aiSessionIds: string[];
  toolHref: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  blob?: Blob;
}

export interface WorkspaceProjectRecord {
  projectId: string;
  name: string;
  description: string;
  assetIds: string[];
  workflowIds: string[];
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = 'muxaro_universal_workspace_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';
export const PROJECT_WORKSPACE_UPDATED_EVENT = 'muxaro:project-workspace-updated';

function emitProjectUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PROJECT_WORKSPACE_UPDATED_EVENT));
  }
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this runtime.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'projectId' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'fileId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Unable to open workspace DB.'));
  });
}

async function tryPersistBlobOpfs(fileId: string, blob: Blob): Promise<string | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('muxaro-assets', { create: true });
    const fh = await dir.getFileHandle(fileId, { create: true });
    const writable = await fh.createWritable();
    await writable.write(blob);
    await writable.close();
    return `opfs://muxaro-assets/${fileId}`;
  } catch {
    return null;
  }
}

export async function ensureDefaultProject(): Promise<WorkspaceProjectRecord> {
  const existing = await listWorkspaceProjects();
  if (existing.length > 0) return existing[0];
  return createWorkspaceProject(
    'Default Studio Project',
    'Unified cross-tool workspace storing source files, processed derivatives, and linked AI transcripts.'
  );
}

export async function createWorkspaceProject(
  name: string,
  description = ''
): Promise<WorkspaceProjectRecord> {
  const now = Date.now();
  const project: WorkspaceProjectRecord = {
    projectId: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || 'Untitled Project',
    description: description.trim(),
    assetIds: [],
    workflowIds: [],
    createdAt: now,
    updatedAt: now,
  };
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    emitProjectUpdate();
  } finally {
    db?.close();
  }
  return project;
}

export async function listWorkspaceProjects(): Promise<WorkspaceProjectRecord[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    return await new Promise((resolve) => {
      const tx = db!.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () =>
        resolve(
          ((req.result as WorkspaceProjectRecord[]) || []).sort((a, b) => b.updatedAt - a.updatedAt)
        );
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function registerWorkspaceAsset(params: {
  file: Blob;
  fileName: string;
  mimeType: string;
  domain: WorkspaceAssetDomain;
  toolHref: string;
  projectId?: string;
  parentAssetId?: string;
  aiSessionId?: string;
}): Promise<WorkspaceAssetRecord | null> {
  let db: IDBDatabase | null = null;
  try {
    const project = params.projectId
      ? (await listWorkspaceProjects()).find((p) => p.projectId === params.projectId) ||
        (await ensureDefaultProject())
      : await ensureDefaultProject();

    const sha256Hash = (await computeBlobSha256(params.file)) || '';
    const now = Date.now();
    const fileId = `asset_${now}_${Math.random().toString(36).slice(2, 7)}`;

    // Prefer OPFS for files > 20 MB to avoid structured-clone heap overhead
    const opfsRef =
      params.file.size > 20 * 1024 * 1024 ? await tryPersistBlobOpfs(fileId, params.file) : null;

    const record: WorkspaceAssetRecord = {
      fileId,
      ownerId: 'local-device',
      projectId: project.projectId,
      fileName: params.fileName,
      mimeType: params.mimeType || 'application/octet-stream',
      sizeBytes: params.file.size,
      domain: params.domain,
      sha256Hash,
      storageKind: opfsRef ? 'opfs' : 'idb',
      storageRef: opfsRef || `idb://${DB_NAME}/${STORE_ASSETS}/${fileId}`,
      parentAssetId: params.parentAssetId,
      derivedOutputIds: [],
      aiSessionIds: params.aiSessionId ? [params.aiSessionId] : [],
      toolHref: params.toolHref,
      version: 1,
      createdAt: now,
      updatedAt: now,
      blob: opfsRef ? undefined : params.file,
    };

    db = await openWorkspaceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction([STORE_ASSETS, STORE_PROJECTS], 'readwrite');
      const assetStore = tx.objectStore(STORE_ASSETS);
      assetStore.put(record);

      if (params.parentAssetId) {
        const parentReq = assetStore.get(params.parentAssetId);
        parentReq.onsuccess = () => {
          const parent = parentReq.result as WorkspaceAssetRecord | undefined;
          if (parent && !parent.derivedOutputIds.includes(fileId)) {
            parent.derivedOutputIds.push(fileId);
            parent.updatedAt = now;
            assetStore.put(parent);
          }
        };
      }

      const projStore = tx.objectStore(STORE_PROJECTS);
      const projReq = projStore.get(project.projectId);
      projReq.onsuccess = () => {
        const p = (projReq.result as WorkspaceProjectRecord) || project;
        if (!p.assetIds.includes(fileId)) {
          p.assetIds.unshift(fileId);
          p.updatedAt = now;
          projStore.put(p);
        }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    emitProjectUpdate();
    return record;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function listWorkspaceAssets(projectId?: string): Promise<WorkspaceAssetRecord[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    const all = await new Promise<WorkspaceAssetRecord[]>((resolve) => {
      const tx = db!.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).getAll();
      req.onsuccess = () => resolve((req.result as WorkspaceAssetRecord[]) || []);
      req.onerror = () => resolve([]);
    });
    return all
      .filter((a) => !projectId || a.projectId === projectId)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function resolveWorkspaceAssetBlob(asset: WorkspaceAssetRecord): Promise<Blob | null> {
  if (asset.blob) return asset.blob;
  if (asset.storageKind === 'opfs' && asset.storageRef.startsWith('opfs://muxaro-assets/')) {
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('muxaro-assets');
      const fh = await dir.getFileHandle(asset.fileId);
      return await fh.getFile();
    } catch {
      return null;
    }
  }
  return null;
}

export async function linkAiSessionToAsset(fileId: string, sessionId: string): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_ASSETS, 'readwrite');
      const store = tx.objectStore(STORE_ASSETS);
      const req = store.get(fileId);
      req.onsuccess = () => {
        const item = req.result as WorkspaceAssetRecord | undefined;
        if (item && !item.aiSessionIds.includes(sessionId)) {
          item.aiSessionIds.push(sessionId);
          item.updatedAt = Date.now();
          store.put(item);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    emitProjectUpdate();
  } catch {
  } finally {
    db?.close();
  }
}

export async function deleteWorkspaceAsset(fileId: string): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openWorkspaceDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE_ASSETS, 'readwrite');
      tx.objectStore(STORE_ASSETS).delete(fileId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    emitProjectUpdate();
  } catch {
  } finally {
    db?.close();
  }
}
