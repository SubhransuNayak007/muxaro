import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_STUDIO_TOOLS } from '../tools-catalog.ts';
import { analyzeStlBytes, buildLithophaneBinaryStl, inspectGcodeText } from '../design/stl-tools.ts';
import { renderLatexToCleanHtml, toBionicReadingHtml } from '../text/markdown-tools.ts';
import { computeMilitaryTimeBreakdown } from '../calculators/calc-engines.ts';
import { setPdfOutlinesBookmarks, transformPdfPixelMode } from '../pdf/pdf-imposition-ext.ts';
import { PDF_DARK_THEMES, classifyPhotoBlocks, transformPdfDarkModeRgba } from '../pdf/pdf-dark-mode.ts';
import { computeStylometricTelemetry, parseTextClassifierOutput } from '../forensics/ai-text-detector.ts';
import { inspectImageContainerBytes, measureImagePixelTelemetry, parseImageClassifierOutput } from '../forensics/ai-image-detector.ts';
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

test('pdf-dark-mode maps Okular themes, preserves blue vector hues, and protects multi-color photo blocks', () => {
  assert.ok(PDF_DARK_THEMES.length >= 6);

  // 1. White paper -> Sepia Amber background, Black text -> Sepia Amber ink
  const w = 32;
  const h = 32;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = 255;
    buf[i + 1] = 255;
    buf[i + 2] = 255;
    buf[i + 3] = 255;
  }
  // Black pixel at (0,0) and blue vector highlight at (2,0)
  buf[0] = 0; buf[1] = 0; buf[2] = 0; buf[3] = 255;
  buf[8] = 30; buf[9] = 95; buf[10] = 225; buf[11] = 255;

  transformPdfDarkModeRgba(buf, w, h, {
    themeId: 'sepia-amber',
    preservePhotos: true,
    huePreserve: true,
  });
  // Top-left dark ink becomes warm bright amber (R > B, lum high)
  assert.ok(buf[0] > 210 && buf[0] > buf[2]);
  // White pixel at bottom-right becomes warm dark sepia (#19130C -> ~25, 19, 12)
  const last = (w * h - 1) * 4;
  assert.ok(buf[last] < 35 && buf[last + 2] < 25 && buf[last] > buf[last + 2]);
  // Blue pixel preserves blue hue (B remains > R and > G instead of flipping orange)
  assert.ok(buf[10] > buf[8] && buf[10] > buf[9]);

  // 2. Multi-hue saturated photo quadrant on right half is classified & protected cleanly
  const pw = 64;
  const ph = 32;
  const scene = new Uint8ClampedArray(pw * ph * 4);
  for (let y = 0; y < ph; y += 1) {
    for (let x = 0; x < pw; x += 1) {
      const idx = (y * pw + x) * 4;
      if (x >= 32) {
        // Rich colorful gradient simulating embedded photo/chart
        scene[idx] = Math.round(40 + ((x - 32) / 31) * 200);
        scene[idx + 1] = Math.round(210 - (y / 31) * 150);
        scene[idx + 2] = Math.round(60 + (y / 31) * 180);
      } else {
        // White margin on left
        scene[idx] = 255;
        scene[idx + 1] = 255;
        scene[idx + 2] = 255;
      }
      scene[idx + 3] = 255;
    }
  }
  const cls = classifyPhotoBlocks(scene, pw, ph, { preservePhotos: true, photoSensitivity: 45 });
  assert.ok(cls.photoBlockCount > 0);
  const rightOrigR = scene[(16 * pw + 56) * 4];
  const res = transformPdfDarkModeRgba(scene, pw, ph, {
    themeId: 'obsidian',
    preservePhotos: true,
    photoSensitivity: 45,
    photoDim: 0.94,
  });
  assert.ok(res.classification.photoCoveragePct > 15);
  // Left white margin darkened to obsidian bg (< 25)
  assert.ok(scene[0] < 25 && scene[1] < 25);
  // Right photo pixel stayed near original natural color (scaled by ~0.94, not inverted!)
  const rightOutR = scene[(16 * pw + 56) * 4];
  assert.ok(Math.abs(rightOutR - rightOrigR * 0.94) <= 6);
});

test('ai-text-detector computes honest stylometry and parses RoBERTa ONNX logits accurately', () => {
  const { telemetry, sentences } = computeStylometricTelemetry(
    'Short note here. Second sentence is noticeably longer with real technical words like linearizability and PostgreSQL replication!'
  );
  assert.equal(sentences.length, 2);
  assert.ok(telemetry.wordCount >= 16);
  assert.ok(telemetry.burstinessCVPct > 20);
  assert.ok(telemetry.lexicalDiversityPct > 70);
  assert.equal('aiProbability' in telemetry, false);

  const hc3 = parseTextClassifierOutput([
    { label: 'ChatGPT', score: 0.91 },
    { label: 'Human', score: 0.09 },
  ]);
  assert.equal(hc3.aiProbability, 91);
  assert.equal(hc3.humanProbability, 9);

  const oai = parseTextClassifierOutput([
    { label: 'Real', score: 0.84 },
    { label: 'Fake', score: 0.16 },
  ]);
  assert.equal(oai.aiProbability, 16);
  assert.equal(oai.humanProbability, 84);
});

test('ai-image-detector inspects PNG/EXIF container metadata and Laplacian/FFT pixel signals', () => {
  const payload = Buffer.from('\x89PNG\r\n\x1a\n...tEXtparametersSteps: 30, Sampler: DPM++ 2M, CFG scale: 7...ComfyUI', 'latin1');
  const auditAi = inspectImageContainerBytes(new Uint8Array(payload));
  assert.equal(auditAi.format, 'png');
  assert.ok(auditAi.aiSignaturesFound.some((s) => /Stable Diffusion|ComfyUI/i.test(s)));

  const jpgCam = Buffer.from('\xff\xd8\xff\xe1Exif\x00\x00Canon EOS R5 exif:ExposureTime 1/250', 'latin1');
  const auditCam = inspectImageContainerBytes(new Uint8Array(jpgCam));
  assert.equal(auditCam.format, 'jpeg');
  assert.ok(auditCam.cameraMarkersFound.some((s) => /Canon|EXIF/i.test(s)));
  assert.equal(auditCam.aiSignaturesFound.length, 0);

  const w = 64;
  const h = 64;
  const smooth = new Uint8ClampedArray(w * h * 4);
  const noisy = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const g = Math.round((x / w) * 180 + 30);
      const n = ((x * 17 + y * 31) % 19) - 9;
      smooth[i] = smooth[i + 1] = smooth[i + 2] = g;
      smooth[i + 3] = 255;
      noisy[i] = Math.max(0, Math.min(255, g + n));
      noisy[i + 1] = Math.max(0, Math.min(255, g - n));
      noisy[i + 2] = Math.max(0, Math.min(255, g + Math.round(n * 0.5)));
      noisy[i + 3] = 255;
    }
  }
  const mSmooth = measureImagePixelTelemetry(smooth, w, h);
  const mNoisy = measureImagePixelTelemetry(noisy, w, h);
  assert.ok(mSmooth.flatResidualMeanPx < 0.25);
  assert.ok(mNoisy.flatResidualMeanPx > mSmooth.flatResidualMeanPx);
  assert.equal(mNoisy.heatmapRgba.length, noisy.length);

  const vit = parseImageClassifierOutput([
    { label: 'FAKE', score: 0.78 },
    { label: 'REAL', score: 0.22 },
  ]);
  assert.equal(vit.aiProbability, 78);
  assert.equal(vit.realProbability, 22);
});
