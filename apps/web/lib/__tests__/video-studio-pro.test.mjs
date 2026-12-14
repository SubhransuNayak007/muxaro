import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKeepSpansFromSilences,
  buildVideoStudioFfmpegArgs,
  computeViralHighlights,
  cuesToSrt,
  cuesToVtt,
  DEFAULT_BRAND_KIT,
  parseAiEditPrompt,
  stripFillerPhrases,
} from '../video/video-studio-engine.ts';
import {
  formatSmpteTimecode,
  moveClipOnTimeline,
  razorSplitClipAtTime,
  rippleCloseTrackGaps,
  snapTimelineValue,
  trimClipEdgeOnTimeline,
} from '../video/timeline-math.ts';

test('parseAiEditPrompt maps multi-intent natural language commands cleanly', () => {
  const actions = parseAiEditPrompt(
    'Add subtitles, remove silence, format for Reels, cinema look, progress bar, speed 1.5x, title:"Launch Day"'
  );
  const types = actions.map((a) => a.type);
  assert.ok(types.includes('set_aspect'));
  assert.ok(types.includes('set_speed'));
  assert.ok(types.includes('set_color_preset'));
  assert.ok(types.includes('set_progress_bar'));
  assert.ok(types.includes('set_burn_captions'));
  assert.ok(types.includes('run_transcribe'));
  assert.ok(types.includes('run_magic_cut'));
  assert.ok(types.includes('set_overlay'));

  assert.equal(actions.find((a) => a.type === 'set_aspect')?.value, '9:16');
  assert.equal(actions.find((a) => a.type === 'set_speed')?.value, 1.5);
  assert.equal(actions.find((a) => a.type === 'set_overlay')?.value, 'Launch Day');
});

test('stripFillerPhrases and subtitle exporters format clean SRT & VTT', () => {
  assert.equal(stripFillerPhrases('Um basically we should, uh, record today.'), 'we should, record today.');
  const cues = [
    { startSec: 0.5, endSec: 2.5, text: 'First hook' },
    { startSec: 2.6, endSec: 4.0, text: 'Cut me', excluded: true },
    { startSec: 4.1, endSec: 6.2, text: 'Final takeaway' },
  ];
  const srt = cuesToSrt(cues);
  const vtt = cuesToVtt(cues);
  assert.match(srt, /1\n00:00:00,500 --> 00:00:02,500\nFirst hook/);
  assert.doesNotMatch(srt, /Cut me/);
  assert.match(vtt, /^WEBVTT/);
  assert.match(vtt, /00:00:04\.100 --> 00:00:06\.200/);
});

test('buildKeepSpansFromSilences preserves speech windows around silent gaps', () => {
  const spans = buildKeepSpansFromSilences(
    12,
    [
      { startSec: 2.5, endSec: 4.5, durationSec: 2.0 },
      { startSec: 8.0, endSec: 9.5, durationSec: 1.5 },
    ],
    0.1
  );
  assert.equal(spans.length, 3);
  assert.ok(spans[0].startSec === 0 && spans[0].endSec === 2.6);
  assert.ok(spans[1].startSec === 4.4 && spans[1].endSec === 8.1);
  assert.ok(spans[2].startSec === 9.4 && spans[2].endSec === 12);
});

test('computeViralHighlights ranks higher energy and hook density first', () => {
  const sr = 8000;
  const totalSec = 30;
  const pcm = new Float32Array(sr * totalSec);
  // Segment around 14s has stronger amplitude than rest
  for (let i = 0; i < pcm.length; i += 1) {
    const t = i / sr;
    pcm[i] = t >= 12 && t <= 22 ? 0.48 * Math.sin(2 * Math.PI * 220 * t) : 0.05 * Math.sin(2 * Math.PI * 220 * t);
  }
  const ranked = computeViralHighlights(
    pcm,
    sr,
    [
      { startSec: 1, endSec: 5, text: 'Hello everyone testing audio today.' },
      { startSec: 13, endSec: 19, text: 'How do creators stop wasting hours? Here is the secret step by step!' },
    ],
    10
  );
  assert.ok(ranked.length >= 2);
  assert.ok(ranked[0].startSec >= 10 && ranked[0].startSec <= 18);
  assert.ok(ranked[0].score > ranked[ranked.length - 1].score);
});

