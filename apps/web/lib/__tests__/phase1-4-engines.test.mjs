import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_STUDIO_TOOLS } from '../tools-catalog.ts';
import { analyzeStlBytes, buildLithophaneBinaryStl, inspectGcodeText } from '../design/stl-tools.ts';
import { renderLatexToCleanHtml, toBionicReadingHtml } from '../text/markdown-tools.ts';
import { computeMilitaryTimeBreakdown } from '../calculators/calc-engines.ts';
import { setPdfOutlinesBookmarks, transformPdfPixelMode } from '../pdf/pdf-imposition-ext.ts';
import { PDFDocument, PDFName } from 'pdf-lib';

test('ALL_STUDIO_TOOLS has unique hrefs and no placeholder text', () => {
  const seen = new Set();
  for (const t of ALL_STUDIO_TOOLS) {
    assert.ok(t.href.startsWith('/'), `Invalid href: ${t.href}`);
    assert.ok(!seen.has(t.href), `Duplicate href: ${t.href}`);
    seen.add(t.href);
    assert.ok(!/coming soon|roadmap/i.test(`${t.title} ${t.description}`), `Placeholder text found in ${t.href}`);
  }
  assert.ok(ALL_STUDIO_TOOLS.length >= 600, `Expected >= 600 total tools, got ${ALL_STUDIO_TOOLS.length}`);
});

test('buildLithophaneBinaryStl and analyzeStlBytes round-trip triangle count and volume', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(180);
  const litho = buildLithophaneBinaryStl(rgba, w, h, { widthMm: 30, baseThicknessMm: 0.8, maxReliefMm: 2.0, gridCols: 16 });
  const summary = analyzeStlBytes(litho.bytes);
  assert.equal(summary.format, 'binary');
  assert.equal(summary.triangleCount, litho.triangleCount);
  assert.ok(summary.triangleCount > 500);
  assert.ok(summary.widthMm > 29.5 && summary.widthMm < 30.5);
  assert.ok(summary.volumeCm3 > 0);
});

test('inspectGcodeText parses extrusions, layers, and print bounds', () => {
  const gcode = [
    '; Sample G-code',
    'M104 S205',
    'M140 S60',
    'G1 Z0.2 F1200',
    'G1 X10 Y10 E0.8',
    'G1 X30 Y20 E2.4',
    'G1 Z0.4 F1200',
    'G1 X30 Y20 E4.1',
  ].join('\n');
  const report = inspectGcodeText(gcode);
  assert.equal(report.layerCount, 2);
  assert.ok(report.filamentMm > 0);
  assert.ok(report.maxZMm >= 0.4);
});

test('renderLatexToCleanHtml and toBionicReadingHtml escape HTML safely and render expected tags', () => {
  const mathHtml = renderLatexToCleanHtml('\\frac{a}{b} + \\sqrt{x} + \\pi <script>');
  assert.ok(mathHtml.includes('√'));
  assert.ok(mathHtml.includes('π'));
  assert.ok(mathHtml.includes('&lt;script&gt;'));
  assert.ok(!mathHtml.includes('<script>'));

  const bionic = toBionicReadingHtml('Reading fast <img onerror=1>');
  assert.ok(bionic.includes('<strong>Read</strong>ing'));
  assert.ok(!bionic.includes('<img'));
});

test('computeMilitaryTimeBreakdown converts 24h time, spoken form, and Zulu UTC', () => {
  const mil = computeMilitaryTimeBreakdown(14, 30, -5);
  assert.equal(mil.military, '1430 hrs');
  assert.equal(mil.twelveHour, '2:30 PM');
  assert.equal(mil.zulu, '1930Z');
  assert.ok(mil.julianDayOfYear >= 1 && mil.julianDayOfYear <= 366);
});

test('transformPdfPixelMode and setPdfOutlinesBookmarks transform pixels and embed /Outlines', async () => {
  const px = new Uint8ClampedArray([255, 100, 50, 255]);
  const gray = transformPdfPixelMode(new Uint8ClampedArray(px), 'grayscale');
  assert.equal(gray[0], gray[1]);
  assert.equal(gray[1], gray[2]);

  const dark = transformPdfPixelMode(new Uint8ClampedArray([255, 255, 255, 255]), 'dark-mode');
  assert.ok(dark[0] <= 24 && dark[1] <= 24);

  const doc = await PDFDocument.create();
  doc.addPage([200, 200]);
  doc.addPage([200, 200]);
  const raw = await doc.save();
  const out = await setPdfOutlinesBookmarks(raw, [
    { title: 'Chapter 1', pageNumber: 1 },
    { title: 'Chapter 2', pageNumber: 2 },
  ]);
  const reloaded = await PDFDocument.load(out);
  assert.ok(reloaded.catalog.has(PDFName.of('Outlines')));
});
