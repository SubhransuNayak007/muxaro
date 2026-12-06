const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error('Web Crypto SubtleCrypto API unavailable.');
  return c.subtle;
}

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(Math.max(1, length));
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
    throw new Error('Invalid hexadecimal string.');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const norm = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(padded, 'base64'));
  }
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function digestBytes(
  data: Uint8Array,
  alg: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256'
): Promise<string> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const hash = await subtle().digest(alg, copy.buffer);
  return bytesToHex(new Uint8Array(hash));
}

export async function computeHmacHex(
  message: string,
  secret: string,
  alg: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256'
): Promise<string> {
  const key = await subtle().importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: alg },
    false,
    ['sign']
  );
  const sig = await subtle().sign('HMAC', key, textEncoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

const ENC_MAGIC = new Uint8Array([0x4d, 0x58, 0x52, 0x4f, 0x31, 0x00]); // "MXRO1\0"

async function deriveAesKey(password: string, salt: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  const baseKey = await subtle().importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt: saltCopy.buffer, iterations: 120000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function encryptBytesAesGcm(plain: Uint8Array, password: string): Promise<Uint8Array> {
  if (!password) throw new Error('Passphrase cannot be empty.');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(password, salt, ['encrypt']);
  const plainCopy = new Uint8Array(plain.byteLength);
  plainCopy.set(plain);
  const ivCopy = new Uint8Array(iv.byteLength);
  ivCopy.set(iv);
  const cipher = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: ivCopy }, key, plainCopy));
  const out = new Uint8Array(ENC_MAGIC.length + salt.length + iv.length + cipher.length);
  out.set(ENC_MAGIC, 0);
  out.set(salt, ENC_MAGIC.length);
  out.set(iv, ENC_MAGIC.length + salt.length);
  out.set(cipher, ENC_MAGIC.length + salt.length + iv.length);
  return out;
}

export async function decryptBytesAesGcm(payload: Uint8Array, password: string): Promise<Uint8Array> {
  if (!password) throw new Error('Passphrase cannot be empty.');
  if (payload.length < ENC_MAGIC.length + 28) {
    throw new Error('Encrypted payload is truncated or invalid.');
  }
  for (let i = 0; i < ENC_MAGIC.length; i += 1) {
    if (payload[i] !== ENC_MAGIC[i]) throw new Error('Unrecognized encrypted file header.');
  }
  const salt = payload.slice(ENC_MAGIC.length, ENC_MAGIC.length + 16);
  const iv = payload.slice(ENC_MAGIC.length + 16, ENC_MAGIC.length + 28);
  const cipher = payload.slice(ENC_MAGIC.length + 28);
  const key = await deriveAesKey(password, salt, ['decrypt']);
  try {
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return new Uint8Array(plain);
  } catch {
    throw new Error('Decryption failed: incorrect passphrase or corrupted data.');
  }
}

export async function encryptTextPassword(plainText: string, password: string): Promise<string> {
  const bytes = await encryptBytesAesGcm(textEncoder.encode(plainText), password);
  return bytesToBase64(bytes);
}

export async function decryptTextPassword(base64Payload: string, password: string): Promise<string> {
  const bytes = await decryptBytesAesGcm(base64ToBytes(base64Payload), password);
  return textDecoder.decode(bytes);
}

function derToPem(buffer: ArrayBuffer, label: 'PUBLIC KEY' | 'PRIVATE KEY'): string {
  const b64 = bytesToBase64(new Uint8Array(buffer));
  const wrapped = b64.match(/.{1,64}/g)?.join('\n') ?? b64;
  return `-----BEGIN ${label}-----\n${wrapped}\n-----END ${label}-----`;
}

export type KeyPairKind = 'Ed25519' | 'ECDSA-P256' | 'RSA-2048' | 'RSA-4096';

export async function generateAsymmetricKeyPair(kind: KeyPairKind): Promise<{
  publicPem: string;
  privatePem: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  sshHint?: string;
}> {
  let algo: AlgorithmIdentifier | RsaHashedKeyGenParams | EcKeyGenParams;
  let usages: KeyUsage[] = ['sign', 'verify'];
  if (kind === 'Ed25519') {
    algo = { name: 'Ed25519' };
  } else if (kind === 'ECDSA-P256') {
    algo = { name: 'ECDSA', namedCurve: 'P-256' };
  } else {
    algo = {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: kind === 'RSA-4096' ? 4096 : 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    };
  }
  const pair = (await subtle().generateKey(algo, true, usages)) as CryptoKeyPair;
  const spki = await subtle().exportKey('spki', pair.publicKey);
  const pkcs8 = await subtle().exportKey('pkcs8', pair.privateKey);
  const publicJwk = await subtle().exportKey('jwk', pair.publicKey);
  const privateJwk = await subtle().exportKey('jwk', pair.privateKey);

  let sshHint: string | undefined;
  if (kind === 'Ed25519') {
    const rawPub = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
    const typeBytes = textEncoder.encode('ssh-ed25519');
    const blob = new Uint8Array(4 + typeBytes.length + 4 + rawPub.length);
    const dv = new DataView(blob.buffer);
    dv.setUint32(0, typeBytes.length, false);
    blob.set(typeBytes, 4);
    dv.setUint32(4 + typeBytes.length, rawPub.length, false);
    blob.set(rawPub, 8 + typeBytes.length);
    sshHint = `ssh-ed25519 ${bytesToBase64(blob)} muxaro-local`;
  }

  return {
    publicPem: derToPem(spki, 'PUBLIC KEY'),
    privatePem: derToPem(pkcs8, 'PRIVATE KEY'),
    publicJwk,
    privateJwk,
    sshHint,
  };
}