test('buildVideoStudioFfmpegArgs handles mixed silent+audio clips, chroma, progress bar, captions, and formats', () => {
  const baseSpec = {
    sources: [
      { id: 's1', inputName: 'src_0.mp4', kind: 'video', hasAudio: true },
      { id: 's2', inputName: 'src_1.png', kind: 'image', hasAudio: false },
    ],
    clips: [
      { id: 'c1', sourceId: 's1', label: 'Intro', startSec: 0, endSec: 5, keep: true, motion: 'ken-burns-in' },
      { id: 'c2', sourceId: 's2', label: 'Slide', startSec: 0, endSec: 3, keep: true },
    ],
    aspectGuide: '9:16',
    aspectFitMode: 'crop',
    cropMargins: { top: 0, bottom: 0, left: 0, right: 0 },
    rotateDeg: 90,
    flipH: false,
    flipV: false,
    playbackSpeed: 1.5,
    reverseClip: false,
    fps: 30,
    color: { preset: 'cinema', brightness: 0, contrast: 1, saturation: 1, fadeSec: 0.4 },
    chromaKey: { enabled: true, hexColor: '#00FF00', similarity: 0.2, blend: 0.08 },
    muteAudio: false,
    audioGain: 1.1,
    cleanAudio: true,
    eqPreset: 'podcast-voice',
    audioLayers: [],
    pipLayer: null,
    hasBannerPng: true,
    captionOverlays: [{ inputIndex: 3, startSec: 0.5, endSec: 2.5, yExpr: 'main_h-overlay_h-28' }],
    progressBarEnabled: true,
    brandKit: DEFAULT_BRAND_KIT,
    hasBrandLogoPng: false,
    exportFormat: 'mp4',
    resolutionTier: '1080p',
    outputFileName: 'out.mp4',
  };

  const mp4Res = buildVideoStudioFfmpegArgs(baseSpec);
  const fc = mp4Res.args[mp4Res.args.indexOf('-filter_complex') + 1];
  assert.match(fc, /anullsrc=channel_layout=stereo/); // silent image source got anullsrc so concat never crashes!
  assert.match(fc, /colorkey=0x00FF00/);
  assert.match(fc, /zoompan=/);
  assert.match(fc, /equalizer=f=2400/);
  assert.match(fc, /afftdn=nf=-25/);
  assert.match(fc, /drawbox=x=0:y=0/);
  assert.match(fc, /enable='between\(t,0\.50,2\.50\)'/);
  assert.ok(mp4Res.args.includes('-movflags'));

  const gifRes = buildVideoStudioFfmpegArgs({ ...baseSpec, exportFormat: 'gif', outputFileName: 'out.gif' });
  const gifFc = gifRes.args[gifRes.args.indexOf('-filter_complex') + 1];
  assert.match(gifFc, /palettegen/);
  assert.match(gifFc, /paletteuse/);

  const mp3Res = buildVideoStudioFfmpegArgs({ ...baseSpec, exportFormat: 'mp3', outputFileName: 'out.mp3' });
  assert.ok(mp3Res.args.includes('-vn'));
  assert.ok(mp3Res.args.includes('libmp3lame'));
});

test('timeline-math supports Premiere drag-move, edge trim, razor split, snap, and ripple close', () => {
  assert.equal(formatSmpteTimecode(4.5, 30), '00:04:15');
  const snap = snapTimelineValue(5.09, [0, 5.0, 9.2], 0.2);
  assert.equal(snap.snappedSec, 5);
  assert.equal(snap.snapGuideSec, 5);

  const initial = [
    { id: 'c1', sourceId: 's1', trackId: 'V1', timelineStartSec: 0, label: 'Clip 1', startSec: 0, endSec: 6, keep: true },
  ];
  const moved = moveClipOnTimeline(initial, 'c1', 2.5, 'V2');
  assert.equal(moved[0].timelineStartSec, 2.5);
  assert.equal(moved[0].trackId, 'V2');

  const trimmed = trimClipEdgeOnTimeline(moved, 'c1', 'start', 1.0, 10);
  assert.equal(trimmed[0].timelineStartSec, 3.5);
  assert.equal(trimmed[0].startSec, 1.0);

  const split = razorSplitClipAtTime(trimmed, 'c1', 5.5);
  assert.equal(split.nextClips.length, 2);
  assert.equal(split.nextClips[0].endSec, 3.0);
  assert.equal(split.nextClips[1].timelineStartSec, 5.5);

  // Mark second clip as gap/cut then ripple-close gaps cleanly
  const withCut = [{ ...split.nextClips[0], timelineStartSec: 3.0 }, { ...split.nextClips[1], timelineStartSec: 8.0 }];
  const closed = rippleCloseTrackGaps(withCut, 'V2');
  assert.equal(closed[0].timelineStartSec, 0);
  assert.equal(closed[1].timelineStartSec, 2.0);
});
