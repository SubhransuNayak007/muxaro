import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMp4ForWebCodecs } from '../../media/webcodecs-compressor.ts';
import { Fmp4Muxer } from '../../stream-engine/fmp4.ts';

function makeBox(type, payload) {
  const out = new Uint8Array(8 + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.byteLength, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function concatBytes(parts) {
  const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function u32(val) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, val, false);
  return b;
}

function u16(val) {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, val, false);
  return b;
}

function fullBox(type, version, flags, body) {
  const hdr = new Uint8Array(4);
  hdr[0] = version;
  hdr[1] = (flags >> 16) & 0xff;
  hdr[2] = (flags >> 8) & 0xff;
  hdr[3] = flags & 0xff;
  return makeBox(type, concatBytes([hdr, body]));
}

function buildMinimalNonFragmentedMp4() {
  const enc = new TextEncoder();
  const ftyp = makeBox('ftyp', concatBytes([enc.encode('isom'), u32(0), enc.encode('isommp41')]));
  const avcC = makeBox('avcC', new Uint8Array([1, 0x64, 0x00, 0x28, 0xff, 0xe1, 0, 2, 0x67, 0x64, 1, 2, 0x68, 0xeb]));
  // VisualSampleEntry = 78 bytes before avcC
  const vseHeader = new Uint8Array(78);
  const vseView = new DataView(vseHeader.buffer);
  vseView.setUint16(24, 1920, false);
  vseView.setUint16(26, 1080, false);
  const avc1 = makeBox('avc1', concatBytes([vseHeader, avcC]));
  const stsd = fullBox('stsd', 0, 0, concatBytes([u32(1), avc1]));
  const stts = fullBox('stts', 0, 0, concatBytes([u32(1), u32(2), u32(3000)]));
  const stsc = fullBox('stsc', 0, 0, concatBytes([u32(1), u32(1), u32(2), u32(1)]));
  const stsz = fullBox('stsz', 0, 0, concatBytes([u32(0), u32(2), u32(16), u32(12)]));
  const samplePayloadStart = 1000;
  const stco = fullBox('stco', 0, 0, concatBytes([u32(1), u32(samplePayloadStart)]));
  const stss = fullBox('stss', 0, 0, concatBytes([u32(1), u32(1)]));
  const stbl = makeBox('stbl', concatBytes([stsd, stts, stsc, stsz, stco, stss]));
  const minf = makeBox('minf', stbl);
  const mdhdBody = new Uint8Array(20);
  const mdhdV = new DataView(mdhdBody.buffer);
  mdhdV.setUint32(8, 90000, false);
  mdhdV.setUint32(12, 6000, false);
  const mdhd = fullBox('mdhd', 0, 0, mdhdBody);
  const hdlr = fullBox('hdlr', 0, 0, concatBytes([u32(0), enc.encode('vide'), new Uint8Array(12)]));
  const mdia = makeBox('mdia', concatBytes([mdhd, hdlr, minf]));
  const trak = makeBox('trak', mdia);
  const moov = makeBox('moov', trak);
  const mdat = makeBox('mdat', new Uint8Array(28));
  return new Blob([concatBytes([ftyp, moov, mdat])], { type: 'video/mp4' });
}

test('parseMp4ForWebCodecs extracts video track codec, resolution, and sample table', async () => {
  const mp4Blob = buildMinimalNonFragmentedMp4();
  const parsed = await parseMp4ForWebCodecs(mp4Blob);
  assert.ok(parsed, 'Expected non-fragmented MP4 to parse');
  assert.equal(parsed.video.codec, 'avc1.640028');
  assert.equal(parsed.video.width, 1920);
  assert.equal(parsed.video.height, 1080);
  assert.equal(parsed.video.samples.length, 2);
  assert.equal(parsed.video.samples[0].isKeyframe, true);
  assert.equal(parsed.video.samples[1].isKeyframe, false);
  assert.equal(parsed.video.samples[0].offset, 1000);
  assert.equal(parsed.video.samples[1].offset, 1016);
});

test('Fmp4Muxer writes rawAvcC verbatim inside init segment and fragments cleanly', () => {
  const rawAvcC = new Uint8Array([1, 0x4d, 0x00, 0x2a, 0xff, 0xe1, 0, 4, 0x67, 0x4d, 0x00, 0x2a, 1, 2, 0x68, 0xee]);
  const muxer = new Fmp4Muxer({
    trackId: 1,
    codec: 'avc1.4d002a',
    width: 1280,
    height: 720,
    timescale: 90000,
    rawAvcC,
  });
  const init = muxer.generateInitSegment();
  const initHex = Buffer.from(init).toString('hex');
  const rawHex = Buffer.from(rawAvcC).toString('hex');
  assert.ok(initHex.includes(rawHex), 'Init segment should contain exact rawAvcC record without double wrapping');
  const frag = muxer.generateFragment(
    [
      {
        trackId: 1,
        type: 'video',
        data: new Uint8Array([0, 0, 0, 4, 0x65, 1, 2, 3]),
        pts: 0,
        dts: 0,
        duration: 3000,
        isKeyframe: true,
        timescale: 90000,
      },
    ],
    []
  );
  assert.ok(frag.byteLength > 40, 'Fragment moof+mdat should be emitted');
});