export async function signJwtToken(options: {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  algorithm: 'HS256' | 'HS384' | 'HS512' | 'ES256' | 'RS256';
  hmacSecret?: string;
}): Promise<{ token: string; publicPem?: string }> {
  const hdr = { ...options.header, alg: options.algorithm, typ: 'JWT' };
  const hPart = bytesToBase64Url(textEncoder.encode(JSON.stringify(hdr)));
  const pPart = bytesToBase64Url(textEncoder.encode(JSON.stringify(options.payload)));
  const signingInput = `${hPart}.${pPart}`;

  if (options.algorithm.startsWith('HS')) {
    const hash = options.algorithm === 'HS512' ? 'SHA-512' : options.algorithm === 'HS384' ? 'SHA-384' : 'SHA-256';
    const key = await subtle().importKey(
      'raw',
      textEncoder.encode(options.hmacSecret || 'muxaro-local-secret'),
      { name: 'HMAC', hash },
      false,
      ['sign']
    );
    const sig = new Uint8Array(await subtle().sign('HMAC', key, textEncoder.encode(signingInput)));
    return { token: `${signingInput}.${bytesToBase64Url(sig)}` };
  }

  if (options.algorithm === 'ES256') {
    const pair = (await subtle().generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    )) as CryptoKeyPair;
    const sig = new Uint8Array(
      await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, textEncoder.encode(signingInput))
    );
    const spki = await subtle().exportKey('spki', pair.publicKey);
    return { token: `${signingInput}.${bytesToBase64Url(sig)}`, publicPem: derToPem(spki, 'PUBLIC KEY') };
  }

  const pair = (await subtle().generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  const sig = new Uint8Array(
    await subtle().sign('RSASSA-PKCS1-v1_5', pair.privateKey, textEncoder.encode(signingInput))
  );
  const spki = await subtle().exportKey('spki', pair.publicKey);
  return { token: `${signingInput}.${bytesToBase64Url(sig)}`, publicPem: derToPem(spki, 'PUBLIC KEY') };
}

export async function verifyJwtHmac(token: string, secret: string): Promise<{
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureValid: boolean;
  expired: boolean | null;
}> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) throw new Error('JWT must contain exactly 3 dot-separated segments.');
  const header = JSON.parse(textDecoder.decode(base64ToBytes(parts[0]))) as Record<string, unknown>;
  const payload = JSON.parse(textDecoder.decode(base64ToBytes(parts[1]))) as Record<string, unknown>;
  const alg = String(header.alg || 'HS256');
  const hash = alg === 'HS512' ? 'SHA-512' : alg === 'HS384' ? 'SHA-384' : 'SHA-256';
  let signatureValid = false;
  if (alg.startsWith('HS') && secret) {
    const key = await subtle().importKey(
      'raw',
      textEncoder.encode(secret),
      { name: 'HMAC', hash },
      false,
      ['verify']
    );
    const sigBytes = base64ToBytes(parts[2]);
    const sigCopy = new Uint8Array(sigBytes.byteLength);
    sigCopy.set(sigBytes);
    signatureValid = await subtle().verify(
      'HMAC',
      key,
      sigCopy,
      textEncoder.encode(`${parts[0]}.${parts[1]}`)
    );
  }
  const expired = typeof payload.exp === 'number' ? payload.exp * 1000 < Date.now() : null;
  return { header, payload, signatureValid, expired };
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  while (output.length % 8 !== 0) output += '=';
  return output;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s=-]+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) throw new Error(`Invalid Base32 character: ${clean[i]}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export async function generateTotpCode(options: {
  secretOrUri: string;
  timestampMs?: number;
  period?: number;
  digits?: number;
  algorithm?: 'SHA-1' | 'SHA-256' | 'SHA-512';
}): Promise<{
  code: string;
  remainingSeconds: number;
  period: number;
  digits: number;
  issuer?: string;
  account?: string;
  otpauthUri: string;
}> {
  let secret = options.secretOrUri.trim();
  let period = options.period ?? 30;
  let digits = options.digits ?? 6;
  let algorithm = options.algorithm ?? 'SHA-1';
  let issuer: string | undefined;
  let account: string | undefined;

  if (secret.toLowerCase().startsWith('otpauth://')) {
    const u = new URL(secret);
    const sp = u.searchParams;
    secret = sp.get('secret') || '';
    if (sp.get('period')) period = Number(sp.get('period')) || 30;
    if (sp.get('digits')) digits = Number(sp.get('digits')) || 6;
    const algParam = (sp.get('algorithm') || 'SHA1').toUpperCase();
    algorithm = algParam === 'SHA256' ? 'SHA-256' : algParam === 'SHA512' ? 'SHA-512' : 'SHA-1';
    issuer = sp.get('issuer') || undefined;
    account = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
  }

  const keyBytes = base32Decode(secret || 'JBSWY3DPEHPK3PXP');
  const nowSec = Math.floor((options.timestampMs ?? Date.now()) / 1000);
  const counter = Math.floor(nowSec / period);
  const remainingSeconds = period - (nowSec % period);

  const counterBytes = new Uint8Array(8);
  let tmp = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }

  const keyCopy = new Uint8Array(keyBytes.byteLength);
  keyCopy.set(keyBytes);
  const cryptoKey = await subtle().importKey(
    'raw',
    keyCopy,
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign']
  );
  const hmac = new Uint8Array(await subtle().sign('HMAC', cryptoKey, counterBytes));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const code = String(binary % 10 ** digits).padStart(digits, '0');
  const cleanSecret = (secret || 'JBSWY3DPEHPK3PXP').toUpperCase().replace(/\s+/g, '');
  const label = encodeURIComponent(account || 'user@muxaro.app');
  const otpauthUri = `otpauth://totp/${label}?secret=${cleanSecret}&issuer=${encodeURIComponent(issuer || 'MUXARO')}&digits=${digits}&period=${period}`;
  return { code, remainingSeconds, period, digits, issuer, account, otpauthUri };
}

