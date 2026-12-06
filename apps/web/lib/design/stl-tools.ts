/**
 * Pure TypeScript 3D STL Mesh Analyzer, G-Code Inspector, and Photo-to-Lithophane STL Generator.
 * Runs 100% locally in browser memory with zero uploads.
 */

export interface StlAnalysisReport {
  format: 'binary' | 'ascii';
  triangleCount: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  volumeCm3: number;
  surfaceAreaCm2: number;
  wireframeSvg: string;
  meshTris?: Float32Array;
}

export function analyzeStlBytes(bytes: Uint8Array): StlAnalysisReport {
  const isLikelyAscii = (() => {
    if (bytes.length < 84) return true;
    const head = new TextDecoder('latin1').decode(bytes.slice(0, Math.min(256, bytes.length))).trimStart();
    if (!head.startsWith('solid')) return false;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const triCount = dv.getUint32(80, true);
    const expectedBinarySize = 84 + triCount * 50;
    return expectedBinarySize !== bytes.byteLength;
  })();

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVol = 0;
  let area = 0;
  const sampleEdges: Array<[number, number, number, number, number, number]> = [];
  const rawTris: number[] = [];
  let triangleCount = 0;

  const pushTri = (
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number
  ) => {
    triangleCount += 1;
    minX = Math.min(minX, x1, x2, x3);
    minY = Math.min(minY, y1, y2, y3);
    minZ = Math.min(minZ, z1, z2, z3);
    maxX = Math.max(maxX, x1, x2, x3);
    maxY = Math.max(maxY, y1, y2, y3);
    maxZ = Math.max(maxZ, z1, z2, z3);

    const v321 = x3 * y2 * z1;
    const v231 = x2 * y3 * z1;
    const v312 = x3 * y1 * z2;
    const v132 = x1 * y3 * z2;
    const v213 = x2 * y1 * z3;
    const v123 = x1 * y2 * z3;
    signedVol += (1 / 6) * (-v321 + v231 + v312 - v132 - v213 + v123);

    const ax = x2 - x1, ay = y2 - y1, az = z2 - z1;
    const bx = x3 - x1, by = y3 - y1, bz = z3 - z1;
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    area += 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz);

    if (rawTris.length < 24000 * 9) {
      rawTris.push(x1, y1, z1, x2, y2, z2, x3, y3, z3);
    }

    if (sampleEdges.length < 1800) {
      sampleEdges.push([x1, y1, z1, x2, y2, z2]);
      sampleEdges.push([x2, y2, z2, x3, y3, z3]);
    }
  };

  if (isLikelyAscii) {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const rx = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
    const verts: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = rx.exec(text)) !== null) {
      verts.push(Number(m[1]), Number(m[2]), Number(m[3]));
      if (verts.length === 9) {
        pushTri(verts[0], verts[1], verts[2], verts[3], verts[4], verts[5], verts[6], verts[7], verts[8]);
        verts.length = 0;
      }
    }
  } else {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = dv.getUint32(80, true);
    const maxPossible = Math.floor((bytes.byteLength - 84) / 50);
    const safeCount = Math.min(count, maxPossible);
    for (let i = 0; i < safeCount; i += 1) {
      const off = 84 + i * 50 + 12;
      pushTri(
        dv.getFloat32(off, true), dv.getFloat32(off + 4, true), dv.getFloat32(off + 8, true),
        dv.getFloat32(off + 12, true), dv.getFloat32(off + 16, true), dv.getFloat32(off + 20, true),
        dv.getFloat32(off + 24, true), dv.getFloat32(off + 28, true), dv.getFloat32(off + 32, true)
      );
    }
  }

  if (triangleCount === 0 || !Number.isFinite(minX)) {
    throw new Error('No valid STL triangles detected in file.');
  }

  const widthMm = Math.max(0, maxX - minX);
  const heightMm = Math.max(0, maxY - minY);
  const depthMm = Math.max(0, maxZ - minZ);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const maxDim = Math.max(widthMm, heightMm, depthMm, 1);

  const project = (x: number, y: number, z: number): [number, number] => {
    const nx = (x - cx) / maxDim;
    const ny = (y - cy) / maxDim;
    const nz = (z - cz) / maxDim;
    const isoX = (nx - ny) * 0.866;
    const isoY = (nx + ny) * 0.42 - nz * 0.82;
    return [180 + isoX * 150, 140 + isoY * 150];
  };

  const linesSvg = sampleEdges
    .map(([x1, y1, z1, x2, y2, z2]) => {
      const [px1, py1] = project(x1, y1, z1);
      const [px2, py2] = project(x2, y2, z2);
      return `<line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}"/>`;
    })
    .join('');

  const wireframeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 280"><rect width="360" height="280" rx="14" fill="#0f121a"/><g stroke="#38bdf8" stroke-opacity="0.45" stroke-width="0.9">${linesSvg}</g></svg>`;

  const meshTris = new Float32Array(rawTris.length);
  for (let i = 0; i < rawTris.length; i += 3) {
    meshTris[i] = (rawTris[i] - cx) / maxDim;
    meshTris[i + 1] = (rawTris[i + 1] - cy) / maxDim;
    meshTris[i + 2] = (rawTris[i + 2] - cz) / maxDim;
  }

  return {
    format: isLikelyAscii ? 'ascii' : 'binary',
    triangleCount,
    widthMm: Number(widthMm.toFixed(2)),
    heightMm: Number(heightMm.toFixed(2)),
    depthMm: Number(depthMm.toFixed(2)),
    volumeCm3: Number((Math.abs(signedVol) / 1000).toFixed(3)),
    surfaceAreaCm2: Number((area / 100).toFixed(2)),
    wireframeSvg,
    meshTris,
  };
}

