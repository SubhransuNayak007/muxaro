export interface Ipv4SubnetInfo {
  ip: string;
  prefix: number;
  network: string;
  broadcast: string;
  netmask: string;
  wildcard: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: string;
  isPrivate: boolean;
  integer: number;
  hex: string;
  binary: string;
  ipv6Mapped: string;
}

export function parseIpv4ToInt(ip: string): number {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) throw new Error(`Invalid IPv4 address: ${ip}`);
  let num = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) throw new Error(`Invalid octet: ${part}`);
    const n = Number(part);
    if (n < 0 || n > 255) throw new Error(`Octet out of range: ${part}`);
    num = ((num << 8) | n) >>> 0;
  }
  return num;
}

export function intToIpv4(num: number): string {
  const n = num >>> 0;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function calculateIpv4Subnet(cidrOrIp: string): Ipv4SubnetInfo {
  const [rawIp, rawPrefix] = cidrOrIp.trim().split('/');
  const prefix = rawPrefix === undefined ? 24 : Number(rawPrefix);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error('CIDR prefix must be an integer from 0 to 32.');
  }
  const ipInt = parseIpv4ToInt(rawIp);
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = 2 ** (32 - prefix);
  const usableHosts = prefix >= 31 ? totalAddresses : Math.max(0, totalAddresses - 2);
  const firstHostInt = prefix >= 31 ? networkInt : (networkInt + 1) >>> 0;
  const lastHostInt = prefix >= 31 ? broadcastInt : (broadcastInt - 1) >>> 0;

  const firstOctet = (ipInt >>> 24) & 255;
  const secondOctet = (ipInt >>> 16) & 255;
  const ipClass =
    firstOctet < 128 ? 'Class A' : firstOctet < 192 ? 'Class B' : firstOctet < 224 ? 'Class C' : firstOctet < 240 ? 'Class D' : 'Class E';
  const isPrivate =
    firstOctet === 10 ||
    (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) ||
    (firstOctet === 192 && secondOctet === 168);

  const hex = `0x${ipInt.toString(16).padStart(8, '0').toUpperCase()}`;
  const binary = [
    (ipInt >>> 24) & 255,
    (ipInt >>> 16) & 255,
    (ipInt >>> 8) & 255,
    ipInt & 255,
  ]
    .map((o) => o.toString(2).padStart(8, '0'))
    .join('.');

  return {
    ip: intToIpv4(ipInt),
    prefix,
    network: intToIpv4(networkInt),
    broadcast: intToIpv4(broadcastInt),
    netmask: intToIpv4(maskInt),
    wildcard: intToIpv4(wildcardInt),
    firstHost: intToIpv4(firstHostInt),
    lastHost: intToIpv4(lastHostInt),
    totalAddresses,
    usableHosts,
    ipClass,
    isPrivate,
    integer: ipInt,
    hex,
    binary,
    ipv6Mapped: `::ffff:${intToIpv4(ipInt)}`,
  };
}

export function splitIpv4Subnet(cidr: string, newPrefix: number): Ipv4SubnetInfo[] {
  const base = calculateIpv4Subnet(cidr);
  if (!Number.isInteger(newPrefix) || newPrefix < base.prefix || newPrefix > 32) {
    throw new Error(`New prefix must be between ${base.prefix} and 32.`);
  }
  const count = 2 ** (newPrefix - base.prefix);
  if (count > 256) {
    throw new Error('Subnet split capped at 256 blocks per view for responsiveness.');
  }
  const step = 2 ** (32 - newPrefix);
  const start = parseIpv4ToInt(base.network);
  const out: Ipv4SubnetInfo[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(calculateIpv4Subnet(`${intToIpv4((start + i * step) >>> 0)}/${newPrefix}`));
  }
  return out;
}

export function ipRangeToCidrs(startIp: string, endIp: string): string[] {
  let start = parseIpv4ToInt(startIp);
  const end = parseIpv4ToInt(endIp);
  if (start > end) throw new Error('Start IP must be less than or equal to End IP.');
  const cidrs: string[] = [];

  while (start <= end) {
    let maxSize = 32;
    while (maxSize > 0) {
      const mask = maxSize === 1 ? 0 : (0xffffffff << (32 - (maxSize - 1))) >>> 0;
      if (((start & mask) >>> 0) !== start) break;
      maxSize -= 1;
    }
    const remaining = end - start + 1;
    const maxLog = 32 - Math.floor(Math.log2(remaining));
    const prefix = Math.max(maxSize, maxLog);
    cidrs.push(`${intToIpv4(start)}/${prefix}`);
    const step = 2 ** (32 - prefix);
    if (start + step > 0xffffffff) break;
    start = (start + step) >>> 0;
  }
  return cidrs;
}

