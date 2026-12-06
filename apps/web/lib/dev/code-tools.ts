export interface ParsedHttpRequest {
  method: string;
  url: string;
  headers: { key: string; value: string; enabled: boolean }[];
  body: string;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'ref_src',
  'si',
  '_hsenc',
  '_hsmi',
  'yclid',
]);

export function cleanTrackingUrl(rawUrl: string): {
  cleanedUrl: string;
  removedParams: string[];
  protocol: string;
  host: string;
  pathname: string;
  params: { key: string; value: string; isTracking: boolean }[];
} {
  const u = new URL(rawUrl.trim());
  const params: { key: string; value: string; isTracking: boolean }[] = [];
  const removedParams: string[] = [];
  const cleanUrl = new URL(u.toString());

  for (const [k, v] of u.searchParams.entries()) {
    const isTracking = TRACKING_PARAMS.has(k.toLowerCase()) || k.toLowerCase().startsWith('utm_');
    params.push({ key: k, value: v, isTracking });
    if (isTracking) {
      removedParams.push(k);
      cleanUrl.searchParams.delete(k);
    }
  }
  return {
    cleanedUrl: cleanUrl.toString(),
    removedParams,
    protocol: u.protocol.replace(/:$/, ''),
    host: u.host,
    pathname: u.pathname,
    params,
  };
}

export function buildUtmUrl(
  baseUrl: string,
  utm: { source?: string; medium?: string; campaign?: string; term?: string; content?: string }
): string {
  const u = new URL(baseUrl.trim());
  if (utm.source?.trim()) u.searchParams.set('utm_source', utm.source.trim());
  if (utm.medium?.trim()) u.searchParams.set('utm_medium', utm.medium.trim());
  if (utm.campaign?.trim()) u.searchParams.set('utm_campaign', utm.campaign.trim());
  if (utm.term?.trim()) u.searchParams.set('utm_term', utm.term.trim());
  if (utm.content?.trim()) u.searchParams.set('utm_content', utm.content.trim());
  return u.toString();
}

export function encodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeHtmlEntities(encoded: string): string {
  return encoded
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

export function textToHex(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join(' ');
}

export function hexToText(hex: string): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 !== 0) throw new Error('Hex byte length must be even.');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return new TextDecoder().decode(bytes);
}

export function textToBinary(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => b.toString(2).padStart(8, '0')).join(' ');
}

export function binaryToText(bin: string): string {
  const tokens = bin.trim().split(/\s+/).filter(Boolean);
  const bytes = new Uint8Array(
    tokens.map((t) => {
      if (!/^[01]{1,8}$/.test(t)) throw new Error(`Invalid binary byte: ${t}`);
      return parseInt(t, 2);
    })
  );
  return new TextDecoder().decode(bytes);
}

export function textToOctal(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => b.toString(8).padStart(3, '0')).join(' ');
}

export function textToAsciiCodes(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => String(b)).join(' ');
}

export function asciiCodesToText(codes: string): string {
  const nums = codes
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  return new TextDecoder().decode(new Uint8Array(nums));
}

export function textToUnicodeEscapes(text: string): string {
  return Array.from(text, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    return cp <= 0xffff ? `\\u${cp.toString(16).padStart(4, '0')}` : `\\u{${cp.toString(16)}}`;
  }).join('');
}

export function unicodeEscapesToText(escaped: string): string {
  return escaped
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

export function rot13Transform(input: string): string {
  return input.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

const MORSE_MAP: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.',
};
const MORSE_REVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(MORSE_MAP).map(([k, v]) => [v, k])
);

export function textToMorse(text: string): string {
  return text
    .toUpperCase()
    .split(/\s+/)
    .map((word) => word.split('').map((ch) => MORSE_MAP[ch] ?? '').filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' / ');
}

export function morseToText(morse: string): string {
  return morse
    .trim()
    .split(/\s*\/\s*/)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .map((code) => MORSE_REVERSE[code] ?? '')
        .join('')
    )
    .join(' ');
}

