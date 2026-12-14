import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WEB_ROOT = path.resolve(import.meta.dirname, '..', '..');

test('seo.ts getSiteUrl defaults to live muxaro.vercel.app instead of dead muxaro.app', async () => {
  const src = fs.readFileSync(path.join(WEB_ROOT, 'lib', 'seo.ts'), 'utf8');
  const layoutSrc = fs.readFileSync(path.join(WEB_ROOT, 'app', 'layout.tsx'), 'utf8');
  assert.ok(!src.includes("|| 'https://muxaro.app'"), 'Must not fall back to unresolved muxaro.app');
  assert.ok(!src.includes("return 'https://muxaro.app'"), 'getSiteUrl() must return muxaro.vercel.app by default');
  assert.ok(src.includes("return 'https://muxaro.vercel.app'"), 'Should fall back to live muxaro.vercel.app');
  assert.ok(src.includes('VERCEL_PROJECT_PRODUCTION_URL'), 'Should respect Vercel production URL env');
  assert.ok(src.includes('CF_PAGES_URL'), 'Should respect Cloudflare Pages URL env');
  assert.ok(src.includes('SearchAction'), 'WebSite JSON-LD must include SearchAction');
  assert.ok(layoutSrc.includes("applicationName: 'Muxaro Tools'"), 'layout.tsx must declare applicationName for Google Site Name');
  assert.ok(layoutSrc.includes('/favicon.ico'), 'layout.tsx must declare /favicon.ico for Google favicon');
  assert.ok(layoutSrc.includes('/brand/icon-48.png'), 'layout.tsx must declare square 48x48 PNG icon for Google favicon');
});

test('seo-alternatives.ts defines at least 18 unique competitor alternative pages', () => {
  const src = fs.readFileSync(path.join(WEB_ROOT, 'lib', 'seo-alternatives.ts'), 'utf8');
  const slugs = Array.from(src.matchAll(/^\s*'([a-z0-9-]+)':\s*\{$/gm)).map((m) => m[1]);
  assert.ok(slugs.length >= 18, `Expected >= 18 alternative slugs, got ${slugs.length}`);
  assert.equal(new Set(slugs).size, slugs.length, 'Alternative slugs must be unique');
  for (const required of [
    'ilovepdf-alternative',
    'smallpdf-alternative',
    'tinypng-alternative',
    'savefrom-net',
    'y2mate',
    'cobalt-tools',
    'cyberchef-alternative',
    'it-tools-alternative',
  ]) {
    assert.ok(slugs.includes(required), `Missing key alternative slug: ${required}`);
  }
});

test('sitemap.ts covers ALL_STUDIO_TOOLS, preset aliases, alternatives, convert, and docs via getSiteUrl()', () => {
  const src = fs.readFileSync(path.join(WEB_ROOT, 'app', 'sitemap.ts'), 'utf8');
  assert.ok(src.includes('ALL_STUDIO_TOOLS'), 'sitemap must include ALL_STUDIO_TOOLS');
  assert.ok(src.includes('IMAGE_STUDIO_PRESET_ALIASES'), 'sitemap must include image preset aliases');
  assert.ok(src.includes('ALTERNATIVE_SLUGS'), 'sitemap must include all alternative pages');
  assert.ok(src.includes("'/all-tools'"), 'sitemap must include /all-tools directory');
  assert.ok(!src.includes('muxaro.app'), 'sitemap.ts must not hardcode unresolved muxaro.app');
});

test('all-tools directory and ToolsCatalogGrid stay complete and deduplicated', async () => {
  const { ALL_STUDIO_TOOLS } = await import('../tools-catalog.ts');
  const allToolsSrc = fs.readFileSync(path.join(WEB_ROOT, 'app', 'all-tools', 'page.tsx'), 'utf8');
  const gridSrc = fs.readFileSync(path.join(WEB_ROOT, 'components', 'ToolsCatalogGrid.tsx'), 'utf8');
  const footerSrc = fs.readFileSync(path.join(WEB_ROOT, 'components', 'Footer.tsx'), 'utf8');
  const toolsPageSrc = fs.readFileSync(path.join(WEB_ROOT, 'app', 'tools', 'page.tsx'), 'utf8');

  assert.ok(
    !allToolsSrc.includes('dedupedTools.length + IMAGE_STUDIO_PRESET_ALIASES.length'),
    'all-tools must not double-count IMAGE_STUDIO_PRESET_ALIASES already included in ALL_STUDIO_TOOLS'
  );
  assert.ok(allToolsSrc.includes('/tools/direct-helper'), 'all-tools must include /tools/direct-helper');
  assert.ok(allToolsSrc.includes('AllToolsDirectoryClient'), 'all-tools must render interactive filter client');

  const domains = new Set(ALL_STUDIO_TOOLS.map((t) => t.domain));
  for (const domain of domains) {
    assert.ok(allToolsSrc.includes(`id: '${domain}'`), `all-tools DOMAIN_ORDER missing domain: ${domain}`);
  }

  assert.ok(gridSrc.includes('UTILITY_EXTRA_CATALOG'), 'ToolsCatalogGrid must include UTILITY_EXTRA_CATALOG');
  assert.ok(footerSrc.includes("'/tools'") || footerSrc.includes('"/tools"'), 'Footer must link to canonical /tools directory');
  assert.ok(toolsPageSrc.includes("'/all-tools'") || toolsPageSrc.includes('"/all-tools"'), '/tools page must link to /all-tools');
});