export function analyzeIpv6Address(input: string): {
  expanded: string;
  compressed: string;
  prefix: number | null;
  scope: string;
} {
  const [addrPart, prefPart] = input.trim().split('/');
  const prefix = prefPart !== undefined ? Number(prefPart) : null;
  if (prefix !== null && (!Number.isInteger(prefix) || prefix < 0 || prefix > 128)) {
    throw new Error('IPv6 prefix must be 0–128.');
  }
  const halves = addrPart.split('::');
  if (halves.length > 2) throw new Error('Invalid IPv6 address (multiple ::).');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = halves.length === 2 ? 8 - (left.length + right.length) : 0;
  if (missing < 0 || (halves.length === 1 && left.length !== 8)) {
    throw new Error('Invalid IPv6 hextet count.');
  }
  const hextets = [
    ...left,
    ...Array.from({ length: missing }, () => '0'),
    ...right,
  ].map((h) => {
    if (!/^[0-9a-fA-F]{1,4}$/.test(h)) throw new Error(`Invalid IPv6 hextet: ${h}`);
    return h.toLowerCase().padStart(4, '0');
  });

  const expanded = hextets.join(':');
  const stripped = hextets.map((h) => h.replace(/^0+/, '') || '0');
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  stripped.forEach((h, i) => {
    if (h === '0') {
      if (curStart === -1) curStart = i;
      curLen += 1;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  });
  let compressed = stripped.join(':');
  if (bestLen > 1) {
    const before = stripped.slice(0, bestStart).join(':');
    const after = stripped.slice(bestStart + bestLen).join(':');
    compressed = `${before}::${after}`;
  }

  let scope = 'Global Unicast (or Reserved)';
  if (expanded === '0000:0000:0000:0000:0000:0000:0000:0001') scope = 'Loopback (::1)';
  else if (expanded.startsWith('fe80:')) scope = 'Link-Local Unicast';
  else if (expanded.startsWith('fc') || expanded.startsWith('fd')) scope = 'Unique Local (ULA)';
  else if (expanded.startsWith('ff')) scope = 'Multicast';

  return { expanded, compressed, prefix, scope };
}

export function computeChmodFromMask(octalInput: string): {
  octal: string;
  symbolic: string;
  umaskSuggested: string;
  flags: {
    owner: { r: boolean; w: boolean; x: boolean };
    group: { r: boolean; w: boolean; x: boolean };
    other: { r: boolean; w: boolean; x: boolean };
  };
} {
  const clean = octalInput.trim().replace(/^0o/i, '').padStart(3, '0').slice(-3);
  if (!/^[0-7]{3}$/.test(clean)) throw new Error('chmod octal must be 3 digits (0-7), e.g. 755.');
  const digits = clean.split('').map(Number);
  const toFlags = (n: number) => ({ r: (n & 4) !== 0, w: (n & 2) !== 0, x: (n & 1) !== 0 });
  const toSym = (n: number) => `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`;
  const umask = digits.map((d) => String(7 - d)).join('');
  return {
    octal: clean,
    symbolic: `${toSym(digits[0])}${toSym(digits[1])}${toSym(digits[2])}`,
    umaskSuggested: `0${umask}`,
    flags: {
      owner: toFlags(digits[0]),
      group: toFlags(digits[1]),
      other: toFlags(digits[2]),
    },
  };
}

const BASE36_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function convertArbitraryBase(value: string, fromBase: number, toBase: number): string {
  if (fromBase < 2 || fromBase > 36 || toBase < 2 || toBase > 36) {
    throw new Error('Bases must be between 2 and 36.');
  }
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return '0';
  const negative = trimmed.startsWith('-');
  const digits = negative ? trimmed.slice(1) : trimmed;

  const zero = BigInt(0);
  let acc = zero;
  const fBase = BigInt(fromBase);
  for (const ch of digits) {
    const d = BASE36_CHARS.indexOf(ch);
    if (d === -1 || d >= fromBase) throw new Error(`Invalid digit "${ch}" for base ${fromBase}.`);
    acc = acc * fBase + BigInt(d);
  }

  if (acc === zero) return '0';
  const tBase = BigInt(toBase);
  let out = '';
  while (acc > zero) {
    out = BASE36_CHARS[Number(acc % tBase)] + out;
    acc /= tBase;
  }
  return negative ? `-${out}` : out;
}

export interface HexDumpRow {
  offset: string;
  hexBytes: string[];
  ascii: string;
}

export function buildHexDumpRows(bytes: Uint8Array, limitBytes = 4096): HexDumpRow[] {
  const slice = bytes.slice(0, limitBytes);
  const rows: HexDumpRow[] = [];
  for (let i = 0; i < slice.length; i += 16) {
    const chunk = slice.slice(i, i + 16);
    const hexBytes = Array.from(chunk, (b) => b.toString(16).padStart(2, '0').toUpperCase());
    const ascii = Array.from(chunk, (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('');
    rows.push({
      offset: i.toString(16).padStart(8, '0').toUpperCase(),
      hexBytes,
      ascii,
    });
  }
  return rows;
}
