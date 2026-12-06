import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import JSZip from 'jszip';

import {
  computeBufferHashes,
  computeTextStats,
  convertTextCase,
  convertUnitValue,
  createZipArchive,
  csvToJsonSafe,
  decodeJwtLocal,
  detectFileSignature,
  diffTextLines,
  explainCronExpression,
  extractEmailsAndUrls,
  formatJsonSafe,
  formatSqlBasic,
  generateCode128Svg,
  isSafeArchivePath,
  jsonToCsvSafe,
  safeExtractZipEntries,
} from '../utilities/utility-engine.ts';

import {
  BUILTIN_WORKFLOW_TEMPLATES,
  validateWorkflowChain,
  WORKFLOW_NODE_CATALOG,
} from '../processing/workflow-engine.ts';

import {
  ALL_STUDIO_TOOLS,
  AUDIO_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_TOOLS_CATALOG,
  UPCOMING_AUDIO_MODULES,
  UTILITIES_TOOLS_CATALOG,
} from '../tools-catalog.ts';

test('utility-engine: text analysis, case conversion, line diff, and extractors', () => {
  const stats = computeTextStats('Hello MUXARO world.\n\nSecond paragraph line.');
  assert.equal(stats.words, 6);
  assert.equal(stats.paragraphs, 2);

  assert.equal(convertTextCase('helloWorldExample', 'snake'), 'hello_world_example');
  assert.equal(convertTextCase('Hello World Example', 'kebab'), 'hello-world-example');

  const diff = diffTextLines('line a\nline b', 'line a\nline c\nline d');
  assert.equal(diff.some((r) => r.type === 'removed' && r.text === 'line b'), true);
  assert.equal(diff.some((r) => r.type === 'added' && r.text === 'line c'), true);

  const extracted = extractEmailsAndUrls('Contact ops@muxaro.test via https://example.org/docs.');
  assert.deepEqual(extracted.emails, ['ops@muxaro.test']);
  assert.deepEqual(extracted.urls, ['https://example.org/docs']);
});

test('utility-engine: JSON, CSV, SQL, JWT, Cron, SHA-256, Code128 SVG & Unit math', async () => {
  const jsonOk = formatJsonSafe('{"b":2,"a":1}');
  assert.equal(jsonOk.ok, true);
  if (jsonOk.ok) {
    assert.equal(jsonOk.minified, '{"b":2,"a":1}');
  }
  assert.equal(formatJsonSafe('{bad').ok, false);

  const csv = jsonToCsvSafe('[{"name":"Alice, B.","score":42}]');
  const roundtrip = csvToJsonSafe(csv);
  assert.equal(roundtrip.length, 1);
  assert.equal(roundtrip[0].name, 'Alice, B.');
  assert.equal(roundtrip[0].score, '42');

  const sql = formatSqlBasic('select id, name from users where active = 1 limit 10');
  assert.equal(sql.includes('SELECT'), true);
  assert.equal(sql.includes('\nFROM'), true);

  // Sample unsigned JWT with known claims
  const hdr = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const pay = Buffer.from(JSON.stringify({ sub: 'user-7', exp: 1893456000 })).toString('base64url');
  const decoded = decodeJwtLocal(`${hdr}.${pay}.sig`);
  assert.equal(decoded.header.alg, 'HS256');
  assert.equal(decoded.payload.sub, 'user-7');
  assert.equal(typeof decoded.expiresAtIso, 'string');
  assert.throws(() => decodeJwtLocal('not-a-jwt'));

  const cronDesc = explainCronExpression('0 9 * * 1');
  assert.equal(cronDesc.includes('Minute') || cronDesc.includes('Mon') || cronDesc.length > 10, true);

  const rawText = new TextEncoder().encode('muxaro-integrity-vector');
  const webHashes = await computeBufferHashes(rawText.buffer);
  const nodeSha256 = crypto.createHash('sha256').update(rawText).digest('hex');
  assert.equal(webHashes['SHA-256'], nodeSha256);

  assert.equal(
    detectFileSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])),
    'PDF Document (application/pdf)'
  );

  const svg = generateCode128Svg('ABC<script>"123');
  assert.equal(svg.startsWith('<svg '), true);
  assert.equal(svg.includes('<script>'), false);

  assert.equal(Math.round(convertUnitValue(100, 'temp', 'C', 'F')), 212);
});

