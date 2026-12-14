'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Play, ShieldAlert, ShieldCheck } from 'lucide-react';

interface SecretFinding {
  kind: string;
  line: number;
  preview: string;
  severity: 'critical' | 'high' | 'medium';
}

const SECRET_PATTERNS: Array<{ kind: string; rx: RegExp; severity: SecretFinding['severity'] }> = [
  { kind: 'AWS Access Key', rx: /\bAKIA[0-9A-Z]{16}\b/g, severity: 'critical' },
  { kind: 'OpenAI / Anthropic Key', rx: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}\b/g, severity: 'critical' },
  { kind: 'Google / Gemini API Key', rx: /\bAIza[0-9A-Za-z_-]{20,}\b/g, severity: 'critical' },
  { kind: 'GitHub Token', rx: /\bgh[psou]_[A-Za-z0-9]{20,}\b/g, severity: 'critical' },
  { kind: 'Private Key Header', rx: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, severity: 'critical' },
  { kind: 'JWT Token', rx: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, severity: 'high' },
  { kind: 'Postgres / Redis DSN Password', rx: /(?:postgres|postgresql|redis|mongodb):\/\/[^:\s]+:[^@\s]{6,}@/gi, severity: 'high' },
  { kind: 'Generic Secret Assignment', rx: /(?:API_SECRET|JWT_SECRET|PRIVATE_KEY|WEBHOOK_SECRET)\s*=\s*["']?[A-Za-z0-9/+=_-]{12,}/gi, severity: 'medium' },
];

export function SecuritySchemaDevPanel({ mode }: { mode?: string }) {
  const [copied, setCopied] = useState(false);

  // Secret scanner state
  const [secretInput, setSecretInput] = useState(() =>
    [
      'NEXT_PUBLIC_APP_URL=https://muxaro.vercel.app',
      `OPENAI_API_KEY=${['sk', 'proj', 'demoEXAMPLE99112233445566'].join('-')}`,
      'DATABASE_URL=postgres://admin:demoPass00@db.example.com:5432/app',
      `GITHUB_PAT=${['ghp', '1234567890abcdef1234567890abcdef'].join('_')}`,
    ].join('\n')
  );

  // Cron state
  const [cronExpr, setCronExpr] = useState('*/15 9-18 * * 1-5');

  // Schema codegen state
  const [jsonSample, setJsonSample] = useState(
    '{\n  "id": "usr_01",\n  "email": "creator@muxaro.app",\n  "plan": "studio",\n  "credits": 2500,\n  "verified": true,\n  "tags": ["wasm", "pdf"]\n}'
  );
  const [schemaTarget, setSchemaTarget] = useState<'zod' | 'pydantic' | 'go'>('zod');

  // CSP auditor state
  const [cspPolicy, setCspPolicy] = useState(
    "default-src 'self'; script-src 'self' 'unsafe-inline'; img-src * data:; connect-src 'self' https://api.openai.com; object-src 'none'; frame-ancestors 'none'"
  );

  const secretFindings = useMemo<SecretFinding[]>(() => {
    const lines = secretInput.split(/\r?\n/);
    const out: SecretFinding[] = [];
    lines.forEach((ln, idx) => {
      for (const pat of SECRET_PATTERNS) {
        pat.rx.lastIndex = 0;
        const m = ln.match(pat.rx);
        if (m) {
          for (const hit of m) {
            const masked =
              hit.length > 10 ? `${hit.slice(0, 6)}…${hit.slice(-4)}` : '***REDACTED***';
            out.push({ kind: pat.kind, line: idx + 1, preview: masked, severity: pat.severity });
          }
        }
      }
    });
    return out;
  }, [secretInput]);

  const redactedSecretText = useMemo(() => {
    let out = secretInput;
    for (const pat of SECRET_PATTERNS) {
      pat.rx.lastIndex = 0;
      out = out.replace(pat.rx, '[REDACTED_SECRET]');
    }
    return out;
  }, [secretInput]);

  const cronAnalysis = useMemo(() => {
    const parts = cronExpr.trim().split(/\s+/);
    if (parts.length !== 5) {
      return { valid: false, summary: 'Enter exactly 5 space-separated fields (min hour dom mon dow).', nextRuns: [] as string[] };
    }
    const [minF, hourF, domF, monF, dowF] = parts;
    const matchField = (val: number, expr: string, minV: number, maxV: number): boolean => {
      if (expr === '*') return true;
      for (const seg of expr.split(',')) {
        const [rangePart, stepStr] = seg.split('/');
        const step = stepStr ? Math.max(1, Number(stepStr)) : 1;
        if (Number.isNaN(step)) return false;
        let lo = minV;
        let hi = maxV;
        if (rangePart !== '*') {
          if (rangePart.includes('-')) {
            const [a, b] = rangePart.split('-').map(Number);
            lo = a;
            hi = b;
          } else {
            const n = Number(rangePart);
            lo = n;
            hi = n;
          }
        }
        if (val >= lo && val <= hi && (val - lo) % step === 0) return true;
      }
      return false;
    };

    const nextRuns: string[] = [];
    const cursor = new Date();
    cursor.setSeconds(0, 0);
    cursor.setMinutes(cursor.getMinutes() + 1);
    for (let step = 0; step < 60 * 24 * 35 && nextRuns.length < 10; step += 1) {
      if (
        matchField(cursor.getMinutes(), minF, 0, 59) &&
        matchField(cursor.getHours(), hourF, 0, 23) &&
        matchField(cursor.getDate(), domF, 1, 31) &&
        matchField(cursor.getMonth() + 1, monF, 1, 12) &&
        matchField(cursor.getDay(), dowF, 0, 6)
      ) {
        nextRuns.push(cursor.toISOString().replace('T', ' ').slice(0, 16) + ' UTC');
      }
      cursor.setMinutes(cursor.getMinutes() + 1);
    }

    return {
      valid: true,
      summary: `Minute (${minF}) · Hour (${hourF}) · Day (${domF}) · Month (${monF}) · Weekday (${dowF})`,
      nextRuns,
    };
  }, [cronExpr]);

  const generatedSchema = useMemo(() => {
    try {
      const parsed = JSON.parse(jsonSample);
      if (schemaTarget === 'zod') {
        const toZ = (v: unknown, indent = 0): string => {
          const pad = ' '.repeat(indent);
          if (v === null) return 'z.null()';
          if (Array.isArray(v)) return `z.array(${v.length ? toZ(v[0], indent) : 'z.unknown()'})`;
          if (typeof v === 'string') return 'z.string()';
          if (typeof v === 'number') return Number.isInteger(v) ? 'z.number().int()' : 'z.number()';
          if (typeof v === 'boolean') return 'z.boolean()';
          if (typeof v === 'object') {
            const lines = Object.entries(v as Record<string, unknown>).map(
              ([k, val]) => `${pad}  ${k}: ${toZ(val, indent + 2)},`
            );
            return `z.object({\n${lines.join('\n')}\n${pad}})`;
          }
          return 'z.unknown()';
        };
        return `import { z } from 'zod';\n\nexport const PayloadSchema = ${toZ(parsed)};\nexport type Payload = z.infer<typeof PayloadSchema>;`;
      }
      if (schemaTarget === 'pydantic') {
        const toPy = (v: unknown): string => {
          if (v === null) return 'None';
          if (Array.isArray(v)) return `list[${v.length ? toPy(v[0]) : 'Any'}]`;
          if (typeof v === 'string') return 'str';
          if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float';
          if (typeof v === 'boolean') return 'bool';
          if (typeof v === 'object') return 'dict[str, Any]';
          return 'Any';
        };
        const fields =
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? Object.entries(parsed as Record<string, unknown>)
                .map(([k, val]) => `    ${k}: ${toPy(val)}`)
                .join('\n')
            : '    value: Any';
        return `from typing import Any\nfrom pydantic import BaseModel\n\nclass PayloadModel(BaseModel):\n${fields}`;
      }
      const toGo = (v: unknown): string => {
        if (Array.isArray(v)) return `[]${v.length ? toGo(v[0]) : 'any'}`;
        if (typeof v === 'string') return 'string';
        if (typeof v === 'number') return Number.isInteger(v) ? 'int64' : 'float64';
        if (typeof v === 'boolean') return 'bool';
        return 'map[string]any';
      };
      const goFields =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? Object.entries(parsed as Record<string, unknown>)
              .map(([k, val]) => {
                const cap = k.charAt(0).toUpperCase() + k.slice(1).replace(/[^a-zA-Z0-9]/g, '');
                return `\t${cap} ${toGo(val)} \`json:"${k}"\``;
              })
              .join('\n')
          : '\tValue any `json:"value"`';
      return `package model\n\ntype Payload struct {\n${goFields}\n}`;
    } catch (err) {
      return `Invalid JSON input: ${err instanceof Error ? err.message : String(err)}`;
    }
  }, [jsonSample, schemaTarget]);

  const cspAudit = useMemo(() => {
    const warnings: Array<{ level: 'warn' | 'pass'; text: string }> = [];
    if (/'unsafe-inline'/.test(cspPolicy)) {
      warnings.push({ level: 'warn', text: "Remove `'unsafe-inline'` in script-src or adopt nonces/hashes to prevent XSS." });
    } else {
      warnings.push({ level: 'pass', text: "No `'unsafe-inline'` detected." });
    }
    if (/'unsafe-eval'/.test(cspPolicy)) {
      warnings.push({ level: 'warn', text: "`'unsafe-eval'` exposes dynamic eval vectors unless strictly required by WASM." });
    }
    if (/\s\*\s|;\s*\*|img-src\s+\*/.test(cspPolicy)) {
      warnings.push({ level: 'warn', text: 'Wildcard `*` allows loading assets from any external origin.' });
    }
    if (/object-src\s+'none'/i.test(cspPolicy)) {
      warnings.push({ level: 'pass', text: "`object-src 'none'` blocks legacy plugin injection." });
    } else {
      warnings.push({ level: 'warn', text: "Add `object-src 'none'`." });
    }
    if (/frame-ancestors/i.test(cspPolicy)) {
      warnings.push({ level: 'pass', text: '`frame-ancestors` protects against clickjacking.' });
    } else {
      warnings.push({ level: 'warn', text: "Add `frame-ancestors 'none'` to block clickjacking." });
    }
    return warnings;
  }, [cspPolicy]);

  const copyOut = (val: string) => {
    void navigator.clipboard?.writeText(val).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (mode === 'cron') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {['*/5 * * * *', '0 9 * * 1-5', '*/15 9-18 * * 1-5', '0 0 1 * *'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCronExpr(preset)}
              className="ios-glass-pill px-3 py-1.5 rounded-full text-xs font-mono text-content"
            >
              {preset}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={cronExpr}
          onChange={(e) => setCronExpr(e.target.value)}
          aria-label="5-field cron expression"
          className="w-full px-4 py-3 rounded-xl border border-line bg-surface font-mono text-sm text-content focus:outline-none focus:border-brand"
        />
        <div className="p-4 rounded-xl border border-line bg-surface-elevated space-y-2 text-xs">
          <div className="font-semibold text-content">{cronAnalysis.summary}</div>
          {cronAnalysis.nextRuns.length > 0 && (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px] text-content-secondary">
              {cronAnalysis.nextRuns.map((ts) => (
                <li key={ts} className="px-2.5 py-1.5 rounded-lg bg-surface border border-line tabular-nums">
                  {ts}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'schema-gen') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex p-1 rounded-full bg-surface-elevated border border-line">
            {(['zod', 'pydantic', 'go'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSchemaTarget(t)}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold capitalize ${
                  schemaTarget === t ? 'bg-brand text-white' : 'text-content-secondary hover:text-content'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => copyOut(generatedSchema)}
            className="ios-glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Code'}</span>
          </button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <textarea
            value={jsonSample}
            onChange={(e) => setJsonSample(e.target.value)}
            rows={12}
            aria-label="JSON payload input"
            className="w-full p-3.5 rounded-xl border border-line bg-surface font-mono text-xs text-content focus:outline-none focus:border-brand"
          />
          <pre className="p-3.5 rounded-xl border border-line bg-surface-elevated font-mono text-xs text-content overflow-auto max-h-[300px]">
            {generatedSchema}
          </pre>
        </div>
      </div>
    );
  }

  if (mode === 'csp') {
    return (
      <div className="space-y-4">
        <textarea
          value={cspPolicy}
          onChange={(e) => setCspPolicy(e.target.value)}
          rows={4}
          aria-label="Content-Security-Policy header"
          className="w-full p-3.5 rounded-xl border border-line bg-surface font-mono text-xs text-content focus:outline-none focus:border-brand"
        />
        <div className="space-y-2">
          {cspAudit.map((item, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                item.level === 'pass'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              }`}
            >
              {item.level === 'pass' ? (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default: secret-scan (.env & API key leak scanner + redactor)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-content-secondary">
          Paste `.env`, logs, or config snippets to detect &amp; mask secrets 100% locally.
        </span>
        <button
          type="button"
          onClick={() => copyOut(redactedSecretText)}
          className="ios-glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>Copy Redacted Safe Text</span>
        </button>
      </div>
      <textarea
        value={secretInput}
        onChange={(e) => setSecretInput(e.target.value)}
        rows={7}
        aria-label="Paste snippet to scan for secret keys"
        className="w-full p-3.5 rounded-xl border border-line bg-surface font-mono text-xs text-content focus:outline-none focus:border-brand"
      />
      <div className="space-y-2">
        <div className="text-xs font-semibold text-content inline-flex items-center gap-1.5">
          {secretFindings.length > 0 ? (
            <>
              <ShieldAlert className="w-4 h-4 text-error" />
              <span>{secretFindings.length} exposed credential pattern(s) detected</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>No exposed secret keys found</span>
            </>
          )}
        </div>
        {secretFindings.map((f, i) => (
          <div
            key={`${f.kind}-${f.line}-${i}`}
            className="px-3 py-2 rounded-xl border border-error/30 bg-error/10 flex items-center justify-between gap-3 text-xs"
          >
            <span className="font-semibold text-content">
              L{f.line}: {f.kind}
            </span>
            <code className="font-mono text-[11px] text-content-secondary">{f.preview}</code>
          </div>
        ))}
      </div>
      <div className="text-[11px] text-content-tertiary inline-flex items-center gap-1">
        <Play className="w-3 h-3" />
        <span>Zero network requests. Pattern matching runs offline in browser memory.</span>
      </div>
    </div>
  );
}
