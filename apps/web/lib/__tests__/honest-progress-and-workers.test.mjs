import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  createWorkerProgressWriter,
  formatDurationClock,
  HonestEtaTracker,
  mapStageProgress,
} from '../processing/progress-channel.ts';
import { scrubIsobmffMetadataFast } from '../stream-engine/isom-scrub.ts';
import {
  flattenStructuralPdfOp,
  mergePdfBuffersOp,
  rotatePdfBufferOp,
  splitPdfBufferOp,
} from '../pdf/pdf-worker-ops.ts';

test('createWorkerProgressWriter enforces monotonic real percentages and stage transitions', () => {
  const emitted = [];
  const writer = createWorkerProgressWriter({
    throttleMs: 0,
    onEmit: (snap) => emitted.push({ stage: snap.stage, percent: snap.percent }),
  });

  writer.update({ stage: 'fetch', percent: 4, message: 'Fetching runtime' });
  writer.update({ stage: 'process', percent: 25, completedUnits: 5, totalUnits: 20 });
  // Out-of-order lower value should not regress
  writer.update({ stage: 'process', percent: 18 });
  writer.update({ stage: 'done', percent: 100 });

  assert.equal(emitted.length, 4);
  assert.deepEqual(emitted.map((e) => e.percent), [4, 25, 25, 100]);
  assert.equal(emitted[0].stage, 'fetch');
  assert.equal(emitted[3].stage, 'done');
});

test('HonestEtaTracker returns null before threshold and positive ETA after real progress', () => {
  const tracker = new HonestEtaTracker(1000);
  const early = tracker.update(200, 1500);
  assert.equal(early.etaSeconds, null);

  const mid = tracker.update(2000, 4000);
  assert.ok(mid.elapsedMs === 3000);
  assert.ok(mid.etaSeconds !== null && mid.etaSeconds > 0);

  assert.equal(formatDurationClock(65000), '01:05');
  assert.equal(mapStageProgress(5, 10, 20, 80), 50);
});

test('scrubIsobmffMetadataFast strips udta/meta inside moov into equal-size free boxes', async () => {
  const makeBox = (type, payload) => {
    const out = new Uint8Array(8 + payload.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, out.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(payload, 8);
    return out;
  };

  const ftyp = makeBox('ftyp', new Uint8Array([0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0]));
  const udtaPayload = new TextEncoder().encode('GPS+37.7749-122.4194');
  const udta = makeBox('udta', udtaPayload);
  const mvhd = makeBox('mvhd', new Uint8Array(16));
  const moovPayload = new Uint8Array(mvhd.length + udta.length);
  moovPayload.set(mvhd, 0);
  moovPayload.set(udta, mvhd.length);
  const moov = makeBox('moov', moovPayload);
  const mdat = makeBox('mdat', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));

  const full = new Uint8Array(ftyp.length + moov.length + mdat.length);
  full.set(ftyp, 0);
  full.set(moov, ftyp.length);
  full.set(mdat, ftyp.length + moov.length);

  const blob = new Blob([full], { type: 'video/mp4' });
  const res = await scrubIsobmffMetadataFast(blob, 'sample.mp4');
  assert.ok(res);
  assert.equal(res.scrubbedBoxes, 1);
  assert.equal(res.blob.size, blob.size);

  const outText = new TextDecoder('latin1').decode(new Uint8Array(await res.blob.arrayBuffer()));
  assert.ok(!outText.includes('GPS+37.7749'));
  assert.ok(outText.includes('free'));
  assert.ok(outText.includes('mdat'));
});

test('pdf-worker-ops merge, rotate, flatten, and split emit granular progress and valid outputs', async () => {
  const makePdf = async (pages) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i += 1) doc.addPage([200, 200]);
    const bytes = await doc.save();
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  };

  const p1 = await makePdf(2);
  const p2 = await makePdf(3);

  const mergeSteps = [];
  const merged = await mergePdfBuffersOp(
    [
      { bytes: p1, name: 'a.pdf' },
      { bytes: p2, name: 'b.pdf' },
    ],
    (pct) => mergeSteps.push(pct)
  );
  assert.equal(merged.pageCount, 5);
  assert.ok(mergeSteps.length >= 3);
  assert.equal(mergeSteps[mergeSteps.length - 1], 100);

  const rotSteps = [];
  const rotated = await rotatePdfBufferOp(merged.bytes, 'merged.pdf', { 1: 90, 3: 180 }, (pct) =>
    rotSteps.push(pct)
  );
  assert.equal(rotated.pageCount, 5);
  assert.equal(rotSteps[rotSteps.length - 1], 100);

  const flat = await flattenStructuralPdfOp(rotated.bytes, 'rot.pdf');
  assert.equal(flat.pageCount, 5);

  const splitSteps = [];
  const split = await splitPdfBufferOp(
    flat.bytes,
    'flat.pdf',
    { mode: 'pages-per-file', pagesPerFile: 2 },
    (pct) => splitSteps.push(pct)
  );
  assert.equal(split.mimeType, 'application/zip');
  assert.equal(splitSteps[splitSteps.length - 1], 100);
});
