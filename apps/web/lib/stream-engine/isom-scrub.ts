/**
 * Zero-WASM ISO-BMFF (MP4 / MOV / M4A / M4V) Privacy Metadata Scrubber
 *
 * Walks top-level ISO-BMFF container boxes via File.slice() and overwrites
 * `udta` / `meta` atoms (including nested trak/moov `udta`/`meta` atoms)
 * with equal-length `free` boxes filled with zero bytes.
 *
 * Preserves exact byte offsets (stco/co64) and video/audio media bytes (`mdat`)
 * so scrubbing completes in milliseconds with minimal RAM even on multi-GB files.
 */

const ISOBMFF_EXTENSIONS = new Set(['mp4', 'mov', 'm4a', 'm4v']);
const SCRUB_TARGET_BOXES = new Set(['udta', 'meta']);
const RECURSE_CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

function readU32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readU64BE(bytes: Uint8Array, offset: number): number {
  const hi = readU32BE(bytes, offset);
  const lo = readU32BE(bytes, offset + 4);
  return hi * 4294967296 + lo;
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function makeFreeBox(totalSize: number): Uint8Array {
  const out = new Uint8Array(totalSize);
  out[0] = (totalSize >>> 24) & 0xff;
  out[1] = (totalSize >>> 16) & 0xff;
  out[2] = (totalSize >>> 8) & 0xff;
  out[3] = totalSize & 0xff;
  out[4] = 0x66; // 'f'
  out[5] = 0x72; // 'r'
  out[6] = 0x65; // 'e'
  out[7] = 0x65; // 'e'
  return out;
}

function zeroNestedMetadataBoxes(buf: Uint8Array, start: number, end: number): number {
  let scrubbedCount = 0;
  let cursor = start;
  while (cursor + 8 <= end) {
    let size = readU32BE(buf, cursor);
    const type = readFourCC(buf, cursor + 4);
    let headerSize = 8;
    if (size === 1) {
      if (cursor + 16 > end) break;
      size = readU64BE(buf, cursor + 8);
      headerSize = 16;
    } else if (size === 0) {
      size = end - cursor;
    }
    if (size < headerSize || cursor + size > end) break;

    if (SCRUB_TARGET_BOXES.has(type)) {
      if (headerSize === 8) {
        buf[cursor + 4] = 0x66;
        buf[cursor + 5] = 0x72;
        buf[cursor + 6] = 0x65;
        buf[cursor + 7] = 0x65;
        buf.fill(0, cursor + 8, cursor + size);
      } else {
        // Keep 16-byte extended box header size intact and clear payload
        buf[cursor + 4] = 0x66;
        buf[cursor + 5] = 0x72;
        buf[cursor + 6] = 0x65;
        buf[cursor + 7] = 0x65;
        buf.fill(0, cursor + 16, cursor + size);
      }
      scrubbedCount += 1;
    } else if (RECURSE_CONTAINERS.has(type)) {
      scrubbedCount += zeroNestedMetadataBoxes(buf, cursor + headerSize, cursor + size);
    }
    cursor += size;
  }
  return scrubbedCount;
}

export async function scrubIsobmffMetadataFast(
  blob: Blob,
  fileName: string,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; scrubbedBoxes: number } | null> {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (!ISOBMFF_EXTENSIONS.has(ext) || blob.size < 16) return null;

  const head = new Uint8Array(await blob.slice(0, Math.min(16, blob.size)).arrayBuffer());
  const firstType = readFourCC(head, 4);
  if (firstType !== 'ftyp') return null;

  onProgress?.(18);
  const parts: BlobPart[] = [];
  let offset = 0;
  let sawMoov = false;
  let scrubbedBoxes = 0;

  while (offset + 8 <= blob.size) {
    const hdr = new Uint8Array(await blob.slice(offset, Math.min(offset + 16, blob.size)).arrayBuffer());
    if (hdr.byteLength < 8) return null;
    let size = readU32BE(hdr, 0);
    const type = readFourCC(hdr, 4);
    let headerSize = 8;
    if (size === 1) {
      if (hdr.byteLength < 16) return null;
      size = readU64BE(hdr, 8);
      headerSize = 16;
    } else if (size === 0) {
      size = blob.size - offset;
    }

    if (!Number.isFinite(size) || size < headerSize || offset + size > blob.size) {
      return null;
    }

    if (SCRUB_TARGET_BOXES.has(type)) {
      if (size > 16 * 1024 * 1024) return null;
      const freeBox = makeFreeBox(size);
      if (headerSize === 16) {
        // Restore 64-bit extended size header if needed
        const view = new DataView(freeBox.buffer);
        view.setUint32(0, 1, false);
        view.setUint32(8, Math.floor(size / 4294967296), false);
        view.setUint32(12, size >>> 0, false);
      }
      parts.push(freeBox as unknown as BlobPart);
      scrubbedBoxes += 1;
    } else if (type === 'moov') {
      sawMoov = true;
      if (size > 32 * 1024 * 1024) return null;
      const moovBytes = new Uint8Array(await blob.slice(offset, offset + size).arrayBuffer());
      scrubbedBoxes += zeroNestedMetadataBoxes(moovBytes, headerSize, moovBytes.byteLength);
      parts.push(moovBytes as unknown as BlobPart);
    } else {
      parts.push(blob.slice(offset, offset + size));
    }

    offset += size;
    onProgress?.(Math.min(92, 20 + Math.round((offset / blob.size) * 72)));
  }

  if (!sawMoov) return null;
  onProgress?.(100);
  return {
    blob: new Blob(parts, { type: blob.type || 'video/mp4' }),
    scrubbedBoxes,
  };
}
