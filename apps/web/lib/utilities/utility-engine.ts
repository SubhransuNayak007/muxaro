/**
 * MUXARO Everyday Utilities Engine (Text, Developer, File/Archive, Productivity)
 * Runs 100% locally in memory; sensitive keys, JWTs, or inputs never leave the device.
 */

import JSZip from 'jszip';

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  bytes: number;
  readingTimeMin: number;
}

export function computeTextStats(input: string): TextStats {
  const text = input || '';
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const sentences = trimmed ? trimmed.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim().length > 0).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
  const lines = text ? text.split(/\r?\n/).length : 0;
  const bytes = new TextEncoder().encode(text).byteLength;
  const readingTimeMin = Math.max(words > 0 ? 1 : 0, Math.ceil(words / 200));
  return { words, characters, charactersNoSpaces, sentences, paragraphs, lines, bytes, readingTimeMin };
}

export type CaseKind = 'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'snake' | 'kebab' | 'pascal';

export function convertTextCase(input: string, kind: CaseKind): string {
  const words = input
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  switch (kind) {
    case 'upper':
      return input.toUpperCase();
    case 'lower':
      return input.toLowerCase();
    case 'title':
      return input.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    case 'sentence':
      return input.toLowerCase().replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (m) => m.toUpperCase());
    case 'camel':
      return words.map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join('');
    case 'pascal':
      return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    case 'snake':
      return words.map((w) => w.toLowerCase()).join('_');
    case 'kebab':
      return words.map((w) => w.toLowerCase()).join('-');
  }
}

export interface LineDiffRow {
  type: 'same' | 'added' | 'removed';
  text: string;
}

export function diffTextLines(leftText: string, rightText: string): LineDiffRow[] {
  const a = leftText.split(/\r?\n/);
  const b = rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;
  // Bound DP matrix cleanly for huge pasted blocks
  if (m * n > 250_000) {
    const out: LineDiffRow[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i += 1) {
      if (i < m && i < n && a[i] === b[i]) out.push({ type: 'same', text: a[i] });
      else {
        if (i < m) out.push({ type: 'removed', text: a[i] });
        if (i < n) out.push({ type: 'added', text: b[i] });
      }
    }
    return out;
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows: LineDiffRow[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rows.push({ type: 'same', text: a[i] }); i += 1; j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ type: 'removed', text: a[i] }); i += 1;
    } else {
      rows.push({ type: 'added', text: b[j] }); j += 1;
    }
  }
  while (i < m) rows.push({ type: 'removed', text: a[i++] });
  while (j < n) rows.push({ type: 'added', text: b[j++] });
  return rows;
}

export function extractEmailsAndUrls(text: string): { emails: string[]; urls: string[] } {
  const emails = Array.from(new Set(text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || []));
  const rawUrls = text.match(/\bhttps?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
  const urls = Array.from(new Set(rawUrls.map((u) => u.replace(/[.,;:!?)]+$/, '')).filter(Boolean)));
  return { emails, urls };
}

export function formatJsonSafe(raw: string, indent = 2): { ok: true; formatted: string; minified: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    return {
      ok: true,
      formatted: JSON.stringify(parsed, null, indent),
      minified: JSON.stringify(parsed),
    };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Invalid JSON' };
  }
}

export function jsonToCsvSafe(rawJson: string): string {
  const data = JSON.parse(rawJson);
  const rows = Array.isArray(data) ? data : [data];
  if (!rows.length) return '';
  const keys = Array.from(new Set(rows.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : ['value']))));
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    keys.map(esc).join(','),
    ...rows.map((r) => keys.map((k) => esc(r && typeof r === 'object' ? (r as Record<string, unknown>)[k] : r)).join(',')),
  ].join('\n');
}

export function csvToJsonSafe(csvText: string): Array<Record<string, string>> {
  const lines = csvText.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const parseRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const headers = parseRow(lines[0]).map((h, i) => h.trim() || `col_${i + 1}`);
  return lines.slice(1).map((line) => {
    const vals = parseRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = (vals[i] ?? '').trim(); });
    return obj;
  });
}

