'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  diffJsonDocuments,
  escapeJsonString,
  flattenJsonObject,
  formatJsonPretty,
  inferJsonSchema,
  jsonRecordsToCsv,
  jsonToSqlStatements,
  jsonToTypeScriptInterfaces,
  jsonToYaml,
  minifyJson,
  queryJsonPath,
  sortJsonKeysDeep,
  unescapeJsonString,
  unflattenJsonObject,
  validateJsonWithPosition,
  yamlToJson,
  type SqlDialect,
} from '@/lib/data/data-engine';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import JsonVisualGraph from './JsonVisualGraph';

const SAMPLE_JSON = JSON.stringify(
  {
    workspace: 'MUXARO',
    mode: 'browser-local',
    zeroUpload: true,
    items: [
      { id: 1, name: 'PDF Redactor', category: 'pdf', latencyMs: 18, enabled: true },
      { id: 2, name: 'CSV Profiler', category: 'data', latencyMs: 12, enabled: true },
      { id: 3, name: 'AudioDenoiser', category: 'audio', latencyMs: 44, enabled: false },
    ],
    owner: { name: 'Engineering', email: 'studio@muxaro.app' },
  },
  null,
  2
);

type JsonTab =
  | 'raw'
  | 'graph'
  | 'tree'
  | 'table'
  | 'schema'
  | 'yaml'
  | 'csv'
  | 'diff'
  | 'jsonpath'
  | 'typescript'
  | 'sql';

function mapModeToTab(mode: string): JsonTab {
  if (mode === 'tree') return 'tree';
  if (mode === 'schema') return 'schema';
  if (mode === 'yaml') return 'yaml';
  if (mode === 'csv') return 'csv';
  if (mode === 'diff') return 'diff';
  if (mode === 'jsonpath') return 'jsonpath';
  if (mode === 'typescript') return 'typescript';
  if (mode === 'sql') return 'sql';
  return 'raw';
}

function JsonTreeNode({ label, value, depth = 0 }: { label: string; value: unknown; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);
  if (value === null || typeof value !== 'object') {
    return (
      <div className="pl-4 py-0.5 font-mono text-xs flex items-baseline gap-2">
        <span className="text-brand">{label}:</span>
        <span className="text-content-secondary break-all">{JSON.stringify(value)}</span>
      </div>
    );
  }
  const isArr = Array.isArray(value);
  const entries = isArr
    ? value.map((v, i) => [`[${i}]`, v] as const)
    : Object.entries(value as Record<string, unknown>);
  return (
    <div className="pl-3 border-l border-line/70">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="py-0.5 font-mono text-xs text-content hover:text-brand flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
      >
        <span className="text-content-tertiary">{open ? '▾' : '▸'}</span>
        <span className="font-semibold">{label}</span>
        <span className="text-content-tertiary">{isArr ? `[${entries.length}]` : `{${entries.length}}`}</span>
      </button>
      {open && entries.map(([k, v]) => <JsonTreeNode key={k} label={k} value={v} depth={depth + 1} />)}
    </div>
  );
}