export function generateUuidV4(): string {
  if (typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = bytesToHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function generateUuidV7(nowMs = Date.now()): string {
  const b = randomBytes(16);
  const ts = Math.max(0, Math.floor(nowMs));
  b[0] = Math.floor(ts / 2 ** 40) & 0xff;
  b[1] = Math.floor(ts / 2 ** 32) & 0xff;
  b[2] = Math.floor(ts / 2 ** 24) & 0xff;
  b[3] = Math.floor(ts / 2 ** 16) & 0xff;
  b[4] = Math.floor(ts / 2 ** 8) & 0xff;
  b[5] = ts & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = bytesToHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function generateNanoId(
  size = 21,
  alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-'
): string {
  const len = Math.max(4, Math.min(128, size));
  const pool = alphabet.length >= 2 ? alphabet : '0123456789abcdef';
  const bytes = randomBytes(len * 2);
  let out = '';
  let idx = 0;
  while (out.length < len && idx < bytes.length) {
    out += pool[bytes[idx] % pool.length];
    idx += 1;
  }
  return out;
}

const PASSPHRASE_WORDS = [
  'amber', 'anchor', 'apricot', 'atlas', 'autumn', 'bamboo', 'beacon', 'breeze',
  'canyon', 'cedar', 'cinder', 'cobalt', 'compass', 'copper', 'coral', 'cosmos',
  'cypress', 'delta', 'ember', 'emerald', 'falcon', 'fjord', 'flint', 'forest',
  'glacier', 'granite', 'harbor', 'horizon', 'indigo', 'island', 'jasmine', 'jasper',
  'kestrel', 'lagoon', 'lantern', 'laurel', 'meadow', 'meteor', 'nebula', 'nectar',
  'obsidian', 'olive', 'onyx', 'orchid', 'osprey', 'pebble', 'phoenix', 'pine',
  'quartz', 'raven', 'redwood', 'ripple', 'river', 'saffron', 'sapphire', 'sequoia',
  'silver', 'solstice', 'spruce', 'summit', 'timber', 'topaz', 'valley', 'zenith',
];

export function generatePassphrase(words = 5, separator = '-'): { phrase: string; entropyBits: number } {
  const count = Math.max(3, Math.min(12, words));
  const b = randomBytes(count);
  const picked = Array.from(b, (v) => PASSPHRASE_WORDS[v % PASSPHRASE_WORDS.length]);
  return {
    phrase: picked.join(separator),
    entropyBits: Math.round(count * Math.log2(PASSPHRASE_WORDS.length)),
  };
}

export function generateRandomPin(digits = 6): string {
  const len = Math.max(4, Math.min(16, digits));
  const b = randomBytes(len);
  return Array.from(b, (v) => String(v % 10)).join('');
}

export function generateRandomStringWithEntropy(length: number, charset: string): {
  value: string;
  entropyBits: number;
} {
  const pool = [...new Set(charset.split(''))].join('') || 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const len = Math.max(4, Math.min(256, length));
  const b = randomBytes(len);
  let value = '';
  for (let i = 0; i < len; i += 1) {
    value += pool[b[i] % pool.length];
  }
  return {
    value,
    entropyBits: Math.round(len * Math.log2(pool.length)),
  };
}