function tokenizeShellArgs(command: string): string[] {
  const args: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  const cleaned = command.replace(/\\\r?\n/g, ' ');
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < cleaned.length) {
        cur += cleaned[i + 1];
        i += 1;
      } else if (ch === quote) {
        quote = null;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (/\s/.test(ch)) {
      if (cur) {
        args.push(cur);
        cur = '';
      }
    } else cur += ch;
  }
  if (cur) args.push(cur);
  return args;
}

export function parseCurlCommand(curlCmd: string): ParsedHttpRequest {
  const tokens = tokenizeShellArgs(curlCmd.trim());
  let method = 'GET';
  let url = 'https://api.example.com/v1/status';
  const headers: { key: string; value: string; enabled: boolean }[] = [];
  let body = '';
  let explicitMethod = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t === 'curl') continue;
    if ((t === '-X' || t === '--request') && tokens[i + 1]) {
      method = tokens[++i].toUpperCase();
      explicitMethod = true;
    } else if ((t === '-H' || t === '--header') && tokens[i + 1]) {
      const rawH = tokens[++i];
      const colon = rawH.indexOf(':');
      if (colon > 0) {
        headers.push({
          key: rawH.slice(0, colon).trim(),
          value: rawH.slice(colon + 1).trim(),
          enabled: true,
        });
      }
    } else if ((t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary') && tokens[i + 1]) {
      body = tokens[++i];
      if (!explicitMethod) method = 'POST';
    } else if (!t.startsWith('-') && /^https?:\/\//i.test(t)) {
      url = t;
    }
  }
  return { method, url, headers, body };
}

export function generateHttpClientSnippets(req: ParsedHttpRequest): {
  curl: string;
  fetch: string;
  axios: string;
  httpie: string;
  python: string;
  go: string;
  php: string;
} {
  const activeHeaders = req.headers.filter((h) => h.enabled && h.key.trim());
  const hdrObj = Object.fromEntries(activeHeaders.map((h) => [h.key.trim(), h.value]));
  const hasBody = req.body.trim().length > 0 && req.method !== 'GET' && req.method !== 'HEAD';

  const curlParts = [`curl -X ${req.method} "${req.url}"`];
  activeHeaders.forEach((h) => curlParts.push(`  -H "${h.key}: ${h.value}"`));
  if (hasBody) curlParts.push(`  -d '${req.body.replace(/'/g, "'\\''")}'`);

  const fetchOpts: Record<string, unknown> = { method: req.method };
  if (activeHeaders.length > 0) fetchOpts.headers = hdrObj;
  if (hasBody) fetchOpts.body = req.body;

  const axiosOpts: Record<string, unknown> = { method: req.method.toLowerCase(), url: req.url };
  if (activeHeaders.length > 0) axiosOpts.headers = hdrObj;
  if (hasBody) axiosOpts.data = req.body;

  const httpieParts = [`http ${req.method} "${req.url}"`];
  activeHeaders.forEach((h) => httpieParts.push(`  "${h.key}:${h.value}"`));
  if (hasBody) httpieParts.push(`  --raw '${req.body.replace(/'/g, "'\\''")}'`);

  const pyHeaders = JSON.stringify(hdrObj, null, 2);
  const python = `import requests\n\nresp = requests.request(\n  "${req.method}",\n  "${req.url}",\n  headers=${pyHeaders}${hasBody ? `,\n  data=${JSON.stringify(req.body)}` : ''}\n)\nprint(resp.status_code, resp.text)`;

  const goHeaders = activeHeaders
    .map((h) => `\treq.Header.Set(${JSON.stringify(h.key)}, ${JSON.stringify(h.value)})`)
    .join('\n');
  const go = `req, _ := http.NewRequest(${JSON.stringify(req.method)}, ${JSON.stringify(req.url)}, ${
    hasBody ? `strings.NewReader(${JSON.stringify(req.body)})` : 'nil'
  })\n${goHeaders}\nclient := &http.Client{}\nresp, _ := client.Do(req)`;

  const phpHdrs = activeHeaders.map((h) => `  "${h.key}: ${h.value}"`).join(',\n');
  const php = `$ch = curl_init(${JSON.stringify(req.url)});\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${JSON.stringify(req.method)});\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\ncurl_setopt($ch, CURLOPT_HTTPHEADER, [\n${phpHdrs}\n]);\n${
    hasBody ? `curl_setopt($ch, CURLOPT_POSTFIELDS, ${JSON.stringify(req.body)});\n` : ''
  }$out = curl_exec($ch);`;

  return {
    curl: curlParts.join(' \\\n'),
    fetch: `const response = await fetch(${JSON.stringify(req.url)}, ${JSON.stringify(fetchOpts, null, 2)});\nconst data = await response.json();`,
    axios: `const { data } = await axios(${JSON.stringify(axiosOpts, null, 2)});`,
    httpie: httpieParts.join(' \\\n'),
    python,
    go,
    php,
  };
}

