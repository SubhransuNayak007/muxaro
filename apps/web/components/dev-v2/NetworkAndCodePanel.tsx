'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import {
  analyzeIpv6Address,
  buildHexDumpRows,
  calculateIpv4Subnet,
  computeChmodFromMask,
  convertArbitraryBase,
  ipRangeToCidrs,
  splitIpv4Subnet,
} from '@/lib/dev/network-tools';
import {
  ASCII_CONTROL_NAMES,
  asciiCodesToText,
  binaryToText,
  buildUtmUrl,
  cleanTrackingUrl,
  decodeHtmlEntities,
  encodeHtmlEntities,
  formatOrMinifyCss,
  formatOrMinifyHtml,
  formatXml,
  generateBatchSqlInserts,
  generateGitignoreContent,
  GIT_COMMANDS_REFERENCE,
  HTTP_HEADERS_REFERENCE,
  HTTP_STATUS_REFERENCE,
  hexToText,
  MIME_TYPE_REFERENCE,
  morseToText,
  parseAndCompareSemver,
  parseGithubUrlInfo,
  parseUserAgentString,
  rot13Transform,
  textToAsciiCodes,
  textToBinary,
  textToHex,
  textToMorse,
  textToOctal,
  textToUnicodeEscapes,
  unicodeEscapesToText,
} from '@/lib/dev/code-tools';
import { base32Decode, base32Encode, bytesToBase64, base64ToBytes } from '@/lib/dev/crypto-tools';

