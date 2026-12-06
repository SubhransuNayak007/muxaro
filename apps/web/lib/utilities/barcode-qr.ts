export interface BarcodeQrToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  mode: 'qr-generator' | 'ean13' | 'upca' | 'ean8' | 'code39' | 'wifi-qr' | 'vcard-qr' | 'qr-scanner' | 'random-color';
  keywords: string[];
}

export const BARCODE_QR_TOOL_SPECS: ReadonlyArray<BarcodeQrToolSpec> = [
  { slug: 'qr-generator', title: 'Instant QR Code Generator', description: 'Create high-resolution PNG and SVG QR codes for any link, text or note offline.', tag: 'QR Code', mode: 'qr-generator', keywords: ['qr generator', 'qr code'] },
  { slug: 'ean-barcode', title: 'EAN-13 Barcode Generator', description: 'Generate retail GS1 EAN-13 barcodes with automatic mod-10 check digit and SVG/PNG download.', tag: 'EAN-13', mode: 'ean13', keywords: ['ean barcode', 'ean13'] },
  { slug: 'upc-barcode', title: 'UPC-A Barcode Generator', description: 'Generate North American GS1 UPC-A 12-digit retail barcodes with automatic check digit.', tag: 'UPC-A', mode: 'upca', keywords: ['upc barcode', 'upca'] },
  { slug: 'ean8-barcode', title: 'EAN-8 Compact Barcode', description: 'Generate compact 8-digit GS1 EAN-8 product barcodes as crisp SVG.', tag: 'EAN-8', mode: 'ean8', keywords: ['ean8 barcode'] },
  { slug: 'barcode-generator', title: 'Code 39 Alphanumeric Barcode', description: 'Encode alphanumeric serial numbers and inventory tags using Code 39 SVG.', tag: 'Code 39', mode: 'code39', keywords: ['barcode generator', 'code 39'] },
  { slug: 'wifi-qr', title: 'Wi-Fi Network QR Generator', description: 'Generate instant scan-to-join WPA/WEP/nopass Wi-Fi QR codes locally.', tag: 'Wi-Fi QR', mode: 'wifi-qr', keywords: ['wifi qr'] },
  { slug: 'vcard-qr', title: 'vCard Contact QR Generator', description: 'Generate scan-to-save vCard 3.0 business card QR codes with name, phone, email and org.', tag: 'vCard QR', mode: 'vcard-qr', keywords: ['vcard qr'] },
  { slug: 'qr-scanner', title: 'Offline QR Code Image Scanner', description: 'Decode QR codes from uploaded photos or screenshots locally using jsQR.', tag: 'QR Scanner', mode: 'qr-scanner', keywords: ['qr scanner'] },
  { slug: 'random-color', title: 'CSPRNG Random Color Generator', description: 'Roll cryptographically fair color palettes with HEX, RGB and HSL values.', tag: 'Random Color', mode: 'random-color', keywords: ['random color'] },
];

export const BARCODE_QR_SPEC_MAP: Record<string, BarcodeQrToolSpec> = Object.fromEntries(
  BARCODE_QR_TOOL_SPECS.map((s) => [s.slug, s])
);

