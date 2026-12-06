import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_ENABLED = 'false';
const tempDbPath = path.join(os.tmpdir(), `muxaro-copilot-test-${process.pid}-${Date.now()}.db`);
process.env.MUXARO_DB_PATH = tempDbPath;

test('Fastify /api/v1/copilot persistence survives restarts, enforces user isolation, idempotency, and optimistic locking', async () => {
  const { buildApp } = await import('../src/app.js');
  const { closeDb } = await import('../src/db/database.js');
  const app1 = await buildApp();

  // Extract User A guest cookie
  const initA = await app1.inject({ method: 'GET', url: '/api/v1/copilot/conversations' });
  assert.equal(initA.statusCode, 200);
  const setCookieA = initA.headers['set-cookie'];
  const cookieHeaderA = Array.isArray(setCookieA) ? setCookieA[0].split(';')[0] : String(setCookieA || '').split(';')[0];
  assert.ok(cookieHeaderA.includes('muxaro_guest='));

  // Extract distinct User B guest cookie
  const initB = await app1.inject({ method: 'GET', url: '/api/v1/copilot/conversations' });
  const setCookieB = initB.headers['set-cookie'];
  const cookieHeaderB = Array.isArray(setCookieB) ? setCookieB[0].split(';')[0] : String(setCookieB || '').split(';')[0];
  assert.notEqual(cookieHeaderA, cookieHeaderB);

  // User A creates a conversation & appends idempotent message
  const convId = `conv_test_${Date.now()}`;
  const cRes = await app1.inject({
    method: 'POST',
    url: '/api/v1/copilot/conversations',
    headers: { cookie: cookieHeaderA },
    payload: { id: convId, title: 'User A Private Report' },
  });
  assert.equal(cRes.statusCode, 200);

  const m1 = await app1.inject({
    method: 'POST',
    url: `/api/v1/copilot/conversations/${convId}/messages`,
    headers: { cookie: cookieHeaderA },
    payload: { id: `m_${Date.now()}_1`, role: 'user', content: 'Hello report', idempotencyKey: 'idem-msg-1' },
  });
  assert.equal(m1.statusCode, 201);
  // Duplicate submission with same idempotencyKey must NOT create a second message
  const m1Dup = await app1.inject({
    method: 'POST',
    url: `/api/v1/copilot/conversations/${convId}/messages`,
    headers: { cookie: cookieHeaderA },
    payload: { id: `m_${Date.now()}_2`, role: 'user', content: 'Hello report', idempotencyKey: 'idem-msg-1' },
  });
  assert.equal(m1Dup.statusCode, 201);
  assert.equal(m1Dup.json().message.sequence_number, 1);

  // User B attempting to read User A's conversation or messages gets 403 Forbidden
  const bRead = await app1.inject({
    method: 'GET',
    url: `/api/v1/copilot/conversations/${convId}`,
    headers: { cookie: cookieHeaderB },
  });
  assert.equal(bRead.statusCode, 403);

  const bMsgs = await app1.inject({
    method: 'GET',
    url: `/api/v1/copilot/conversations/${convId}/messages`,
    headers: { cookie: cookieHeaderB },
  });
  assert.equal(bMsgs.statusCode, 403);

  // Artifact creation + optimistic revision conflict + real PDF binary download
  const artId = `art_test_${Date.now()}`;
  const pdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
  const artRes = await app1.inject({
    method: 'POST',
    url: '/api/v1/copilot/artifacts',
    headers: { cookie: cookieHeaderA },
    payload: {
      artifact: { id: artId, conversationId: convId, title: 'Report', kind: 'pdf' },
      revision: {
        id: `rev_${Date.now()}_1`,
        filename: 'report.pdf',
        mediaType: 'application/pdf',
        sizeBytes: 32,
        binaryBase64: pdfBase64,
      },
    },
  });
  assert.equal(artRes.statusCode, 201);

  // Stale base revision (expected 99, actual 1) -> 409 REVISION_CONFLICT
  const staleRes = await app1.inject({
    method: 'POST',
    url: `/api/v1/copilot/artifacts/${artId}/revisions`,
    headers: { cookie: cookieHeaderA },
    payload: {
      expectedBaseRevision: 99,
      revision: { id: `rev_${Date.now()}_2`, filename: 'report.pdf', mediaType: 'application/pdf', sizeBytes: 32 },
    },
  });
  assert.equal(staleRes.statusCode, 409);
  assert.equal(staleRes.json().code, 'REVISION_CONFLICT');

  // Task state transition guard
  const taskId = `task_test_${Date.now()}`;
  const tRes = await app1.inject({
    method: 'POST',
    url: '/api/v1/copilot/tasks',
    headers: { cookie: cookieHeaderA },
    payload: {
      id: taskId,
      conversationId: convId,
      initiatingMessageId: 'm1',
      idempotencyKey: 'idem-task-1',
      status: 'executing',
      spec: { goal: 'test' },
    },
  });
  assert.equal(tRes.statusCode, 201);
  // Direct executing -> completed must be rejected (must pass through verifying)
  const badTrans = await app1.inject({
    method: 'PATCH',
    url: `/api/v1/copilot/tasks/${taskId}`,
    headers: { cookie: cookieHeaderA },
    payload: { status: 'completed' },
  });
  assert.equal(badTrans.statusCode, 409);

  // Simulate full server restart
  await app1.close();
  closeDb();

  const app2 = await buildApp();
  const afterRestart = await app2.inject({
    method: 'GET',
    url: `/api/v1/copilot/conversations/${convId}/messages`,
    headers: { cookie: cookieHeaderA },
  });
  assert.equal(afterRestart.statusCode, 200);
  assert.equal(afterRestart.json().messages.length, 1);
  assert.equal(afterRestart.json().messages[0].content, 'Hello report');

  const dlRes = await app2.inject({
    method: 'GET',
    url: `/api/v1/copilot/artifacts/${artId}/download`,
    headers: { cookie: cookieHeaderA },
  });
  assert.equal(dlRes.statusCode, 200);
  assert.ok(dlRes.body.startsWith('%PDF-1.4'));

  await app2.close();
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    try { fs.unlinkSync(`${tempDbPath}${suffix}`); } catch {}
  }
});
