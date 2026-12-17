import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDeterministicDirectorPlan,
  buildQuickMotionKeyframes,
  combineVisualStates,
  computeLocalViralityAudit,
  parseCubeLutSummary,
  resolveBoundaryTransitionState,
  resolveClipAnimationTransform,
  resolveSpeedRampMultiplier,
  resolveTransformAtTime,
  sanitizeAndNormalizeDirectorPlan,
} from '../video/studio-effects-and-ai.ts';
import { buildVideoStudioFfmpegArgs } from '../video/video-studio-engine.ts';
import { probeIsobmffHasAudioAtom } from '../video/speaker-coach.ts';
import { fetchWithPersistentCache } from '../wasm-asset-cache.ts';

test('Quick motion beats sync to cue timestamps and interpolate keyframes smoothly', () => {
  const kf = buildQuickMotionKeyframes('punch', 8, [1.5, 4.0]);
  assert.ok(kf.length >= 4);
  const preBeat = resolveTransformAtTime(kf, 1.4);
  const postBeat = resolveTransformAtTime(kf, 1.6);
  assert.equal(preBeat.scale, 1);
  assert.ok(postBeat.scale > 1.1);

  const pushKf = buildQuickMotionKeyframes('push', 10);
  const mid = resolveTransformAtTime(pushKf, 5);
  assert.ok(mid.scale > 1.05 && mid.scale < 1.15);
});

test('Clip animations and boundary transitions compute accurate intermediate transforms', () => {
  const animIn = resolveClipAnimationTransform(
    { inId: 'fade', inDurationSec: 0.6, outId: 'none', outDurationSec: 0.4, quickStyle: 'none' },
    0.3,
    4
  );
  assert.ok(animIn.opacity > 0.5 && animIn.opacity < 1);

  const wipe = resolveBoundaryTransitionState({ type: 'wipe-left', durationSec: 0.5 }, 0.25);
  assert.equal(wipe.clipPath, 'inset(0 50% 0 0)');

  const combined = combineVisualStates(
    [
      {
        id: 'c1',
        sourceId: 's1',
        trackId: 'V1',
        timelineStartSec: 0,
        label: 'Clip 1',
        startSec: 0,
        endSec: 4,
        keep: true,
        transitionOut: { type: 'flash', durationSec: 0.4 },
      },
    ],
    {
      id: 'c1',
      sourceId: 's1',
      trackId: 'V1',
      timelineStartSec: 0,
      label: 'Clip 1',
      startSec: 0,
      endSec: 4,
      keep: true,
      transitionOut: { type: 'flash', durationSec: 0.4 },
    },
    3.8
  );
  assert.ok(combined.flashOpacity > 0.7);
});

test('3D .cube LUT parser extracts channel tone summary cleanly', () => {
  const sampleCube = [
    'TITLE "Warm Cinema"',
    'LUT_3D_SIZE 2',
    '0.02 0.00 0.00',
    '1.00 0.00 0.00',
    '0.00 1.00 0.00',
    '1.00 1.00 0.00',
    '0.00 0.00 0.90',
    '1.00 0.00 0.90',
    '0.00 1.00 0.90',
    '1.00 1.00 0.92',
  ].join('\n');
  const parsed = parseCubeLutSummary(sampleCube);
  assert.equal(parsed.size, 2);
  assert.ok(parsed.contrast >= 1.05);
});

