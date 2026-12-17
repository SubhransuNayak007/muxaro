const MEMORY_STORAGE_SLOT = 'muxaro_dreaming_memory_v1';
const EPISODIC_OUTCOME_SLOT = 'muxaro_tool_episodes_v1';
const MAX_MEMORY_RULES = 30;
const MAX_EPISODIC_OUTCOMES = 40;
const DEFAULT_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

export interface EpisodicMemoryRule {
  id: string;
  ruleText: string;
  category: 'preference' | 'correction' | 'project_fact';
  confidence: number;
  sourceSessionId?: string;
  createdAt: number;
  updatedAt: number;
  validFrom: number;
  invalidAt?: number;
  supersededBy?: string;
  expiresAt: number;
  enabled: boolean;
}

export interface EpisodicToolOutcome {
  id: string;
  toolId: string;
  fileType: string;
  fileName: string;
  paramsSummary: string;
  outcomeSummary: string;
  success: boolean;
  savedPct?: number;
  createdAt: number;
}

function readAllRules(): EpisodicMemoryRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_SLOT);
    if (!raw) return [];
    const now = Date.now();
    const list: EpisodicMemoryRule[] = JSON.parse(raw);
    return Array.isArray(list)
      ? list
          .filter((r) => !r.expiresAt || r.expiresAt > now)
          .map((r) => ({ ...r, validFrom: r.validFrom ?? r.createdAt }))
      : [];
  } catch {
    return [];
  }
}

function writeAllRules(list: EpisodicMemoryRule[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MEMORY_STORAGE_SLOT, JSON.stringify(list.slice(0, MAX_MEMORY_RULES)));
  } catch {}
}

export function listMemoryRules(includeSuperseded = false): EpisodicMemoryRule[] {
  return readAllRules()
    .filter((r) => includeSuperseded || !r.invalidAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function addOrUpdateMemoryRule(params: {
  ruleText: string;
  category?: EpisodicMemoryRule['category'];
  confidence?: number;
  sourceSessionId?: string;
}): EpisodicMemoryRule {
  const clean = params.ruleText.trim().slice(0, 180);
  const all = readAllRules();
  const now = Date.now();
  const category = params.category || 'preference';
  const newId = `mem-${now}-${Math.random().toString(36).slice(2, 6)}`;

  // Temporal contradiction resolution (Zep/Mem0 style): preserve audit trail by marking superseded rules invalid
  const words = new Set(clean.toLowerCase().split(/\W+/).filter((w) => w.length >= 4));
  const cleanHasSizeLimit = /\b\d+\s*(?:kb|mb)\b/i.test(clean);
  const nextList = all.map((existing) => {
    if (existing.invalidAt) return existing;
    if (existing.ruleText.toLowerCase() === clean.toLowerCase()) {
      return { ...existing, invalidAt: now, supersededBy: newId, enabled: false, updatedAt: now };
    }
    const exWords = new Set(existing.ruleText.toLowerCase().split(/\W+/).filter((w) => w.length >= 4));
    let inter = 0;
    for (const w of words) if (exWords.has(w)) inter += 1;
    const jaccard = words.size + exWords.size > 0 ? inter / (words.size + exWords.size - inter) : 0;
    const sameSizeDomain =
      cleanHasSizeLimit && /\b\d+\s*(?:kb|mb)\b/i.test(existing.ruleText) && /\b(compress|limit|target|size|pdf)\b/i.test(existing.ruleText);
    if (jaccard >= 0.68 || sameSizeDomain) {
      return { ...existing, invalidAt: now, supersededBy: newId, enabled: false, updatedAt: now };
    }
    return existing;
  });

  const item: EpisodicMemoryRule = {
    id: newId,
    ruleText: clean,
    category,
    confidence: params.confidence ?? (category === 'correction' ? 0.95 : 0.8),
    sourceSessionId: params.sourceSessionId,
    createdAt: now,
    updatedAt: now,
    validFrom: now,
    expiresAt: now + DEFAULT_TTL_MS,
    enabled: true,
  };

  writeAllRules([item, ...nextList]);
  return item;
}

export function toggleMemoryRule(id: string): void {
  const next = readAllRules().map((r) => (r.id === id && !r.invalidAt ? { ...r, enabled: !r.enabled } : r));
  writeAllRules(next);
}

export function deleteMemoryRule(id: string): void {
  writeAllRules(readAllRules().filter((r) => r.id !== id));
}

export function clearAllMemoryRules(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(MEMORY_STORAGE_SLOT);
    localStorage.removeItem(EPISODIC_OUTCOME_SLOT);
  } catch {}
}

function readToolEpisodes(): EpisodicToolOutcome[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EPISODIC_OUTCOME_SLOT);
    if (!raw) return [];
    const list: EpisodicToolOutcome[] = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeToolEpisodes(list: EpisodicToolOutcome[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EPISODIC_OUTCOME_SLOT, JSON.stringify(list.slice(0, MAX_EPISODIC_OUTCOMES)));
  } catch {}
}

