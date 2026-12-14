'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Archive,
  ArrowLeft,
  Binary,
  Calendar,
  Code2,
  Copy,
  Download,
  FileCheck2,
  KeyRound,
  QrCode,
  Scale,
  ShieldCheck,
  Type,
  Upload,
} from 'lucide-react';
import { formatBytes } from '@/lib/formatters';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import {
  computeBufferHashes,
  computeTextStats,
  convertTextCase,
  convertUnitValue,
  createZipArchive,
  csvToJsonSafe,
  decodeJwtLocal,
  detectFileSignature,
  diffTextLines,
  explainCronExpression,
  extractEmailsAndUrls,
  formatJsonSafe,
  formatSqlBasic,
  generateCode128Svg,
  generateSecurePassword,
  jsonToCsvSafe,
  safeExtractZipEntries,
  type CaseKind,
} from '@/lib/utilities/utility-engine';

export type UtilitySuiteSlug =
  | 'text-suite'
  | 'dev-suite'
  | 'archive-suite'
  | 'productivity-suite';

const SUITES: Array<{ slug: UtilitySuiteSlug; label: string }> = [
  { slug: 'text-suite', label: 'Text & Diff' },
  { slug: 'dev-suite', label: 'Developer & JSON' },
  { slug: 'archive-suite', label: 'Files & Archives' },
  { slug: 'productivity-suite', label: 'QR, Barcode & Units' },
];

