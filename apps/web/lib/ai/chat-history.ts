export interface SavedAttachmentRef {
  id: string;
  name: string;
  sizeBytes: number;
  isPdf: boolean;
  localPath?: string;
}

export type ChatMessageStatus = 'queued' | 'streaming' | 'completed' | 'interrupted' | 'failed';

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sublabel?: string;
  status?: ChatMessageStatus;
  attachments?: SavedAttachmentRef[];
  trace?: Array<{ label: string; status: 'done' | 'running' | 'info' }>;
  traceId?: string;
  traceRating?: 'up' | 'down' | null;
  clarificationOptions?: Array<{ id: string; label: string; promptText: string; entityId?: string }>;
  handshakeAction?: {
    label: string;
    promptText: string;
    steps?: Array<{
      id: string;
      toolId: string;
      title: string;
      description: string;
      destructive: boolean;
      requiresInput?: string;
      params: Record<string, string | number | boolean>;
      status?: string;
      detail?: string;
    }>;
  };
  haltedApproval?: {
    toolName: string;
    args: Record<string, unknown>;
    reason: string;
    userPrompt: string;
  };
  piiHits?: Array<{
    id: string;
    category: string;
    severity: 'high' | 'medium';
    maskedPreview: string;
    rawMatch: string;
    pageNumber: number;
    rect: { x: number; y: number; width: number; height: number };
    selected: boolean;
  }>;
  tables?: Array<{
    id: string;
    pageNumber: number;
    title: string;
    headers: string[];
    rows: string[][];
    confidence: number;
    bounds: { x: number; y: number; width: number; height: number };
  }>;
  mindMap?: {
    id: string;
    label: string;
    pageNumber?: number;
    children: unknown[];
  };
  charts?: Array<{
    id: string;
    title: string;
    subtitle?: string;
    kind: 'bar' | 'line';
    unit?: string;
    series: Array<{ label: string; value: number; formattedValue?: string; pageNumber?: number }>;
  }>;
  audioScript?: string;
  recipeSteps?: Array<{
    id: string;
    toolId: string;
    title: string;
    description: string;
    destructive: boolean;
    requiresInput?: string;
    params: Record<string, string | number | boolean>;
    status?: string;
    detail?: string;
  }>;
  recipeFileName?: string;
  plotDataUrls?: string[];
  citations?: Array<{
    id: string;
    docId: string;
    fileName: string;
    pageNumber: number;
    sectionTitle: string;
    snippet: string;
    score: number;
    rects: Array<{ x: number; y: number; width: number; height: number }>;
  }>;
  webSources?: Array<{ id: string; url: string; domain: string; title?: string }>;
  classifiedSource?: {
    normalizedUrl: string;
    kind: 'direct_media' | 'youtube' | 'platform_video' | 'cloud_storage' | 'webpage' | 'invalid_or_restricted';
    platformLabel: string;
    host: string;
    directDownloadableOnClient: boolean;
    requiresNativeOrWorker: boolean;
    blockedReason?: string;
    alternatives: Array<{ id: 'upload' | 'drive' | 'open_source' | 'worker_settings'; label: string }>;
  };
  createdAt: number;
}

export interface ChatSessionRecord {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  activeFiles: SavedAttachmentRef[];
  messages: StoredChatMessage[];
}

export type ChatHistoryBucket = 'Pinned' | 'Today' | 'Yesterday' | 'Previous 7 Days' | 'Older';

const STORAGE_KEY = 'muxaro_chat_sessions_v3';
const ACTIVE_SESSION_PREFIX = 'muxaro_chat_active_id_v1_';
const DRAFT_PREFIX = 'muxaro_chat_draft_v1_';
const CHAT_IDB_NAME = 'muxaro_chat_db_v1';
const CHAT_IDB_STORE = 'sessions';
const CHAT_IDB_KEY = 'all_sessions';
const MAX_STORED_SESSIONS = 60;
const MAX_LOCALSTORAGE_SESSIONS = 40;

export const CHAT_SESSIONS_HYDRATED_EVENT = 'muxaro:chat-sessions-hydrated';

