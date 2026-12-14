import test from 'node:test';
import assert from 'node:assert/strict';

import {
  deriveChatTitle,
  mergeChatSessionLists,
  saveChatSessions,
  loadChatSessions,
  upsertChatSession,
} from '../chat-history.ts';
import { buildRagSpaceIndex, queryRagSpace, buildTier0ExtractiveAnswer, isBroadDocumentRequest } from '../local-rag.ts';
import { planRecipeFromPrompt } from '../recipe-planner.ts';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(String(k), String(v));
    },
    removeItem: (k) => {
      store.delete(String(k));
    },
    clear: () => store.clear(),
  };
}

test('chat-history persists rich metadata cleanly and merges without losing newer turns', () => {
  const storage = createMemoryStorage();
  globalThis.window = globalThis;
  globalThis.localStorage = storage;

  const s1 = {
    id: 'chat-a',
    title: 'Quarterly Review',
    pinned: false,
    createdAt: 1000,
    updatedAt: 2000,
    activeFiles: [{ id: 'f1', name: 'Q4.pdf', sizeBytes: 4096, isPdf: true }],
    messages: [
      { id: 'm1', role: 'user', text: 'Summarize Q4', createdAt: 1001 },
      {
        id: 'm2',
        role: 'assistant',
        text: 'Revenue grew 18%.',
        status: 'completed',
        tables: [{ id: 't1', pageNumber: 2, title: 'Summary', headers: ['Col'], rows: [['18%']], confidence: 0.9, bounds: { x: 0, y: 0, width: 1, height: 1 } }],
        createdAt: 1002,
      },
    ],
  };

  saveChatSessions([s1]);
  const loaded = loadChatSessions();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].messages[1].status, 'completed');
  assert.equal(loaded[0].messages[1].tables?.length, 1);

  const olderCopy = { ...s1, updatedAt: 1500, messages: [s1.messages[0]] };
  const merged = mergeChatSessionLists([olderCopy], loaded);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].messages.length, 2);
  assert.equal(deriveChatTitle('', [{ id: '1', name: 'Report-2026.pdf', sizeBytes: 100, isPdf: true }]), 'Report-2026');

  const updated = upsertChatSession({ ...s1, updatedAt: 3000 });
  assert.equal(updated[0].updatedAt, 3000);
});

test('local-rag strips chunk prefixes and grounds broad PDF analysis in representative pages', async () => {
  const ir = {
    docId: 'doc-1',
    fileName: 'Contract.pdf',
    pageCount: 2,
    scannedPages: [],
    ocrProcessedPages: [],
    medianFontSize: 11,
    indexedAt: Date.now(),
    blocks: [
      {
        id: 'b1',
        pageNumber: 1,
        columnIndex: 0,
        kind: 'paragraph',
        text: '[Doc: Contract.pdf | Page: 1] Payment terms require net 30 settlement after invoice delivery.',
        fontSize: 11,
        sectionTitle: 'Payment Terms',
        rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
      },
      {
        id: 'b2',
        pageNumber: 2,
        columnIndex: 0,
        kind: 'paragraph',
        text: 'Renewal automatically extends for twelve months unless terminated with 30 days notice.',
        fontSize: 11,
        sectionTitle: 'Renewal',
        rects: [{ x: 0.1, y: 0.2, width: 0.8, height: 0.05 }],
      },
    ],
  };

  const index = buildRagSpaceIndex('test-space', [ir]);
  const summaryCits = queryRagSpace(index, 'explain key takeaways of this file', 4);
  assert.ok(summaryCits.length >= 1);
  assert.equal(summaryCits[0].snippet.includes('[Doc:'), false);

  const paymentCits = queryRagSpace(index, 'net 30 settlement', 4);
  assert.ok(paymentCits.length >= 1);
  assert.equal(paymentCits[0].sectionTitle, 'Payment Terms');
  const ans = buildTier0ExtractiveAnswer(index, 'net 30 settlement', paymentCits);
  assert.match(ans.answer, /Payment Terms/);
  assert.equal(ans.answer.includes('[Doc:'), false);

  assert.equal(isBroadDocumentRequest('Analyze this PDF'), true);
  assert.equal(isBroadDocumentRequest('Which page describes net 30 settlement?'), false);
  const overviewCitations = queryRagSpace(index, '', 8);
  assert.ok(overviewCitations.length > 0);
  const broadAnalysis = buildTier0ExtractiveAnswer(
    index,
    'Analyze the attached document and summarize its purpose and key points.',
    overviewCitations
  );
  assert.match(broadAnalysis.answer, /Payment Terms|Renewal/);
  assert.equal(broadAnalysis.answer.includes('I could not find direct matching evidence'), false);
});

test('recipe-planner avoids false-positive triggers on normal Q&A while planning real commands', () => {
  assert.equal(planRecipeFromPrompt('What is the contact email address in this pdf?').length, 0);
  assert.equal(planRecipeFromPrompt('What font size is used for headings?').length, 0);
  assert.equal(planRecipeFromPrompt('Summarize any confidential draft notes').length, 0);

  const redactPlan = planRecipeFromPrompt('redact all emails and pii');
  assert.ok(redactPlan.some((s) => s.toolId === 'smart_redact_pii'));

  const compressPlan = planRecipeFromPrompt('compress pdf to make file size smaller');
  assert.ok(compressPlan.some((s) => s.toolId === 'compress_pdf'));

  const stampPlan = planRecipeFromPrompt('apply confidential stamp watermark');
  assert.ok(stampPlan.some((s) => s.toolId === 'add_watermark'));
});
