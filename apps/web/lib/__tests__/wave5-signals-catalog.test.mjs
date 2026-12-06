import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIGNAL_TOOL_SPECS,
  synthesizeToneSamples,
  synthesizeNoiseSamples,
  synthesizeSweepSamples,
  synthesizeBinauralStereoSamples,
  synthesizeDtmfSequence,
  encodePcmChannelsToWavBytes,
  reversePcmSamples,
  normalizePcmPeak,
  stretchPcmTempo,
  shiftPcmPitchSemitones,
} from '../audio/signal-synth.ts';
import { encodeIndexedFramesToGifBytes, extractGifFramesFromBytes } from '../image/image-effects-extra.ts';
import { computeGs1CheckDigit, generateEan13Svg, generateUpcaSvg, BARCODE_QR_TOOL_SPECS } from '../utilities/barcode-qr.ts';
import { ALL_STUDIO_TOOLS } from '../tools-catalog.ts';

test('signal-synth: synthesizes tones, DSP pitch/tempo/reverse/normalize, and valid WAV headers', () => {
  assert.ok(SIGNAL_TOOL_SPECS.length >= 20);

  const tone = synthesizeToneSamples({ frequencyHz: 440, durationSec: 0.25, sampleRate: 44100, shape: 'sine' });
  assert.equal(tone.length, 11025);
  assert.ok(Math.max(...tone) > 0.4);

  const rev = reversePcmSamples(new Float32Array([0.1, 0.2, 0.9]));
  assert.ok(Math.abs(rev[0] - 0.9) < 1e-5);
  const norm = normalizePcmPeak(new Float32Array([0.1, -0.25]), 0);
  assert.ok(Math.abs(Math.abs(norm[1]) - 1) < 1e-3);
  assert.ok(stretchPcmTempo(tone, 1.5).length < tone.length);
  assert.ok(shiftPcmPitchSemitones(tone, 5).length > 4000);

  const pink = synthesizeNoiseSamples({ color: 'pink', durationSec: 0.2, sampleRate: 44100 });
  const brown = synthesizeNoiseSamples({ color: 'brown', durationSec: 0.2, sampleRate: 44100 });
  assert.equal(pink.length, brown.length);

  const sweep = synthesizeSweepSamples({ startHz: 200, endHz: 2000, durationSec: 0.2, logarithmic: true });
  assert.ok(sweep.length > 4000);

  const [left, right] = synthesizeBinauralStereoSamples({ carrierHz: 200, beatHz: 8, durationSec: 0.2 });
  assert.equal(left.length, right.length);
  const wav = encodePcmChannelsToWavBytes([left, right], 44100);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');

  const dtmf = synthesizeDtmfSequence('123#', 44100, 50, 20);
  assert.ok(dtmf.length > 8000);
});

test('gif-decoder & barcodes: GIF89a roundtrip decode and GS1 check digits', () => {
  const frameRgba = new Uint8ClampedArray(4 * 4 * 4).fill(255);
  const gifBytes = encodeIndexedFramesToGifBytes([{ rgba: frameRgba, delayCs: 20 }], 4, 4);
  const decoded = extractGifFramesFromBytes(gifBytes);
  assert.equal(decoded.width, 4);
  assert.equal(decoded.height, 4);
  assert.equal(decoded.frames.length, 1);

  assert.equal(computeGs1CheckDigit('590123412345'), 7);
  assert.equal(generateEan13Svg('590123412345').code, '5901234123457');
  assert.ok(generateUpcaSvg('03600029145').code.length === 12);
  assert.ok(BARCODE_QR_TOOL_SPECS.length >= 9);
});

test('unified tools-catalog: 550+ tools with 100% unique hrefs and zero roadmap copy', () => {
  assert.ok(ALL_STUDIO_TOOLS.length >= 550, `Expected >=550 tools, got ${ALL_STUDIO_TOOLS.length}`);
  const hrefs = new Set();
  for (const t of ALL_STUDIO_TOOLS) {
    assert.equal(hrefs.has(t.href), false, `Duplicate href found: ${t.href}`);
    hrefs.add(t.href);
    assert.equal(/roadmap|coming soon/i.test(`${t.title} ${t.description}`), false);
  }
});
