'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Play } from 'lucide-react';
import {
  generateHttpClientSnippets,
  parseCurlCommand,
  type ParsedHttpRequest,
} from '@/lib/dev/code-tools';

export default function HttpClientPanel({
  mode = 'http',
  initialCodeLang = 'curl',
}: {
  mode?: 'http' | 'curl';
  initialCodeLang?: 'curl' | 'fetch' | 'axios' | 'httpie' | 'python' | 'go' | 'php';
}) {
  const [req, setReq] = useState<ParsedHttpRequest>({
    method: 'GET',
    url: 'https://httpbin.org/get',
    headers: [{ key: 'Accept', value: 'application/json', enabled: true }],
    body: '{"hello":"muxaro"}',
  });
  const [curlInput, setCurlInput] = useState(
    'curl -X POST "https://httpbin.org/post" -H "Content-Type: application/json" -d \'{"hello":"muxaro"}\''
  );
  const [tab, setTab] = useState<'headers' | 'code'>(mode === 'curl' ? 'code' : 'headers');
  const [codeLang, setCodeLang] = useState<'curl' | 'fetch' | 'axios' | 'httpie' | 'python' | 'go' | 'php'>(initialCodeLang);
  const [responseInfo, setResponseInfo] = useState<{ status: string; headers: string; body: string; elapsedMs: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  const snippets = useMemo(() => generateHttpClientSnippets(req), [req]);

  const handleImportCurl = () => {
    const parsed = parseCurlCommand(curlInput);
    setReq(parsed);
  };

  const handleSend = async () => {
    setErrorMsg('');
    setResponseInfo(null);
    setSending(true);
    const t0 = performance.now();
    try {
      const hdrs: Record<string, string> = {};
      req.headers.filter((h) => h.enabled && h.key.trim()).forEach((h) => {
        hdrs[h.key.trim()] = h.value;
      });
      const resp = await fetch(req.url, {
        method: req.method,
        headers: hdrs,
        body: req.method !== 'GET' && req.method !== 'HEAD' && req.body.trim() ? req.body : undefined,
      });
      const txt = await resp.text();
      const hdrLines: string[] = [];
      resp.headers.forEach((v, k) => hdrLines.push(`${k}: ${v}`));
      setResponseInfo({
        status: `${resp.status} ${resp.statusText}`,
        headers: hdrLines.join('\n'),
        body: txt,
        elapsedMs: Math.round(performance.now() - t0),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message} (CORS or target server refused browser-direct origin request — copy the cURL/fetch snippet instead.)`
          : 'Request blocked by browser CORS policy.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(snippets[codeLang]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-bg px-3 py-2 text-xs text-warning">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Direct browser fetch only: zero MUXARO proxy, zero cookies injected. APIs without permissive CORS headers can be tested via the generated cURL snippet.</span>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={curlInput}
            onChange={(e) => setCurlInput(e.target.value)}
            aria-label="cURL command to import"
            placeholder="Paste a cURL command here..."
            className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
          />
          <button
            type="button"
            onClick={handleImportCurl}
            className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Import cURL
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={req.method}
            onChange={(e) => setReq((r) => ({ ...r, method: e.target.value }))}
            aria-label="HTTP Method"
            className="px-3 py-2 rounded-xl border border-line bg-surface-elevated font-mono text-xs font-semibold text-content"
          >
            {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <input
            type="url"
            value={req.url}
            onChange={(e) => setReq((r) => ({ ...r, url: e.target.value }))}
            aria-label="Request URL"
            className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={sending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('headers')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border ${tab === 'headers' ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-content-secondary'}`}
        >
          Headers & Body
        </button>
        <button
          type="button"
          onClick={() => setTab('code')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border ${tab === 'code' ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-content-secondary'}`}
        >
          Code Snippets
        </button>
      </div>

      {tab === 'headers' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content">Request Headers</span>
              <button
                type="button"
                onClick={() =>
                  setReq((r) => ({ ...r, headers: [...r.headers, { key: '', value: '', enabled: true }] }))
                }
                className="text-xs text-brand font-medium"
              >
                + Add header
              </button>
            </div>
            {req.headers.map((h, i) => (
              <div key={i} className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={h.enabled}
                  onChange={(e) => {
                    const next = [...req.headers];
                    next[i] = { ...h, enabled: e.target.checked };
                    setReq((r) => ({ ...r, headers: next }));
                  }}
                />
                <input
                  type="text"
                  value={h.key}
                  placeholder="Header"
                  onChange={(e) => {
                    const next = [...req.headers];
                    next[i] = { ...h, key: e.target.value };
                    setReq((r) => ({ ...r, headers: next }));
                  }}
                  className="flex-1 px-2 py-1 rounded-lg border border-line bg-base font-mono text-content"
                />
                <input
                  type="text"
                  value={h.value}
                  placeholder="Value"
                  onChange={(e) => {
                    const next = [...req.headers];
                    next[i] = { ...h, value: e.target.value };
                    setReq((r) => ({ ...r, headers: next }));
                  }}
                  className="flex-1 px-2 py-1 rounded-lg border border-line bg-base font-mono text-content"
                />
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
            <span className="text-xs font-semibold text-content">Request Body</span>
            <textarea
              value={req.body}
              onChange={(e) => setReq((r) => ({ ...r, body: e.target.value }))}
              rows={6}
              className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
            />
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(['curl', 'fetch', 'axios', 'httpie', 'python', 'go', 'php'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setCodeLang(lang)}
                  className={`px-2.5 py-1 rounded-lg font-mono uppercase border ${codeLang === lang ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}
                >
                  {lang}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-line bg-surface-elevated text-xs text-content"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              Copy Snippet
            </button>
          </div>
          <textarea
            readOnly
            rows={10}
            value={snippets[codeLang]}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        </div>
      )}

      {errorMsg && <p className="text-xs text-error p-3 rounded-xl border border-error/30 bg-error-bg">{errorMsg}</p>}
      {responseInfo && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="font-semibold text-success">Status: {responseInfo.status}</span>
            <span className="text-content-tertiary">{responseInfo.elapsedMs} ms</span>
          </div>
          <textarea
            readOnly
            rows={8}
            value={responseInfo.body}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        </div>
      )}
    </div>
  );
}
