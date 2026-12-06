import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyArtisticPixelEffect,
  extractSignatureFromRgba,
  removeChromaKeyRgba,
  rgbaToAsciiArt,
  encodeIndexedFramesToGifBytes,
  IMAGE_EFFECT_LIST,
} from '../image/image-effects-extra.ts';
import {
  SOCIAL_TOOL_SPECS,
  evaluateSocialCharacterBudgets,
  formatInstagramCaption,
  formatCamelCaseHashtags,
  splitIntoSocialThread,
} from '../social/social-tools.ts';

test('image-effects-extra: 26+ effects, signature extraction, chroma key, ASCII art & animated GIF89a', () => {
  assert.ok(IMAGE_EFFECT_LIST.length >= 26);

  const rgba = new Uint8ClampedArray([
    255, 0, 0, 255,
    10, 220, 20, 255, // pure green pixel
    250, 250, 250, 255, // bright paper pixel
    15, 15, 15, 255, // dark ink pixel
  ]);

  const inv = applyArtisticPixelEffect(rgba, 2, 2, 'invert', 1);
  assert.equal(inv[0], 0);
  assert.equal(inv[1], 255);

  const duotone = applyArtisticPixelEffect(rgba, 2, 2, 'duotone', 0.8);
  assert.notEqual(duotone[0], rgba[0]);

  const chroma = removeChromaKeyRgba(rgba, 'green', 50);
  assert.equal(chroma[7], 0); // green pixel removed
  assert.equal(chroma[3], 255); // red foreground preserved

  const sig = extractSignatureFromRgba(rgba, 180, '#000000');
  assert.equal(sig[11], 0); // bright white becomes transparent
  assert.ok(sig[15] > 200); // dark stroke stays opaque

  const ascii = rgbaToAsciiArt(rgba, 2, 2, 2);
  assert.ok(ascii.length >= 2);

  const gif = encodeIndexedFramesToGifBytes(
    [{ rgba, delayCs: 10 }, { rgba: inv, delayCs: 10 }],
    2,
    2
  );
  assert.equal(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
  assert.equal(gif[gif.length - 1], 0x3b);
});

test('social-tools: character budgets, IG blank-line preservation, CamelCase hashtags & 1/N thread split', () => {
  assert.ok(SOCIAL_TOOL_SPECS.length >= 19);
  const budgets = evaluateSocialCharacterBudgets('Short post for testing');
  assert.equal(budgets.statuses.find((s) => s.platform.startsWith('X'))?.withinLimit, true);

  const ig = formatInstagramCaption('Hook line\n\nSecond paragraph');
  assert.ok(ig.includes('\n\u2800\n'));

  const tags = formatCamelCaseHashtags('local pdf tools\nLocal PDF Tools, zero upload');
  assert.deepEqual(tags, ['#LocalPdfTools', '#ZeroUpload']);

  const longText = Array.from({ length: 65 }, (_, i) => `word${i}`).join(' ');
  const parts = splitIntoSocialThread(longText, 120);
  assert.ok(parts.length >= 3);
  assert.ok(parts[0].endsWith(`(1/${parts.length})`));
  assert.ok(parts.every((p) => p.length <= 120));
});
