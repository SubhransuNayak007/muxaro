'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  cleanCsvData,
  csvToJsonRecords,
  findAndRemoveDuplicateRows,
  generateSqlFromTable,
  mergeColumnsWithSeparator,
  parseDelimited,
  profileCsvColumns,
  serializeDelimited,
  sortAndFilterCsv,
  splitColumnByDelimiter,
  type CsvDelimiter,
  type SqlDialect,
} from '@/lib/data/data-engine';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import DataChartsPanel from './DataChartsPanel';

const SAMPLE_CSV = `id,customer,department,amount_usd,status,joined_at
101,"Patel, Aarav",Engineering,1420.50,active,2025-01-12
102,"Garcia, Sofia",Design,980.00,active,2025-02-04
103,"Miller, Liam",Engineering,2150.00,completed,2025-02-19
104,"Tanaka, Kenji",Operations,,pending,2025-03-02
103,"Miller, Liam",Engineering,2150.00,completed,2025-02-19
105,"Silva, Lucas",Design,740.25,active,2025-03-14
106,"Khan, Nadia",Product,1890.00,completed,2025-04-01
107,"Bhat, Priya",Operations,620.00,active,2025-04-18`;

type CsvTab = 'table' | 'profile' | 'clean' | 'columns' | 'charts' | 'export';

function initialTabForMode(mode: string): CsvTab {
  if (mode === 'analyze' || mode === 'missing') return 'profile';
  if (mode === 'clean' || mode === 'duplicates') return 'clean';
  if (mode === 'split-column' || mode === 'merge-columns') return 'columns';
  if (mode === 'chart') return 'charts';
  if (
    mode === 'to-json' ||
    mode === 'to-sql' ||
    mode === 'tsv-to-csv' ||
    mode === 'csv-to-tsv' ||
    mode === 'delimiter' ||
    mode === 'format'
  ) {
    return 'export';
  }
  return 'table';
}