export function formatXml(xml: string, minify = false): { formatted: string; valid: boolean; error?: string } {
  const tokens = xml.replace(/>\s+</g, '><').trim().match(/(<[^>]+>|[^<]+)/g) ?? [];
  const stack: string[] = [];
  for (const tok of tokens) {
    if (tok.startsWith('<?') || tok.startsWith('<!')) continue;
    if (tok.startsWith('</')) {
      const name = tok.slice(2, -1).trim();
      const top = stack.pop();
      if (top !== name) {
        return {
          formatted: xml,
          valid: false,
          error: `Mismatched closing tag </${name}> (expected ${top ? `</${top}>` : 'none'}).`,
        };
      }
    } else if (tok.startsWith('<') && !tok.endsWith('/>')) {
      const name = tok.slice(1).split(/[\s/>]/)[0];
      if (name) stack.push(name);
    }
  }
  if (stack.length > 0) {
    return { formatted: xml, valid: false, error: `Unclosed XML tag <${stack[stack.length - 1]}>.` };
  }
  if (minify) return { formatted: tokens.join(''), valid: true };

  let indent = 0;
  const lines: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.startsWith('</')) {
      indent = Math.max(0, indent - 1);
      lines.push(`${'  '.repeat(indent)}${tok}`);
    } else if (tok.startsWith('<') && !tok.endsWith('/>') && !tok.startsWith('<?') && !tok.startsWith('<!')) {
      const next = tokens[i + 1];
      const afterNext = tokens[i + 2];
      if (next && !next.startsWith('<') && afterNext && afterNext.startsWith('</')) {
        lines.push(`${'  '.repeat(indent)}${tok}${next.trim()}${afterNext}`);
        i += 2;
      } else {
        lines.push(`${'  '.repeat(indent)}${tok}`);
        indent += 1;
      }
    } else if (tok.trim()) {
      lines.push(`${'  '.repeat(indent)}${tok.trim()}`);
    }
  }
  return { formatted: lines.join('\n'), valid: true };
}