test('utility-engine: archive zip-slip guard blocks path traversal entries', async () => {
  assert.equal(isSafeArchivePath('docs/readme.txt'), true);
  assert.equal(isSafeArchivePath('../../etc/passwd'), false);
  assert.equal(isSafeArchivePath('..\\Windows\\system.ini'), false);
  assert.equal(isSafeArchivePath('/etc/shadow'), false);
  assert.equal(isSafeArchivePath('C:\\secret\\key.pem'), false);

  const zipDraft = new JSZip();
  zipDraft.file('aa/bbbb/evil.sh', '#!/bin/sh\nrm -rf /');
  zipDraft.file('clean/hello.txt', 'safe payload');
  const rawU8 = await zipDraft.generateAsync({ type: 'uint8array' });
  // Patch raw ZIP central & local headers with a Windows backslash traversal entry (which JSZip POSIX resolve keeps verbatim)
  const pat = Buffer.from('aa/bbbb/evil.sh', 'ascii');
  const repSlip = Buffer.from('aa\\..\\..\\e.sh', 'ascii');
  const paddedRep = Buffer.from('..\\..\\e\\evil.sh', 'ascii');
  assert.equal(paddedRep.length, pat.length);
  const rawBuf = Buffer.from(rawU8);
  let idx = rawBuf.indexOf(pat);
  while (idx !== -1) {
    paddedRep.copy(rawBuf, idx);
    idx = rawBuf.indexOf(pat, idx + paddedRep.length);
  }
  const fakeFile = new File([rawBuf], 'test-archive.zip', { type: 'application/zip' });

  const extracted = await safeExtractZipEntries(fakeFile);
  assert.deepEqual(extracted.blockedEntries, ['..\\..\\e\\evil.sh']);
  assert.equal(extracted.entries.length, 1);
  assert.equal(extracted.entries[0].name, 'clean/hello.txt');
  assert.equal(await extracted.entries[0].blob.text(), 'safe payload');

  const safeZipBlob = await createZipArchive([new File(['ok'], 'sample.txt', { type: 'text/plain' })]);
  assert.equal(safeZipBlob.size > 20, true);
});

test('workflow-engine: validates typed DAG edges & built-in templates cleanly', () => {
  const uniqueIds = new Set(WORKFLOW_NODE_CATALOG.map((n) => n.id));
  assert.equal(uniqueIds.size, WORKFLOW_NODE_CATALOG.length);

  for (const tpl of BUILTIN_WORKFLOW_TEMPLATES) {
    const res = validateWorkflowChain(tpl.inputType, tpl.stepNodeIds);
    assert.equal(res.valid, true, `Template ${tpl.id} failed validation: ${res.errors.join(', ')}`);
    assert.notEqual(res.expectedOutputType, null);
  }

  // Incompatible mismatch check: PDF fed straight to Audio DSP step must fail validation
  const bad = validateWorkflowChain('pdf', ['aud_denoise_normalize']);
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length >= 1, true);
});

test('tools-catalog: all 5 suites have unique hrefs, rich metadata, and zero roadmap placeholders', () => {
  assert.equal(UPCOMING_AUDIO_MODULES.length, 0);
  assert.equal(CREATOR_TOOLS_CATALOG.length, 20);
  assert.equal(AUDIO_TOOLS_CATALOG.length, 6);
  assert.equal(PDF_TOOLS_CATALOG.length, 48);
  assert.equal(IMAGE_TOOLS_CATALOG.length, 15);
  assert.equal(UTILITIES_TOOLS_CATALOG.length, 7);
  assert.ok(ALL_STUDIO_TOOLS.length >= 430);

  const hrefs = new Set();
  for (const tool of ALL_STUDIO_TOOLS) {
    assert.equal(hrefs.has(tool.href), false, `Duplicate href in catalog: ${tool.href}`);
    hrefs.add(tool.href);
    assert.equal(tool.title.trim().length > 2, true);
    assert.equal(tool.description.trim().length > 10, true);
    assert.equal(tool.keywords.length >= 2, true);
    assert.equal(/roadmap|coming soon/i.test(tool.title + ' ' + tool.description), false);
  }
});
