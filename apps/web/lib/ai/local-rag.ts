import type { CitationRef, DocumentLayoutIR, RagChunk, RagSpaceIndex } from './types.ts';
import { embedTextsOffline } from './semantic-router.ts';
import { computeReciprocalRankFusion } from './v3/rrf.ts';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that',
  'these', 'those', 'it', 'its', 'as', 'if', 'can', 'will', 'would', 'should', 'could',
  'what', 'which', 'who', 'whom', 'when', 'where', 'why', 'how', 'please', 'tell',
  'show', 'give', 'find', 'me', 'about', 'summarize', 'summary', 'document', 'pdf',
  'explain', 'overview', 'highlights', 'takeaways', 'key', 'points', 'main', 'topic',
  'topics', 'contents', 'does', 'do', 'did', 'has', 'have', 'had', 'file', 'page', 'pages',
]);

const NGRAM_DIM = 192;

export function isBroadDocumentRequest(question: string): boolean {
  return (
    /\b(analy[sz]e|analysis|summ[ae]ri[sz]e|summ[ae]ry|overview|tl;?dr|main\s+takeaways|key\s+points|highlights|what\s+is\s+this\s+about)\b/i.test(
      question
    ) &&
    !/\b(whether|which|who|when|where|compare|page\s+\d+|section|specific|exactly|how\s+many)\b/i.test(question)
  );
}

export function tokenizeForRag(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic L2-normalized character-trigram + token semantic hash vector.
 * Runs in <0.1ms per chunk with zero external model download so full-corpus dense
 * search is always available even before WebGPU/WASM neural embeddings warm up.
 */
export function computeFastSemanticVector(text: string): number[] {
  const vec = new Float64Array(NGRAM_DIM);
  const tokens = tokenizeForRag(text);
  for (const tok of tokens) {
    const idx = fnv1aHash(`w:${tok}`) % NGRAM_DIM;
    vec[idx] += 1.6;
    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3; i += 1) {
        const tri = tok.slice(i, i + 3);
        const triIdx = fnv1aHash(`t:${tri}`) % NGRAM_DIM;
        vec[triIdx] += 0.45;
      }
    }
  }
  let norm = 0;
  for (let i = 0; i < NGRAM_DIM; i += 1) norm += vec[i] * vec[i];
  const inv = norm > 0 ? 1 / Math.sqrt(norm) : 0;
  const out = new Array<number>(NGRAM_DIM);
  for (let i = 0; i < NGRAM_DIM; i += 1) out[i] = vec[i] * inv;
  return out;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  for (let i = 0; i < len; i += 1) dot += a[i] * b[i];
  return dot;
}

function computeIndexFingerprint(docs: RagSpaceIndex['docs'], chunkCount: number): string {
  const raw = docs.map((d) => `${d.docId}:${d.fileName}:${d.pageCount}:${d.chunkCount}`).join('|') + `#${chunkCount}`;
  return fnv1aHash(raw).toString(36);
}

