import test from 'node:test';
import assert from 'node:assert/strict';
import { buildServer } from '../src/server.js';
import { closeDb, getMuxaroRedis } from '@muxaro/db';
import { closeQueues } from '../src/lib/queues.js';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.MOCK_DB = 'true';

test('caller-controlled identity hints cannot bypass guest upload limits', async () => {
  const app = await buildServer({ logLevel: 'silent' });
  await app.ready();
  try {
    for (const headers of [
      { 'x-user-id': '00000000-0000-4000-8000-000000000001' },
      { authorization: 'Bearer 00000000-0000-4000-8000-000000000001' },
    ]) {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/uploads/init',
        headers,
        payload: {
          filename: 'oversized.mkv',
          sizeBytes: 800 * 1024 * 1024,
          mimeType: 'video/x-matroska',
          tool: 'convert_video',
          targetFormat: 'mp4',
        },
      });
      assert.equal(response.statusCode, 413);
    }
  } finally {
    await app.close();
    await closeQueues();
    await closeDb();
    try { await getMuxaroRedis().quit(); } catch {}
  }
});