export function formatOrMinifyCss(css: string, minify: boolean): string {
  if (minify) {
    return css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s*([{}:;,>~+])\s*/g, '$1')
      .replace(/;}/g, '}')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return css
    .replace(/\s*{\s*/g, ' {\n  ')
    .replace(/\s*;\s*/g, ';\n  ')
    .replace(/\s*}\s*/g, '\n}\n\n')
    .replace(/\n  \n}/g, '\n}')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatOrMinifyHtml(html: string, minify: boolean): string {
  if (minify) {
    return html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return formatXml(html, false).formatted;
}

export function generateGitignoreContent(stacks: string[]): string {
  const templates: Record<string, string> = {
    node: '# Node / TypeScript\nnode_modules/\ndist/\n.next/\nout/\n*.tsbuildinfo\n.env*.local\n',
    python: '# Python\n__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.pytest_cache/\n',
    go: '# Go\nbin/\n*.exe\ncoverage.out\n',
    rust: '# Rust\ntarget/\nCargo.lock\n',
    macos: '# macOS\n.DS_Store\n.AppleDouble\n',
    windows: '# Windows\nThumbs.db\nDesktop.ini\n',
    ide: '# IDEs\n.vscode/*\n!.vscode/extensions.json\n.idea/\n*.swp\n',
  };
  return stacks
    .map((s) => templates[s.toLowerCase()] || '')
    .filter(Boolean)
    .join('\n');
}

export function parseAndCompareSemver(v1: string, v2: string): {
  parsed1: { major: number; minor: number; patch: number; pre: string; build: string; valid: boolean };
  parsed2: { major: number; minor: number; patch: number; pre: string; build: string; valid: boolean };
  comparison: -1 | 0 | 1 | null;
  nextPatch: string;
  nextMinor: string;
  nextMajor: string;
} {
  const parseOne = (raw: string) => {
    const m = raw.trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-.]+))?(?:\+([0-9A-Za-z-.]+))?$/);
    if (!m) return { major: 0, minor: 0, patch: 0, pre: '', build: '', valid: false };
    return {
      major: Number(m[1]),
      minor: Number(m[2]),
      patch: Number(m[3]),
      pre: m[4] || '',
      build: m[5] || '',
      valid: true,
    };
  };
  const parsed1 = parseOne(v1);
  const parsed2 = parseOne(v2);
  let comparison: -1 | 0 | 1 | null = null;
  if (parsed1.valid && parsed2.valid) {
    if (parsed1.major !== parsed2.major) comparison = parsed1.major < parsed2.major ? -1 : 1;
    else if (parsed1.minor !== parsed2.minor) comparison = parsed1.minor < parsed2.minor ? -1 : 1;
    else if (parsed1.patch !== parsed2.patch) comparison = parsed1.patch < parsed2.patch ? -1 : 1;
    else if (parsed1.pre !== parsed2.pre) {
      if (!parsed1.pre) comparison = 1;
      else if (!parsed2.pre) comparison = -1;
      else comparison = parsed1.pre < parsed2.pre ? -1 : 1;
    } else comparison = 0;
  }
  return {
    parsed1,
    parsed2,
    comparison,
    nextPatch: parsed1.valid ? `${parsed1.major}.${parsed1.minor}.${parsed1.patch + 1}` : '',
    nextMinor: parsed1.valid ? `${parsed1.major}.${parsed1.minor + 1}.0` : '',
    nextMajor: parsed1.valid ? `${parsed1.major + 1}.0.0` : '',
  };
}

export function parseGithubUrlInfo(rawUrl: string): {
  valid: boolean;
  owner?: string;
  repo?: string;
  branch?: string;
  filePath?: string;
  cloneHttps?: string;
  rawUrl?: string;
  zipUrl?: string;
} {
  try {
    const u = new URL(rawUrl.trim());
    if (!u.hostname.includes('github.com')) return { valid: false };
    const segs = u.pathname.split('/').filter(Boolean);
    if (segs.length < 2) return { valid: false };
    const [owner, repoRaw] = segs;
    const repo = repoRaw.replace(/\.git$/, '');
    const branch = segs[2] === 'blob' || segs[2] === 'tree' ? segs[3] || 'main' : 'main';
    const filePath = segs.length > 4 && (segs[2] === 'blob' || segs[2] === 'tree') ? segs.slice(4).join('/') : '';
    return {
      valid: true,
      owner,
      repo,
      branch,
      filePath,
      cloneHttps: `https://github.com/${owner}/${repo}.git`,
      rawUrl: filePath ? `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}` : undefined,
      zipUrl: `https://github.com/${owner}/${repo}/archive/refs/heads/${branch}.zip`,
    };
  } catch {
    return { valid: false };
  }
}