export function formatSqlBasic(sql: string): string {
  const kws = ['SELECT', 'FROM', 'WHERE', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'JOIN', 'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM'];
  let out = sql.replace(/\s+/g, ' ').trim();
  for (const kw of kws) {
    out = out.replace(new RegExp(`\\b${kw}\\b`, 'gi'), `\n${kw}`);
  }
  return out.trim();
}

export function decodeJwtLocal(token: string): {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  expiresAtIso?: string;
} {
  const parts = token.trim().split('.');
  if (parts.length < 2) throw new Error('JWT must contain header.payload[.signature]');
  const decodePart = (b64Url: string) => {
    const b64 = b64Url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64Url.length / 4) * 4, '=');
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  };
  const header = decodePart(parts[0]);
  const payload = decodePart(parts[1]);
  const exp = typeof payload.exp === 'number' ? new Date(payload.exp * 1000).toISOString() : undefined;
  return { header, payload, expiresAtIso: exp };
}

export function explainCronExpression(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return 'Enter a standard 5-field cron expression: minute hour day-of-month month day-of-week.';
  const [min, hr, dom, mon, dow] = parts;
  const fieldValid = /^[0-9*,/-]+$/;
  if (parts.some((p) => !fieldValid.test(p))) return 'Invalid characters in cron expression.';
  const minDesc = min === '*' ? 'Every minute' : min.startsWith('*/') ? `Every ${min.slice(2)} minutes` : `At minute ${min}`;
  const hrDesc = hr === '*' ? 'of every hour' : hr.startsWith('*/') ? `every ${hr.slice(2)} hours` : `at hour ${hr}`;
  const domDesc = dom === '*' ? 'every day of month' : `on day ${dom}`;
  const monDesc = mon === '*' ? 'every month' : `in month ${mon}`;
  const dowDesc = dow === '*' ? 'every weekday' : `on weekday ${dow}`;
  return `${minDesc} ${hrDesc}, ${domDesc}, ${monDesc}, ${dowDesc}.`;
}

export function detectFileSignature(bytes: Uint8Array): string {
  if (bytes.length < 4) return 'Unknown / Small Binary';
  const hex = Array.from(bytes.subarray(0, 12)).map((b) => b.toString(16).padStart(2, '0')).join(' ').toUpperCase();
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'PDF Document (application/pdf)';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'PNG Image (image/png)';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'JPEG Image (image/jpeg)';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'GIF Image (image/gif)';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return 'ZIP / OOXML Container (application/zip)';
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return 'GZIP Archive (application/gzip)';
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return 'MP3 Audio w/ ID3 (audio/mpeg)';
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) return 'FLAC Lossless Audio (audio/flac)';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    if (bytes.length >= 12 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'WebP Image (image/webp)';
    if (bytes.length >= 12 && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45) return 'WAV Audio (audio/wav)';
    return 'RIFF Container';
  }
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'ISO Base Media / MP4 / M4A / MOV';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'Matroska / WebM Media Container';
  if (bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d) return 'WebAssembly Binary (.wasm)';
  return `Binary (${hex.slice(0, 23)})`;
}

/**
 * Security-Hardened ZIP Extractor with Path-Traversal & Decompression Bomb Guards
 */
const MAX_ZIP_ENTRIES = 500;
const MAX_ZIP_TOTAL_BYTES = 150 * 1024 * 1024;
const MAX_ZIP_ENTRY_BYTES = 64 * 1024 * 1024;

export function isSafeArchivePath(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return false;
  const norm = entryName.replace(/\\/g, '/').trim();
  if (!norm || norm.startsWith('/') || /^[a-zA-Z]:/.test(norm)) return false;
  const parts = norm.split('/').filter(Boolean);
  return !parts.some((p) => p === '..' || p === '.');
}