test('AI Director sanitizes fenced JSON plans and clamps out-of-bounds values', () => {
  const raw = '```json\n{"summary":"Viral cut","aspectGuide":"9:16","playbackSpeed":9,"quickMotion":"hype","transitionOut":"flash","lutPreset":"teal-orange","fxStyle":"chromatic-rgb","callouts":[{"startSec":1,"endSec":99,"text":"BOOM","style":"alert","yPct":99}]}\n```';
  const plan = sanitizeAndNormalizeDirectorPlan(raw, 6);
  assert.ok(plan);
  assert.equal(plan.aspectGuide, '9:16');
  assert.equal(plan.playbackSpeed, 4);
  assert.equal(plan.quickMotion, 'hype');
  assert.equal(plan.transitionOut, 'flash');
  assert.equal(plan.lutPreset, 'teal-orange');
  assert.equal(plan.fxStyle, 'chromatic-rgb');
  assert.equal(plan.callouts.length, 1);
  assert.equal(plan.callouts[0].endSec, 6);
  assert.equal(plan.callouts[0].yPct, 82);

  const det = buildDeterministicDirectorPlan('Make it crazy viral with teal and glitch', 10);
  assert.equal(det.aspectGuide, '9:16');
  assert.equal(det.transitionOut, 'glitch');
});

test('Virality audit and FFmpeg graph emit xfade transitions and extended LUT/FX filters', () => {
  const clips = [
    {
      id: 'c1',
      sourceId: 's1',
      trackId: 'V1',
      timelineStartSec: 0,
      label: 'Clip 1',
      startSec: 0,
      endSec: 3,
      keep: true,
      animation: { inId: 'fade', inDurationSec: 0.4, outId: 'none', outDurationSec: 0.4, quickStyle: 'push' },
      transitionOut: { type: 'wipe-left', durationSec: 0.4 },
    },
    {
      id: 'c2',
      sourceId: 's1',
      trackId: 'V1',
      timelineStartSec: 3,
      label: 'Clip 2',
      startSec: 3,
      endSec: 6,
      keep: true,
    },
  ];
  const audit = computeLocalViralityAudit({
    durationSec: 6,
    clips,
    transcriptLines: [{ startSec: 0, endSec: 2, text: 'Stop scrolling right now' }],
    showCaptions: true,
    aspectGuide: '9:16',
    cleanAudio: true,
    progressBarEnabled: true,
  });
  assert.ok(audit.overallScore >= 75);

  const built = buildVideoStudioFfmpegArgs({
    sources: [{ id: 's1', inputName: 'in.mp4', kind: 'video', hasAudio: true }],
    clips,
    aspectGuide: '9:16',
    aspectFitMode: 'crop',
    cropMargins: { top: 0, bottom: 0, left: 0, right: 0 },
    rotateDeg: 0,
    flipH: false,
    flipV: false,
    playbackSpeed: 1,
    reverseClip: false,
    fps: 30,
    color: {
      preset: 'none',
      brightness: 0,
      contrast: 1,
      saturation: 1,
      fadeSec: 0,
      lutPreset: 'teal-orange',
      vignette: 0.4,
      grain: 0.2,
      fxStyle: 'chromatic-rgb',
      fxIntensity: 0.6,
    },
    chromaKey: { enabled: false, hexColor: '#00FF00', similarity: 0.2, blend: 0.08 },
    muteAudio: false,
    audioGain: 1,
    cleanAudio: true,
    audioLayers: [],
    pipLayer: null,
    hasBannerPng: false,
    captionOverlays: [],
    progressBarEnabled: true,
    brandKit: {
      brandName: 'MUXARO',
      primaryColor: '#1E4ED0',
      accentColor: '#0F766E',
      watermarkEnabled: false,
      watermarkPosition: 'tr',
      watermarkOpacity: 0.7,
      logoDataUrl: null,
    },
    hasBrandLogoPng: false,
    exportFormat: 'mp4',
    resolutionTier: '1080p',
    outputFileName: 'out.mp4',
  });

  const graph = built.args[built.args.indexOf('-filter_complex') + 1];
  assert.ok(graph.includes('xfade=transition=wipeleft'));
  assert.ok(graph.includes('acrossfade'));
  assert.ok(graph.includes('chromashift='));
  assert.ok(graph.includes('vignette='));
  assert.ok(graph.includes('noise=alls='));

  // HyperFrames Audio Carve + Sidechain BGM Ducking + Speed Ramp curve check
  const ducked = buildVideoStudioFfmpegArgs({
    sources: [{ id: 's1', inputName: 'in.mp4', kind: 'video', hasAudio: true }],
    clips: [clips[0]],
    aspectGuide: 'original',
    aspectFitMode: 'crop',
    cropMargins: { top: 0, bottom: 0, left: 0, right: 0 },
    rotateDeg: 0,
    flipH: false,
    flipV: false,
    playbackSpeed: 1,
    reverseClip: false,
    fps: 0,
    color: { preset: 'none', brightness: 0, contrast: 1, saturation: 1, fadeSec: 0, lutPreset: 'bleach-bypass' },
    chromaKey: { enabled: false, hexColor: '#00FF00', similarity: 0.2, blend: 0.08 },
    muteAudio: false,
    audioGain: 1,
    cleanAudio: true,
    duckBgmUnderVoice: true,
    audioLayers: [{ id: 'bgm', name: 'bed.wav', file: null, url: '', durationSec: 12, volume: 0.4, startOffsetSec: 0, loop: true }],
    pipLayer: null,
    hasBannerPng: false,
    captionOverlays: [],
    progressBarEnabled: false,
    brandKit: { brandName: 'MUXARO', primaryColor: '#1E4ED0', accentColor: '#0F766E', watermarkEnabled: false, watermarkPosition: 'tr', watermarkOpacity: 0.7, logoDataUrl: null },
    hasBrandLogoPng: false,
    exportFormat: 'mp4',
    resolutionTier: '1080p',
    outputFileName: 'ducked.mp4',
  });
  const duckGraph = ducked.args[ducked.args.indexOf('-filter_complex') + 1];
  assert.ok(duckGraph.includes('sidechaincompress='));
  assert.ok(duckGraph.includes('equalizer=f=1600'));
  assert.ok(duckGraph.includes('contrast=1.38'));

  // HyperFrames dynamic speed ramp check
  assert.ok(resolveSpeedRampMultiplier('hero-ramp', 0.0) > 1.5);
  assert.ok(resolveSpeedRampMultiplier('hero-ramp', 0.5) < 0.7);
  assert.ok(resolveSpeedRampMultiplier('hero-ramp', 1.0) > 1.5);
});

