'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Upload } from 'lucide-react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import { TextRichExtPanel } from '@/components/text-v2/TextRichExtPanel';
import {
  computeTextStats,
  convertTextCase,
  extractEmailsAndUrls,
} from '@/lib/utilities/utility-engine';
import {
  extractMarkdownLinks,
  extractMarkdownToc,
  fancyUnicodeToPlainText,
  findDuplicateWordsAndPhrases,
  formatMarkdownDocument,
  generate30FancyTextStyles,
  markdownToSanitizedHtml,
  redactPiiInText,
  simpleHtmlToMarkdown,
  TEXT_TOOL_SPEC_MAP,
  TEXT_TOOL_SPECS,
} from '@/lib/text/markdown-tools';

const SAMPLE_MD = `# MUXARO Documentation\n\nWrite Markdown locally with **zero server uploads** and sanitized previews.\n\n## Features\n- Live Markdown preview\n- GitHub TOC extraction\n\nRead the [Privacy Policy](/privacy) for full architecture details.`;

export default function TextToolsWorkspace({ slug }: { slug: string }) {
  const spec = TEXT_TOOL_SPEC_MAP[slug] ?? TEXT_TOOL_SPECS[0];
  const [text, setText] = useState(
    spec.panel === 'fancy'
      ? 'MUXARO Studio Runs Locally'
      : spec.panel === 'pii'
        ? 'Contact ops@muxaro.app or +1-555-348-9901 from 192.168.1.45.'
        : spec.mode === 'from-html'
          ? '<h1>MUXARO</h1><p>Browser local <strong>Markdown</strong> converter.</p>'
          : SAMPLE_MD
  );
  const [rightText, setRightText] = useState(`${SAMPLE_MD}\n- Instant local diff`);
  const [customRedact, setCustomRedact] = useState('');
  const [copied, setCopied] = useState<string>('');
  const [filesMeta, setFilesMeta] = useState<{ name: string; size: number; type: string; sha256?: string }[]>([]);
  const [renamePrefix, setRenamePrefix] = useState('muxaro-');
  const [compareInfo, setCompareInfo] = useState('');
  const [findPattern, setFindPattern] = useState('MUXARO');
  const [replaceWith, setReplaceWith] = useState('Local Studio');
  const [findRegex, setFindRegex] = useState(false);

  const htmlPreview = useMemo(() => markdownToSanitizedHtml(text), [text]);
  const formattedMd = useMemo(() => formatMarkdownDocument(text), [text]);
  const mdFromHtml = useMemo(() => simpleHtmlToMarkdown(text), [text]);
  const toc = useMemo(() => extractMarkdownToc(text), [text]);
  const links = useMemo(() => extractMarkdownLinks(text), [text]);
  const fancyStyles = useMemo(() => generate30FancyTextStyles(text), [text]);
  const fancyPlain = useMemo(() => fancyUnicodeToPlainText(text), [text]);
  const duplicates = useMemo(() => findDuplicateWordsAndPhrases(text), [text]);
  const pii = useMemo(
    () =>
      redactPiiInText(text, {
        customTerms: customRedact.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    [text, customRedact]
  );

  const siblings = useMemo(
    () =>
      TEXT_TOOL_SPECS.filter((s) => s.slug !== spec.slug)
        .slice(0, 4)
        .map((s) => ({
          href: `/tools/text/${s.slug}`,
          title: s.title,
          tag: s.tag,
        })),
    [spec.slug]
  );

  const copyVal = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(label);
      setTimeout(() => setCopied(''), 1400);
    } catch {
      /* ignore */
    }
  };

  return (
    <StudioToolFrame
      categoryLabel="Markdown, Text & Files"
      categoryHref="/tools?section=text"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/text/${spec.slug}`}
      badges={[spec.tag, 'Browser Local']}
      siblings={siblings}
      steps={[
        'Type Markdown, copy text, or drop local files directly inside the browser.',
        'HTML previews are sanitized against scripts; Unicode transforms run immediately.',
        'Copy clean HTML, Markdown, redacted copy, or batch-renamed ZIP files.',
      ]}
    >
      {spec.panel === 'markdown' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={12}
              aria-label="Primary Markdown or HTML input"
              className="rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            {spec.mode === 'diff' ? (
              <textarea
                value={rightText}
                onChange={(e) => setRightText(e.target.value)}
                rows={12}
                aria-label="Comparison Markdown"
                className="rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
            ) : spec.mode === 'toc' ? (
              <pre className="rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content overflow-auto">
                {toc.map((t) => t.markdownLine).join('\n') || 'No headings detected.'}
              </pre>
            ) : spec.mode === 'links' ? (
              <pre className="rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content overflow-auto">
                {JSON.stringify(links, null, 2)}
              </pre>
            ) : spec.mode === 'to-html' || spec.mode === 'from-html' || spec.mode === 'format' ? (
              <div className="space-y-2">
                <textarea
                  readOnly
                  rows={12}
                  aria-label="Formatted Markdown or converted output"
                  value={spec.mode === 'format' ? formattedMd : spec.mode === 'from-html' ? mdFromHtml : htmlPreview}
                  className="w-full rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                />
                {spec.mode === 'format' && (
                  <button
                    type="button"
                    onClick={() => copyVal(formattedMd, 'formatted-md')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {copied === 'formatted-md' ? 'Copied Formatted Markdown' : 'Copy Formatted Markdown'}
                  </button>
                )}
              </div>
            ) : (
              <div
                className="rounded-2xl border border-line bg-surface p-5 prose prose-sm max-w-none text-content overflow-auto max-h-[340px]"
                dangerouslySetInnerHTML={{ __html: htmlPreview }}
              />
            )}
          </div>
          {spec.mode === 'diff' && (
            <div className="rounded-2xl border border-line bg-surface p-4 font-mono text-xs space-y-1">
              {rightText.split('\n').map((line, idx) => {
                const leftLine = text.split('\n')[idx] ?? '';
                const changed = line !== leftLine;
                return (
                  <div key={idx} className={changed ? 'text-brand' : 'text-content-tertiary'}>
                    {idx + 1}: {changed ? `${leftLine}  ->  ${line}` : line}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {spec.panel === 'fancy' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Text to stylize"
              className="w-full px-3 py-2 rounded-xl border border-line bg-base text-sm text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
          </div>
          {spec.mode === 'to-plain' ? (
            <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
              <div className="text-xs font-semibold text-content">Normalized Plain Text</div>
              <div className="p-3 rounded-xl bg-surface-elevated font-mono text-sm text-brand">{fancyPlain}</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fancyStyles.map((st) => (
                <div key={st.name} className="rounded-2xl border border-line bg-surface p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-content-tertiary">{st.name}</div>
                    <div className="text-sm text-content truncate">{st.output}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyVal(st.output, st.name)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    {copied === st.name ? <Check className="w-3 h-3 text-success" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
                    Copy
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {spec.panel === 'pii' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <input
            value={customRedact}
            onChange={(e) => setCustomRedact(e.target.value)}
            placeholder="Optional custom names/terms to redact (comma separated)"
            className="w-full px-3 py-2 rounded-xl border border-line bg-base text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
            <textarea readOnly value={pii.redactedText} rows={8} className="rounded-xl border border-line bg-base p-3 font-mono text-xs text-content" />
          </div>
          <p className="text-xs text-success">Redacted {pii.redactionCount} sensitive pattern(s) locally.</p>
        </div>
      )}

      {spec.panel === 'analyze' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          <pre className="p-3 rounded-xl bg-surface-elevated font-mono text-xs text-content overflow-auto">
            {spec.mode === 'lorem'
              ? Array.from({ length: 3 }, () => 'MUXARO runs local workflows right in the browser with clear design and deterministic results.').join('\n\n')
              : spec.mode === 'clean'
                ? text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/—/g, '--').replace(/\u00a0/g, ' ')
                : JSON.stringify(duplicates, null, 2)}
          </pre>
        </div>
      )}

      {spec.panel === 'archive-ext' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          {spec.mode === 'rename' && (
            <input value={renamePrefix} onChange={(e) => setRenamePrefix(e.target.value)} placeholder="Filename prefix" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
          )}
          <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-content-secondary hover:text-content">
            <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
            <span>{spec.mode === 'compare' ? 'Select 2 files to compare byte-for-byte via SHA-256' : 'Select multiple files to inspect or rename into a ZIP'}</span>
            <input
              type="file"
              multiple
              className="hidden"
              onChange={async (e) => {
                const list = Array.from(e.target.files ?? []);
                if (list.length === 0) return;
                if (spec.mode === 'duplicates') {
                  const hashed = await Promise.all(
                    list.map(async (f) => {
                      const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
                      const sha256 = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
                      return { name: f.name, size: f.size, type: f.type || 'binary', sha256 };
                    })
                  );
                  setFilesMeta(hashed);
                  const byHash = new Map<string, string[]>();
                  hashed.forEach((h) => {
                    const arr = byHash.get(h.sha256) ?? [];
                    arr.push(h.name);
                    byHash.set(h.sha256, arr);
                  });
                  const dupeGroups = Array.from(byHash.entries()).filter(([, names]) => names.length > 1);
                  setCompareInfo(
                    dupeGroups.length === 0
                      ? `Scanned ${hashed.length} file(s): 0 duplicate groups found.`
                      : dupeGroups.map(([hash, names]) => `DUPLICATE (${hash.slice(0, 12)}...): ${names.join(', ')}`).join('\n')
                  );
                  return;
                }
                if (spec.mode === 'folder') {
                  const extTotals = new Map<string, { count: number; bytes: number }>();
                  let totalBytes = 0;
                  list.forEach((f) => {
                    totalBytes += f.size;
                    const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.')).toLowerCase() : '(none)';
                    const prev = extTotals.get(ext) ?? { count: 0, bytes: 0 };
                    extTotals.set(ext, { count: prev.count + 1, bytes: prev.bytes + f.size });
                  });
                  setFilesMeta(list.map((f) => ({ name: f.name, size: f.size, type: f.type || 'binary' })));
                  const breakdown = Array.from(extTotals.entries())
                    .sort((a, b) => b[1].bytes - a[1].bytes)
                    .map(([ext, st]) => `${ext}: ${st.count} file(s), ${(st.bytes / 1024).toFixed(1)} KB (${totalBytes > 0 ? ((st.bytes / totalBytes) * 100).toFixed(1) : '0'}%)`)
                    .join('\n');
                  setCompareInfo(`Total: ${list.length} file(s), ${(totalBytes / 1024).toFixed(1)} KB\n${breakdown}`);
                  return;
                }
                setFilesMeta(list.map((f) => ({ name: f.name, size: f.size, type: f.type || 'binary' })));
                if (spec.mode === 'compare' && list.length >= 2) {
                  const [a, b] = await Promise.all([list[0].arrayBuffer(), list[1].arrayBuffer()]);
                  const [hA, hB] = await Promise.all([crypto.subtle.digest('SHA-256', a), crypto.subtle.digest('SHA-256', b)]);
                  const hexA = Array.from(new Uint8Array(hA), (x) => x.toString(16).padStart(2, '0')).join('');
                  const hexB = Array.from(new Uint8Array(hB), (x) => x.toString(16).padStart(2, '0')).join('');
                  setCompareInfo(hexA === hexB ? `IDENTICAL (${hexA})` : `DIFFERENT\nA: ${hexA}\nB: ${hexB}`);
                } else if ((spec.mode === 'rename' || spec.mode === 'zip') && list.length > 0) {
                  const { default: JSZip } = await import('jszip');
                  const zip = new JSZip();
                  for (let i = 0; i < list.length; i += 1) {
                    const ext = list[i].name.includes('.') ? list[i].name.slice(list[i].name.lastIndexOf('.')) : '';
                    const entryName = spec.mode === 'rename' ? `${renamePrefix}${String(i + 1).padStart(3, '0')}${ext}` : list[i].name;
                    zip.file(entryName, await list[i].arrayBuffer());
                  }
                  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = u;
                  a.download = spec.mode === 'zip' ? 'muxaro-archive.zip' : 'batch-renamed.zip';
                  a.click();
                  URL.revokeObjectURL(u);
                  setCompareInfo(`Created ${spec.mode === 'zip' ? 'muxaro-archive.zip' : 'batch-renamed.zip'} (${(blob.size / 1024).toFixed(1)} KB) from ${list.length} file(s).`);
                }
              }}
            />
          </label>
          {compareInfo && <pre className="p-3 rounded-xl bg-surface-elevated font-mono text-content">{compareInfo}</pre>}
          {filesMeta.length > 0 && (
            <div className="space-y-1 font-mono text-content-secondary">
              {filesMeta.map((f) => (
                <div key={f.name} className="flex justify-between p-2 rounded-lg bg-surface-elevated">
                  <span>{f.name}</span>
                  <span>{(f.size / 1024).toFixed(1)} KB</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {spec.panel === 'case-lines' && (() => {
        const stats = computeTextStats(text);
        const wordsArr = text.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
        const mode = spec.mode || 'all-cases';
        const linesArr = text.split(/\r?\n/);

        const computeCaseOrLineOut = (): string => {
          if (mode === 'stats') {
            return `Words: ${stats.words}\nCharacters: ${stats.characters} (${stats.charactersNoSpaces} without spaces)\nSentences: ${stats.sentences}\nParagraphs: ${stats.paragraphs}\nLines: ${stats.lines}\nUTF-8 Bytes: ${stats.bytes}\nReading Time: ${stats.readingTimeMin} min`;
          }
          if (mode === 'constant') return wordsArr.map((w) => w.toUpperCase()).join('_');
          if (mode === 'dot') return wordsArr.map((w) => w.toLowerCase()).join('.');
          if (mode === 'path') return wordsArr.map((w) => w.toLowerCase()).join('/');
          if (mode === 'slug') return wordsArr.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean).join('-');
          if (mode === 'camel' || mode === 'pascal' || mode === 'snake' || mode === 'kebab' || mode === 'upper' || mode === 'lower' || mode === 'title' || mode === 'sentence') {
            return convertTextCase(text, mode);
          }
          if (mode === 'all-cases') {
            return [
              `camelCase: ${convertTextCase(text, 'camel')}`,
              `PascalCase: ${convertTextCase(text, 'pascal')}`,
              `snake_case: ${convertTextCase(text, 'snake')}`,
              `kebab-case: ${convertTextCase(text, 'kebab')}`,
              `CONSTANT_CASE: ${wordsArr.map((w) => w.toUpperCase()).join('_')}`,
              `dot.case: ${wordsArr.map((w) => w.toLowerCase()).join('.')}`,
              `Title Case: ${convertTextCase(text, 'title')}`,
              `UPPERCASE: ${convertTextCase(text, 'upper')}`,
              `lowercase: ${convertTextCase(text, 'lower')}`,
            ].join('\n');
          }
          if (mode === 'dedupe-lines') return Array.from(new Set(linesArr)).join('\n');
          if (mode === 'sort-lines') return [...linesArr].sort((a, b) => a.localeCompare(b)).join('\n');
          if (mode === 'reverse-lines') return [...linesArr].reverse().join('\n');
          if (mode === 'no-blanks') return linesArr.filter((l) => l.trim().length > 0).join('\n');
          if (mode === 'line-numbers') return linesArr.map((l, i) => `${String(i + 1).padStart(2, '0')}: ${l}`).join('\n');
          if (mode === 'trim-lines') return linesArr.map((l) => l.trim()).join('\n');
          if (mode === 'collapse-spaces') return text.replace(/[ \t]{2,}/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
          if (mode === 'whitespace-vis') return text.replace(/ /g, '·').replace(/\t/g, '→').replace(/\r/g, '\\r').replace(/\n/g, '↵\n');
          if (mode === 'strip-html') return text.replace(/<[^>]+>/g, ' ').replace(/\s{2,}/g, ' ').trim();
          if (mode === 'shuffle-lines') {
            const copy = [...linesArr];
            for (let i = copy.length - 1; i > 0; i -= 1) {
              const r = new Uint32Array(1);
              crypto.getRandomValues(r);
              const j = r[0] % (i + 1);
              [copy[i], copy[j]] = [copy[j], copy[i]];
            }
            return copy.join('\n');
          }
          if (mode === 'extract-urls') return extractEmailsAndUrls(text).urls.join('\n') || 'No URLs found.';
          if (mode === 'extract-emails') return extractEmailsAndUrls(text).emails.join('\n') || 'No email addresses found.';
          if (mode === 'extract-hashtags') return Array.from(new Set(text.match(/#[A-Za-z0-9_]+/g) ?? [])).join('\n') || 'No #hashtags found.';
          if (mode === 'extract-mentions') return Array.from(new Set(text.match(/@[A-Za-z0-9_.-]+/g) ?? [])).join('\n') || 'No @mentions found.';
          if (mode === 'extract-numbers') return (text.match(/-?\d+(?:\.\d+)?/g) ?? []).join('\n') || 'No numbers found.';
          if (mode === 'extract-phones') return (text.match(/\+?\d[\d\s().-]{6,}\d/g) ?? []).join('\n') || 'No phone numbers found.';
          return text;
        };

        const out = computeCaseOrLineOut();
        return (
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} aria-label="Input text" className="rounded-xl border border-line bg-base p-3 font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              <textarea readOnly value={out} rows={10} aria-label="Processed output" className="rounded-xl border border-line bg-surface-elevated p-3 font-mono text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-content-tertiary">
                {stats.words} words / {stats.characters} chars / {stats.lines} lines / {stats.readingTimeMin} min read
              </span>
              <button type="button" onClick={() => copyVal(out, 'case-out')} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                {copied === 'case-out' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                {copied === 'case-out' ? 'Copied' : 'Copy Output'}
              </button>
            </div>
          </div>
        );
      })()}

      {spec.panel === 'find-replace' && (() => {
        const replaced = (() => {
          if (!findPattern) return text;
          try {
            const re = findRegex ? new RegExp(findPattern, 'g') : new RegExp(findPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            return text.replace(re, replaceWith);
          } catch {
            return text;
          }
        })();
        return (
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <input value={findPattern} onChange={(e) => setFindPattern(e.target.value)} placeholder="Find text or regex" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              <input value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} placeholder="Replace with" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              <label className="inline-flex items-center gap-2 text-content-secondary cursor-pointer">
                <input type="checkbox" checked={findRegex} onChange={(e) => setFindRegex(e.target.checked)} /> Use RegExp
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} aria-label="Source text" className="rounded-xl border border-line bg-base p-3 font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              <textarea readOnly value={replaced} rows={8} aria-label="Replaced output" className="rounded-xl border border-line bg-surface-elevated p-3 font-mono text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            </div>
            <button type="button" onClick={() => copyVal(replaced, 'find-rep')} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              {copied === 'find-rep' ? 'Copied Result' : 'Copy Replaced Text'}
            </button>
          </div>
        );
      })()}

      {(spec.panel === 'latex' || spec.panel === 'bionic' || spec.panel === 'handwriting') && (
        <TextRichExtPanel spec={spec} />
      )}
    </StudioToolFrame>
  );
}