export function NetworkWorkspacePanel({ mode = 'subnet' }: { mode?: string }) {
  const [cidr, setCidr] = useState('192.168.1.45/24');
  const [splitPrefix, setSplitPrefix] = useState(26);
  const [startIp, setStartIp] = useState('192.168.1.0');
  const [endIp, setEndIp] = useState('192.168.1.255');
  const [ipv6Input, setIpv6Input] = useState('2001:0db8:0000:0000:0000:0000:0000:0001/64');
  const [baseNum, setBaseNum] = useState('255');
  const [fromBase, setFromBase] = useState(10);
  const [toBase, setToBase] = useState(16);

  const subnet = useMemo(() => {
    try {
      return { ok: true as const, data: calculateIpv4Subnet(cidr) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Invalid CIDR' };
    }
  }, [cidr]);

  const splits = useMemo(() => {
    try {
      return { ok: true as const, list: splitIpv4Subnet(cidr, splitPrefix) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Cannot split' };
    }
  }, [cidr, splitPrefix]);

  const rangeCidrs = useMemo(() => {
    try {
      return { ok: true as const, list: ipRangeToCidrs(startIp, endIp) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Invalid IP range' };
    }
  }, [startIp, endIp]);

  const ipv6Info = useMemo(() => {
    try {
      return { ok: true as const, data: analyzeIpv6Address(ipv6Input) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : 'Invalid IPv6' };
    }
  }, [ipv6Input]);

  const baseConverted = useMemo(() => {
    try {
      return convertArbitraryBase(baseNum, fromBase, toBase);
    } catch (e) {
      return e instanceof Error ? e.message : 'Conversion error';
    }
  }, [baseNum, fromBase, toBase]);

  return (
    <div className="space-y-4">
      {(mode === 'subnet' || mode === 'split') && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={cidr}
              onChange={(e) => setCidr(e.target.value)}
              aria-label="IPv4 CIDR"
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
            />
            {mode === 'split' && (
              <input
                type="number"
                min={0}
                max={32}
                value={splitPrefix}
                onChange={(e) => setSplitPrefix(Number(e.target.value))}
                aria-label="Target split prefix"
                className="w-24 px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
              />
            )}
          </div>
          {subnet.ok ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
              {[
                ['Network', subnet.data.network],
                ['Broadcast', subnet.data.broadcast],
                ['Netmask', subnet.data.netmask],
                ['Wildcard', subnet.data.wildcard],
                ['First Host', subnet.data.firstHost],
                ['Last Host', subnet.data.lastHost],
                ['Usable Hosts', String(subnet.data.usableHosts)],
                ['Class / Scope', `${subnet.data.ipClass} (${subnet.data.isPrivate ? 'Private' : 'Public'})`],
                ['Integer', String(subnet.data.integer)],
                ['Hex', subnet.data.hex],
                ['Binary', subnet.data.binary],
                ['IPv6 Mapped', subnet.data.ipv6Mapped],
              ].map(([k, v]) => (
                <div key={k} className="p-3 rounded-xl bg-surface-elevated space-y-0.5">
                  <div className="text-[11px] text-content-tertiary">{k}</div>
                  <div className="font-mono font-semibold text-content break-all">{v}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-error">{subnet.error}</p>
          )}
          {mode === 'split' && splits.ok && (
            <div className="max-h-64 overflow-y-auto rounded-xl border border-line divide-y divide-line text-xs font-mono">
              {splits.list.map((s) => (
                <div key={s.network} className="px-3 py-2 flex flex-wrap justify-between gap-2">
                  <span className="text-brand font-semibold">{s.network}/{s.prefix}</span>
                  <span className="text-content-secondary">{s.firstHost} – {s.lastHost} ({s.usableHosts} hosts)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'range' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={startIp} onChange={(e) => setStartIp(e.target.value)} aria-label="Start IPv4" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content" />
            <input value={endIp} onChange={(e) => setEndIp(e.target.value)} aria-label="End IPv4" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content" />
          </div>
          {rangeCidrs.ok ? (
            <pre className="p-3 rounded-xl bg-base border border-line font-mono text-xs text-content">{rangeCidrs.list.join('\n')}</pre>
          ) : (
            <p className="text-xs text-error">{rangeCidrs.error}</p>
          )}
        </div>
      )}

      {mode === 'ipv6' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <input value={ipv6Input} onChange={(e) => setIpv6Input(e.target.value)} aria-label="IPv6 address" className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content" />
          {ipv6Info.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Compressed (RFC 5952)</div><div className="font-mono text-content">{ipv6Info.data.compressed}</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Expanded</div><div className="font-mono text-content break-all">{ipv6Info.data.expanded}</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Scope</div><div className="font-mono text-content">{ipv6Info.data.scope}</div></div>
            </div>
          ) : (
            <p className="text-xs text-error">{ipv6Info.error}</p>
          )}
        </div>
      )}

      {mode === 'base' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input value={baseNum} onChange={(e) => setBaseNum(e.target.value)} aria-label="Input number" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            <label className="flex items-center gap-2 text-content-secondary">From base <input type="number" min={2} max={36} value={fromBase} onChange={(e) => setFromBase(Number(e.target.value))} className="w-20 px-2 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
            <label className="flex items-center gap-2 text-content-secondary">To base <input type="number" min={2} max={36} value={toBase} onChange={(e) => setToBase(Number(e.target.value))} className="w-20 px-2 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
          </div>
          <div className="p-4 rounded-xl bg-surface-elevated font-mono text-sm font-semibold text-brand break-all">{baseConverted}</div>
        </div>
      )}
    </div>
  );
}

export function ChmodCalculatorPanel() {
  const [octal, setOctal] = useState('755');
  const parsed = useMemo(() => {
    try {
      return computeChmodFromMask(octal);
    } catch {
      return computeChmodFromMask('644');
    }
  }, [octal]);

  const toggleBit = (role: 0 | 1 | 2, bit: 4 | 2 | 1) => {
    const digits = parsed.octal.split('').map(Number);
    digits[role] ^= bit;
    setOctal(digits.join(''));
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <input
          value={octal}
          onChange={(e) => setOctal(e.target.value)}
          maxLength={4}
          aria-label="Octal permission mask"
          className="w-28 px-3 py-2 rounded-xl border border-line bg-base font-mono text-lg font-bold text-content"
        />
        <div className="font-mono text-sm text-brand font-semibold">{parsed.symbolic}</div>
        <div className="font-mono text-xs text-content-secondary">umask: {parsed.umaskSuggested}</div>
        <div className="font-mono text-xs text-content-tertiary">chmod {parsed.octal} target</div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs">
        {(
          [
            ['Owner', 0, parsed.flags.owner],
            ['Group', 1, parsed.flags.group],
            ['Other', 2, parsed.flags.other],
          ] as const
        ).map(([label, roleIdx, grp]) => (
          <div key={label} className="p-4 rounded-xl bg-surface-elevated space-y-2">
            <div className="font-semibold text-content">{label}</div>
            {(['r', 'w', 'x'] as const).map((k, bi) => {
              const bit = bi === 0 ? 4 : bi === 1 ? 2 : 1;
              return (
                <label key={k} className="flex items-center gap-2 text-content-secondary cursor-pointer">
                  <input type="checkbox" checked={grp[k]} onChange={() => toggleBit(roleIdx, bit)} />
                  {k === 'r' ? 'Read (4)' : k === 'w' ? 'Write (2)' : 'Execute (1)'}
                </label>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function HexViewerPanel() {
  const [bytes, setBytes] = useState<Uint8Array>(() => new TextEncoder().encode('MUXARO Zero-Upload Local Binary Viewer v2'));
  const [fileName, setFileName] = useState('sample.bin');
  const rows = useMemo(() => buildHexDumpRows(bytes, 4096), [bytes]);

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono text-content-secondary">{fileName} ({bytes.length} bytes — previewing first 4 KB)</span>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-medium cursor-pointer">
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          Open Any File
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setFileName(f.name);
                f.arrayBuffer().then((buf) => setBytes(new Uint8Array(buf))).catch(() => {});
              }
            }}
          />
        </label>
      </div>
      <div className="overflow-x-auto max-h-[420px] rounded-xl border border-line bg-base p-3 font-mono text-xs space-y-1">
        {rows.map((r) => (
          <div key={r.offset} className="grid grid-cols-[90px_1fr_140px] gap-4">
            <span className="text-brand">{r.offset}</span>
            <span className="text-content-secondary">{r.hexBytes.join(' ')}</span>
            <span className="text-content">{r.ascii}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EncodingSuitePanel({ mode = 'base64' }: { mode?: string }) {
  const [input, setInput] = useState(
    mode === 'url-clean' || mode === 'utm-build'
      ? 'https://muxaro.app/tools?q=pdf&utm_source=newsletter&fbclid=12345'
      : 'MUXARO Local Tools'
  );
  const [output, setOutput] = useState('');
  const [utmSource, setUtmSource] = useState('github');
  const [utmMedium, setUtmMedium] = useState('social');
  const [utmCampaign, setUtmCampaign] = useState('launch');

  const runTransform = (dir: 'encode' | 'decode') => {
    try {
      if (mode === 'url-clean') {
        const cleaned = cleanTrackingUrl(input);
        setOutput(JSON.stringify(cleaned, null, 2));
      } else if (mode === 'utm-build') {
        setOutput(buildUtmUrl(input, { source: utmSource, medium: utmMedium, campaign: utmCampaign }));
      } else if (mode === 'url-encode') {
        setOutput(dir === 'encode' ? encodeURIComponent(input) : decodeURIComponent(input));
      } else if (mode === 'base64') {
        setOutput(
          dir === 'encode'
            ? bytesToBase64(new TextEncoder().encode(input))
            : new TextDecoder().decode(base64ToBytes(input))
        );
      } else if (mode === 'base32') {
        setOutput(
          dir === 'encode'
            ? base32Encode(new TextEncoder().encode(input))
            : new TextDecoder().decode(base32Decode(input))
        );
      } else if (mode === 'html-ent') {
        setOutput(dir === 'encode' ? encodeHtmlEntities(input) : decodeHtmlEntities(input));
      } else if (mode === 'hex') {
        setOutput(dir === 'encode' ? textToHex(input) : hexToText(input));
      } else if (mode === 'binary') {
        setOutput(dir === 'encode' ? textToBinary(input) : binaryToText(input));
      } else if (mode === 'ascii') {
        setOutput(dir === 'encode' ? textToAsciiCodes(input) : asciiCodesToText(input));
      } else if (mode === 'octal') {
        setOutput(textToOctal(input));
      } else if (mode === 'unicode') {
        setOutput(dir === 'encode' ? textToUnicodeEscapes(input) : unicodeEscapesToText(input));
      } else if (mode === 'rot13') {
        setOutput(rot13Transform(input));
      } else if (mode === 'morse') {
        setOutput(dir === 'encode' ? textToMorse(input) : morseToText(input));
      }
    } catch (e) {
      setOutput(e instanceof Error ? e.message : 'Transform failed.');
    }
  };

  useEffect(() => {
    runTransform('encode');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, input, utmSource, utmMedium, utmCampaign]);

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
      {mode === 'utm-build' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <input value={utmSource} onChange={(e) => setUtmSource(e.target.value)} placeholder="utm_source" className="px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
          <input value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} placeholder="utm_medium" className="px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
          <input value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} placeholder="utm_campaign" className="px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => runTransform('encode')} className="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-medium">Encode / Clean</button>
        <button type="button" onClick={() => runTransform('decode')} className="px-3.5 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs text-content">Decode</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={6} className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
        <textarea readOnly value={output} rows={6} className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
      </div>
    </div>
  );
}

export function CodeFormatterPanel({ mode = 'xml' }: { mode?: string }) {
  const [input, setInput] = useState(
    mode.startsWith('html')
      ? '<section class="card"><h1>MUXARO</h1><p>Zero-upload workspace</p></section>'
      : mode.startsWith('css')
        ? '.card { padding: 16px; border-radius: 12px; color: #fff; }'
        : mode === 'sql-insert'
          ? '101, Maya, active\n102, Liam, pending\n103, Sofia, active'
          : mode === 'sql-in'
            ? 'id_101\nid_102\nid_103'
            : 'SELECT id, title FROM tools WHERE local = true ORDER BY title;'
  );
  const [sqlTable, setSqlTable] = useState('users');
  const [sqlCols, setSqlCols] = useState('id, name, status');
  const [sqlDialect, setSqlDialect] = useState<'postgres' | 'mysql' | 'sqlite' | 'mssql'>('postgres');
  const [minify, setMinify] = useState(mode.endsWith('-min'));

  const output = useMemo(() => {
    if (mode === 'xml') {
      const res = formatXml(input, minify);
      return res.valid ? res.formatted : `Error: ${res.error}`;
    }
    if (mode.startsWith('html')) return formatOrMinifyHtml(input, minify);
    if (mode.startsWith('css')) return formatOrMinifyCss(input, minify);
    if (mode === 'sql-insert') {
      return generateBatchSqlInserts({
        tableName: sqlTable,
        columns: sqlCols.split(',').map((c) => c.trim()),
        rawRows: input,
        dialect: sqlDialect,
      });
    }
    if (mode === 'sql-in') {
      const items = input.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
      return `WHERE id IN (\n  ${items.map((x) => `'${x.replace(/'/g, "''")}'`).join(', ')}\n)`;
    }
    if (minify) return input.replace(/\s+/g, ' ').trim();
    return input.replace(/\b(SELECT|FROM|WHERE|JOIN|LEFT JOIN|GROUP BY|ORDER BY|LIMIT)\b/gi, '\n$1').trim();
  }, [input, mode, minify, sqlTable, sqlCols, sqlDialect]);

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
      {mode === 'sql-insert' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <input value={sqlTable} onChange={(e) => setSqlTable(e.target.value)} placeholder="Table name" className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          <input value={sqlCols} onChange={(e) => setSqlCols(e.target.value)} placeholder="Columns (comma separated)" className="px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          <select value={sqlDialect} onChange={(e) => setSqlDialect(e.target.value as typeof sqlDialect)} className="px-3 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            <option value="postgres">PostgreSQL</option>
            <option value="mysql">MySQL</option>
            <option value="sqlite">SQLite</option>
            <option value="mssql">SQL Server</option>
          </select>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setMinify(false)} className={`px-3 py-1.5 rounded-xl text-xs font-medium border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${!minify ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>Beautify</button>
          <button type="button" onClick={() => setMinify(true)} className={`px-3 py-1.5 rounded-xl text-xs font-medium border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${minify ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>Minify</button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={10} className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
        <textarea readOnly value={output} rows={10} className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
      </div>
    </div>
  );
}

export function SandboxPlaygroundPanel({ mode = 'all' }: { mode?: string }) {
  const [html, setHtml] = useState('<div class="card">\n  <h2>Sandboxed Preview</h2>\n  <button id="btn">Run JS Counter</button>\n  <span id="out">0</span>\n</div>');
  const [css, setCss] = useState('body { font-family: system-ui; color: #f4f4f5; background: #111827; padding: 20px; }\n.card { border: 1px solid #374151; border-radius: 12px; padding: 16px; }\nbutton { background: #3b82f6; color: #fff; border: 0; padding: 8px 12px; border-radius: 8px; cursor: pointer; }');
  const [js, setJs] = useState('let count = 0;\ndocument.getElementById("btn")?.addEventListener("click", () => {\n  count += 1;\n  document.getElementById("out").textContent = String(count);\n  console.log("Clicked:", count);\n});');
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'MUXARO_SANDBOX_LOG') {
        setLogs((prev) => [...prev.slice(-20), String(e.data.msg)]);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const srcDoc = useMemo(() => {
    const bodyHtml = mode === 'js' ? '<p style="font-family:monospace;color:#e5e7eb">Check console logs below.</p>' : html;
    return `<!doctype html><html><head><style>${css}</style></head><body>${bodyHtml}<script>
      console.log = (...args) => parent.postMessage({ type: 'MUXARO_SANDBOX_LOG', msg: args.map(String).join(' ') }, '*');
      try { ${js} } catch (e) { console.log('Error:', e.message); }
    </script></body></html>`;
  }, [html, css, js, mode]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {mode !== 'js' && (
          <textarea value={html} onChange={(e) => setHtml(e.target.value)} rows={8} aria-label="HTML code" className="rounded-2xl border border-line bg-surface p-3 font-mono text-xs text-content" />
        )}
        <textarea value={css} onChange={(e) => setCss(e.target.value)} rows={8} aria-label="CSS code" className="rounded-2xl border border-line bg-surface p-3 font-mono text-xs text-content" />
        {mode !== 'css' && (
          <textarea value={js} onChange={(e) => setJs(e.target.value)} rows={8} aria-label="JavaScript code" className="rounded-2xl border border-line bg-surface p-3 font-mono text-xs text-content" />
        )}
      </div>
      <iframe
        title="Locked code sandbox"
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="w-full h-56 rounded-2xl border border-line bg-base"
      />
      {logs.length > 0 && (
        <pre className="p-3 rounded-xl border border-line bg-surface font-mono text-xs text-content-secondary">{logs.join('\n')}</pre>
      )}
    </div>
  );
}

const REGEX_PRESETS: ReadonlyArray<{ label: string; pattern: string }> = [
  { label: 'Email', pattern: '([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})' },
  { label: 'URL', pattern: 'https?:\\/\\/[^\\s/$.?#].[^\\s]*' },
  { label: 'IPv4', pattern: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b' },
  { label: 'UUID v4', pattern: '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}' },
  { label: 'SemVer', pattern: '\\bv?(\\d+)\\.(\\d+)\\.(\\d+)(?:-[0-9A-Za-z-.]+)?\\b' },
  { label: 'ISO Date', pattern: '\\b\\d{4}-\\d{2}-\\d{2}\\b' },
  { label: 'Hex Color', pattern: '#(?:[0-9a-fA-F]{3}){1,2}\\b' },
  { label: 'JWT', pattern: 'eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+' },
];

export function RegexAndGitReferencePanel({ panel, mode = 'test' }: { panel: 'regex' | 'git' | 'reference'; mode?: string }) {
  const [pattern, setPattern] = useState('([a-zA-Z0-9._-]+)@([a-zA-Z0-9.-]+)');
  const [flags, setFlags] = useState('g');
  const [replaceTmpl, setReplaceTmpl] = useState('$1 [at] $2');
  const [sampleText, setSampleText] = useState('Reach ops@muxaro.app or privacy@muxaro.app anytime.');
  const [stacks, setStacks] = useState<string[]>(['node', 'macos', 'ide']);
  const [v1, setV1] = useState('1.4.2');
  const [v2, setV2] = useState('1.5.0-beta.1');
  const [ghUrl, setGhUrl] = useState('https://github.com/vercel/next.js/blob/canary/package.json');
  const [commitType, setCommitType] = useState('feat');
  const [commitScope, setCommitScope] = useState('pdf');
  const [commitSummary, setCommitSummary] = useState('add Bates numbering stamps cleanly');
  const [commitBreaking, setCommitBreaking] = useState(false);
  const [ticketId, setTicketId] = useState('MX-204');
  const [branchTitle, setBranchTitle] = useState('Add offline Bates numbering');
  const [uaInput, setUaInput] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.userAgent : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
  );
  const [refFilter, setRefFilter] = useState('');
  const [lastKey, setLastKey] = useState<{ key: string; code: string; mods: string } | null>(null);

  useEffect(() => {
    if (panel !== 'reference' || mode !== 'keyboard') return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      const mods = [e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', e.metaKey && 'Meta'].filter(Boolean).join('+');
      setLastKey({ key: e.key, code: e.code, mods: mods || 'None' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, mode]);

  if (panel === 'regex') {
    type RichMatch = { match: string; index: number; end: number; groups: string[]; named?: Record<string, string> };
    let matches: RichMatch[] = [];
    let splitParts: string[] = [];
    let replacedOut = '';
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let err = '';
    try {
      const re = new RegExp(pattern, flags);
      if (mode === 'split') {
        splitParts = sampleText.split(re);
      } else {
        const iterFlags = flags.includes('g') ? flags : `${flags}g`;
        matches = Array.from(sampleText.matchAll(new RegExp(pattern, iterFlags)), (m) => ({
          match: m[0],
          index: m.index ?? 0,
          end: (m.index ?? 0) + m[0].length,
          groups: m.slice(1),
          named: m.groups,
        }));
        replacedOut = sampleText.replace(re, replaceTmpl);
      }
    } catch (e) {
      err = e instanceof Error ? e.message : 'Invalid pattern';
    }

    const highlightParts = (() => {
      if (err || matches.length === 0) return null;
      const nodes: Array<{ text: string; hitIdx: number }> = [];
      let cursor = 0;
      matches.forEach((m, idx) => {
        if (m.index > cursor) nodes.push({ text: sampleText.slice(cursor, m.index), hitIdx: -1 });
        if (m.end > m.index) nodes.push({ text: sampleText.slice(m.index, m.end), hitIdx: idx });
        cursor = Math.max(cursor, m.end);
      });
      if (cursor < sampleText.length) nodes.push({ text: sampleText.slice(cursor), hitIdx: -1 });
      return nodes;
    })();

    const toggleFlag = (f: string) =>
      setFlags((prev) => (prev.includes(f) ? prev.replace(f, '') : `${prev}${f}`));

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {REGEX_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setPattern(p.pattern)}
              className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <input value={pattern} onChange={(e) => setPattern(e.target.value)} aria-label="Regex pattern" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          <div className="flex items-center gap-1">
            {(['g', 'i', 'm', 's', 'u'] as const).map((fl) => (
              <button
                key={fl}
                type="button"
                onClick={() => toggleFlag(fl)}
                aria-label={`Toggle regex flag ${fl}`}
                className={`w-7 h-8 rounded-lg font-mono font-semibold border ${flags.includes(fl) ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}
              >
                {fl}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <span className="text-content-tertiary mr-1">Tokens:</span>
          {['\\d+', '\\w+', '\\b', '(?<name>)', '(?:)', '(?=)'].map((tok) => (
            <button key={tok} type="button" onClick={() => setPattern((p) => `${p}${tok}`)} className="px-2 py-0.5 rounded border border-line bg-surface-elevated text-content-secondary hover:text-content">
              {tok}
            </button>
          ))}
        </div>
        <textarea value={sampleText} onChange={(e) => setSampleText(e.target.value)} rows={4} className="w-full rounded-xl border border-line bg-base p-3 font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
        {err ? (
          <p className="text-error font-mono">{err}</p>
        ) : (
          <div className="space-y-3">
            {highlightParts && mode !== 'escape' && mode !== 'split' && (
              <div className="p-3.5 rounded-xl border border-line bg-base font-mono leading-relaxed whitespace-pre-wrap break-all">
                {highlightParts.map((part, idx) =>
                  part.hitIdx >= 0 ? (
                    <mark
                      key={idx}
                      className={`px-1 rounded ${part.hitIdx % 2 === 0 ? 'bg-brand/25 text-content ring-1 ring-brand/50' : 'bg-emerald-500/25 text-content ring-1 ring-emerald-500/50'}`}
                    >
                      {part.text}
                    </mark>
                  ) : (
                    <span key={idx}>{part.text}</span>
                  )
                )}
              </div>
            )}

            {mode === 'escape' || mode === 'split' || mode === 'extract' ? (
              <pre className="p-3 rounded-xl bg-surface-elevated font-mono text-content overflow-auto">
                {mode === 'escape'
                  ? escaped
                  : mode === 'split'
                    ? JSON.stringify(splitParts, null, 2)
                    : matches.map((m) => m.groups[0] ?? m.match).join('\n')}
              </pre>
            ) : (
              <>
                <div className="rounded-xl border border-line overflow-x-auto">
                  <table className="w-full text-left border-collapse font-mono">
                    <thead className="bg-surface-elevated border-b border-line text-content-secondary">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Range</th>
                        <th className="px-3 py-2">Full Match</th>
                        <th className="px-3 py-2">Capture Groups</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {matches.slice(0, 40).map((m, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-content-tertiary">{idx + 1}</td>
                          <td className="px-3 py-2 text-content-secondary">{m.index}..{m.end}</td>
                          <td className="px-3 py-2 text-brand font-semibold">{m.match}</td>
                          <td className="px-3 py-2 text-content-secondary">{m.groups.length > 0 ? m.groups.map((g, gi) => `$${gi + 1}=${JSON.stringify(g)}`).join(' | ') : '—'}</td>
                        </tr>
                      ))}
                      {matches.length === 0 && (
                        <tr><td colSpan={4} className="px-3 py-3 text-content-tertiary">No matches found in sample text.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-2">
                  <label className="flex items-center gap-2 text-content-secondary">
                    <span>Substitution Template ($&amp;, $1, $2):</span>
                    <input value={replaceTmpl} onChange={(e) => setReplaceTmpl(e.target.value)} className="flex-1 px-2.5 py-1 rounded-lg border border-line bg-base font-mono text-content" />
                  </label>
                  <pre className="p-2.5 rounded-lg bg-base font-mono text-content whitespace-pre-wrap">{replacedOut}</pre>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  if (panel === 'git') {
    const sv = parseAndCompareSemver(v1, v2);
    const gh = parseGithubUrlInfo(ghUrl);
    const branchSlug = `${commitType === 'fix' ? 'fix' : 'feat'}/${ticketId ? `${ticketId.toLowerCase()}-` : ''}${branchTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`;
    const commitMsg = `${commitType}${commitScope.trim() ? `(${commitScope.trim()})` : ''}${commitBreaking ? '!' : ''}: ${commitSummary.trim()}`;

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        {mode === 'gitignore' && (
          <>
            <div className="flex flex-wrap gap-2">
              {['node', 'python', 'go', 'rust', 'macos', 'windows', 'ide'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStacks((prev) => (prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]))}
                  className={`px-3 py-1 rounded-lg font-mono border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${stacks.includes(st) ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}
                >
                  {st}
                </button>
              ))}
            </div>
            <textarea readOnly rows={10} value={generateGitignoreContent(stacks)} className="w-full rounded-xl border border-line bg-base p-3 font-mono text-content" />
          </>
        )}
        {mode === 'semver' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <input value={v1} onChange={(e) => setV1(e.target.value)} aria-label="SemVer 1" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
              <input value={v2} onChange={(e) => setV2(e.target.value)} aria-label="SemVer 2" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            </div>
            <pre className="p-3 rounded-xl bg-surface-elevated font-mono text-content">{JSON.stringify(sv, null, 2)}</pre>
          </div>
        )}
        {mode === 'github' && (
          <div className="space-y-3">
            <input value={ghUrl} onChange={(e) => setGhUrl(e.target.value)} aria-label="GitHub URL" className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            <pre className="p-3 rounded-xl bg-surface-elevated font-mono text-content">{JSON.stringify(gh, null, 2)}</pre>
          </div>
        )}
        {(mode === 'commit' || mode === 'branch') && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={commitType} onChange={(e) => setCommitType(e.target.value)} className="px-3 py-2 rounded-xl border border-line bg-base text-content">
                {['feat', 'fix', 'docs', 'refactor', 'perf', 'test', 'chore'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              {mode === 'commit' ? (
                <>
                  <input value={commitScope} onChange={(e) => setCommitScope(e.target.value)} placeholder="Scope (e.g. pdf)" className="px-3 py-2 rounded-xl border border-line bg-base text-content" />
                  <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-base text-content-secondary">
                    <input type="checkbox" checked={commitBreaking} onChange={(e) => setCommitBreaking(e.target.checked)} />
                    Breaking change (!)
                  </label>
                </>
              ) : (
                <>
                  <input value={ticketId} onChange={(e) => setTicketId(e.target.value)} placeholder="Ticket ID" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
                  <input value={branchTitle} onChange={(e) => setBranchTitle(e.target.value)} placeholder="Feature summary" className="px-3 py-2 rounded-xl border border-line bg-base text-content" />
                </>
              )}
            </div>
            {mode === 'commit' && (
              <input value={commitSummary} onChange={(e) => setCommitSummary(e.target.value)} placeholder="Commit summary" className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content" />
            )}
            <pre className="p-3 rounded-xl bg-surface-elevated font-mono text-brand font-semibold">
              {mode === 'commit' ? `git commit -m ${JSON.stringify(commitMsg)}` : `git checkout -b ${branchSlug}`}
            </pre>
          </div>
        )}
      </div>
    );
  }

  const uaSummary = parseUserAgentString(uaInput);
  const asciiRows = Array.from({ length: 128 }, (_, code) => ({
    dec: code,
    hex: code.toString(16).padStart(2, '0').toUpperCase(),
    oct: code.toString(8).padStart(3, '0'),
    bin: code.toString(2).padStart(7, '0'),
    ch: code < 32 ? ASCII_CONTROL_NAMES[code] : code === 32 ? 'SPACE' : code === 127 ? 'DEL' : String.fromCharCode(code),
  }));
  const needle = refFilter.trim().toLowerCase();

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-3 text-xs">
      {(mode === 'http-status' || mode === 'mime' || mode === 'headers' || mode === 'git' || mode === 'ascii') && (
        <input
          type="search"
          value={refFilter}
          onChange={(e) => setRefFilter(e.target.value)}
          placeholder="Filter table..."
          className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
      )}
      {mode === 'http-status' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {HTTP_STATUS_REFERENCE.filter((s) => !needle || `${s.code} ${s.title} ${s.summary}`.toLowerCase().includes(needle)).map((s) => (
            <div key={s.code} className="p-2.5 rounded-xl bg-surface-elevated flex items-baseline gap-2">
              <span className="font-mono font-bold text-brand">{s.code}</span>
              <span className="font-semibold text-content">{s.title}</span>
              <span className="text-content-tertiary truncate">{s.summary}</span>
            </div>
          ))}
        </div>
      )}
      {mode === 'mime' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
          {MIME_TYPE_REFERENCE.filter((m) => !needle || `${m.ext} ${m.mime}`.toLowerCase().includes(needle)).map((m) => (
            <div key={m.ext} className="p-2.5 rounded-xl bg-surface-elevated flex justify-between">
              <span className="text-brand">{m.ext}</span>
              <span className="text-content-secondary">{m.mime}</span>
            </div>
          ))}
        </div>
      )}
      {mode === 'headers' && (
        <div className="space-y-2">
          {HTTP_HEADERS_REFERENCE.filter((h) => !needle || `${h.header} ${h.category} ${h.summary}`.toLowerCase().includes(needle)).map((h) => (
            <div key={h.header} className="p-3 rounded-xl bg-surface-elevated flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-mono font-semibold text-brand">{h.header}</span>
              <span className="text-content-secondary flex-1">{h.summary}</span>
              <span className="px-2 py-0.5 rounded bg-surface border border-line text-[10px] text-content-tertiary">{h.category}</span>
            </div>
          ))}
        </div>
      )}
      {mode === 'git' && (
        <div className="space-y-2">
          {GIT_COMMANDS_REFERENCE.filter((g) => !needle || `${g.title} ${g.command} ${g.note}`.toLowerCase().includes(needle)).map((g) => (
            <div key={g.command} className="p-3 rounded-xl bg-surface-elevated space-y-1">
              <div className="font-semibold text-content">{g.title}</div>
              <div className="font-mono text-brand">{g.command}</div>
              <div className="text-content-tertiary">{g.note}</div>
            </div>
          ))}
        </div>
      )}
      {mode === 'ascii' && (
        <div className="max-h-96 overflow-auto grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          {asciiRows.filter((r) => !needle || `${r.dec} ${r.hex} ${r.ch}`.toLowerCase().includes(needle)).map((r) => (
            <div key={r.dec} className="p-2 rounded-lg bg-surface-elevated flex justify-between">
              <span className="text-brand font-bold">{r.ch}</span>
              <span className="text-content-secondary">{r.dec} | 0x{r.hex}</span>
            </div>
          ))}
        </div>
      )}
      {mode === 'keyboard' && (
        <div className="p-6 rounded-xl bg-surface-elevated text-center space-y-2">
          <div className="text-content-secondary">Press any key to inspect its DOM KeyboardEvent metadata</div>
          {lastKey && (
            <div className="font-mono text-lg text-brand font-bold">
              key: {lastKey.key} | code: {lastKey.code} | modifiers: {lastKey.mods}
            </div>
          )}
        </div>
      )}
      {mode === 'ua' && (
        <div className="space-y-3">
          <textarea
            value={uaInput}
            onChange={(e) => setUaInput(e.target.value)}
            rows={3}
            aria-label="User-Agent string to parse"
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Browser</div><div className="font-bold text-brand">{uaSummary.browser}</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Engine</div><div className="font-bold text-content">{uaSummary.engine}</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">OS</div><div className="font-bold text-content">{uaSummary.os}</div></div>
            <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Device</div><div className="font-bold text-content">{uaSummary.device}</div></div>
          </div>
        </div>
      )}
    </div>
  );
}