test('fetchWithPersistentCache reads Response body cleanly without locking stream when onProgress is omitted', async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]), {
        status: 200,
        headers: { 'content-type': 'application/wasm', 'content-length': '8' },
      });
    const urlNoCb = await fetchWithPersistentCache(['https://example.test/core.wasm'], 'application/wasm');
    assert.ok(urlNoCb.startsWith('blob:'));
    URL.revokeObjectURL(urlNoCb);

    let lastLoaded = 0;
    const urlWithCb = await fetchWithPersistentCache(
      ['https://example.test/core2.wasm'],
      'application/wasm',
      (loaded) => {
        lastLoaded = loaded;
      }
    );
    assert.ok(urlWithCb.startsWith('blob:'));
    assert.equal(lastLoaded, 8);
    URL.revokeObjectURL(urlWithCb);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('probeIsobmffHasAudioAtom distinguishes silent vide-only MP4 from audible soun+vide MP4', async () => {
  const silentBlob = new Blob([
    Uint8Array.from(Buffer.from('00000018667479706d703432', 'hex')),
    Buffer.from('...moov...trak...mdia...hdlr....vide....'),
  ]);
  const audibleBlob = new Blob([
    Uint8Array.from(Buffer.from('00000018667479706d703432', 'hex')),
    Buffer.from('...moov...trak...hdlr....vide...trak...hdlr....soun...'),
  ]);
  assert.equal(await probeIsobmffHasAudioAtom(silentBlob), false);
  assert.equal(await probeIsobmffHasAudioAtom(audibleBlob), true);
});
