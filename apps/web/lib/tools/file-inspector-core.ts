export type FileSignature = {
  format: string;
  mime: string;
  extensions: string[];
  test: (bytes: Uint8Array) => boolean;
};

const ascii = (bytes: Uint8Array, offset: number, length: number) =>
  Array.from(bytes.subarray(offset, offset + length), (value) => String.fromCharCode(value)).join('');

const matches = (bytes: Uint8Array, values: number[]) => values.every((value, index) => bytes[index] === value);

export const FILE_SIGNATURES: FileSignature[] = [
  { format: 'PDF document', mime: 'application/pdf', extensions: ['pdf'], test: (b) => ascii(b, 0, 5) === '%PDF-' },
  { format: 'PNG image', mime: 'image/png', extensions: ['png'], test: (b) => matches(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  { format: 'JPEG image', mime: 'image/jpeg', extensions: ['jpg', 'jpeg', 'jpe'], test: (b) => matches(b, [0xff, 0xd8, 0xff]) },
  { format: 'GIF image', mime: 'image/gif', extensions: ['gif'], test: (b) => ['GIF87a', 'GIF89a'].includes(ascii(b, 0, 6)) },
  { format: 'WebP image', mime: 'image/webp', extensions: ['webp'], test: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP' },
  { format: 'ZIP archive', mime: 'application/zip', extensions: ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'epub'], test: (b) => ascii(b, 0, 2) === 'PK' && [0x03, 0x05, 0x07].includes(b[2] ?? -1) && [0x04, 0x06, 0x08].includes(b[3] ?? -1) },
  { format: 'GZIP archive', mime: 'application/gzip', extensions: ['gz', 'tgz'], test: (b) => matches(b, [0x1f, 0x8b]) },
  { format: 'MP4 / ISO base media', mime: 'video/mp4', extensions: ['mp4', 'm4v', 'mov'], test: (b) => ascii(b, 4, 4) === 'ftyp' },
  { format: 'WebM video', mime: 'video/webm', extensions: ['webm', 'mkv'], test: (b) => matches(b, [0x1a, 0x45, 0xdf, 0xa3]) },
  { format: 'WAV audio', mime: 'audio/wav', extensions: ['wav'], test: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE' },
  { format: 'MP3 audio', mime: 'audio/mpeg', extensions: ['mp3'], test: (b) => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0) },
  { format: 'SQLite database', mime: 'application/vnd.sqlite3', extensions: ['sqlite', 'sqlite3', 'db'], test: (b) => ascii(b, 0, 16) === 'SQLite format 3\0' },
  { format: 'Windows executable', mime: 'application/vnd.microsoft.portable-executable', extensions: ['exe', 'dll', 'sys'], test: (b) => ascii(b, 0, 2) === 'MZ' },
  { format: 'ELF binary', mime: 'application/x-elf', extensions: ['elf', 'so', 'bin'], test: (b) => matches(b, [0x7f, 0x45, 0x4c, 0x46]) },
];

function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0 || bytes.includes(0)) return false;
  let readable = 0;
  for (const byte of bytes) if (byte === 9 || byte === 10 || byte === 13 || (byte >= 32 && byte <= 126) || byte >= 0xc2) readable += 1;
  return readable / bytes.length > 0.92;
}

export function inspectFileHeader(fileName: string, reportedMime: string, header: Uint8Array) {
  const signature = FILE_SIGNATURES.find((item) => item.test(header));
  const extension = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  const isText = !signature && looksLikeText(header);
  const preview = header.subarray(0, 512);
  return {
    fileName,
    sizeBytes: 0,
    reportedMime: reportedMime || 'not provided by caller',
    detectedMime: signature?.mime ?? (isText ? 'text/plain (heuristic)' : 'application/octet-stream'),
    format: signature?.format ?? (isText ? 'Text / source file' : 'Unknown binary format'),
    extension: extension || 'none',
    extensionMismatch: Boolean(signature && extension && !signature.extensions.includes(extension)),
    signatureHex: Array.from(header.subarray(0, 32), (value) => value.toString(16).padStart(2, '0').toUpperCase()).join(' '),
    hexPreview: Array.from(preview, (value) => value.toString(16).padStart(2, '0').toUpperCase()).join(' '),
    asciiPreview: Array.from(preview, (value) => value >= 32 && value <= 126 ? String.fromCharCode(value) : '.').join(''),
  };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const ownedBytes = Uint8Array.from(bytes);
  const digest = await crypto.subtle.digest('SHA-256', ownedBytes.buffer);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}