export interface GcodeInspection {
  lineCount: number;
  layerCount: number;
  totalMoves: number;
  filamentMm: number;
  maxZMm: number;
  previewSvg: string;
}

export function inspectGcodeText(text: string): GcodeInspection {
  const lines = String(text || '').split(/\r?\n/);
  let x = 0, y = 0, z = 0, e = 0;
  let lastE = 0;
  let maxZ = 0;
  let totalExtrusion = 0;
  let layerCount = 0;
  let totalMoves = 0;
  const zSeen = new Set<string>();
  const pathSegments: Array<[number, number, number, number]> = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (const raw of lines) {
    const clean = raw.split(';')[0].trim();
    if (!clean) continue;
    if (/^G0\b|^G1\b/i.test(clean)) {
      totalMoves += 1;
      const mx = clean.match(/X([-+]?\d*\.?\d+)/i);
      const my = clean.match(/Y([-+]?\d*\.?\d+)/i);
      const mz = clean.match(/Z([-+]?\d*\.?\d+)/i);
      const me = clean.match(/E([-+]?\d*\.?\d+)/i);
      const nx = mx ? Number(mx[1]) : x;
      const ny = my ? Number(my[1]) : y;
      const nz = mz ? Number(mz[1]) : z;
      const ne = me ? Number(me[1]) : e;
      if (mz && nz > 0) {
        const zk = nz.toFixed(2);
        if (!zSeen.has(zk)) {
          zSeen.add(zk);
          layerCount += 1;
        }
        maxZ = Math.max(maxZ, nz);
      }
      if (me && ne > lastE && pathSegments.length < 3000) {
        totalExtrusion += ne - lastE;
        pathSegments.push([x, y, nx, ny]);
        minX = Math.min(minX, x, nx);
        maxX = Math.max(maxX, x, nx);
        minY = Math.min(minY, y, ny);
        maxY = Math.max(maxY, y, ny);
      }
      if (me) lastE = ne;
      x = nx; y = ny; z = nz; e = ne;
    }
  }

  const spanX = Number.isFinite(minX) ? Math.max(1, maxX - minX) : 200;
  const spanY = Number.isFinite(minY) ? Math.max(1, maxY - minY) : 200;
  const baseX = Number.isFinite(minX) ? minX : 0;
  const baseY = Number.isFinite(minY) ? minY : 0;
  const scale = Math.min(300 / spanX, 220 / spanY);

  const svgLines = pathSegments
    .map(([x1, y1, x2, y2]) => {
      const px1 = 30 + (x1 - baseX) * scale;
      const py1 = 250 - (y1 - baseY) * scale;
      const px2 = 30 + (x2 - baseX) * scale;
      const py2 = 250 - (y2 - baseY) * scale;
      return `<line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}"/>`;
    })
    .join('');

  const previewSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 280"><rect width="360" height="280" rx="14" fill="#0f121a"/><g stroke="#34d399" stroke-opacity="0.65" stroke-width="1">${svgLines}</g></svg>`;

  return {
    lineCount: lines.length,
    layerCount: Math.max(layerCount, zSeen.size),
    totalMoves,
    filamentMm: Number(totalExtrusion.toFixed(1)),
    maxZMm: Number(maxZ.toFixed(2)),
    previewSvg,
  };
}

/**
 * Generate a watertight binary STL lithophane mesh from an RGBA image buffer.
 */