function buildChunksFromLayout(ir: DocumentLayoutIR): RagChunk[] {
  const chunks: RagChunk[] = [];
  let bufferText = '';
  let bufferPage = 1;
  let bufferSection = 'Document';
  let bufferRects: RagChunk['rects'] = [];
  let carryOverlap = '';
  let seq = 0;

  const flush = (preserveOverlap: boolean) => {
    const clean = bufferText.trim();
    if (clean.length < 16) {
      bufferText = '';
      bufferRects = [];
      carryOverlap = '';
      return;
    }
    const bodyWithOverlap = carryOverlap && !clean.startsWith(carryOverlap) ? `${carryOverlap}\n${clean}` : clean;
    // Anthropic Contextual Retrieval deterministic structural header
    const contextualHeader = `[Doc: ${ir.fileName} | Section: ${bufferSection} | Page: ${bufferPage} of ${ir.pageCount}]`;
    const contextualText = `${contextualHeader}\n${bodyWithOverlap}`;
    const terms = tokenizeForRag(`${ir.fileName} ${bufferSection} ${bodyWithOverlap}`);
    const termFreq: Record<string, number> = {};
    for (const t of terms) {
      termFreq[t] = (termFreq[t] || 0) + 1;
    }
    chunks.push({
      chunkId: `${ir.docId}-c${seq++}`,
      docId: ir.docId,
      fileName: ir.fileName,
      pageNumber: bufferPage,
      sectionTitle: bufferSection,
      text: contextualText,
      rects: bufferRects.slice(0, 12),
      terms,
      termFreq,
      length: terms.length,
      embedding: computeFastSemanticVector(`${ir.fileName} ${bufferSection} ${bodyWithOverlap}`),
      embeddingKind: 'ngram',
    });

    if (preserveOverlap) {
      const tailSentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
      const lastSentence = tailSentences[tailSentences.length - 1] || '';
      carryOverlap = lastSentence.length >= 24 && lastSentence.length <= 200 ? lastSentence : clean.slice(-140).trim();
    } else {
      carryOverlap = '';
    }
    bufferText = '';
    bufferRects = [];
  };

  for (const blk of ir.blocks) {
    const pageOrHeadingBreak = blk.pageNumber !== bufferPage || blk.kind === 'heading';
    const sizeLimitBreak = bufferText.length + blk.text.length > 920;
    if (bufferText && (pageOrHeadingBreak || sizeLimitBreak)) {
      flush(!pageOrHeadingBreak);
    }
    if (!bufferText) {
      bufferPage = blk.pageNumber;
      bufferSection = blk.sectionTitle || 'Document';
    }
    bufferText += (bufferText ? '\n' : '') + blk.text;
    bufferRects.push(...blk.rects);
  }
  flush(false);

  return chunks;
}

export function buildRagSpaceIndex(spaceId: string, layouts: DocumentLayoutIR[]): RagSpaceIndex {
  const chunks: RagChunk[] = [];
  const docFreq: Record<string, number> = {};
  const docs: RagSpaceIndex['docs'] = [];

  for (const ir of layouts) {
    const docChunks = buildChunksFromLayout(ir);
    chunks.push(...docChunks);
    docs.push({
      docId: ir.docId,
      fileName: ir.fileName,
      pageCount: ir.pageCount,
      scannedPages: ir.scannedPages,
      ocrProcessedPages: ir.ocrProcessedPages,
      chunkCount: docChunks.length,
    });
  }

  for (const ch of chunks) {
    const unique = new Set(ch.terms);
    for (const t of unique) {
      docFreq[t] = (docFreq[t] || 0) + 1;
    }
  }

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const avgChunkLen = chunks.length > 0 ? totalLen / chunks.length : 1;

  return {
    spaceId,
    fingerprint: computeIndexFingerprint(docs, chunks.length),
    docs,
    chunks,
    docFreq,
    avgChunkLen,
  };
}

/**
 * Upgrades all chunks in a RagSpaceIndex with full-corpus neural embeddings (`all-MiniLM-L6-v2`)
 * in bounded batches when the offline WebGPU/WASM encoder is available, leaving ngram vectors
 * intact if the encoder is unavailable or offline.
 */
export async function buildRagSpaceIndexAsync(
  spaceId: string,
  layouts: DocumentLayoutIR[],
  options: { maxNeuralChunks?: number } = {}
): Promise<RagSpaceIndex> {
  const index = buildRagSpaceIndex(spaceId, layouts);
  const maxChunks = options.maxNeuralChunks ?? 240;
  if (!index.chunks.length || index.chunks.length > maxChunks) {
    return index;
  }

  const texts = index.chunks.map((c) => `[${c.fileName} · ${c.sectionTitle}] ${cleanSnippetText(c.text).slice(0, 700)}`);
  const neuralVecs = await embedTextsOffline(texts).catch(() => null);
  if (neuralVecs && neuralVecs.length === index.chunks.length) {
    for (let i = 0; i < index.chunks.length; i += 1) {
      index.chunks[i].embedding = neuralVecs[i];
      index.chunks[i].embeddingKind = 'neural';
    }
  }
  return index;
}

