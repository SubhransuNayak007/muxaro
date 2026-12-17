import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_ENABLED = 'false';

import { buildApp } from '../src/app.js';

test('Fastify /api/v1/ai routes enforce BYOK/SSRF security and research job persistence', async () => {
  const app = await buildApp();

  // 1. /ai/chat without key returns honest 401
  const chatRes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/chat',
    payload: {
      provider: 'gemini',
      messages: [{ role: 'user', content: 'hello' }],
    },
  });
  assert.equal(chatRes.statusCode, 401);
  const chatBody = chatRes.json();
  assert.equal(chatBody.code, 'BYOK_OR_LOCAL_REQUIRED');

  // 2. /ai/fetch blocks SSRF loopback & AWS metadata
  for (const badUrl of [
    'http://127.0.0.1:4000/api/v1/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://localhost:3000/',
  ]) {
    const fetchRes = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/fetch',
      payload: { url: badUrl },
    });
    assert.equal(fetchRes.statusCode, 400);
  }

  // 3. /ai/mcp blocks private hosts cleanly
  const mcpRes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/mcp',
    payload: {
      serverUrl: 'http://10.0.0.1:8080/mcp',
      method: 'tools/list',
    },
  });
  assert.equal(mcpRes.statusCode, 400);

  // 4. Background /ai/research-jobs validates & persists row in SQLite with owner isolation
  const ownerCookie = 'muxaro_guest=guest_0123456789abcdef0123456789abcdef';
  const jobRes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/research-jobs',
    headers: { cookie: ownerCookie },
    payload: { query: 'hybrid rag rrf benchmark' },
  });
  assert.equal(jobRes.statusCode, 202);
  const jobJson = jobRes.json();
  assert.ok(jobJson.id);

  const pollRes = await app.inject({
    method: 'GET',
    url: `/api/v1/ai/research-jobs/${jobJson.id}`,
    headers: { cookie: ownerCookie },
  });
  assert.equal(pollRes.statusCode, 200);
  const pollJson = pollRes.json();
  assert.equal(pollJson.ok, true);
  assert.equal(pollJson.job.query, 'hybrid rag rrf benchmark');

  const otherGuestRes = await app.inject({
    method: 'GET',
    url: `/api/v1/ai/research-jobs/${jobJson.id}`,
    headers: { cookie: 'muxaro_guest=guest_fedcba9876543210fedcba9876543210' },
  });
  assert.equal(otherGuestRes.statusCode, 404);

  // 5. LangGraph IngestionGraph + Hybrid RAG RetrievalGraph + Semantic Cache + Actor Isolation
  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const uniqueDocId = `rag-doc-${runSuffix}`;
  const uniqueSlaKeyword = `Sev1Token${runSuffix.replace(/[^a-z0-9]/gi, '')}`;
  const ingestRes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/rag/ingest',
    headers: { cookie: ownerCookie },
    payload: {
      docId: uniqueDocId,
      fileName: 'SLA.pdf',
      pages: [
        { pageNumber: 1, sectionTitle: 'Uptime', text: 'Service availability target is 99.95% monthly uptime.' },
        {
          pageNumber: 2,
          sectionTitle: 'Support',
          text: `Critical ${uniqueSlaKeyword} incidents receive a 15-minute response SLA.`,
        },
      ],
    },
  });
  assert.equal(ingestRes.statusCode, 201);
  assert.equal(ingestRes.json().deduplicated, false);

  // Idempotent duplicate ingestion returns deduplicated=true
  const dedupRes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/rag/ingest',
    headers: { cookie: ownerCookie },
    payload: {
      docId: uniqueDocId,
      fileName: 'SLA.pdf',
      pages: [
        { pageNumber: 1, sectionTitle: 'Uptime', text: 'Service availability target is 99.95% monthly uptime.' },
        {
          pageNumber: 2,
          sectionTitle: 'Support',
          text: `Critical ${uniqueSlaKeyword} incidents receive a 15-minute response SLA.`,
        },
      ],
    },
  });
  assert.equal(dedupRes.statusCode, 201);
  assert.equal(dedupRes.json().deduplicated, true);

  // Query triggers RetrievalGraph + returns grounded citation + writes SQLite checkpoint
  const ragQ1 = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/rag/query',
    headers: { cookie: ownerCookie },
    payload: { query: `What is the ${uniqueSlaKeyword} response SLA?`, threadId: `sla-thread-${runSuffix}` },
  });
  assert.equal(ragQ1.statusCode, 200);
  const ragBody1 = ragQ1.json();
  assert.equal(ragBody1.ok, true);
  assert.equal(ragBody1.cacheHit, false);
  assert.ok(ragBody1.citations.some((c: any) => c.pageNumber === 2));

  // Second query hits persistent semantic cache
  const ragQ2 = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/rag/query',
    headers: { cookie: ownerCookie },
    payload: { query: `what is the ${uniqueSlaKeyword.toLowerCase()} response sla?`, threadId: `sla-thread-${runSuffix}` },
  });
  assert.equal(ragQ2.statusCode, 200);
  assert.equal(ragQ2.json().cacheHit, true);

  // Cross-actor isolation prevents another guest from querying or deleting owner's docs
  const otherRag = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/rag/query',
    headers: { cookie: 'muxaro_guest=guest_fedcba9876543210fedcba9876543210' },
    payload: { query: `What is the ${uniqueSlaKeyword} response SLA?` },
  });
  assert.equal(otherRag.statusCode, 200);
  assert.equal(otherRag.json().citations.length, 0);

  const otherDel = await app.inject({
    method: 'DELETE',
    url: `/api/v1/ai/rag/documents/${uniqueDocId}`,
    headers: { cookie: 'muxaro_guest=guest_fedcba9876543210fedcba9876543210' },
  });
  assert.equal(otherDel.statusCode, 403);

  await app.close();
});