/** Computes standard GS1 Mod-10 check digit (used by EAN-13, UPC-A, and EAN-8). */
export function computeGs1CheckDigit(digitsOnly: string): number {
  let sum = 0;
  const rev = digitsOnly.split('').reverse();
  for (let i = 0; i < rev.length; i += 1) {
    const d = Number(rev[i]) || 0;
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN13_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function generateEan13Svg(rawDigits: string): { code: string; svg: string } {
  const base12 = (rawDigits.replace(/\D/g, '') + '000000000000').slice(0, 12);
  const check = computeGs1CheckDigit(base12);
  const full13 = `${base12}${check}`;
  const first = Number(full13[0]);
  const parityPattern = EAN13_PARITY[first];
  let bits = '101';
  for (let i = 1; i <= 6; i += 1) {
    const d = Number(full13[i]);
    bits += parityPattern[i - 1] === 'L' ? EAN_L[d] : EAN_G[d];
  }
  bits += '01010';
  for (let i = 7; i <= 12; i += 1) {
    bits += EAN_R[Number(full13[i])];
  }
  bits += '101';
  return { code: full13, svg: renderBarcodeBitsSvg(bits, full13, 'EAN-13 Barcode') };
}

export function generateUpcaSvg(rawDigits: string): { code: string; svg: string } {
  const base11 = (rawDigits.replace(/\D/g, '') + '00000000000').slice(0, 11);
  const check = computeGs1CheckDigit(base11);
  const full12 = `${base11}${check}`;
  let bits = '101';
  for (let i = 0; i < 6; i += 1) bits += EAN_L[Number(full12[i])];
  bits += '01010';
  for (let i = 6; i < 12; i += 1) bits += EAN_R[Number(full12[i])];
  bits += '101';
  return { code: full12, svg: renderBarcodeBitsSvg(bits, full12, 'UPC-A Barcode') };
}

export function generateEan8Svg(rawDigits: string): { code: string; svg: string } {
  const base7 = (rawDigits.replace(/\D/g, '') + '0000000').slice(0, 7);
  const check = computeGs1CheckDigit(base7);
  const full8 = `${base7}${check}`;
  let bits = '101';
  for (let i = 0; i < 4; i += 1) bits += EAN_L[Number(full8[i])];
  bits += '01010';
  for (let i = 4; i < 8; i += 1) bits += EAN_R[Number(full8[i])];
  bits += '101';
  return { code: full8, svg: renderBarcodeBitsSvg(bits, full8, 'EAN-8 Barcode') };
}

const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn',
};

export function generateCode39Svg(text: string): { code: string; svg: string } {
  const normalized = (text.toUpperCase().replace(/[^0-9A-Z\-.\s$/+%]/g, '') || 'MUXARO').slice(0, 24);
  const full = `*${normalized}*`;
  let bits = '';
  for (const ch of full) {
    const pattern = CODE39_MAP[ch] || CODE39_MAP['-'];
    for (let i = 0; i < pattern.length; i += 1) {
      const bar = i % 2 === 0 ? '1' : '0';
      bits += pattern[i] === 'w' ? `${bar}${bar}` : bar;
    }
    bits += '0';
  }
  return { code: normalized, svg: renderBarcodeBitsSvg(bits, normalized, 'Code 39 Barcode') };
}

function renderBarcodeBitsSvg(bits: string, label: string, aria: string): string {
  const moduleW = 2;
  const totalW = bits.length * moduleW + 24;
  const rects: string[] = [];
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i] === '1') {
      rects.push(`<rect x="${12 + i * moduleW}" y="10" width="${moduleW}" height="68" fill="#0b0c0f"/>`);
    }
  }
  const safe = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} 102" role="img" aria-label="${aria}"><rect width="100%" height="100%" fill="#ffffff"/>${rects.join('')}<text x="${totalW / 2}" y="94" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" fill="#0b0c0f">${safe}</text></svg>`;
}

export function buildWifiQrPayload(ssid: string, password: string, auth: 'WPA' | 'WEP' | 'nopass', hidden = false): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  return `WIFI:T:${auth};S:${esc(ssid)};P:${auth === 'nopass' ? '' : esc(password)};H:${hidden ? 'true' : 'false'};;`;
}

export function buildVCardQrPayload(v: { fullName: string; phone: string; email: string; org: string; url: string }): string {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${v.fullName}`,
    v.org ? `ORG:${v.org}` : '',
    v.phone ? `TEL;TYPE=CELL:${v.phone}` : '',
    v.email ? `EMAIL:${v.email}` : '',
    v.url ? `URL:${v.url}` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');
}