export function cleanSnippetText(raw: string): string {
  return raw
    .replace(/\[Doc:\s*[^\]]+\]\s*/gi, '')
    .replace(/-\r?\n\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function jaccardSimilarity(a: string, b: string): number {
  const ta = new Set(tokenizeForRag(a));
  const tb = new Set(tokenizeForRag(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const w of ta) {
    if (tb.has(w)) inter += 1;
  }
  return inter / (ta.size + tb.size - inter);
}

export function isNearDuplicatePassage(candidate: string, existing: string[]): boolean {
  const cleanCand = cleanSnippetText(candidate).toLowerCase();
  if (!cleanCand) return true;
  for (const ex of existing) {
    const cleanEx = cleanSnippetText(ex).toLowerCase();
    if (cleanCand === cleanEx || cleanEx.includes(cleanCand) || cleanCand.includes(cleanEx)) {
      return true;
    }
    if (jaccardSimilarity(cleanCand, cleanEx) >= 0.62) {
      return true;
    }
  }
  return false;
}

function snapSnippetToSentence(cleaned: string, maxChars = 720): string {
  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars);
  const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  if (lastPeriod >= Math.floor(maxChars * 0.4)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 200 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

function toCitationRef(chunk: RagChunk, score: number, idx: number): CitationRef {
  return {
    id: `cit-${idx + 1}`,
    docId: chunk.docId,
    fileName: chunk.fileName,
    pageNumber: chunk.pageNumber,
    sectionTitle: chunk.sectionTitle,
    snippet: snapSnippetToSentence(cleanSnippetText(chunk.text), 720),
    score: Math.round(score * 100) / 100,
    rects: chunk.rects,
  };
}

/**
 * Merges incoming RAG/tool citations into `target` in place, deduplicating by
 * `(docId, pageNumber, normalizedSnippet)` and guaranteeing globally unique `id`s
 * across multiple `retrieve_docs` passes in a single turn.
 */
export function mergeUniqueCitations(target: CitationRef[], incoming: CitationRef[]): CitationRef[] {
  const usedIds = new Set(target.map((c) => c.id));
  const seenPassages = new Set(
    target.map((c) => `${c.docId}::${c.pageNumber}::${cleanSnippetText(c.snippet).toLowerCase()}`)
  );

  let nextCounter = target.length + 1;
  for (const rawCit of incoming) {
    const passageKey = `${rawCit.docId}::${rawCit.pageNumber}::${cleanSnippetText(rawCit.snippet).toLowerCase()}`;
    if (seenPassages.has(passageKey)) continue;
    seenPassages.add(passageKey);

    let uniqueId = rawCit.id && !usedIds.has(rawCit.id) ? rawCit.id : `cit-${nextCounter}`;
    while (usedIds.has(uniqueId)) {
      nextCounter += 1;
      uniqueId = `cit-${nextCounter}`;
    }
    usedIds.add(uniqueId);
    nextCounter = Math.max(nextCounter + 1, target.length + 2);
    target.push(uniqueId === rawCit.id ? rawCit : { ...rawCit, id: uniqueId });
  }
  return target;
}

const RAG_SYNONYM_GROUPS: string[][] = [
  ['certif', 'cert', 'certificate', 'certification', 'certifications', 'certified', 'credential', 'license'],
  ['educat', 'degree', 'college', 'university', 'btech', 'bachelor', 'master', 'gpa', 'cgpa', 'school'],
  ['skill', 'skills', 'stack', 'tech', 'technolog', 'tool', 'tools', 'language', 'framework'],
  ['experi', 'experience', 'work', 'role', 'job', 'company', 'intern', 'employment'],
  ['projec', 'project', 'projects', 'built', 'portfolio', 'app', 'system'],
  ['contac', 'contact', 'email', 'phone', 'linkedin', 'github', 'address', 'location'],
  ['deadli', 'deadline', 'due', 'date', 'timeline', 'schedule'],
  ['price', 'pricing', 'cost', 'fee', 'salary', 'budget', 'compensation', 'amount'],
];

/**
 * Expands tokenized query terms with 5-char morphological stems and semantic domain synonyms
 * so queries like "which certificate" retrieve "CERTIFICATIONS / Certified" passages cleanly.
 */
export function expandRagQueryTerms(words: string[]): string[] {
  const expanded = new Set<string>();
  for (const rawWord of words) {
    const w = rawWord.toLowerCase();
    if (!w) continue;
    expanded.add(w);
    if (w.length > 5) expanded.add(w.slice(0, 5));
    for (const group of RAG_SYNONYM_GROUPS) {
      if (group.some((g) => w.startsWith(g) || g.startsWith(w.slice(0, Math.min(5, w.length))))) {
        for (const alias of group) expanded.add(alias);
      }
    }
  }
  return Array.from(expanded);
}

/**
 * Extracts explicit 1-based page numbers or ranges referenced in a prompt
 * (e.g. "page 5", "page number 5", "page 5,2", "pages 4-7", "pp. 10-12", "p.5").
 */
export function extractRequestedPageNumbers(query: string): number[] {
  const clean = query.trim();
  if (!clean) return [];
  const pages = new Set<number>();

  // 1. Ranges like "pages 4-7", "page 4 to 7", "pp. 10–12"
  const rangeRegex = /\b(?:pages?|pgs?|pp\.?|p\.?)\s*(?:no\.?|number|#)?\s*(\d{1,4})\s*(?:-|–|—|\bto\b)\s*(\d{1,4})\b/gi;
  for (const m of clean.matchAll(rangeRegex)) {
    const start = Math.max(1, Number(m[1]));
    const end = Math.min(5000, Math.max(start, Number(m[2])));
    if (end - start <= 40) {
      for (let p = start; p <= end; p += 1) pages.add(p);
    } else {
      pages.add(start);
      pages.add(end);
    }
  }

  // 2. Single or comma/conjunction-separated page lists like "page 5", "page 5,2", "pages 2, 5 and 8"
  const listRegex = /\b(?:pages?|pgs?|pp\.?|p\.?)\s*(?:no\.?|number|#)?\s*(\d{1,4}(?:\s*(?:,|&|\band\b)\s*\d{1,4})*)/gi;
  for (const m of clean.matchAll(listRegex)) {
    const nums = m[1].match(/\d{1,4}/g) || [];
    for (const rawNum of nums) {
      const n = Number(rawNum);
      if (n >= 1 && n <= 5000) pages.add(n);
    }
  }

  return Array.from(pages).sort((a, b) => a - b);
}

/**
 * Sparse BM25 + Stem/Synonym Expansion + Page-Scoped Filter + Deduplication.
 */
export function queryRagSpace(
  index: RagSpaceIndex,
  query: string,
  topK = 6
): CitationRef[] {
  const requestedPages = extractRequestedPageNumbers(query);
  const pageSet = requestedPages.length > 0 ? new Set(requestedPages) : null;
  const candidateChunks = pageSet
    ? index.chunks.filter((c) => pageSet.has(c.pageNumber))
    : index.chunks;

  const baseTerms = tokenizeForRag(query).filter((t) => !(pageSet && /^\d+$/.test(t)));
  const qTerms = expandRagQueryTerms(baseTerms);
  const cleanLower = query.trim().toLowerCase();
  const N = Math.max(1, index.chunks.length);
  const k1 = 1.4;
  const b = 0.72;

  if (!index.chunks.length || (pageSet && !candidateChunks.length)) return [];

  if (pageSet) {
    // When explicit pages are requested ("page 5,2"), rank within those pages or return all their content cleanly
    const pageOrdered = [...candidateChunks].sort((a, b) => a.pageNumber - b.pageNumber);
    const limit = Math.max(topK, Math.min(16, pageOrdered.length));
    if (baseTerms.length === 0) {
      return pageOrdered.slice(0, limit).map((c, idx) => toCitationRef(c, 1, idx));
    }
  }

  if (baseTerms.length === 0) {
    // Broad overview mode: prioritize substantive body sections over References/Bibliography pages
    const substantiveChunks = candidateChunks.filter(
      (c) => !/^(?:references|bibliography|acknowledg(?:ements?)?|works\s+cited)$/i.test(c.sectionTitle.trim()) &&
        !/^\s*\[\d+\]\s+[A-Z]/m.test(c.text)
    );
    const pool = substantiveChunks.length >= 2 ? substantiveChunks : candidateChunks;
    const spread = Math.max(1, Math.floor(pool.length / Math.max(1, topK)));
    const picks: CitationRef[] = [];
    const seenTexts: string[] = [];
    for (let i = 0; i < pool.length && picks.length < topK; i += spread) {
      const c = pool[i];
      const cleaned = cleanSnippetText(c.text);
      if (isNearDuplicatePassage(cleaned, seenTexts)) continue;
      seenTexts.push(cleaned);
      picks.push(toCitationRef(c, 1, picks.length));
    }
    return picks;
  }

  const scored: Array<{ chunk: RagChunk; score: number }> = [];
  for (const c of candidateChunks) {
    let bm25 = 0;
    const chunkKeys = Object.keys(c.termFreq);
    for (const qt of qTerms) {
      let tf = c.termFreq[qt] || 0;
      let docFreqKey = qt;
      if (tf === 0 && qt.length >= 5) {
        for (const ck of chunkKeys) {
          if (ck.startsWith(qt)) {
            tf += c.termFreq[ck] || 0;
            docFreqKey = ck;
          }
        }
      }
      if (tf === 0) continue;
      const df = index.docFreq[docFreqKey] || 1;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + k1 * (1 - b + b * (c.length / Math.max(1, index.avgChunkLen)));
      bm25 += idf * ((tf * (k1 + 1)) / denom);
    }

    const hay = c.text.toLowerCase();
    const phraseBoost = cleanLower.length >= 6 && hay.includes(cleanLower) ? 3.2 : 0;
    const sectionBoost = qTerms.some((qt) => c.sectionTitle.toLowerCase().includes(qt)) ? 1.15 : 0;
    const total = bm25 + phraseBoost + sectionBoost;

    if (total > 0) {
      scored.push({ chunk: c, score: total });
    }
  }

  // Fallback for explicit page prompts with misspelled/meta words ("summery of page 5,2") -> return the exact requested pages
  if (pageSet && scored.length === 0) {
    return candidateChunks
      .slice()
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .slice(0, Math.max(topK, 12))
      .map((c, idx) => toCitationRef(c, 1, idx));
  }

  scored.sort((aScore, bScore) => bScore.score - aScore.score);
  const picks: CitationRef[] = [];
  const seenPassages: string[] = [];
  for (const entry of scored) {
    if (picks.length >= (pageSet ? Math.max(topK, 12) : topK)) break;
    const cleaned = cleanSnippetText(entry.chunk.text);
    if (isNearDuplicatePassage(cleaned, seenPassages)) continue;
    seenPassages.push(cleaned);
    picks.push(toCitationRef(entry.chunk, entry.score, picks.length));
  }
  return picks;
}

/**
 * Full-Corpus Parallel Hybrid Retrieval (BM25 + Dense Vector Cosine) merged via
 * Reciprocal Rank Fusion (RRF, k=60) + Cross-Signal Reranking & Passage Diversity.
 */
export async function queryRagSpaceHybrid(
  index: RagSpaceIndex,
  query: string,
  topK = 6
): Promise<CitationRef[]> {
  if (!index.chunks.length) return [];
  const trimmed = query.trim();
  const requestedPages = extractRequestedPageNumbers(trimmed);
  if (!trimmed || tokenizeForRag(trimmed).length === 0 || requestedPages.length > 0) {
    return queryRagSpace(index, trimmed, topK);
  }

  const poolSize = Math.max(topK * 4, 24);
  const bm25Pool = queryRagSpace(index, trimmed, poolSize);

  const hasNeuralChunks = index.chunks.every((c) => c.embeddingKind === 'neural' && Array.isArray(c.embedding));
  let queryVec: number[] | null = null;
  if (hasNeuralChunks) {
    const qEmbeds = await embedTextsOffline([trimmed]).catch(() => null);
    if (qEmbeds?.[0]?.length) {
      queryVec = qEmbeds[0];
    }
  }

  const fallbackQueryVec = computeFastSemanticVector(trimmed);
  const denseScored = index.chunks
    .map((chunk) => {
      const vec =
        queryVec && chunk.embeddingKind === 'neural' && chunk.embedding
          ? chunk.embedding
          : chunk.embeddingKind === 'ngram' && chunk.embedding
            ? chunk.embedding
            : computeFastSemanticVector(cleanSnippetText(chunk.text));
      const qv = queryVec && chunk.embeddingKind === 'neural' ? queryVec : fallbackQueryVec;
      const cos = cosineSimilarity(qv, vec);
      return { chunk, cos };
    })
    .filter((entry) => entry.cos > 0.08)
    .sort((a, b) => b.cos - a.cos)
    .slice(0, poolSize);

  const densePool: CitationRef[] = denseScored.map((entry, idx) =>
    toCitationRef(entry.chunk, entry.cos, idx)
  );

  if (!bm25Pool.length && !densePool.length) return [];
  if (!densePool.length) return bm25Pool.slice(0, topK);
  if (!bm25Pool.length) return densePool.slice(0, topK);

  // Deduplicate by (docId + pageNumber + snippet prefix) so RRF fuses matching passages cleanly
  const keyOf = (c: CitationRef) => `${c.docId}:${c.pageNumber}:${c.snippet.slice(0, 64)}`;
  const keyedBm25 = bm25Pool.map((c) => ({ ...c, id: keyOf(c) }));
  const keyedDense = densePool.map((c) => ({ ...c, id: keyOf(c) }));

  const fused = computeReciprocalRankFusion(
    [
      { weight: 1.0, items: keyedBm25 },
      { weight: 1.15, items: keyedDense },
    ],
    60
  );

  const qTerms = tokenizeForRag(trimmed);
  const denseScoreByKey = new Map(keyedDense.map((c) => [c.id, c.score]));

  const reranked = fused
    .map(({ item, rrfScore }) => {
      const low = item.snippet.toLowerCase();
      const termCoverage =
        qTerms.length > 0
          ? qTerms.reduce((acc, qt) => acc + (low.includes(qt) ? 1 : 0), 0) / qTerms.length
          : 0;
      const cosBoost = (denseScoreByKey.get(item.id) || 0) * 1.25;
      const finalScore = Math.round((rrfScore * 100 + termCoverage * 1.4 + cosBoost) * 100) / 100;
      return { ...item, score: finalScore };
    })
    .sort((a, b) => b.score - a.score);

  const finalPicks: CitationRef[] = [];
  const seenPassages: string[] = [];
  for (const cand of reranked) {
    if (finalPicks.length >= topK) break;
    if (isNearDuplicatePassage(cand.snippet, seenPassages)) continue;
    seenPassages.push(cand.snippet);
    finalPicks.push({ ...cand, id: `cit-${finalPicks.length + 1}` });
  }
  return finalPicks;
}

export interface CachedRagAnswer {
  answer: string;
  citations: CitationRef[];
  engineLabel: string;
  createdAt: number;
}

/**
 * In-memory Semantic + Exact Cache-Aside for RAG answers.
 * Scoped by RagSpaceIndex fingerprint so document edits invalidate stale entries automatically.
 */
export class RagSemanticCache {
  private entries: Array<{
    fingerprint: string;
    normalizedQuery: string;
    vector: number[];
    value: CachedRagAnswer;
  }> = [];
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly similarityThreshold: number;

  constructor(opts: { maxEntries?: number; ttlMs?: number; similarityThreshold?: number } = {}) {
    this.maxEntries = opts.maxEntries ?? 64;
    this.ttlMs = opts.ttlMs ?? 5 * 60_000;
    this.similarityThreshold = opts.similarityThreshold ?? 0.92;
  }

  public get(fingerprint: string, query: string): CachedRagAnswer | null {
    const now = Date.now();
    this.entries = this.entries.filter((e) => now - e.value.createdAt <= this.ttlMs);
    const norm = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!norm) return null;

    const exact = this.entries.find((e) => e.fingerprint === fingerprint && e.normalizedQuery === norm);
    if (exact) return exact.value;

    const qVec = computeFastSemanticVector(norm);
    let best: { sim: number; value: CachedRagAnswer } | null = null;
    for (const entry of this.entries) {
      if (entry.fingerprint !== fingerprint) continue;
      const sim = cosineSimilarity(qVec, entry.vector);
      if (sim >= this.similarityThreshold && (!best || sim > best.sim)) {
        best = { sim, value: entry.value };
      }
    }
    return best ? best.value : null;
  }

  public set(fingerprint: string, query: string, value: CachedRagAnswer): void {
    const norm = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!norm) return;
    const vector = computeFastSemanticVector(norm);
    this.entries = this.entries.filter(
      (e) => !(e.fingerprint === fingerprint && e.normalizedQuery === norm)
    );
    this.entries.push({ fingerprint, normalizedQuery: norm, vector, value });
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }
  }

  public invalidateFingerprint(fingerprint: string): void {
    this.entries = this.entries.filter((e) => e.fingerprint !== fingerprint);
  }

  public clear(): void {
    this.entries = [];
  }
}

export const workspaceRagCache = new RagSemanticCache();

/**
 * Generates an instant deterministic grounded answer in Tier-0 Offline Mode
 * with deduplicated evidence, source coverage note, and zero fabricated claims.
 */
export function buildTier0ExtractiveAnswer(
  index: RagSpaceIndex,
  query: string,
  citations: CitationRef[]
): { answer: string; citations: CitationRef[]; insufficientEvidence?: boolean } {
  if (!index.chunks.length) {
    return {
      answer:
        'No selectable text was indexed yet. If this PDF is a camera scan or image-only document, run Searchable OCR first.',
      citations: [],
      insufficientEvidence: true,
    };
  }

  const queryWords = tokenizeForRag(query);
  if (queryWords.length > 0 && citations.length === 0) {
    return {
      answer: `I could not find direct matching evidence for "${query.trim()}" in the indexed pages. Try asking with different keywords or run Searchable OCR if pages contain scanned images.`,
      citations: [],
      insufficientEvidence: true,
    };
  }

  const targetCites = citations.length > 0 ? citations : queryRagSpace(index, '', 4);
  const usedSentences: string[] = [];
  const bulletLines: string[] = [];
  const usedCitations: CitationRef[] = [];

  for (const cit of targetCites.slice(0, 5)) {
    const sentences = cleanSnippetText(cit.snippet)
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.trim().length > 15);
    let bestSentence = sentences[0] || cleanSnippetText(cit.snippet).slice(0, 220);
    if (queryWords.length > 0 && sentences.length > 1) {
      let bestHits = -1;
      for (const s of sentences) {
        const low = s.toLowerCase();
        const hits = queryWords.reduce((acc, w) => acc + (low.includes(w) ? 1 : 0), 0);
        if (hits > bestHits) {
          bestHits = hits;
          bestSentence = s;
        }
      }
    }
    const trimmed = bestSentence.trim();
    if (isNearDuplicatePassage(trimmed, usedSentences)) continue;
    usedSentences.push(trimmed);
    usedCitations.push(cit);
    bulletLines.push(
      `${bulletLines.length + 1}. **${cit.sectionTitle}** (${cit.fileName}, Page ${cit.pageNumber}): ${trimmed}`
    );
  }

  const totalPages = index.docs.reduce((s, d) => s + d.pageCount, 0);
  const ocrPages = index.docs.reduce((s, d) => s + d.ocrProcessedPages.length, 0);
  const ocrNote = ocrPages > 0 ? ` · includes ${ocrPages} OCR page(s)` : '';

  const header =
    citations.length > 0
      ? `Found **${usedCitations.length}** unique grounded passages across **${index.docs.length}** document(s) (${totalPages} pages${ocrNote}):`
      : `Document Overview across **${index.docs.length}** document(s) (${totalPages} pages${ocrNote}):`;

  return {
    answer: `${header}\n\n${bulletLines.join('\n')}\n\nSelect any citation badge below to jump directly to that page.`,
    citations: usedCitations,
    insufficientEvidence: usedCitations.length === 0,
  };
}