export default function CsvStudioWorkspace({ mode = 'studio' }: { mode?: string }) {
  const { artifact } = useOpenedArtifact();
  const [rawText, setRawText] = useState<string>(() =>
    mode === 'tsv-to-csv' ? SAMPLE_CSV.replace(/,/g, '\t') : SAMPLE_CSV
  );
  const [tab, setTab] = useState<CsvTab>(() => initialTabForMode(mode));
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<number>(-1);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filterCol, setFilterCol] = useState<number>(0);
  const [filterVal, setFilterVal] = useState('');
  const [targetDelimiter, setTargetDelimiter] = useState<CsvDelimiter>(
    mode === 'csv-to-tsv' ? '\t' : ','
  );
  const [lineEnding, setLineEnding] = useState<'LF' | 'CRLF'>('LF');
  const [sqlTableName, setSqlTableName] = useState('records');
  const [sqlDialect, setSqlDialect] = useState<SqlDialect>('postgres');
  const [includeDdl, setIncludeDdl] = useState(true);
  const [splitColIdx, setSplitColIdx] = useState(1);
  const [splitSep, setSplitSep] = useState(',');
  const [mergeCols, setMergeCols] = useState<number[]>([0, 1]);
  const [mergeSep, setMergeSep] = useState(' - ');
  const [mergeName, setMergeName] = useState('combined_field');
  const [fillMissingVal, setFillMissingVal] = useState('');
  const [cleanMessage, setCleanMessage] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!artifact?.file) return;
    const n = artifact.file.name.toLowerCase();
    if (n.endsWith('.csv') || n.endsWith('.tsv') || n.endsWith('.txt')) {
      artifact.file.text().then((txt) => {
        if (txt.trim()) setRawText(txt);
      }).catch(() => {});
    }
  }, [artifact]);

  const parsed = useMemo(() => parseDelimited(rawText), [rawText]);
  const profiles = useMemo(
    () => profileCsvColumns(parsed.headers, parsed.rows),
    [parsed.headers, parsed.rows]
  );
  const dupInfo = useMemo(
    () => findAndRemoveDuplicateRows(parsed.headers, parsed.rows),
    [parsed.headers, parsed.rows]
  );

  const visibleRows = useMemo(
    () =>
      sortAndFilterCsv(parsed.headers, parsed.rows, {
        search,
        filterColumn: filterCol,
        filterValue: filterVal,
        sortColumn: sortCol >= 0 ? sortCol : undefined,
        sortDirection: sortDir,
      }),
    [parsed.headers, parsed.rows, search, filterCol, filterVal, sortCol, sortDir]
  );

  const exportedOutput = useMemo(() => {
    if (mode === 'to-json') {
      return JSON.stringify(csvToJsonRecords(rawText), null, 2);
    }
    if (mode === 'to-sql') {
      return generateSqlFromTable(parsed.headers, parsed.rows, {
        tableName: sqlTableName,
        dialect: sqlDialect,
        includeCreateTable: includeDdl,
      });
    }
    const delim: CsvDelimiter = mode === 'csv-to-tsv' ? '\t' : mode === 'tsv-to-csv' ? ',' : targetDelimiter;
    return serializeDelimited(parsed.headers, parsed.rows, delim, lineEnding === 'CRLF' ? '\r\n' : '\n');
  }, [mode, rawText, parsed, sqlTableName, sqlDialect, includeDdl, targetDelimiter, lineEnding]);

  const handleLoadFile = async (file: File) => {
    const txt = await file.text();
    setRawText(txt);
    setCleanMessage(`Loaded ${file.name}`);
  };

  const handleDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  const applyClean = (opts: { trimCells?: boolean; dropEmptyRows?: boolean; deduplicate?: boolean; normalizeHeaders?: boolean; fillMissing?: string }) => {
    const res = cleanCsvData(parsed.headers, parsed.rows, opts);
    setRawText(serializeDelimited(res.headers, res.rows, parsed.delimiter));
    setCleanMessage(
      `Updated CSV: ${res.rows.length} rows (${res.removedDuplicates} duplicates removed, ${res.removedEmpty} empty rows dropped).`
    );
  };

  const applySplitColumn = () => {
    const res = splitColumnByDelimiter(parsed.headers, parsed.rows, splitColIdx, splitSep);
    setRawText(serializeDelimited(res.headers, res.rows, parsed.delimiter));
    setCleanMessage(`Split "${parsed.headers[splitColIdx] ?? ''}" into ${res.headers.length - parsed.headers.length + 1} columns.`);
  };

  const applyMergeColumns = () => {
    const res = mergeColumnsWithSeparator(parsed.headers, parsed.rows, mergeCols, mergeName, mergeSep);
    setRawText(serializeDelimited(res.headers, res.rows, parsed.delimiter));
    setCleanMessage(`Added merged column "${mergeName}".`);
  };

  const toggleSort = (colIdx: number) => {
    if (sortCol === colIdx) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colIdx);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLoadFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-medium hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Open CSV / TSV
            </button>
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_CSV)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-medium hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Load Sample
            </button>
            <span className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-line font-mono text-content-secondary">
              {parsed.rows.length} rows
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-line font-mono text-content-secondary">
              {parsed.headers.length} columns
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-surface-elevated border border-line font-mono text-content-secondary">
              Delim: {parsed.delimiter === '\t' ? 'TAB' : parsed.delimiter}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(rawText)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              Copy CSV
            </button>
            <button
              type="button"
              onClick={() => handleDownload(rawText, 'dataset.csv', 'text/csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download CSV
            </button>
          </div>
        </div>

        <textarea
          aria-label="Raw CSV or TSV input"
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={5}
          spellCheck={false}
          className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />

        {parsed.issues.length > 0 ? (
          <div className="rounded-xl border border-warning/30 bg-warning-bg p-3 text-xs text-warning space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              Found {parsed.issues.length} CSV structural notice(s)
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {parsed.issues.slice(0, 5).map((iss, i) => (
                <li key={i}>Row {iss.row}: {iss.reason}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-success">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Valid delimited table: zero ragged rows or unclosed quotes.</span>
          </div>
        )}
        {cleanMessage && (
          <p className="text-xs text-brand font-medium">{cleanMessage}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="CSV Workspace Views">
        {(
          [
            { id: 'table', label: 'Data Grid & Filter' },
            { id: 'profile', label: 'Profile & Missing' },
            { id: 'clean', label: 'Clean & Deduplicate' },
            { id: 'columns', label: 'Split & Merge Columns' },
            { id: 'charts', label: 'Charts' },
            { id: 'export', label: 'Convert & SQL Export' },
          ] as { id: CsvTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
              tab === item.id
                ? 'bg-brand text-white border-brand'
                : 'bg-surface border-line text-content-secondary hover:text-content'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'table' && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search any cell..."
              aria-label="Search CSV cells"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            <select
              value={filterCol}
              onChange={(e) => setFilterCol(Number(e.target.value))}
              aria-label="Filter column"
              className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs text-content"
            >
              {parsed.headers.map((h, i) => (
                <option key={h + i} value={i}>{h}</option>
              ))}
            </select>
            <input
              type="text"
              value={filterVal}
              onChange={(e) => setFilterVal(e.target.value)}
              placeholder="Column contains..."
              aria-label="Filter value"
              className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs text-content"
            />
            <span className="text-xs font-mono text-content-tertiary">
              Showing {visibleRows.length} / {parsed.rows.length}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-surface-elevated border-b border-line">
                <tr>
                  {parsed.headers.map((h, i) => (
                    <th key={h + i} className="px-3 py-2 font-semibold text-content whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(i)}
                        className="inline-flex items-center gap-1 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded"
                      >
                        {h}
                        {sortCol === i && <span>{sortDir === 'asc' ? '▲' : '▼'}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleRows.slice(0, 120).map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-surface-elevated/40">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-content-secondary font-mono whitespace-nowrap">
                        {cell === '' ? <span className="text-error/70 italic">empty</span> : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {profiles.map((col) => (
            <div key={col.name + col.index} className="rounded-2xl border border-line bg-surface p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-content truncate">{col.name}</h3>
                <span className="px-2 py-0.5 rounded-md bg-brand/10 text-brand font-mono text-[11px]">
                  {col.inferredType}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2 rounded-lg bg-surface-elevated">
                  <div className="text-content-tertiary">Unique</div>
                  <div className="font-mono font-semibold text-content">{col.uniqueCount}</div>
                </div>
                <div className="p-2 rounded-lg bg-surface-elevated">
                  <div className="text-content-tertiary">Missing</div>
                  <div className="font-mono font-semibold text-content">
                    {col.missingCount} ({col.missingPct}%)
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-surface-elevated">
                  <div className="text-content-tertiary">Rows</div>
                  <div className="font-mono font-semibold text-content">{col.totalCount}</div>
                </div>
              </div>
              {col.numeric && (
                <div className="text-xs font-mono text-content-secondary bg-surface-elevated p-2.5 rounded-lg space-y-0.5">
                  <div>min {col.numeric.min} | max {col.numeric.max} | mean {col.numeric.mean.toFixed(2)}</div>
                  <div>Q1 {col.numeric.q1.toFixed(2)} | Q3 {col.numeric.q3.toFixed(2)} | σ {col.numeric.stdDev.toFixed(2)}</div>
                  {col.numeric.outlierCount > 0 && (
                    <div className="text-warning">IQR outliers detected: {col.numeric.outlierCount}</div>
                  )}
                </div>
              )}
              <div className="text-xs text-content-tertiary truncate">
                Top: {col.topValues.slice(0, 3).map((t) => `${t.value} (${t.count})`).join(', ') || 'None'}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'clean' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-content">Clean & Deduplicate Rows</h3>
              <p className="text-xs text-content-secondary">
                Detected {dupInfo.duplicateCount} exact duplicate row(s).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyClean({ trimCells: true, dropEmptyRows: true })}
              className="px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-medium hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Trim Cells & Drop Empty Rows
            </button>
            <button
              type="button"
              onClick={() => applyClean({ deduplicate: true, trimCells: true })}
              className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Remove Duplicate Rows ({dupInfo.duplicateCount})
            </button>
            <button
              type="button"
              onClick={() => applyClean({ normalizeHeaders: true })}
              className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Normalize Headers to snake_case
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
            <input
              type="text"
              value={fillMissingVal}
              onChange={(e) => setFillMissingVal(e.target.value)}
              placeholder="Fill empty cells with (e.g. 0 or N/A)"
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs text-content min-w-[220px]"
            />
            <button
              type="button"
              onClick={() => applyClean({ fillMissing: fillMissingVal })}
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content hover:border-line-hover"
            >
              Fill Missing Cells
            </button>
          </div>
        </div>
      )}

      {tab === 'columns' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
            <h3 className="text-sm font-semibold text-content">Split Column by Delimiter</h3>
            <label className="block text-xs text-content-secondary">
              Column
              <select
                value={splitColIdx}
                onChange={(e) => setSplitColIdx(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-line bg-surface-elevated text-xs text-content"
              >
                {parsed.headers.map((h, i) => (
                  <option key={h + i} value={i}>{h}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-content-secondary">
              Separator
              <input
                type="text"
                value={splitSep}
                onChange={(e) => setSplitSep(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-line bg-surface-elevated text-xs text-content font-mono"
              />
            </label>
            <button
              type="button"
              onClick={applySplitColumn}
              className="px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium hover:opacity-95"
            >
              Split Column
            </button>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
            <h3 className="text-sm font-semibold text-content">Merge Columns</h3>
            <div className="flex flex-wrap gap-2">
              {parsed.headers.map((h, i) => {
                const selected = mergeCols.includes(i);
                return (
                  <button
                    key={h + i}
                    type="button"
                    onClick={() =>
                      setMergeCols((prev) =>
                        prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs border ${
                      selected
                        ? 'bg-brand/15 border-brand text-brand font-medium'
                        : 'bg-surface-elevated border-line text-content-secondary'
                    }`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={mergeName}
                onChange={(e) => setMergeName(e.target.value)}
                placeholder="New column header"
                className="px-3 py-2 rounded-lg border border-line bg-surface-elevated text-xs text-content"
              />
              <input
                type="text"
                value={mergeSep}
                onChange={(e) => setMergeSep(e.target.value)}
                placeholder="Separator"
                className="px-3 py-2 rounded-lg border border-line bg-surface-elevated text-xs text-content font-mono"
              />
            </div>
            <button
              type="button"
              onClick={applyMergeColumns}
              className="px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium hover:opacity-95"
            >
              Merge Selected Columns
            </button>
          </div>
        </div>
      )}

      {tab === 'charts' && (
        <DataChartsPanel headers={parsed.headers} rows={parsed.rows} profiles={profiles} />
      )}

      {tab === 'export' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <FileSpreadsheet className="w-4 h-4 text-brand" aria-hidden="true" />
              <select
                value={targetDelimiter}
                onChange={(e) => setTargetDelimiter(e.target.value as CsvDelimiter)}
                aria-label="Target delimiter"
                className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content"
              >
                <option value=",">Comma (,)</option>
                <option value=";">Semicolon (;)</option>
                <option value={'\t'}>Tab (TSV)</option>
                <option value="|">Pipe (|)</option>
              </select>
              <select
                value={lineEnding}
                onChange={(e) => setLineEnding(e.target.value as 'LF' | 'CRLF')}
                aria-label="Line endings"
                className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content"
              >
                <option value="LF">LF (\n)</option>
                <option value="CRLF">CRLF (\r\n)</option>
              </select>
              {mode === 'to-sql' && (
                <>
                  <input
                    type="text"
                    value={sqlTableName}
                    onChange={(e) => setSqlTableName(e.target.value)}
                    placeholder="Table name"
                    className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-mono"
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
                  <label className="inline-flex items-center gap-1.5 text-content-secondary">
                    <input
                      type="checkbox"
                      checked={includeDdl}
                      onChange={(e) => setIncludeDdl(e.target.checked)}
                    />
                    CREATE TABLE
                  </label>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(exportedOutput)}
                className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-content"
              >
                Copy Output
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownload(
                    exportedOutput,
                    mode === 'to-json' ? 'data.json' : mode === 'to-sql' ? `${sqlTableName || 'seed'}.sql` : mode === 'csv-to-tsv' ? 'data.tsv' : 'formatted.csv',
                    'text/plain'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-medium"
              >
                Download
              </button>
            </div>
          </div>

          <textarea
            readOnly
            aria-label="Converted export output"
            value={exportedOutput}
            rows={12}
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content"
          />
        </div>
      )}
    </div>
  );
}