function sortSessions(sessions: ChatSessionRecord[]): ChatSessionRecord[] {
  return [...sessions]
    .filter((s) => s && typeof s.id === 'string')
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt)
    .slice(0, MAX_STORED_SESSIONS);
}

/**
 * Merges two session lists cleanly by session ID, keeping the most recently updated
 * (or message-richer) version of each conversation without dropping history.
 */
export function mergeChatSessionLists(
  primary: ChatSessionRecord[],
  secondary: ChatSessionRecord[]
): ChatSessionRecord[] {
  const byId = new Map<string, ChatSessionRecord>();
  for (const s of [...secondary, ...primary]) {
    if (!s || typeof s.id !== 'string') continue;
    const prev = byId.get(s.id);
    if (!prev) {
      byId.set(s.id, s);
      continue;
    }
    const prevMsgs = prev.messages?.length || 0;
    const nextMsgs = s.messages?.length || 0;
    if (s.updatedAt > prev.updatedAt || (s.updatedAt === prev.updatedAt && nextMsgs >= prevMsgs)) {
      byId.set(s.id, {
        ...s,
        pinned: Boolean(s.pinned || prev.pinned),
        messages: nextMsgs >= prevMsgs || s.updatedAt > prev.updatedAt ? s.messages : prev.messages,
      });
    }
  }
  return sortSessions(Array.from(byId.values()));
}

function compactSessionsForQuota(sessions: ChatSessionRecord[], stripCount: number): ChatSessionRecord[] {
  return sessions.slice(0, MAX_LOCALSTORAGE_SESSIONS).map((s, idx) => {
    if (idx < sessions.length - stripCount) return s;
    return {
      ...s,
      messages: (s.messages || []).map((m) => ({
        ...m,
        plotDataUrls: undefined,
        citations: undefined,
        tables: undefined,
        charts: undefined,
        mindMap: undefined,
        piiHits: undefined,
      })),
    };
  });
}