export async function safeExtractZipEntries(file: File): Promise<{
  entries: Array<{ name: string; sizeBytes: number; blob: Blob }>;
  blockedEntries: string[];
}> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const keys = Object.keys(zip.files);
  if (keys.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive contains ${keys.length} entries, exceeding safe limit (${MAX_ZIP_ENTRIES}).`);
  }

  const entries: Array<{ name: string; sizeBytes: number; blob: Blob }> = [];
  const blockedEntries: string[] = [];
  let runningBytes = 0;

  for (const key of keys) {
    const obj = zip.files[key];
    if (obj.dir) continue;
    if (!isSafeArchivePath(key)) {
      blockedEntries.push(key);
      continue;
    }
    const u8 = await obj.async('uint8array');
    if (u8.byteLength > MAX_ZIP_ENTRY_BYTES) {
      throw new Error(`Entry "${key}" exceeds max safe size (${Math.round(MAX_ZIP_ENTRY_BYTES / (1024 * 1024))} MB).`);
    }
    runningBytes += u8.byteLength;
    if (runningBytes > MAX_ZIP_TOTAL_BYTES) {
      throw new Error('Archive total extracted size exceeds 150 MB bomb protection limit.');
    }
    entries.push({ name: key, sizeBytes: u8.byteLength, blob: new Blob([new Uint8Array(u8).buffer]) });
  }
  return { entries, blockedEntries };
}

export async function createZipArchive(files: File[]): Promise<Blob> {
  const zip = new JSZip();
  const seen = new Set<string>();
  for (const f of files) {
    let cleanName = f.name.replace(/[/\\]+/g, '_') || 'file.bin';
    let idx = 2;
    while (seen.has(cleanName.toLowerCase())) {
      cleanName = `${idx}_${cleanName}`;
      idx += 1;
    }
    seen.add(cleanName.toLowerCase());
    zip.file(cleanName, await f.arrayBuffer());
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function computeBufferHashes(buf: ArrayBuffer): Promise<Record<'SHA-256' | 'SHA-384' | 'SHA-512' | 'SHA-1', string>> {
  const algos = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] as const;
  const out = {} as Record<(typeof algos)[number], string>;
  for (const alg of algos) {
    const dig = await crypto.subtle.digest(alg, buf);
    out[alg] = Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return out;
}

/**
 * Pure Code128 Subset-B Barcode SVG Encoder
 */
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
];

export function generateCode128Svg(text: string): string {
  const safe = text.replace(/[^\x20-\x7e]/g, '').slice(0, 48) || 'MUXARO';
  const codes = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < safe.length; i += 1) {
    const val = safe.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  let x = 10;
  const rects: string[] = [];
  for (const c of codes) {
    const pat = CODE128_PATTERNS[c] || CODE128_PATTERNS[0];
    for (let i = 0; i < pat.length; i += 1) {
      const w = Number(pat[i]) * 2;
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="8" width="${w}" height="64" fill="#111"/>`);
      x += w;
    }
  }
  const totalW = x + 10;
  const escaped = safe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} 94" role="img" aria-label="Code 128 barcode"><rect width="100%" height="100%" fill="#fff"/>${rects.join('')}<text x="${totalW / 2}" y="86" text-anchor="middle" font-family="monospace" font-size="12" fill="#111">${escaped}</text></svg>`;
}

export function generateSecurePassword(opts: {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
}): string {
  const pool =
    (opts.upper ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : '') +
    (opts.lower ? 'abcdefghijkmnopqrstuvwxyz' : '') +
    (opts.digits ? '23456789' : '') +
    (opts.symbols ? '!@#$%^&*-_=+' : '') || 'abcdefghijkmnopqrstuvwxyz23456789';
  const len = Math.max(8, Math.min(64, opts.length));
  const arr = new Uint32Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => pool[n % pool.length]).join('');
}

export function convertUnitValue(val: number, category: 'length' | 'mass' | 'data' | 'temp', from: string, to: string): number {
  if (category === 'temp') {
    const toC = from === 'F' ? ((val - 32) * 5) / 9 : from === 'K' ? val - 273.15 : val;
    return to === 'F' ? (toC * 9) / 5 + 32 : to === 'K' ? toC + 273.15 : toC;
  }
  const tables: Record<string, Record<string, number>> = {
    length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 },
    mass: { mg: 0.001, g: 1, kg: 1000, oz: 28.3495, lb: 453.592 },
    data: { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 },
  };
  const map = tables[category];
  if (!map || !map[from] || !map[to]) return val;
  return (val * map[from]) / map[to];
}
