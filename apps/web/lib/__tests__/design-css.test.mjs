import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertColorFormats,
  computeWcagContrast,
  simulateColorBlindnessRgb,
  generatePaletteHarmonies,
  generateFluidClampCss,
  generateModularTypeScale,
  snapToGrid,
  computeGoldenRatioSizes,
  generateCssPatternCode,
  generateSvgNoiseDataUri,
  simplifyAspectRatio,
  computeDpiPrintDimensions,
} from '../design/css-design-math.ts';
import { inspectAndSanitizeSvg, encodePngBuffersToIco } from '../design/mockup-engine.ts';
import { DESIGN_TOOL_SPECS } from '../design/design-catalog.ts';

test('design-catalog: unique slugs across all design and mockup tools', () => {
  const slugs = new Set(DESIGN_TOOL_SPECS.map((s) => s.slug));
  assert.equal(slugs.size, DESIGN_TOOL_SPECS.length);
  assert.ok(DESIGN_TOOL_SPECS.length >= 52);
});

test('css-design-math: Color formats, WCAG AA/AAA, Color Blindness, Palettes, Clamp, Grid & Phi', () => {
  const conv = convertColorFormats('#3b82f6');
  assert.equal(conv.hex, '#3b82f6');
  assert.equal(conv.rgb, 'rgb(59, 130, 246)');
  assert.ok(conv.oklch.startsWith('oklch('));

  const contrast = computeWcagContrast('#ffffff', '#0b0c0f');
  assert.ok(contrast.ratio > 18);
  assert.equal(contrast.aaaNormal, true);

  const lowContrast = computeWcagContrast('#777777', '#888888');
  assert.equal(lowContrast.aaNormal, false);

  const cb = simulateColorBlindnessRgb({ r: 255, g: 0, b: 0 }, 'protanopia');
  assert.ok(cb.r < 160 && cb.g > 100);

  const pal = generatePaletteHarmonies('#3b82f6');
  assert.equal(pal.scale.length, 10);
  assert.equal(pal.triadic.length, 3);

  const clampCss = generateFluidClampCss(16, 40, 360, 1280);
  assert.ok(clampCss.startsWith('clamp(1.000rem,'));

  const scale = generateModularTypeScale(16, 1.25);
  assert.equal(scale.find((s) => s.name === 'base')?.px, 16);

  assert.equal(snapToGrid(22, 8).snapped, 24);
  const phi = computeGoldenRatioSizes(1000);
  assert.ok(phi.major > 617 && phi.major < 619);
});

test('mockup-engine: SVG sanitization strips scripts/events and binary ICO header is valid', () => {
  const unsafe = '<svg viewBox="0 0 24 24" onload="alert(1)"><script>bad()</script><circle cx="12" cy="12" r="8"/></svg>';
  const rep = inspectAndSanitizeSvg(unsafe, true);
  assert.equal(rep.safe, false);
  assert.equal(rep.warnings.length, 2);
  assert.ok(!rep.sanitizedSvg.includes('<script>'));
  assert.ok(!rep.sanitizedSvg.includes('onload'));

  const ico = encodePngBuffersToIco([
    { width: 16, height: 16, pngBytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) },
    { width: 32, height: 32, pngBytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]) },
  ]);
  // Header: reserved 0,0 | type 1,0 | count 2,0
  assert.equal(ico[0], 0);
  assert.equal(ico[2], 1);
  assert.equal(ico[4], 2);

  assert.ok(generateCssPatternCode('dots', '#ffffff', '#0b0c0f', 24).includes('radial-gradient'));
  assert.ok(generateSvgNoiseDataUri(0.65, 0.18).includes('feTurbulence'));
  assert.equal(simplifyAspectRatio(1920, 1080).ratioLabel, '16:9');
  assert.equal(computeDpiPrintDimensions(3000, 1500, 300).widthInches, 10);
});
