import test from 'node:test';
import assert from 'node:assert/strict';

import { classifyFileSync, inspectAndClassifyFile } from '../smart-drop-router.ts';
import { getDictionary, getLocaleMeta, SUPPORTED_LOCALES } from '../i18n/locales.ts';

test('smart-drop-router: classifies PDF, Image, SVG, Audio, Video, ZIP, CSV, JSON, Text cleanly', async () => {
  const cases = [
    { name: 'contract.pdf', type: 'application/pdf', expectedDomain: 'pdf', expectedRoute: '/tools/pdf/compress' },
    { name: 'hero.png', type: 'image/png', expectedDomain: 'image', expectedRoute: '/tools/image/compress' },
    { name: 'logo.svg', type: 'image/svg+xml', expectedDomain: 'image', expectedRoute: '/tools/image/image-to-svg' },
    { name: 'podcast.mp3', type: 'audio/mpeg', expectedDomain: 'audio', expectedRoute: '/tools/audio-editor' },
    { name: 'clip.mp4', type: 'video/mp4', expectedDomain: 'video', expectedRoute: '/tools/video-editor' },
    { name: 'bundle.zip', type: 'application/zip', expectedDomain: 'archive', expectedRoute: '/tools/utilities/archive-suite' },
    { name: 'sales.csv', type: 'text/csv', expectedDomain: 'data', expectedRoute: '/tools/utilities/dev-suite' },
    { name: 'config.json', type: 'application/json', expectedDomain: 'data', expectedRoute: '/tools/utilities/dev-suite' },
    { name: 'readme.md', type: 'text/markdown', expectedDomain: 'text', expectedRoute: '/tools/utilities/text-suite' },
  ];

  for (const c of cases) {
    const f = new File(['sample'], c.name, { type: c.type });
    const res = classifyFileSync(f);
    assert.ok(res, `Expected classification for ${c.name}`);
    assert.equal(res.domain, c.expectedDomain);
    assert.equal(res.routes.some((r) => r.href.startsWith(c.expectedRoute)), true);
  }

  // Deep sniff extensionless JSON content
  const extlessJson = new File(['{"hello":"muxaro","local":true}'], 'payload.dat', { type: 'application/octet-stream' });
  const sniffed = await inspectAndClassifyFile(extlessJson);
  assert.ok(sniffed);
  assert.equal(sniffed.domain, 'data');
  assert.equal(sniffed.artifactDomain, 'document');
});

test('i18n: all 24 languages return complete UI dictionaries and Arabic/Urdu set rtl direction', () => {
  assert.equal(SUPPORTED_LOCALES.length, 24);
  const en = getDictionary('en');
  const expectedKeys = Object.keys(en);

  for (const loc of SUPPORTED_LOCALES) {
    const dict = getDictionary(loc.code);
    for (const key of expectedKeys) {
      assert.equal(
        typeof dict[key] === 'string' && dict[key].length > 0,
        true,
        `Locale ${loc.code} missing key ${key}`
      );
    }
  }

  assert.equal(getLocaleMeta('ar').dir, 'rtl');
  assert.equal(getLocaleMeta('ur').dir, 'rtl');
  assert.equal(getLocaleMeta('hi').dir, 'ltr');
  assert.equal(getLocaleMeta('en').dir, 'ltr');
});

test('catalog includes new dev security and showcase motion tools & vercel tracing hygiene', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const webRoot = path.resolve(import.meta.dirname, '..', '..');

  const { DEV_TOOL_SPEC_MAP } = await import('../dev/dev-catalog.ts');
  for (const slug of ['secret-scanner', 'cron-builder', 'schema-codegen', 'csp-auditor']) {
    assert.ok(DEV_TOOL_SPEC_MAP[slug], `Expected dev tool ${slug}`);
  }

  const { DESIGN_TOOL_SPEC_MAP } = await import('../design/design-catalog.ts');
  for (const slug of ['shotreel-studio', 'bento-builder']) {
    assert.ok(DESIGN_TOOL_SPEC_MAP[slug], `Expected design tool ${slug}`);
  }

  const nextCfg = fs.readFileSync(path.join(webRoot, 'next.config.mjs'), 'utf8');
  assert.ok(nextCfg.includes('outputFileTracingExcludes'), 'next.config.mjs must exclude heavy native binaries from tracing');
  assert.ok(nextCfg.includes('cdn.jsdelivr.net'), 'CSP connect-src must permit CDN mirror for offloaded WASM binaries');

  const vercelIgnore = fs.readFileSync(path.join(webRoot, '.vercelignore'), 'utf8');
  assert.ok(vercelIgnore.includes('public/ffmpeg/*.wasm'), '.vercelignore must offload ffmpeg wasm binary');
});