export function buildLithophaneBinaryStl(
  rgba: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  options: { widthMm?: number; baseThicknessMm?: number; maxReliefMm?: number; gridCols?: number } = {}
): { bytes: Uint8Array; triangleCount: number; widthMm: number; heightMm: number } {
  const cols = Math.max(16, Math.min(110, options.gridCols ?? 64));
  const rows = Math.max(16, Math.round((cols * imgH) / Math.max(1, imgW)));
  const widthMm = Math.max(20, Math.min(250, options.widthMm ?? 100));
  const heightMm = Number(((widthMm * rows) / cols).toFixed(2));
  const baseZ = Math.max(0.4, options.baseThicknessMm ?? 0.8);
  const reliefZ = Math.max(0.6, options.maxReliefMm ?? 2.4);

  const zGrid = new Float32Array((rows + 1) * (cols + 1));
  for (let r = 0; r <= rows; r += 1) {
    const sy = Math.min(imgH - 1, Math.floor((r / rows) * (imgH - 1)));
    for (let c = 0; c <= cols; c += 1) {
      const sx = Math.min(imgW - 1, Math.floor((c / cols) * (imgW - 1)));
      const idx = (sy * imgW + sx) * 4;
      const lum = (0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]) / 255;
      // Darker pixels = thicker plastic for backlit lithophanes
      zGrid[r * (cols + 1) + c] = baseZ + (1 - lum) * reliefZ;
    }
  }

  const tris: number[] = [];
  const addTri = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, x3: number, y3: number, z3: number) => {
    const ax = x2 - x1, ay = y2 - y1, az = z2 - z1;
    const bx = x3 - x1, by = y3 - y1, bz = z3 - z1;
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    tris.push(nx, ny, nz, x1, y1, z1, x2, y2, z2, x3, y3, z3);
  };

  const px = (c: number) => (c / cols) * widthMm;
  const py = (r: number) => ((rows - r) / rows) * heightMm;
  const pz = (r: number, c: number) => zGrid[r * (cols + 1) + c];

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      // Top surface
      addTri(px(c), py(r), pz(r, c), px(c + 1), py(r), pz(r, c + 1), px(c + 1), py(r + 1), pz(r + 1, c + 1));
      addTri(px(c), py(r), pz(r, c), px(c + 1), py(r + 1), pz(r + 1, c + 1), px(c), py(r + 1), pz(r + 1, c));
      // Bottom baseplate
      addTri(px(c), py(r), 0, px(c + 1), py(r + 1), 0, px(c + 1), py(r), 0);
      addTri(px(c), py(r), 0, px(c), py(r + 1), 0, px(c + 1), py(r + 1), 0);
    }
  }
  // 4 outer walls
  for (let c = 0; c < cols; c += 1) {
    addTri(px(c), py(0), 0, px(c + 1), py(0), pz(0, c + 1), px(c), py(0), pz(0, c));
    addTri(px(c), py(0), 0, px(c + 1), py(0), 0, px(c + 1), py(0), pz(0, c + 1));
    addTri(px(c), py(rows), 0, px(c), py(rows), pz(rows, c), px(c + 1), py(rows), pz(rows, c + 1));
    addTri(px(c), py(rows), 0, px(c + 1), py(rows), pz(rows, c + 1), px(c + 1), py(rows), 0);
  }
  for (let r = 0; r < rows; r += 1) {
    addTri(px(0), py(r), 0, px(0), py(r), pz(r, 0), px(0), py(r + 1), pz(r + 1, 0));
    addTri(px(0), py(r), 0, px(0), py(r + 1), pz(r + 1, 0), px(0), py(r + 1), 0);
    addTri(px(cols), py(r), 0, px(cols), py(r + 1), pz(r + 1, cols), px(cols), py(r), pz(r, cols));
    addTri(px(cols), py(r), 0, px(cols), py(r + 1), 0, px(cols), py(r + 1), pz(r + 1, cols));
  }

  const triangleCount = tris.length / 12;
  const out = new Uint8Array(84 + triangleCount * 50);
  const header = new TextEncoder().encode('MUXARO Binary Lithophane STL');
  out.set(header.slice(0, 80), 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(80, triangleCount, true);
  for (let i = 0; i < triangleCount; i += 1) {
    const base = 84 + i * 50;
    for (let j = 0; j < 12; j += 1) {
      dv.setFloat32(base + j * 4, tris[i * 12 + j], true);
    }
    dv.setUint16(base + 48, 0, true);
  }

  return { bytes: out, triangleCount, widthMm, heightMm };
}