function writeSessionsToLocalStorageSafe(sessions: ChatSessionRecord[]): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  const subset = sessions.slice(0, MAX_LOCALSTORAGE_SESSIONS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subset));
    return;
  } catch {
    // Quota hit — progressively compact oldest entries rather than discarding new messages
  }
  for (const stripCount of [10, 25, subset.length]) {
    try {
      const compacted = compactSessionsForQuota(subset, stripCount);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
      return;
    } catch {
      // keep trying tighter compaction
    }
  }
  try {
    const minimal = subset.slice(0, 12).map((s) => ({
      ...s,
      messages: (s.messages || []).slice(-20).map((m) => ({
        id: m.id,
        role: m.role,
        text: m.text.slice(0, 4000),
        sublabel: m.sublabel,
        status: m.status,
        attachments: m.attachments,
        createdAt: m.createdAt,
      })),
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(minimal));
  } catch {}
}

function openChatDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(CHAT_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CHAT_IDB_STORE)) {
          db.createObjectStore(CHAT_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeSessionsToIdb(sessions: ChatSessionRecord[]): Promise<void> {
  const db = await openChatDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CHAT_IDB_STORE, 'readwrite');
      tx.objectStore(CHAT_IDB_STORE).put(sessions, CHAT_IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readSessionsFromIdb(): Promise<ChatSessionRecord[]> {
  const db = await openChatDatabase();
  if (!db) return [];
  return await new Promise<ChatSessionRecord[]>((resolve) => {
    try {
      const tx = db.transaction(CHAT_IDB_STORE, 'readonly');
      const req = tx.objectStore(CHAT_IDB_STORE).get(CHAT_IDB_KEY);
      req.onsuccess = () => {
        const res = req.result;
        resolve(Array.isArray(res) ? sortSessions(res) : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export function deriveChatTitle(firstPrompt: string, files: SavedAttachmentRef[]): string {
  const clean = firstPrompt.replace(/^https?:\/\//i, '').trim();
  if (clean) {
    const words = clean.split(/\s+/).slice(0, 5).join(' ');
    return words.length > 42 ? `${words.slice(0, 39)}…` : words;
  }
  if (files[0]?.name) {
    return files[0].name.replace(/\.[^.]+$/, '').slice(0, 36);
  }
  return 'New conversation';
}

export function loadChatSessions(): ChatSessionRecord[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortSessions(parsed);
  } catch {
    return [];
  }
}

export async function hydrateChatSessionsFromIdb(): Promise<ChatSessionRecord[]> {
  const local = loadChatSessions();
  const idb = await readSessionsFromIdb();
  if (idb.length === 0) {
    if (local.length > 0) {
      void writeSessionsToIdb(local);
    }
    return local;
  }
  const merged = mergeChatSessionLists(local, idb);
  writeSessionsToLocalStorageSafe(merged);
  void writeSessionsToIdb(merged);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHAT_SESSIONS_HYDRATED_EVENT, { detail: merged }));
  }
  return merged;
}

export function saveChatSessions(sessions: ChatSessionRecord[]): ChatSessionRecord[] {
  const sorted = sortSessions(sessions);
  if (typeof window !== 'undefined') {
    writeSessionsToLocalStorageSafe(sorted);
    void writeSessionsToIdb(sorted);
  }
  return sorted;
}

export function getActiveChatSessionId(scope: 'desktop' | 'mobile' | 'web'): string | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(`${ACTIVE_SESSION_PREFIX}${scope}`) || null;
  } catch {
    return null;
  }
}

export function setActiveChatSessionId(scope: 'desktop' | 'mobile' | 'web', id: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    if (id) localStorage.setItem(`${ACTIVE_SESSION_PREFIX}${scope}`, id);
    else localStorage.removeItem(`${ACTIVE_SESSION_PREFIX}${scope}`);
  } catch {}
}

export function loadChatDraft(sessionId?: string): string {
  if (!sessionId || typeof window === 'undefined' || typeof localStorage === 'undefined') return '';
  try {
    return localStorage.getItem(`${DRAFT_PREFIX}${sessionId}`) || '';
  } catch {
    return '';
  }
}

export function saveChatDraft(sessionId: string | undefined, draft: string): void {
  if (!sessionId || typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    if (draft.trim()) localStorage.setItem(`${DRAFT_PREFIX}${sessionId}`, draft);
    else localStorage.removeItem(`${DRAFT_PREFIX}${sessionId}`);
  } catch {}
}

export function upsertChatSession(session: ChatSessionRecord): ChatSessionRecord[] {
  const all = loadChatSessions();
  const next = [session, ...all.filter((s) => s.id !== session.id)];
  return saveChatSessions(next);
}

export function deleteChatSession(id: string): { updated: ChatSessionRecord[]; removed?: ChatSessionRecord } {
  const all = loadChatSessions();
  const removed = all.find((s) => s.id === id);
  const updated = saveChatSessions(all.filter((s) => s.id !== id));
  return { updated, removed };
}

export function groupSessionsByDate(
  sessions: ChatSessionRecord[]
): Array<{ group: ChatHistoryBucket; items: ChatSessionRecord[] }> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86_400_000;

  const buckets: Record<ChatHistoryBucket, ChatSessionRecord[]> = {
    Pinned: [],
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Older: [],
  };

  for (const s of sessions) {
    if (s.pinned) {
      buckets.Pinned.push(s);
    } else if (s.updatedAt >= startOfToday) {
      buckets.Today.push(s);
    } else if (s.updatedAt >= startOfToday - oneDay) {
      buckets.Yesterday.push(s);
    } else if (s.updatedAt >= startOfToday - 7 * oneDay) {
      buckets['Previous 7 Days'].push(s);
    } else {
      buckets.Older.push(s);
    }
  }

  return (['Pinned', 'Today', 'Yesterday', 'Previous 7 Days', 'Older'] as ChatHistoryBucket[])
    .filter((g) => buckets[g].length > 0)
    .map((group) => ({ group, items: buckets[group] }));
}

export function exportChatAsMarkdown(session: ChatSessionRecord): string {
  const lines = [`# ${session.title}`, ''];
  for (const m of session.messages) {
    lines.push(`**${m.role === 'user' ? 'You' : 'MUXARO'}:**`);
    if (m.attachments?.length) {
      lines.push(`_Files: ${m.attachments.map((a) => a.name).join(', ')}_`);
    }
    lines.push(m.text, '');
  }
  return lines.join('\n');
}
