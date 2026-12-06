'use client';

import { useCallback, useEffect, useState } from 'react';
import { useOpenedArtifact, type OpenedArtifact } from '@/lib/opened-artifact';
import {
  deleteWorkspaceOutput,
  getPdfThumbnails,
  listWorkspaceOutputs,
  WORKSPACE_UPDATED_EVENT,
  type LocalWorkspaceOutputItem,
} from '@/lib/pdf';

const THUMB_DB_NAME = 'muxaro_doc_thumbs_v1';
const THUMB_STORE_NAME = 'thumbnails';
const MAX_THUMBS = 36;

interface CachedThumbEntry {
  key: string;
  dataUrl: string;
  updatedAt: number;
}

function openThumbDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(THUMB_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(THUMB_STORE_NAME)) {
        db.createObjectStore(THUMB_STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Thumb DB open failed'));
  });
}

async function readCachedThumb(key: string): Promise<string | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openThumbDb();
    return await new Promise<string | null>((resolve) => {
      const tx = db!.transaction(THUMB_STORE_NAME, 'readonly');
      const req = tx.objectStore(THUMB_STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as CachedThumbEntry | undefined)?.dataUrl || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

async function writeCachedThumb(key: string, dataUrl: string): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openThumbDb();
    const all = await new Promise<CachedThumbEntry[]>((resolve) => {
      const tx = db!.transaction(THUMB_STORE_NAME, 'readonly');
      const req = tx.objectStore(THUMB_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as CachedThumbEntry[]) || []);
      req.onerror = () => resolve([]);
    });

    await new Promise<void>((resolve) => {
      const tx = db!.transaction(THUMB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(THUMB_STORE_NAME);
      store.put({ key, dataUrl, updatedAt: Date.now() } satisfies CachedThumbEntry);
      if (all.length >= MAX_THUMBS) {
        const stale = [...all].sort((a, b) => a.updatedAt - b.updatedAt).slice(0, all.length - MAX_THUMBS + 1);
        for (const item of stale) store.delete(item.key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Graceful no-op on quota failures
  } finally {
    db?.close();
  }
}

export function thumbKeyForFile(name: string, sizeBytes: number, hash?: string): string {
  return hash ? `hash:${hash}` : `${name.toLowerCase()}:${sizeBytes}`;
}

export function useActiveDocument() {
  const opened = useOpenedArtifact();
  const [vaultItems, setVaultItems] = useState<LocalWorkspaceOutputItem[]>([]);
  const [vaultLoading, setVaultLoading] = useState(true);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const refreshVault = useCallback(async () => {
    try {
      const items = await listWorkspaceOutputs();
      setVaultItems(items);
    } finally {
      setVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshVault();
    const onUpdated = () => void refreshVault();
    window.addEventListener(WORKSPACE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(WORKSPACE_UPDATED_EVENT, onUpdated);
  }, [refreshVault]);

  const ensurePdfThumbnail = useCallback(
    async (file: File, hash?: string): Promise<string | null> => {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        return null;
      }
      const key = thumbKeyForFile(file.name, file.size, hash);
      if (thumbs[key]) return thumbs[key];

      const cached = await readCachedThumb(key);
      if (cached) {
        setThumbs((prev) => ({ ...prev, [key]: cached }));
        return cached;
      }

      try {
        const rendered = await getPdfThumbnails(file, { scale: 0.3, maxPages: 1 });
        const dataUrl = rendered[0]?.dataUrl || null;
        if (dataUrl) {
          setThumbs((prev) => ({ ...prev, [key]: dataUrl }));
          void writeCachedThumb(key, dataUrl);
        }
        return dataUrl;
      } catch {
        return null;
      }
    },
    [thumbs]
  );

  const openVaultItemAsArtifact = useCallback(
    (item: LocalWorkspaceOutputItem): OpenedArtifact | null => {
      if (!item.blob) return null;
      const domain: OpenedArtifact['domain'] =
        item.domain === 'utility' ? 'document' : item.domain;
      return opened.setArtifactFromBlob(item.blob, item.fileName, domain, item.toolHref);
    },
    [opened]
  );

  const removeVaultItem = useCallback(async (id: string) => {
    await deleteWorkspaceOutput(id);
    setVaultItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return {
    ...opened,
    vaultItems,
    vaultLoading,
    thumbs,
    refreshVault,
    ensurePdfThumbnail,
    openVaultItemAsArtifact,
    removeVaultItem,
  };
}
