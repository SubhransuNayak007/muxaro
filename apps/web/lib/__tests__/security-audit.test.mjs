import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { assertSafePublicUrl, isPrivateOrReservedIp, startNodeSsrfStreamRelay } from '../ai/server/ssrf-guard.ts';
import { markdownToSanitizedHtml } from '../text/markdown-tools.ts';
import { normalizeUrlHref } from '../resume/onelink.ts';
import { normalizeHref } from '../markdown.ts';

test('ssrf-guard blocks private, loopback, metadata, CGNAT, and mapped IPv6 addresses', async () => {
  for (const addr of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '172.16.0.5', '192.168.1.1', '100.64.0.1', '::1', '::ffff:127.0.0.1', 'fd00::1']) {
    assert.equal(isPrivateOrReservedIp(addr), true, `Expected blocked private IP: ${addr}`);
  }
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);

  await assert.rejects(() => assertSafePublicUrl('http://127.0.0.1/admin'), /Blocked/);
  await assert.rejects(() => assertSafePublicUrl('http://169.254.169.254/latest/meta-data/'), /Blocked/);
  await assert.rejects(() => assertSafePublicUrl('http://localhost:3000/'), /Blocked/);
  await assert.rejects(() => assertSafePublicUrl('file:///etc/hosts'), /Blocked/);
});

test('markdownToSanitizedHtml escapes quotes and blocks unsafe URI schemes', () => {
  const html = markdownToSanitizedHtml('[link](javascript:alert(1)) ![alt" onerror="1](https://example.com/a.png)');
  assert.ok(!html.includes('javascript:'), 'Unsafe script scheme must be stripped');
  assert.ok(html.includes('href="#"'), 'Unsafe link scheme must degrade safely to #');
  assert.ok(html.includes('&quot;'), 'Quotes must be HTML-escaped inside attributes');
});

test('URL normalizers reject non-http(s)/mailto/tel dangerous schemes', () => {
  assert.equal(normalizeUrlHref('javascript:void(0)'), '#');
  assert.equal(normalizeUrlHref('data:text/html,test'), '#');
  assert.equal(normalizeUrlHref('https://muxaro.vercel.app'), 'https://muxaro.vercel.app');
  assert.equal(normalizeHref('javascript:void(0)'), '#');
});

test('startNodeSsrfStreamRelay blocks loopback/metadata targets on GET', async () => {
  const relay = await startNodeSsrfStreamRelay([{ url: 'http://127.0.0.1/internal' }]);
  try {
    const res = await fetch(relay.inputUrls[0]);
    assert.equal(res.status, 403);
  } finally {
    await relay.close();
  }
});

test('Chrome extension manifest does not expose wildcard *.vercel.app origins', () => {
  const manifestPath = path.resolve(process.cwd(), '../../packages/chrome-extension/manifest.json');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  assert.equal(raw.includes('*.vercel.app'), false);
});