export const HTTP_STATUS_REFERENCE: ReadonlyArray<{ code: number; title: string; summary: string }> = [
  { code: 200, title: 'OK', summary: 'Request succeeded.' },
  { code: 201, title: 'Created', summary: 'Resource created successfully.' },
  { code: 204, title: 'No Content', summary: 'Success with no response body.' },
  { code: 301, title: 'Moved Permanently', summary: 'Permanent redirect to a new URI.' },
  { code: 304, title: 'Not Modified', summary: 'Cached representation is still valid.' },
  { code: 400, title: 'Bad Request', summary: 'Malformed syntax or invalid parameters.' },
  { code: 401, title: 'Unauthorized', summary: 'Authentication credentials missing or invalid.' },
  { code: 403, title: 'Forbidden', summary: 'Authenticated principal lacks permission.' },
  { code: 404, title: 'Not Found', summary: 'Requested resource does not exist.' },
  { code: 409, title: 'Conflict', summary: 'State conflict such as duplicate key or version mismatch.' },
  { code: 422, title: 'Unprocessable Content', summary: 'Semantic validation error in payload.' },
  { code: 429, title: 'Too Many Requests', summary: 'Rate limit exceeded.' },
  { code: 500, title: 'Internal Server Error', summary: 'Unexpected server failure.' },
  { code: 502, title: 'Bad Gateway', summary: 'Upstream server returned invalid response.' },
  { code: 503, title: 'Service Unavailable', summary: 'Server overloaded or undergoing maintenance.' },
  { code: 504, title: 'Gateway Timeout', summary: 'Upstream dependency timed out.' },
];

export const HTTP_HEADERS_REFERENCE: ReadonlyArray<{ header: string; category: string; summary: string }> = [
  { header: 'Authorization', category: 'Auth', summary: 'Passes Bearer tokens, Basic credentials, or API signatures.' },
  { header: 'Cache-Control', category: 'Caching', summary: 'Controls browser and CDN freshness (max-age, no-store, immutable).' },
  { header: 'Content-Type', category: 'Payload', summary: 'Declares media MIME type and charset of body content.' },
  { header: 'Content-Security-Policy', category: 'Security', summary: 'Restricts allowed script, style, image, and connect origins.' },
  { header: 'Access-Control-Allow-Origin', category: 'CORS', summary: 'Authorizes cross-origin browser fetch responses.' },
  { header: 'Strict-Transport-Security', category: 'Security', summary: 'Enforces HTTPS connections for max-age duration.' },
  { header: 'X-Content-Type-Options', category: 'Security', summary: 'Set to nosniff to prevent MIME confusion attacks.' },
  { header: 'ETag', category: 'Caching', summary: 'Version hash token used with If-None-Match conditional requests.' },
  { header: 'Set-Cookie', category: 'Session', summary: 'Sets cookies with HttpOnly, Secure, and SameSite flags.' },
  { header: 'Retry-After', category: 'Rate Limit', summary: 'Seconds or HTTP-date to wait before retrying after 429 or 503.' },
];

export const GIT_COMMANDS_REFERENCE: ReadonlyArray<{ title: string; command: string; note: string }> = [
  { title: 'Undo last commit (keep changes staged)', command: 'git reset --soft HEAD~1', note: 'Safe local undo before pushing.' },
  { title: 'Amend previous commit message or files', command: 'git commit --amend', note: 'Updates HEAD commit in place.' },
  { title: 'Save uncommitted changes temporarily', command: 'git stash push -m "wip"', note: 'Restore later via git stash pop.' },
  { title: 'Interactive rebase last 3 commits', command: 'git rebase -i HEAD~3', note: 'Squash, reword, or reorder commits.' },
  { title: 'Inspect concise commit graph', command: 'git log --oneline --graph --decorate -20', note: 'Visual branch history summary.' },
  { title: 'Discard local changes to one file', command: 'git restore path/to/file', note: 'Reverts working tree edits.' },
  { title: 'Delete merged local branch safely', command: 'git branch -d branch-name', note: 'Use -D to force delete unmerged.' },
  { title: 'Pick a single commit onto current branch', command: 'git cherry-pick <sha>', note: 'Copies one commit cleanly.' },
];