export function recordToolExecutionEpisode(input: Omit<EpisodicToolOutcome, 'id' | 'createdAt'>): EpisodicToolOutcome {
  const ep: EpisodicToolOutcome = {
    ...input,
    id: `ep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
  };
  const prev = readToolEpisodes().filter(
    (e) => !(e.toolId === ep.toolId && e.fileName === ep.fileName && e.paramsSummary === ep.paramsSummary)
  );
  writeToolEpisodes([ep, ...prev]);
  return ep;
}

export function findHelpfulToolEpisodes(fileType?: string, toolId?: string): EpisodicToolOutcome[] {
  return readToolEpisodes().filter(
    (ep) =>
      ep.success &&
      (!fileType || ep.fileType.toLowerCase() === fileType.toLowerCase()) &&
      (!toolId || ep.toolId === toolId)
  );
}

export function consolidateDreamingMemory(): { activeRules: number; prunedInvalid: number; retainedEpisodes: number } {
  const now = Date.now();
  const all = readAllRules();
  const kept = all.filter((r) => !r.invalidAt || now - r.invalidAt < 7 * 24 * 60 * 60 * 1000);
  const prunedInvalid = all.length - kept.length;
  if (prunedInvalid > 0) writeAllRules(kept);

  const eps = readToolEpisodes().filter((e) => now - e.createdAt < DEFAULT_TTL_MS);
  writeToolEpisodes(eps);
  return {
    activeRules: kept.filter((r) => !r.invalidAt && r.enabled).length,
    prunedInvalid,
    retainedEpisodes: eps.length,
  };
}

export function buildMemoryContextBlock(): string {
  const active = listMemoryRules(false).filter((r) => r.enabled && r.confidence >= 0.6).slice(0, 8);
  const episodes = findHelpfulToolEpisodes().slice(0, 4);
  if (!active.length && !episodes.length) return '';
  return [
    active.length
      ? ['<user_preferences_memory>', ...active.map((r) => `- [${r.category}] ${r.ruleText}`), '</user_preferences_memory>'].join('\n')
      : '',
    episodes.length
      ? [
          '<episodic_tool_outcomes>',
          ...episodes.map((e) => `- [${e.toolId} · ${e.fileType}] ${e.paramsSummary} -> ${e.outcomeSummary}`),
          '</episodic_tool_outcomes>',
        ].join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Deterministic lightweight session-end "Dreaming" extractor catching explicit
 * user corrections ("always...", "from now on...", "never...", "prefer...").
 */
export function extractExplicitPreferencesFromTurn(userText: string, sessionId?: string): EpisodicMemoryRule[] {
  const added: EpisodicMemoryRule[] = [];
  const lower = userText.toLowerCase();
  if (/\b(always|from now on|prefer|make sure you always|remember that i)\b/i.test(lower) && userText.length <= 220) {
    added.push(
      addOrUpdateMemoryRule({
        ruleText: userText.trim(),
        category: /\b(no|instead|don't|stop)\b/i.test(lower) ? 'correction' : 'preference',
        confidence: 0.92,
        sourceSessionId: sessionId,
      })
    );
  }
  return added;
}