export default function JsonStudioWorkspace({ mode = 'studio' }: { mode?: string }) {
  const { artifact } = useOpenedArtifact();
  const [rawJson, setRawJson] = useState<string>(() =>
    mode === 'escape' ? 'Line 1\n"Quoted" value' : mode === 'unescape' ? '"Line 1\\n\\"Quoted\\" value"' : SAMPLE_JSON
  );
  const [rightJson, setRightJson] = useState<string>(() =>
    JSON.stringify({ workspace: 'MUXARO', mode: 'edge-local', zeroUpload: true, newFlag: 42 }, null, 2)
  );
  const [tab, setTab] = useState<JsonTab>(() => mapModeToTab(mode));
  const [jsonPathExpr, setJsonPathExpr] = useState('$.items[?(@.enabled == true)].name');
  const [sqlTable, setSqlTable] = useState('items');
  const [sqlDialect, setSqlDialect] = useState<SqlDialect>('postgres');
  const [yamlText, setYamlText] = useState('');
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!artifact?.file) return;
    const n = artifact.file.name.toLowerCase();
    if (n.endsWith('.json') || n.endsWith('.yaml') || n.endsWith('.yml')) {
      artifact.file.text().then((txt) => {
        if (n.endsWith('.yaml') || n.endsWith('.yml')) {
          try {
            setRawJson(JSON.stringify(yamlToJson(txt), null, 2));
            setTab('yaml');
          } catch {
            setYamlText(txt);
          }
        } else if (txt.trim()) {
          setRawJson(txt);
        }
      }).catch(() => {});
    }
  }, [artifact]);

  const validation = useMemo(() => validateJsonWithPosition(rawJson), [rawJson]);

  const schemaOut = useMemo(() => {
    if (!validation.valid) return '';
    return JSON.stringify(inferJsonSchema(validation.parsed, 'Document'), null, 2);
  }, [validation]);

  const tsOut = useMemo(() => {
    if (!validation.valid) return '';
    return jsonToTypeScriptInterfaces(validation.parsed, 'RootRecord');
  }, [validation]);

  const csvOut = useMemo(() => {
    if (!validation.valid) return '';
    const p = validation.parsed as Record<string, unknown>;
    const target = Array.isArray(p) ? p : Array.isArray(p?.items) ? p.items : p;
    return jsonRecordsToCsv(target);
  }, [validation]);

  const sqlOut = useMemo(() => {
    if (!validation.valid) return '';
    const p = validation.parsed as Record<string, unknown>;
    const target = Array.isArray(p) ? p : Array.isArray(p?.items) ? p.items : [p];
    return jsonToSqlStatements(target, { tableName: sqlTable, dialect: sqlDialect, includeCreateTable: true });
  }, [validation, sqlTable, sqlDialect]);

  const computedYaml = useMemo(() => {
    if (yamlText) return yamlText;
    if (!validation.valid) return '';
    return jsonToYaml(validation.parsed);
  }, [yamlText, validation]);

  const diffEntries = useMemo(() => {
    if (!validation.valid) return [];
    const rightVal = validateJsonWithPosition(rightJson);
    if (!rightVal.valid) return [];
    return diffJsonDocuments(validation.parsed, rightVal.parsed);
  }, [validation, rightJson]);

  const jsonPathOut = useMemo(() => {
    if (!validation.valid) return { error: 'Fix JSON syntax first.', result: '' };
    try {
      const res = queryJsonPath(validation.parsed, jsonPathExpr);
      return { error: '', result: JSON.stringify(res, null, 2) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Invalid JSONPath', result: '' };
    }
  }, [validation, jsonPathExpr]);

  const transformJson = (action: 'format2' | 'format4' | 'minify' | 'sort' | 'flatten' | 'unflatten' | 'escape' | 'unescape') => {
    try {
      if (action === 'escape') {
        setRawJson(escapeJsonString(rawJson));
        setStatusMsg('Escaped text as JSON string literal.');
        return;
      }
      if (action === 'unescape') {
        setRawJson(unescapeJsonString(rawJson));
        setStatusMsg('Unescaped JSON string literal.');
        return;
      }
      if (action === 'format2') setRawJson(formatJsonPretty(rawJson, 2));
      if (action === 'format4') setRawJson(formatJsonPretty(rawJson, 4));
      if (action === 'minify') {
        const res = minifyJson(rawJson);
        setRawJson(res.result);
        setStatusMsg(`Minified: ${res.originalBytes} B -> ${res.minifiedBytes} B (saved ${res.savedPct}%).`);
        return;
      }
      if (action === 'sort') setRawJson(JSON.stringify(sortJsonKeysDeep(JSON.parse(rawJson)), null, 2));
      if (action === 'flatten') setRawJson(JSON.stringify(flattenJsonObject(JSON.parse(rawJson)), null, 2));
      if (action === 'unflatten') setRawJson(JSON.stringify(unflattenJsonObject(JSON.parse(rawJson)), null, 2));
      setStatusMsg('Applied transformation locally.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Transformation failed.');
    }
  };

  const handleCopy = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const handleDownload = (txt: string, filename: string) => {
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tableRows = useMemo(() => {
    if (!validation.valid) return [];
    const p = validation.parsed as Record<string, unknown>;
    const list = Array.isArray(p) ? p : Array.isArray(p?.items) ? p.items : [p];
    return list.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
  }, [validation]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              ref={fileRef}
              type="file"
              accept=".json,.yaml,.yml,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) f.text().then(setRawJson).catch(() => {});
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-medium hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Open JSON / YAML
            </button>
            <button
              type="button"
              onClick={() => { setYamlText(''); setRawJson(SAMPLE_JSON); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-medium"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Sample
            </button>
            <button type="button" onClick={() => transformJson('format2')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Format (2)</button>
            <button type="button" onClick={() => transformJson('minify')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Minify</button>
            <button type="button" onClick={() => transformJson('sort')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Sort Keys</button>
            <button type="button" onClick={() => transformJson('flatten')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Flatten</button>
            <button type="button" onClick={() => transformJson('unflatten')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Unflatten</button>
            {(mode === 'escape' || mode === 'unescape' || mode === 'studio') && (
              <>
                <button type="button" onClick={() => transformJson('escape')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Escape</button>
                <button type="button" onClick={() => transformJson('unescape')} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content">Unescape</button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleCopy(rawJson)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              Copy
            </button>
            <button
              type="button"
              onClick={() => handleDownload(rawJson, 'data.json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {validation.valid ? (
            <span className="inline-flex items-center gap-1.5 text-success">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Valid JSON ({new Blob([rawJson]).size} bytes)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-error">
              <AlertCircle className="w-4 h-4" aria-hidden="true" />
              Syntax error at line {validation.line}, col {validation.column}: {validation.message}
            </span>
          )}
          {statusMsg && <span className="text-brand font-medium">{statusMsg}</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="JSON Studio Views">
        {(
          [
            ['raw', 'Raw'],
            ['graph', 'Visual Graph'],
            ['tree', 'Tree'],
            ['table', 'Table'],
            ['schema', 'Schema'],
            ['yaml', 'YAML'],
            ['csv', 'CSV'],
            ['diff', 'Diff'],
            ['jsonpath', 'JSONPath'],
            ['typescript', 'TypeScript'],
            ['sql', 'SQL INSERT'],
          ] as [JsonTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              tab === id ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-content-secondary hover:text-content'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'raw' && (
        <textarea
          aria-label="JSON Editor"
          value={rawJson}
          onChange={(e) => { setYamlText(''); setRawJson(e.target.value); }}
          rows={15}
          spellCheck={false}
          className="w-full rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
      )}

      {tab === 'graph' && (
        validation.valid ? (
          <JsonVisualGraph data={validation.parsed} />
        ) : (
          <div className="rounded-2xl border border-line bg-surface p-4 text-xs text-error">
            Fix JSON syntax in the Raw tab to render the visual graph.
          </div>
        )
      )}

      {tab === 'tree' && (
        <div className="rounded-2xl border border-line bg-surface p-4 max-h-[520px] overflow-auto">
          {validation.valid ? (
            <JsonTreeNode label="$" value={validation.parsed} depth={0} />
          ) : (
            <p className="text-xs text-error">Fix JSON syntax in the Raw tab to render the tree view.</p>
          )}
        </div>
      )}

      {tab === 'table' && (
        <div className="rounded-2xl border border-line bg-surface p-4 overflow-x-auto">
          {tableRows.length === 0 ? (
            <p className="text-xs text-content-secondary">Provide a JSON array of objects (or object with an `items` array) to preview as a table.</p>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-surface-elevated border-b border-line">
                <tr>
                  {Object.keys(tableRows[0]).map((k) => (
                    <th key={k} className="px-3 py-2 font-semibold text-content">{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tableRows.slice(0, 80).map((row, idx) => (
                  <tr key={idx}>
                    {Object.keys(tableRows[0]).map((k) => (
                      <td key={k} className="px-3 py-2 font-mono text-content-secondary">
                        {typeof row[k] === 'object' ? JSON.stringify(row[k]) : String(row[k] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {(tab === 'schema' || tab === 'csv' || tab === 'typescript') && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => handleCopy(tab === 'schema' ? schemaOut : tab === 'csv' ? csvOut : tsOut)}
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs text-content"
            >
              Copy Result
            </button>
            <button
              type="button"
              onClick={() =>
                handleDownload(
                  tab === 'schema' ? schemaOut : tab === 'csv' ? csvOut : tsOut,
                  tab === 'schema' ? 'schema.json' : tab === 'csv' ? 'export.csv' : 'types.ts'
                )
              }
              className="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-medium"
            >
              Download
            </button>
          </div>
          <textarea
            readOnly
            rows={14}
            value={tab === 'schema' ? schemaOut : tab === 'csv' ? csvOut : tsOut}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        </div>
      )}

      {tab === 'yaml' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
            <span className="text-xs font-semibold text-content">JSON Input</span>
            <textarea
              value={rawJson}
              onChange={(e) => { setYamlText(''); setRawJson(e.target.value); }}
              rows={13}
              className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
            />
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content">YAML Output / Editable YAML Input</span>
              <button
                type="button"
                onClick={() => {
                  try {
                    const parsedY = yamlToJson(computedYaml);
                    setRawJson(JSON.stringify(parsedY, null, 2));
                    setStatusMsg('Converted YAML to JSON.');
                  } catch (e) {
                    setStatusMsg(e instanceof Error ? e.message : 'YAML parse error');
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-brand text-white text-xs font-medium"
              >
                Parse YAML → JSON
              </button>
            </div>
            <textarea
              value={computedYaml}
              onChange={(e) => setYamlText(e.target.value)}
              rows={13}
              className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
            />
          </div>
        </div>
      )}

      {tab === 'diff' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              aria-label="Left JSON document"
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              rows={9}
              className="rounded-2xl border border-line bg-surface p-3 font-mono text-xs text-content"
            />
            <textarea
              aria-label="Right JSON document"
              value={rightJson}
              onChange={(e) => setRightJson(e.target.value)}
              rows={9}
              className="rounded-2xl border border-line bg-surface p-3 font-mono text-xs text-content"
            />
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
            <h3 className="text-xs font-semibold text-content">
              Structural Differences ({diffEntries.length})
            </h3>
            {diffEntries.length === 0 ? (
              <p className="text-xs text-success">Documents are structurally identical (ignoring key order).</p>
            ) : (
              <div className="space-y-1.5 font-mono text-xs">
                {diffEntries.map((d, i) => (
                  <div key={i} className="p-2 rounded-lg bg-surface-elevated flex flex-wrap gap-2">
                    <span className="uppercase text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/15 text-brand">{d.kind}</span>
                    <span className="text-content">{d.path}</span>
                    {d.left !== undefined && <span className="text-error">- {JSON.stringify(d.left)}</span>}
                    {d.right !== undefined && <span className="text-success">+ {JSON.stringify(d.right)}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'jsonpath' && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={jsonPathExpr}
              onChange={(e) => setJsonPathExpr(e.target.value)}
              aria-label="JSONPath expression"
              className="flex-1 px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content"
            />
            <button
              type="button"
              onClick={() => setJsonPathExpr('$..category')}
              className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-mono text-content-secondary"
            >
              $..category
            </button>
          </div>
          {jsonPathOut.error ? (
            <p className="text-xs text-error">{jsonPathOut.error}</p>
          ) : (
            <textarea
              readOnly
              rows={10}
              value={jsonPathOut.result}
              className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
            />
          )}
        </div>
      )}

      {tab === 'sql' && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={sqlTable}
              onChange={(e) => setSqlTable(e.target.value)}
              placeholder="Table name"
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-mono"
            />
            <select
              value={sqlDialect}
              onChange={(e) => setSqlDialect(e.target.value as SqlDialect)}
              className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content"
            >
              <option value="postgres">PostgreSQL</option>
              <option value="mysql">MySQL</option>
              <option value="sqlite">SQLite</option>
              <option value="mssql">SQL Server</option>
            </select>
            <button
              type="button"
              onClick={() => handleDownload(sqlOut, `${sqlTable || 'data'}.sql`)}
              className="px-3 py-1.5 rounded-lg bg-brand text-white font-medium"
            >
              Download SQL
            </button>
          </div>
          <textarea
            readOnly
            rows={12}
            value={sqlOut}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        </div>
      )}
    </div>
  );
}
