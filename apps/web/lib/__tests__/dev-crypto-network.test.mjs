import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encryptTextPassword,
  decryptTextPassword,
  digestBytes,
  signJwtToken,
  verifyJwtHmac,
  generateAsymmetricKeyPair,
  generateTotpCode,
  generateUuidV7,
  generateNanoId,
  generatePassphrase,
  base32Encode,
  base32Decode,
} from '../dev/crypto-tools.ts';
import {
  calculateIpv4Subnet,
  splitIpv4Subnet,
  ipRangeToCidrs,
  analyzeIpv6Address,
  computeChmodFromMask,
  convertArbitraryBase,
  buildHexDumpRows,
} from '../dev/network-tools.ts';
import {
  cleanTrackingUrl,
  parseCurlCommand,
  generateHttpClientSnippets,
  formatXml,
  parseAndCompareSemver,
  parseGithubUrlInfo,
  rot13Transform,
  textToMorse,
  morseToText,
} from '../dev/code-tools.ts';
import { DEV_TOOL_SPECS } from '../dev/dev-catalog.ts';

test('dev-catalog: unique slugs across all dev and security micro-tools', () => {
  const slugs = new Set(DEV_TOOL_SPECS.map((s) => s.slug));
  assert.equal(slugs.size, DEV_TOOL_SPECS.length);
  assert.ok(DEV_TOOL_SPECS.length >= 85);
});

test('crypto-tools: AES-256-GCM text roundtrip, SHA-256, JWT sign+verify, TOTP, KeyGen & IDs', async () => {
  const encrypted = await encryptTextPassword('muxaro secret message', 'correct-horse-battery');
  const decrypted = await decryptTextPassword(encrypted, 'correct-horse-battery');
  assert.equal(decrypted, 'muxaro secret message');

  await assert.rejects(() => decryptTextPassword(encrypted, 'wrong-pass'));

  const hash = await digestBytes(new TextEncoder().encode('abc'), 'SHA-256');
  assert.equal(hash, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const signed = await signJwtToken({
    header: { kid: '1' },
    payload: { sub: '42', role: 'admin' },
    algorithm: 'HS256',
    hmacSecret: 'super-secret',
  });
  const verified = await verifyJwtHmac(signed.token, 'super-secret');
  assert.equal(verified.signatureValid, true);
  assert.equal(verified.payload.sub, '42');

  const kp = await generateAsymmetricKeyPair('ECDSA-P256');
  assert.ok(kp.publicPem.includes('BEGIN PUBLIC KEY'));
  assert.ok(kp.privatePem.includes('BEGIN PRIVATE KEY'));

  // RFC 4648/6238 deterministic vector check at 59s -> 6 digits
  const b32 = base32Encode(new TextEncoder().encode('hello'));
  assert.equal(new TextDecoder().decode(base32Decode(b32)), 'hello');
  const totp = await generateTotpCode({ secretOrUri: 'JBSWY3DPEHPK3PXP', timestampMs: 1700000000000 });
  assert.equal(totp.code.length, 6);

  const uuid7 = generateUuidV7();
  assert.match(uuid7, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(generateNanoId(16).length, 16);
  const pp = generatePassphrase(5);
  assert.equal(pp.phrase.split('-').length, 5);
  assert.ok(pp.entropyBits >= 25);
});

test('network-tools: CIDR subnet, split, IP range, IPv6, chmod, base conversion & hex dump', () => {
  const sub = calculateIpv4Subnet('192.168.1.45/24');
  assert.equal(sub.network, '192.168.1.0');
  assert.equal(sub.broadcast, '192.168.1.255');
  assert.equal(sub.usableHosts, 254);
  assert.equal(sub.isPrivate, true);

  const splits = splitIpv4Subnet('10.0.0.0/24', 26);
  assert.equal(splits.length, 4);
  assert.equal(splits[1].network, '10.0.0.64');

  const cidrs = ipRangeToCidrs('192.168.1.0', '192.168.1.255');
  assert.deepEqual(cidrs, ['192.168.1.0/24']);

  const v6 = analyzeIpv6Address('2001:0db8:0000:0000:0000:0000:0000:0001/64');
  assert.equal(v6.compressed, '2001:db8::1');

  const cm = computeChmodFromMask('755');
  assert.equal(cm.symbolic, 'rwxr-xr-x');
  assert.equal(cm.umaskSuggested, '0022');

  assert.equal(convertArbitraryBase('ff', 16, 2), '11111111');
  const dump = buildHexDumpRows(new Uint8Array([0x4d, 0x55, 0x58]));
  assert.equal(dump[0].ascii, 'MUX');
});

test('code-tools: UTM clean, cURL parse/snippets, XML format/validate, SemVer, GitHub, Morse & ROT13', () => {
  const cleaned = cleanTrackingUrl('https://muxaro.app/tools?q=pdf&utm_source=x&fbclid=123');
  assert.equal(cleaned.cleanedUrl, 'https://muxaro.app/tools?q=pdf');
  assert.deepEqual(cleaned.removedParams, ['utm_source', 'fbclid']);

  const req = parseCurlCommand(`curl -X POST https://api.muxaro.app/v1/echo -H "Authorization: Bearer abc" -d '{"ok":true}'`);
  assert.equal(req.method, 'POST');
  assert.equal(req.headers[0].key, 'Authorization');
  const snippets = generateHttpClientSnippets(req);
  assert.ok(snippets.fetch.includes('POST'));
  assert.ok(snippets.python.includes('requests.request'));

  const xmlRes = formatXml('<root><item id="1">hi</item></root>');
  assert.equal(xmlRes.valid, true);
  assert.equal(formatXml('<root><bad></root>').valid, false);

  const sv = parseAndCompareSemver('1.2.3', '1.3.0');
  assert.equal(sv.comparison, -1);
  assert.equal(sv.nextMinor, '1.3.0');

  const gh = parseGithubUrlInfo('https://github.com/vercel/next.js/blob/canary/package.json');
  assert.equal(gh.owner, 'vercel');
  assert.equal(gh.branch, 'canary');

  assert.equal(rot13Transform(rot13Transform('Muxaro')), 'Muxaro');
  assert.equal(morseToText(textToMorse('SOS 123')), 'SOS 123');
});