export const ASCII_CONTROL_NAMES: ReadonlyArray<string> = [
  'NUL', 'SOH', 'STX', 'ETX', 'EOT', 'ENQ', 'ACK', 'BEL', 'BS', 'TAB', 'LF', 'VT', 'FF', 'CR', 'SO', 'SI',
  'DLE', 'DC1', 'DC2', 'DC3', 'DC4', 'NAK', 'SYN', 'ETB', 'CAN', 'EM', 'SUB', 'ESC', 'FS', 'GS', 'RS', 'US',
];

export function parseUserAgentString(ua: string): {
  browser: string;
  engine: string;
  os: string;
  device: 'Mobile' | 'Tablet' | 'Desktop' | 'Bot';
} {
  const s = ua || '';
  let browser = 'Unknown';
  if (/Edg\//i.test(s)) browser = 'Microsoft Edge';
  else if (/OPR\//i.test(s)) browser = 'Opera';
  else if (/Chrome\//i.test(s)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Mozilla Firefox';
  else if (/Safari\//i.test(s)) browser = 'Apple Safari';
  else if (/curl\//i.test(s)) browser = 'cURL CLI';

  let engine = 'Unknown';
  if (/AppleWebKit/i.test(s)) engine = /Chrome|Edg|OPR/i.test(s) ? 'Blink' : 'WebKit';
  else if (/Gecko\//i.test(s)) engine = 'Gecko';

  let os = 'Unknown';
  if (/Windows NT/i.test(s)) os = 'Windows';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS / iPadOS';
  else if (/Mac OS X/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  const device: 'Mobile' | 'Tablet' | 'Desktop' | 'Bot' =
    /bot|crawler|spider/i.test(s) ? 'Bot' : /iPad|Tablet/i.test(s) ? 'Tablet' : /Mobile|Android|iPhone/i.test(s) ? 'Mobile' : 'Desktop';

  return { browser, engine, os, device };
}

export function generateBatchSqlInserts(options: {
  tableName: string;
  columns: string[];
  rawRows: string;
  dialect: 'postgres' | 'mysql' | 'sqlite' | 'mssql';
}): string {
  const table = options.tableName.trim() || 'records';
  const q = (id: string) => (options.dialect === 'mysql' ? `\`${id}\`` : options.dialect === 'mssql' ? `[${id}]` : `"${id}"`);
  const cols = options.columns.filter(Boolean);
  const rows = options.rawRows
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => line.split(',').map((c) => c.trim()));
  if (cols.length === 0 || rows.length === 0) return '-- Enter columns and comma-separated rows.';
  const vals = rows
    .map(
      (r) =>
        `  (${cols
          .map((_, idx) => {
            const v = r[idx] ?? '';
            if (v === '' || v.toLowerCase() === 'null') return 'NULL';
            if (/^-?\d+(\.\d+)?$/.test(v)) return v;
            return `'${v.replace(/'/g, "''")}'`;
          })
          .join(', ')})`
    )
    .join(',\n');
  return `INSERT INTO ${q(table)} (${cols.map(q).join(', ')}) VALUES\n${vals};`;
}

export const MIME_TYPE_REFERENCE: ReadonlyArray<{ ext: string; mime: string }> = [
  { ext: '.json', mime: 'application/json' },
  { ext: '.csv', mime: 'text/csv' },
  { ext: '.pdf', mime: 'application/pdf' },
  { ext: '.png', mime: 'image/png' },
  { ext: '.jpg', mime: 'image/jpeg' },
  { ext: '.webp', mime: 'image/webp' },
  { ext: '.svg', mime: 'image/svg+xml' },
  { ext: '.mp4', mime: 'video/mp4' },
  { ext: '.webm', mime: 'video/webm' },
  { ext: '.wav', mime: 'audio/wav' },
  { ext: '.mp3', mime: 'audio/mpeg' },
  { ext: '.zip', mime: 'application/zip' },
  { ext: '.wasm', mime: 'application/wasm' },
  { ext: '.yaml', mime: 'application/yaml' },
];