export default function UtilityStudioWorkspace({
  initialSuite = 'text-suite',
}: {
  initialSuite?: UtilitySuiteSlug;
}) {
  const { setArtifactFromBlob } = useOpenedArtifact();
  const [suite, setSuite] = useState<UtilitySuiteSlug>(initialSuite);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Text suite
  const [textInput, setTextInput] = useState('Paste text here to analyze words, clean duplicates, convert casing, extract links, or diff.');
  const [textRight, setTextRight] = useState('');
  const [diffRows, setDiffRows] = useState<Array<{ type: 'same' | 'added' | 'removed'; text: string }>>([]);

  // Developer suite
  const [devTab, setDevTab] = useState<'json' | 'encode' | 'jwt' | 'regex' | 'cron'>('json');
  const [devInput, setDevInput] = useState('{"product":"MUXARO","localFirst":true,"tools":["pdf","video","audio","image"]}');
  const [devOutput, setDevOutput] = useState('');
  const [regexPattern, setRegexPattern] = useState('\\b[a-z]{5,}\\b');
  const [regexFlags, setRegexFlags] = useState('gi');
  const [cronInput, setCronInput] = useState('*/15 * * * *');

  // Archive & File suite
  const [archiveFiles, setArchiveFiles] = useState<File[]>([]);
  const [extractedEntries, setExtractedEntries] = useState<Array<{ name: string; sizeBytes: number; blob: Blob; url: string }>>([]);
  const [blockedPaths, setBlockedPaths] = useState<string[]>([]);
  const extractedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const nextUrls = extractedEntries.map((e) => e.url);
    for (const prevUrl of extractedUrlsRef.current) {
      if (!nextUrls.includes(prevUrl)) URL.revokeObjectURL(prevUrl);
    }
    extractedUrlsRef.current = nextUrls;
  }, [extractedEntries]);

  useEffect(() => {
    return () => {
      for (const u of extractedUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      extractedUrlsRef.current = [];
    };
  }, []);
  const [inspectedSig, setInspectedSig] = useState<string>('');
  const [hashes, setHashes] = useState<Record<string, string> | null>(null);
  const [dupCount, setDupCount] = useState<number>(0);

  // Productivity suite
  const [qrInput, setQrInput] = useState('https://muxaro.app');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [decodedQr, setDecodedQr] = useState<string>('');
  const [barcodeText, setBarcodeText] = useState('MUXARO-2026');
  const [pwLen, setPwLen] = useState(18);
  const [generatedPw, setGeneratedPw] = useState('');
  const [unitCat, setUnitCat] = useState<'length' | 'mass' | 'data' | 'temp'>('data');
  const [unitVal, setUnitVal] = useState<number>(1024);
  const [unitFrom, setUnitFrom] = useState<string>('MB');
  const [unitTo, setUnitTo] = useState<string>('GB');
  const [dateA, setDateA] = useState<string>('2026-01-01');
  const [dateB, setDateB] = useState<string>('2026-12-31');

  const stats = computeTextStats(textInput);

  const copyOut = (value: string) => {
    void navigator.clipboard?.writeText(value);
    setNotice('Copied to clipboard locally.');
    setTimeout(() => setNotice(null), 1500);
  };

  const handleZipCreate = async () => {
    setErrorMsg(null);
    if (!archiveFiles.length) return;
    const blob = await createZipArchive(archiveFiles);
    setArtifactFromBlob(blob, 'muxaro-bundle.zip', 'document', '/tools/utilities/archive-suite');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'muxaro-bundle.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`Packed ${archiveFiles.length} files (${formatBytes(blob.size)})`);
  };

  const handleSafeUnzip = async (file: File) => {
    setErrorMsg(null);
    try {
      const res = await safeExtractZipEntries(file);
      setExtractedEntries(
        res.entries.map((entry) => ({
          ...entry,
          url: URL.createObjectURL(entry.blob),
        }))
      );
      setBlockedPaths(res.blockedEntries);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed extracting archive safely.');
    }
  };

  const handleInspectBinary = async (files: FileList | null) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    setArchiveFiles(list);
    setErrorMsg(null);
    const first = list[0];
    const headBuf = await first.slice(0, 64).arrayBuffer();
    setInspectedSig(detectFileSignature(new Uint8Array(headBuf)));
    const MAX_HASH_BYTES = 150 * 1024 * 1024;
    if (first.size > MAX_HASH_BYTES) {
      setHashes(null);
      setDupCount(0);
      setErrorMsg(`"${first.name}" (${formatBytes(first.size)}) exceeds the 150 MB in-browser SHA-256 hash limit.`);
      return;
    }
    const buf = await first.arrayBuffer();
    setHashes(await computeBufferHashes(buf));
    if (list.length > 1) {
      const seenHashes = new Set<string>();
      let dups = 0;
      for (const f of list) {
        if (f.size > MAX_HASH_BYTES) continue;
        const d = await computeBufferHashes(await f.arrayBuffer());
        if (seenHashes.has(d['SHA-256'])) dups += 1;
        seenHashes.add(d['SHA-256']);
      }
      setDupCount(dups);
    } else {
      setDupCount(0);
    }
  };

  const handleGenerateQr = async () => {
    setErrorMsg(null);
    try {
      const svg = await QRCode.toString(qrInput || 'https://muxaro.app', { type: 'svg', margin: 2 });
      setQrSvg(svg);
    } catch (e: any) {
      setErrorMsg(e?.message || 'QR generation failed');
    }
  };

  const handleScanQrImage = async (file: File) => {
    setErrorMsg(null);
    const bmp = await createImageBitmap(file);
    try {
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const cx = c.getContext('2d')!;
      cx.drawImage(bmp, 0, 0);
      const data = cx.getImageData(0, 0, c.width, c.height);
      const res = jsQR(data.data, data.width, data.height);
      setDecodedQr(res?.data || 'No QR code detected in image.');
    } finally {
      bmp.close();
    }
  };

  const daysDiff = Math.round(
    (new Date(dateB).getTime() - new Date(dateA).getTime()) / (1000 * 60 * 60 * 24)
  );

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-content-secondary">
            <Link href="/tools" className="inline-flex items-center gap-1 hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>All tools</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span>Utilities</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-content tracking-[-0.03em]">
            Developer, Text &amp; Archive Studio
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary">
            Format JSON, decode JWTs, diff text, inspect ZIP archives, and generate QR codes in memory.
          </p>
        </div>
        {notice && (
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
            {notice}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Utility suites">
        {SUITES.map((s) => (
          <button
            key={s.slug}
            type="button"
            role="tab"
            aria-selected={suite === s.slug}
            onClick={() => {
              setSuite(s.slug);
              setErrorMsg(null);
            }}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              suite === s.slug
                ? 'bg-content text-base border-content'
                : 'bg-surface border-line text-content-secondary hover:text-content'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl bg-error-bg text-error text-xs">
          {errorMsg}
        </div>
      )}

      {/* TEXT SUITE */}
      {suite === 'text-suite' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap gap-3 text-xs font-mono text-content-secondary">
            <span>Words: <strong className="text-content">{stats.words}</strong></span>
            <span>Chars: <strong className="text-content">{stats.characters}</strong></span>
            <span>Sentences: <strong className="text-content">{stats.sentences}</strong></span>
            <span>Lines: <strong className="text-content">{stats.lines}</strong></span>
            <span>Read time: <strong className="text-content">{stats.readingTimeMin}m</strong></span>
          </div>

          <textarea
            rows={6}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            aria-label="Primary text input"
            className="w-full rounded-xl border border-line bg-surface-elevated p-3.5 text-sm text-content font-mono"
          />

          <div className="flex flex-wrap gap-2 text-xs">
            {(['upper', 'lower', 'title', 'sentence', 'camel', 'snake', 'kebab'] as CaseKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setTextInput((t) => convertTextCase(t, kind))}
                className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated hover:border-line-hover font-medium text-content"
              >
                {kind}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setTextInput((t) =>
                  Array.from(new Set(t.split(/\r?\n/))).join('\n')
                )
              }
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated hover:border-line-hover font-medium"
            >
              Dedupe Lines
            </button>
            <button
              type="button"
              onClick={() =>
                setTextInput((t) => t.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n'))
              }
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated hover:border-line-hover font-medium"
            >
              Sort A-Z
            </button>
            <button
              type="button"
              onClick={() => {
                const res = extractEmailsAndUrls(textInput);
                setTextRight([...res.emails, ...res.urls].join('\n') || 'No emails or URLs detected.');
              }}
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated hover:border-line-hover font-medium"
            >
              Extract Emails &amp; URLs
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-line">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-content">Comparison / Extracted Output</span>
              <button
                type="button"
                onClick={() => setDiffRows(diffTextLines(textInput, textRight))}
                className="px-3 py-1 rounded-lg bg-brand text-brand-fg font-semibold"
              >
                Run Line Diff
              </button>
            </div>
            <textarea
              rows={4}
              value={textRight}
              onChange={(e) => setTextRight(e.target.value)}
              placeholder="Paste comparison text here to diff lines..."
              className="w-full rounded-xl border border-line bg-surface-elevated p-3 text-xs font-mono text-content"
            />
            {diffRows.length > 0 && (
              <div className="rounded-xl border border-line bg-surface-elevated p-3 max-h-48 overflow-y-auto font-mono text-xs space-y-0.5">
                {diffRows.map((row, idx) => (
                  <div
                    key={idx}
                    className={
                      row.type === 'added'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : row.type === 'removed'
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-content-secondary'
                    }
                  >
                    {row.type === 'added' ? '+ ' : row.type === 'removed' ? '- ' : '  '}
                    {row.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DEVELOPER SUITE */}
      {suite === 'dev-suite' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {(['json', 'encode', 'jwt', 'regex', 'cron'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setDevTab(t);
                  setErrorMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg border font-semibold ${
                  devTab === t ? 'bg-content text-base border-content' : 'bg-surface-elevated border-line text-content-secondary'
                }`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>

          {devTab === 'cron' ? (
            <div className="space-y-3 text-xs">
              <input
                type="text"
                value={cronInput}
                onChange={(e) => setCronInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface-elevated font-mono text-sm"
              />
              <div className="p-3.5 rounded-xl border border-line bg-surface-elevated text-content font-medium">
                {explainCronExpression(cronInput)}
              </div>
            </div>
          ) : (
            <>
              <textarea
                rows={5}
                value={devInput}
                onChange={(e) => setDevInput(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-elevated p-3.5 text-xs font-mono text-content"
              />
              <div className="flex flex-wrap gap-2 text-xs">
                {devTab === 'json' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const res = formatJsonSafe(devInput);
                        if (res.ok) setDevOutput(res.formatted);
                        else setErrorMsg(res.error);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold"
                    >
                      Format JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = formatJsonSafe(devInput);
                        if (res.ok) setDevOutput(res.minified);
                        else setErrorMsg(res.error);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      Minify JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          setDevOutput(jsonToCsvSafe(devInput));
                        } catch (e: any) {
                          setErrorMsg(e?.message || 'JSON to CSV failed');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      JSON to CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevOutput(JSON.stringify(csvToJsonSafe(devInput), null, 2))}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      CSV to JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevOutput(formatSqlBasic(devInput))}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      Format SQL
                    </button>
                  </>
                )}

                {devTab === 'encode' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const bytes = new TextEncoder().encode(devInput);
                        setDevOutput(btoa(String.fromCharCode(...Array.from(bytes))));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold"
                    >
                      Base64 Encode
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const bin = atob(devInput.trim());
                          const u8 = Uint8Array.from(bin, (c) => c.charCodeAt(0));
                          setDevOutput(new TextDecoder().decode(u8));
                        } catch {
                          setErrorMsg('Invalid Base64 string');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      Base64 Decode
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevOutput(encodeURIComponent(devInput))}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      URL Encode
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevOutput(decodeURIComponent(devInput))}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      URL Decode
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevOutput(Array.from({ length: 5 }, () => crypto.randomUUID()).join('\n'))}
                      className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-medium"
                    >
                      Generate 5 UUIDs
                    </button>
                  </>
                )}

                {devTab === 'jwt' && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        setDevOutput(JSON.stringify(decodeJwtLocal(devInput), null, 2));
                      } catch (e: any) {
                        setErrorMsg(e?.message || 'Invalid JWT token');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold"
                  >
                    Decode JWT Locally (No Signature Verification)
                  </button>
                )}

                {devTab === 'regex' && (
                  <div className="flex flex-wrap items-center gap-2 w-full">
                    <input
                      type="text"
                      value={regexPattern}
                      onChange={(e) => setRegexPattern(e.target.value)}
                      placeholder="Pattern"
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
                    />
                    <input
                      type="text"
                      value={regexFlags}
                      onChange={(e) => setRegexFlags(e.target.value)}
                      placeholder="Flags"
                      className="w-16 px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const rx = new RegExp(regexPattern, regexFlags);
                          const matches = devInput.match(rx) || [];
                          setDevOutput(`${matches.length} matches:\n${matches.join('\n')}`);
                        } catch (e: any) {
                          setErrorMsg(e?.message || 'Invalid regex');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-brand text-brand-fg font-semibold"
                    >
                      Test Regex
                    </button>
                  </div>
                )}
              </div>

              {devOutput && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-content">Output</span>
                    <button type="button" onClick={() => copyOut(devOutput)} className="text-brand hover:underline inline-flex items-center gap-1">
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl border border-line bg-surface-elevated text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                    {devOutput}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ARCHIVE & FILE SUITE */}
      {suite === 'archive-suite' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Pick Files (Hash, Dedupe, MIME or ZIP)</span>
              <input type="file" multiple className="hidden" onChange={(e) => void handleInspectBinary(e.target.files)} />
            </label>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-line bg-surface-elevated text-xs font-semibold cursor-pointer">
              <Archive className="w-4 h-4" aria-hidden="true" />
              <span>Extract ZIP (Path &amp; Bomb Guarded)</span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleSafeUnzip(f);
                }}
              />
            </label>
            {archiveFiles.length > 0 && (
              <button
                type="button"
                onClick={() => void handleZipCreate()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-content text-base text-xs font-semibold"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Pack {archiveFiles.length} file(s) as ZIP</span>
              </button>
            )}
          </div>

          {inspectedSig && (
            <div className="p-4 rounded-xl border border-line bg-surface-elevated text-xs space-y-2">
              <div className="font-semibold text-content">
                Magic-Byte Signature: {inspectedSig} {dupCount > 0 ? `(${dupCount} duplicate file(s) matched by SHA-256)` : ''}
              </div>
              {hashes &&
                Object.entries(hashes).map(([alg, val]) => (
                  <div key={alg} className="font-mono text-[11px] text-content-secondary break-all">
                    <strong className="text-content">{alg}:</strong> {val}
                  </div>
                ))}
            </div>
          )}

          {blockedPaths.length > 0 && (
            <div role="alert" className="p-3 rounded-xl bg-error-bg text-error text-xs">
              Blocked unsafe archive paths: {blockedPaths.join(', ')}
            </div>
          )}

          {extractedEntries.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-content">Extracted ZIP Files ({extractedEntries.length})</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {extractedEntries.map((ent) => (
                  <a
                    key={ent.name}
                    href={ent.url}
                    download={ent.name.split('/').pop() || ent.name}
                    className="flex items-center justify-between px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs hover:border-line-hover"
                  >
                    <span className="truncate font-mono text-content">{ent.name}</span>
                    <span className="text-content-secondary shrink-0 ml-2">{formatBytes(ent.sizeBytes)}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PRODUCTIVITY SUITE */}
      {suite === 'productivity-suite' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* QR & Barcode */}
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
            <h2 className="text-sm font-bold text-content flex items-center gap-2">
              <QrCode className="w-4 h-4 text-brand" aria-hidden="true" />
              <span>QR &amp; Code128 Barcode</span>
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="URL or text for QR..."
                className="flex-1 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs"
              />
              <button type="button" onClick={() => void handleGenerateQr()} className="px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold">
                Create QR
              </button>
            </div>
            {qrSvg && (
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                alt="Generated QR code"
                className="w-36 h-36 rounded-xl border border-line bg-white p-2 object-contain"
              />
            )}

            <div className="pt-2 border-t border-line space-y-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Scan QR from Image</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void handleScanQrImage(e.target.files[0])} />
              </label>
              {decodedQr && <p className="text-xs font-mono text-content break-all">{decodedQr}</p>}
            </div>

            <div className="pt-2 border-t border-line space-y-2">
              <input
                type="text"
                value={barcodeText}
                onChange={(e) => setBarcodeText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-mono"
              />
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(generateCode128Svg(barcodeText))}`}
                alt={`Code 128 barcode for ${barcodeText}`}
                className="w-full max-h-28 rounded-xl border border-line bg-white p-2 object-contain"
              />
            </div>
          </div>

          {/* Password, Units & Date Calculator */}
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-5">
            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-content flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-brand" aria-hidden="true" />
                <span>CSPRNG Password Generator</span>
              </h2>
              <div className="flex items-center gap-2">
                <input type="number" min={8} max={64} value={pwLen} onChange={(e) => setPwLen(Number(e.target.value))} className="w-20 px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-mono" />
                <button
                  type="button"
                  onClick={() =>
                    setGeneratedPw(
                      generateSecurePassword({ length: pwLen, upper: true, lower: true, digits: true, symbols: true })
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold"
                >
                  Generate
                </button>
                {generatedPw && (
                  <button type="button" onClick={() => copyOut(generatedPw)} className="px-3 py-2 rounded-xl border border-line text-xs">
                    Copy
                  </button>
                )}
              </div>
              {generatedPw && <div className="p-2.5 rounded-xl border border-line bg-surface-elevated font-mono text-xs break-all">{generatedPw}</div>}
            </div>

            <div className="space-y-2 pt-3 border-t border-line">
              <h2 className="text-sm font-bold text-content flex items-center gap-2">
                <Scale className="w-4 h-4 text-brand" aria-hidden="true" />
                <span>Unit Converter</span>
              </h2>
              <div className="grid grid-cols-4 gap-2 text-xs">
                <select
                  value={unitCat}
                  onChange={(e) => {
                    const c = e.target.value as 'length' | 'mass' | 'data' | 'temp';
                    setUnitCat(c);
                    if (c === 'data') { setUnitFrom('MB'); setUnitTo('GB'); }
                    else if (c === 'length') { setUnitFrom('m'); setUnitTo('ft'); }
                    else if (c === 'mass') { setUnitFrom('kg'); setUnitTo('lb'); }
                    else { setUnitFrom('C'); setUnitTo('F'); }
                  }}
                  className="px-2 py-2 rounded-xl border border-line bg-surface-elevated"
                >
                  <option value="data">Data</option>
                  <option value="length">Length</option>
                  <option value="mass">Mass</option>
                  <option value="temp">Temp</option>
                </select>
                <input type="number" value={unitVal} onChange={(e) => setUnitVal(Number(e.target.value) || 0)} className="px-2 py-2 rounded-xl border border-line bg-surface-elevated font-mono" />
                <input type="text" value={unitFrom} onChange={(e) => setUnitFrom(e.target.value)} className="px-2 py-2 rounded-xl border border-line bg-surface-elevated font-mono" />
                <input type="text" value={unitTo} onChange={(e) => setUnitTo(e.target.value)} className="px-2 py-2 rounded-xl border border-line bg-surface-elevated font-mono" />
              </div>
              <div className="text-xs font-mono text-content">
                Result: {convertUnitValue(unitVal, unitCat, unitFrom, unitTo).toFixed(4)} {unitTo}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-line">
              <h2 className="text-sm font-bold text-content flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand" aria-hidden="true" />
                <span>Date Span Calculator</span>
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input type="date" value={dateA} onChange={(e) => setDateA(e.target.value)} className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated" />
                <input type="date" value={dateB} onChange={(e) => setDateB(e.target.value)} className="px-3 py-1.5 rounded-xl border border-line bg-surface-elevated" />
                <span className="font-mono font-semibold text-content">
                  {Number.isFinite(daysDiff) ? `${daysDiff} days` : 'Pick valid dates'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
