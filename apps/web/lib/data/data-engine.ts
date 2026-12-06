export type DataToolSlug =
  | 'csv-studio'
  | 'json-studio'
  | 'csv-analyzer'
  | 'csv-cleaner'
  | 'csv-chart'
  | 'csv-duplicates'
  | 'csv-missing'
  | 'csv-split-column'
  | 'csv-merge-columns'
  | 'csv-sort-filter'
  | 'csv-to-json'
  | 'json-to-csv'
  | 'json-formatter'
  | 'json-validator'
  | 'json-viewer'
  | 'json-schema'
  | 'json-diff'
  | 'tsv-to-csv'
  | 'csv-to-tsv'
  | 'csv-delimiter-converter'
  | 'csv-validator'
  | 'csv-formatter'
  | 'statistics-calculator'
  | 'standard-deviation'
  | 'percentile-calculator'
  | 'yaml-json'
  | 'json-minifier'
  | 'json-sort-keys'
  | 'json-flatten'
  | 'json-unflatten'
  | 'json-escape'
  | 'json-unescape'
  | 'json-path'
  | 'json-to-typescript'
  | 'csv-to-sql'
  | 'json-to-sql'
  | 'mock-data-generator'
  | 'mock-csv';

export interface DataToolSpec {
  slug: DataToolSlug;
  title: string;
  description: string;
  tag: string;
  workspace: 'csv' | 'json' | 'stats' | 'mock';
  mode: string;
  inputAccept: string;
  keywords: string[];
  featured?: boolean;
}

export const DATA_TOOL_SPECS: ReadonlyArray<DataToolSpec> = [
  {
    slug: 'csv-studio',
    title: 'CSV Studio',
    description: 'Explore, profile, clean, chart and export tabular CSV or TSV datasets locally.',
    tag: 'CSV Suite',
    workspace: 'csv',
    mode: 'studio',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv studio', 'spreadsheet', 'data profiler', 'csv charts', 'csv cleaner'],
    featured: true,
  },
  {
    slug: 'json-studio',
    title: 'JSON Studio',
    description: 'Format, validate, inspect tree/table views, infer Schema, query JSONPath and convert to YAML or CSV.',
    tag: 'JSON Suite',
    workspace: 'json',
    mode: 'studio',
    inputAccept: '.json,.yaml,.yml,.txt',
    keywords: ['json studio', 'json formatter', 'json tree', 'json schema', 'yaml'],
    featured: true,
  },
  {
    slug: 'csv-analyzer',
    title: 'CSV Analyzer & Profiler',
    description: 'Inspect column types, missing percentages, unique values, quartiles and outliers.',
    tag: 'Profiler',
    workspace: 'csv',
    mode: 'analyze',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv analyzer', 'column stats', 'data quality', 'outliers'],
  },
  {
    slug: 'csv-cleaner',
    title: 'CSV Cleaner',
    description: 'Trim cells, strip empty lines, deduplicate rows and normalize column casing locally.',
    tag: 'Clean CSV',
    workspace: 'csv',
    mode: 'clean',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv cleaner', 'clean data', 'trim csv', 'dedupe csv'],
  },
  {
    slug: 'csv-chart',
    title: 'CSV Charts Builder',
    description: 'Generate interactive bar, line, histogram, scatter and pie charts directly from CSV columns.',
    tag: 'Charts',
    workspace: 'csv',
    mode: 'chart',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv chart', 'bar chart', 'scatter plot', 'histogram', 'pie chart'],
  },
  {
    slug: 'csv-duplicates',
    title: 'Duplicate Row Finder',
    description: 'Detect exact or key-column duplicate CSV rows and export a clean deduplicated dataset.',
    tag: 'Deduplicate',
    workspace: 'csv',
    mode: 'duplicates',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['duplicate rows', 'csv deduplicate', 'unique rows'],
  },
  {
    slug: 'csv-missing',
    title: 'Missing Value Analyzer',
    description: 'Measure empty or null cells per column and fill or drop incomplete rows.',
    tag: 'Completeness',
    workspace: 'csv',
    mode: 'missing',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['missing values', 'null cells', 'csv completeness'],
  },
  {
    slug: 'csv-split-column',
    title: 'CSV Column Splitter',
    description: 'Split a column into multiple columns using a comma, space, slash or custom delimiter.',
    tag: 'Columns',
    workspace: 'csv',
    mode: 'split-column',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['split column', 'full name split', 'csv transform'],
  },
  {
    slug: 'csv-merge-columns',
    title: 'CSV Column Merger',
    description: 'Combine two or more CSV columns into a new column with your chosen separator.',
    tag: 'Columns',
    workspace: 'csv',
    mode: 'merge-columns',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['merge columns', 'concatenate csv', 'join columns'],
  },
  {
    slug: 'csv-sort-filter',
    title: 'Sort & Filter CSV Data',
    description: 'Filter CSV rows by column expression and sort numerically or alphabetically in real time.',
    tag: 'Query CSV',
    workspace: 'csv',
    mode: 'sort-filter',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['sort csv', 'filter csv', 'csv search'],
  },
  {
    slug: 'csv-to-json',
    title: 'CSV to JSON Converter',
    description: 'Convert delimited CSV/TSV files into typed arrays of JSON objects.',
    tag: 'Convert',
    workspace: 'csv',
    mode: 'to-json',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv to json', 'tabular json'],
  },
  {
    slug: 'json-to-csv',
    title: 'JSON to CSV Converter',
    description: 'Flatten nested JSON arrays and export clean, RFC-4180 CSV spreadsheets.',
    tag: 'Convert',
    workspace: 'json',
    mode: 'csv',
    inputAccept: '.json,.txt',
    keywords: ['json to csv', 'flatten json array', 'export csv'],
  },
  {
    slug: 'json-formatter',
    title: 'JSON Formatter & Beautifier',
    description: 'Pretty-print JSON with 2-space, 4-space or tab indentation in one click.',
    tag: 'JSON Format',
    workspace: 'json',
    mode: 'format',
    inputAccept: '.json,.txt',
    keywords: ['json formatter', 'pretty print json', 'beautify json'],
    featured: true,
  },
  {
    slug: 'json-validator',
    title: 'JSON Validator',
    description: 'Check JSON syntax strictly with exact line and column error reporting.',
    tag: 'Validate',
    workspace: 'json',
    mode: 'validate',
    inputAccept: '.json,.txt',
    keywords: ['json validator', 'json lint', 'syntax check'],
  },
  {
    slug: 'json-viewer',
    title: 'JSON Tree Viewer',
    description: 'Explore deep nested JSON documents with collapsible tree nodes and quick copy paths.',
    tag: 'Tree View',
    workspace: 'json',
    mode: 'tree',
    inputAccept: '.json,.txt',
    keywords: ['json viewer', 'json tree', 'collapsible json'],
  },
  {
    slug: 'json-schema',
    title: 'JSON Schema Generator',
    description: 'Infer Draft 2020-12 JSON Schema definitions with formats and required fields from sample payloads.',
    tag: 'Schema',
    workspace: 'json',
    mode: 'schema',
    inputAccept: '.json,.txt',
    keywords: ['json schema generator', 'infer schema', 'openapi schema'],
  },
  {
    slug: 'json-diff',
    title: 'JSON Diff Checker',
    description: 'Compare two JSON documents structurally while ignoring object key ordering.',
    tag: 'Compare',
    workspace: 'json',
    mode: 'diff',
    inputAccept: '.json,.txt',
    keywords: ['json diff', 'compare json', 'structural diff'],
  },
  {
    slug: 'tsv-to-csv',
    title: 'TSV to CSV Converter',
    description: 'Convert tab-separated spreadsheets cleanly into properly quoted CSV.',
    tag: 'Delimiter',
    workspace: 'csv',
    mode: 'tsv-to-csv',
    inputAccept: '.tsv,.txt,.csv',
    keywords: ['tsv to csv', 'tab separated'],
  },
  {
    slug: 'csv-to-tsv',
    title: 'CSV to TSV Converter',
    description: 'Convert CSV files to clean tab-separated TSV format.',
    tag: 'Delimiter',
    workspace: 'csv',
    mode: 'csv-to-tsv',
    inputAccept: '.csv,.txt',
    keywords: ['csv to tsv', 'tab export'],
  },
  {
    slug: 'csv-delimiter-converter',
    title: 'CSV Delimiter Converter',
    description: 'Switch between comma, semicolon, tab and pipe delimiters safely.',
    tag: 'Delimiter',
    workspace: 'csv',
    mode: 'delimiter',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv delimiter', 'semicolon csv', 'pipe delimited'],
  },
  {
    slug: 'csv-validator',
    title: 'CSV Validator',
    description: 'Detect ragged row lengths, unclosed quotes and duplicate headers in CSV files.',
    tag: 'Validate',
    workspace: 'csv',
    mode: 'validate',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv validator', 'ragged rows', 'lint csv'],
  },
  {
    slug: 'csv-formatter',
    title: 'CSV Formatter',
    description: 'Normalize cell quoting, trim whitespace and standardize CRLF/LF line endings.',
    tag: 'Normalize',
    workspace: 'csv',
    mode: 'format',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv formatter', 'normalize csv'],
  },
  {
    slug: 'statistics-calculator',
    title: 'Statistics Calculator',
    description: 'Calculate mean, median, mode, variance, standard deviation, percentiles and IQR outliers.',
    tag: 'Stats',
    workspace: 'stats',
    mode: 'all',
    inputAccept: '.txt,.csv',
    keywords: ['statistics calculator', 'mean median mode', 'outliers'],
  },
  {
    slug: 'standard-deviation',
    title: 'Standard Deviation Calculator',
    description: 'Compute sample and population standard deviation and variance from any dataset.',
    tag: 'Variance',
    workspace: 'stats',
    mode: 'stddev',
    inputAccept: '.txt,.csv',
    keywords: ['standard deviation', 'variance', 'sigma'],
  },
  {
    slug: 'percentile-calculator',
    title: 'Percentile & Quartile Calculator',
    description: 'Inspect Q1, Q3, IQR and P10 through P99 percentiles instantly.',
    tag: 'Quartiles',
    workspace: 'stats',
    mode: 'percentiles',
    inputAccept: '.txt,.csv',
    keywords: ['percentile calculator', 'quartiles', 'iqr'],
  },
  {
    slug: 'yaml-json',
    title: 'YAML to JSON & JSON to YAML',
    description: 'Convert cleanly between YAML configs and JSON payloads locally.',
    tag: 'YAML ⇄ JSON',
    workspace: 'json',
    mode: 'yaml',
    inputAccept: '.yaml,.yml,.json,.txt',
    keywords: ['yaml to json', 'json to yaml', 'config converter'],
  },
  {
    slug: 'json-minifier',
    title: 'JSON Minifier',
    description: 'Strip unnecessary whitespace from JSON payloads and check exact byte savings.',
    tag: 'Minify',
    workspace: 'json',
    mode: 'minify',
    inputAccept: '.json,.txt',
    keywords: ['json minifier', 'compact json', 'compress json'],
  },
  {
    slug: 'json-sort-keys',
    title: 'JSON Sort Keys',
    description: 'Recursively sort every object key alphabetically for clean git diffs.',
    tag: 'Normalize',
    workspace: 'json',
    mode: 'sort-keys',
    inputAccept: '.json,.txt',
    keywords: ['json sort keys', 'alphabetize json'],
  },
  {
    slug: 'json-flatten',
    title: 'JSON Flatten',
    description: 'Flatten nested JSON trees into single-level dot-notation key/value maps.',
    tag: 'Transform',
    workspace: 'json',
    mode: 'flatten',
    inputAccept: '.json,.txt',
    keywords: ['json flatten', 'dot notation'],
  },
  {
    slug: 'json-unflatten',
    title: 'JSON Unflatten',
    description: 'Expand flat dot-notation keys back into nested JSON objects and arrays.',
    tag: 'Transform',
    workspace: 'json',
    mode: 'unflatten',
    inputAccept: '.json,.txt',
    keywords: ['json unflatten', 'nest dot keys'],
  },
  {
    slug: 'json-escape',
    title: 'JSON String Escape',
    description: 'Escape multiline strings, quotes and tabs into safe JSON string literals.',
    tag: 'Strings',
    workspace: 'json',
    mode: 'escape',
    inputAccept: '.txt,.json',
    keywords: ['json escape', 'escape string'],
  },
  {
    slug: 'json-unescape',
    title: 'JSON String Unescape',
    description: 'Decode escaped JSON string literals back into readable multiline text.',
    tag: 'Strings',
    workspace: 'json',
    mode: 'unescape',
    inputAccept: '.txt,.json',
    keywords: ['json unescape', 'unescape string'],
  },
  {
    slug: 'json-path',
    title: 'JSONPath Query Tester',
    description: 'Evaluate JSONPath expressions such as $.items[*].price or recursive filters locally.',
    tag: 'JSONPath',
    workspace: 'json',
    mode: 'jsonpath',
    inputAccept: '.json,.txt',
    keywords: ['jsonpath', 'query json', 'filter json'],
  },
  {
    slug: 'json-to-typescript',
    title: 'JSON to TypeScript Interfaces',
    description: 'Generate clean TypeScript interfaces from any sample JSON object or API response.',
    tag: 'TypeScript',
    workspace: 'json',
    mode: 'typescript',
    inputAccept: '.json,.txt',
    keywords: ['json to typescript', 'ts interfaces', 'type generator'],
  },
  {
    slug: 'csv-to-sql',
    title: 'CSV to SQL INSERT & DDL',
    description: 'Generate Postgres, MySQL, SQLite or SQL Server CREATE TABLE and INSERT scripts from CSV.',
    tag: 'SQL Export',
    workspace: 'csv',
    mode: 'to-sql',
    inputAccept: '.csv,.tsv,.txt',
    keywords: ['csv to sql', 'sql insert generator', 'create table'],
  },
  {
    slug: 'json-to-sql',
    title: 'JSON to SQL INSERT & DDL',
    description: 'Convert an array of JSON objects into dialect-safe batched SQL INSERT statements.',
    tag: 'SQL Export',
    workspace: 'json',
    mode: 'sql',
    inputAccept: '.json,.txt',
    keywords: ['json to sql', 'sql insert', 'database seed'],
  },
  {
    slug: 'mock-data-generator',
    title: 'Mock Data Generator',
    description: 'Generate synthetic user, order, product and event records as JSON, CSV, SQL or TypeScript.',
    tag: 'Fixtures',
    workspace: 'mock',
    mode: 'all',
    inputAccept: '.json',
    keywords: ['mock data', 'synthetic dataset', 'test fixtures', 'fake data'],
    featured: true,
  },
  {
    slug: 'mock-csv',
    title: 'Mock CSV Dataset Generator',
    description: 'Generate realistic test CSV spreadsheets from built-in presets or custom schemas.',
    tag: 'Fixtures',
    workspace: 'mock',
    mode: 'csv',
    inputAccept: '.csv',
    keywords: ['mock csv', 'dummy csv', 'test csv'],
  },
];

export const DATA_TOOL_SPEC_MAP: Record<string, DataToolSpec> = Object.fromEntries(
  DATA_TOOL_SPECS.map((s) => [s.slug, s])
);

export type CsvDelimiter = ',' | ';' | '\t' | '|';

export interface CsvParseIssue {
  row: number;
  reason: string;
}

export interface ParsedDelimitedTable {
  headers: string[];
  rows: string[][];
  delimiter: CsvDelimiter;
  lineEnding: 'CRLF' | 'LF';
  issues: CsvParseIssue[];
}

export interface ColumnProfile {
  name: string;
  index: number;
  inferredType: 'number' | 'date' | 'boolean' | 'email' | 'url' | 'string' | 'empty';
  totalCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValues: string[];
  topValues: { value: string; count: number }[];
  numeric?: {
    min: number;
    max: number;
    mean: number;
    median: number;
    stdDev: number;
    q1: number;
    q3: number;
    outlierCount: number;
  };
}

export interface DescriptiveStats {
  count: number;
  sum: number;
  mean: number;
  median: number;
  modes: number[];
  variancePop: number;
  varianceSample: number;
  stdDevPop: number;
  stdDevSample: number;
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  p95: number;
  p99: number;
  outliers: number[];
  skewness: number;
}

export function detectDelimiter(text: string): CsvDelimiter {
  const sampleLines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .slice(0, 8);
  if (sampleLines.length === 0) return ',';

  const candidates: CsvDelimiter[] = [',', '\t', ';', '|'];
  let best: CsvDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => countUnquotedDelimiter(line, delim));
    const first = counts[0] ?? 0;
    if (first === 0) continue;
    const consistent = counts.filter((c) => c === first).length;
    const score = consistent * 100 + first;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }
  return best;
}

function countUnquotedDelimiter(line: string, delim: string): number {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delim) {
      count += 1;
    }
  }
  return count;
}

export function parseDelimited(text: string, forcedDelimiter?: CsvDelimiter): ParsedDelimitedTable {
  const clean = text.replace(/^\uFEFF/, '');
  const lineEnding: 'CRLF' | 'LF' = clean.includes('\r\n') ? 'CRLF' : 'LF';
  const delimiter = forcedDelimiter ?? detectDelimiter(clean);
  const issues: CsvParseIssue[] = [];

  if (!clean.trim()) {
    return { headers: [], rows: [], delimiter, lineEnding, issues };
  }

  const records: string[][] = [];
  let currentRow: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(cell);
      records.push(currentRow);
      currentRow = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(cell);
      records.push(currentRow);
      currentRow = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    issues.push({ row: records.length + 1, reason: 'Unclosed quoted field before end of file.' });
  }
  if (cell.length > 0 || currentRow.length > 0) {
    currentRow.push(cell);
    records.push(currentRow);
  }

  while (records.length > 0 && records[records.length - 1].every((v) => v === '')) {
    records.pop();
  }

  if (records.length === 0) {
    return { headers: [], rows: [], delimiter, lineEnding, issues };
  }

  const headers = records[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
  const seenHeaders = new Set<string>();
  headers.forEach((h) => {
    const lower = h.toLowerCase();
    if (seenHeaders.has(lower)) {
      issues.push({ row: 1, reason: `Duplicate column header "${h}".` });
    }
    seenHeaders.add(lower);
  });

  const rows: string[][] = [];
  for (let r = 1; r < records.length; r += 1) {
    const row = records[r];
    if (row.length === 1 && row[0].trim() === '') continue;
    if (row.length !== headers.length) {
      issues.push({
        row: r + 1,
        reason: `Expected ${headers.length} columns but found ${row.length}.`,
      });
    }
    const normalized = headers.map((_, idx) => row[idx] ?? '');
    rows.push(normalized);
  }

  return { headers, rows, delimiter, lineEnding, issues };
}

export function serializeDelimited(
  headers: string[],
  rows: string[][],
  delimiter: CsvDelimiter = ',',
  lineEnding: '\n' | '\r\n' = '\n'
): string {
  const escapeCell = (raw: string): string => {
    const val = raw ?? '';
    const needsQuotes =
      val.includes(delimiter) || val.includes('"') || val.includes('\n') || val.includes('\r');
    if (!needsQuotes) return val;
    return `"${val.replace(/"/g, '""')}"`;
  };
  const all = [headers, ...rows];
  return all.map((r) => r.map(escapeCell).join(delimiter)).join(lineEnding);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/\S+$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?/;
const BOOL_SET = new Set(['true', 'false', 'yes', 'no']);

export function profileCsvColumns(headers: string[], rows: string[][]): ColumnProfile[] {
  return headers.map((name, index) => {
    const values = rows.map((r) => (r[index] ?? '').trim());
    const nonEmpty = values.filter((v) => v !== '');
    const missingCount = values.length - nonEmpty.length;
    const freq = new Map<string, number>();
    for (const v of nonEmpty) {
      freq.set(v, (freq.get(v) ?? 0) + 1);
    }

    let inferredType: ColumnProfile['inferredType'] = 'string';
    const numericVals: number[] = [];

    if (nonEmpty.length === 0) {
      inferredType = 'empty';
    } else if (nonEmpty.every((v) => Number.isFinite(Number(v.replace(/,/g, ''))))) {
      inferredType = 'number';
      for (const v of nonEmpty) numericVals.push(Number(v.replace(/,/g, '')));
    } else if (nonEmpty.every((v) => BOOL_SET.has(v.toLowerCase()))) {
      inferredType = 'boolean';
    } else if (nonEmpty.every((v) => EMAIL_RE.test(v))) {
      inferredType = 'email';
    } else if (nonEmpty.every((v) => URL_RE.test(v))) {
      inferredType = 'url';
    } else if (nonEmpty.every((v) => DATE_RE.test(v) && !Number.isNaN(Date.parse(v)))) {
      inferredType = 'date';
    }

    let numeric: ColumnProfile['numeric'];
    if (numericVals.length > 0) {
      const stats = computeDescriptiveStats(numericVals);
      numeric = {
        min: stats.min,
        max: stats.max,
        mean: stats.mean,
        median: stats.median,
        stdDev: stats.stdDevSample,
        q1: stats.q1,
        q3: stats.q3,
        outlierCount: stats.outliers.length,
      };
    }

    const topValues = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([value, count]) => ({ value, count }));

    return {
      name,
      index,
      inferredType,
      totalCount: values.length,
      missingCount,
      missingPct: values.length > 0 ? Math.round((missingCount / values.length) * 1000) / 10 : 0,
      uniqueCount: freq.size,
      sampleValues: nonEmpty.slice(0, 4),
      topValues,
      numeric,
    };
  });
}

export function cleanCsvData(
  headers: string[],
  rows: string[][],
  options: {
    trimCells?: boolean;
    dropEmptyRows?: boolean;
    deduplicate?: boolean;
    fillMissing?: string;
    normalizeHeaders?: boolean;
  }
): { headers: string[]; rows: string[][]; removedEmpty: number; removedDuplicates: number } {
  const nextHeaders = options.normalizeHeaders
    ? headers.map((h) =>
        h
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'column'
      )
    : [...headers];

  let nextRows = rows.map((row) =>
    row.map((cell) => {
      let val = options.trimCells ? cell.trim() : cell;
      if (val === '' && options.fillMissing !== undefined && options.fillMissing !== '') {
        val = options.fillMissing;
      }
      return val;
    })
  );

  let removedEmpty = 0;
  if (options.dropEmptyRows) {
    const before = nextRows.length;
    nextRows = nextRows.filter((row) => row.some((c) => c.trim() !== ''));
    removedEmpty = before - nextRows.length;
  }

  let removedDuplicates = 0;
  if (options.deduplicate) {
    const deduped = findAndRemoveDuplicateRows(nextHeaders, nextRows);
    nextRows = deduped.uniqueRows;
    removedDuplicates = deduped.duplicateCount;
  }

  return { headers: nextHeaders, rows: nextRows, removedEmpty, removedDuplicates };
}

export function findAndRemoveDuplicateRows(
  _headers: string[],
  rows: string[][],
  keyColumns?: number[]
): { uniqueRows: string[][]; duplicateCount: number; duplicateIndices: number[] } {
  const seen = new Set<string>();
  const uniqueRows: string[][] = [];
  const duplicateIndices: number[] = [];

  rows.forEach((row, idx) => {
    const key =
      keyColumns && keyColumns.length > 0
        ? JSON.stringify(keyColumns.map((colIdx) => row[colIdx] ?? ''))
        : JSON.stringify(row);
    if (seen.has(key)) {
      duplicateIndices.push(idx);
    } else {
      seen.add(key);
      uniqueRows.push(row);
    }
  });

  return {
    uniqueRows,
    duplicateCount: duplicateIndices.length,
    duplicateIndices,
  };
}

export function splitColumnByDelimiter(
  headers: string[],
  rows: string[][],
  columnIndex: number,
  separator: string,
  maxParts = 4
): { headers: string[]; rows: string[][] } {
  if (columnIndex < 0 || columnIndex >= headers.length || !separator) {
    return { headers, rows };
  }
  const splitRows = rows.map((row) => {
    const val = row[columnIndex] ?? '';
    const parts = val.split(separator);
    if (parts.length > maxParts) {
      const head = parts.slice(0, maxParts - 1);
      head.push(parts.slice(maxParts - 1).join(separator));
      return head;
    }
    return parts;
  });
  const partCount = Math.max(2, ...splitRows.map((p) => p.length));
  const baseName = headers[columnIndex];
  const newNames = Array.from({ length: partCount }, (_, i) => `${baseName}_${i + 1}`);

  const nextHeaders = [
    ...headers.slice(0, columnIndex),
    ...newNames,
    ...headers.slice(columnIndex + 1),
  ];
  const nextRows = rows.map((row, rIdx) => {
    const parts = splitRows[rIdx];
    const padded = Array.from({ length: partCount }, (_, i) => (parts[i] ?? '').trim());
    return [...row.slice(0, columnIndex), ...padded, ...row.slice(columnIndex + 1)];
  });
  return { headers: nextHeaders, rows: nextRows };
}

export function mergeColumnsWithSeparator(
  headers: string[],
  rows: string[][],
  columnIndices: number[],
  mergedHeader: string,
  separator = ' '
): { headers: string[]; rows: string[][] } {
  const validIndices = columnIndices.filter((i) => i >= 0 && i < headers.length);
  if (validIndices.length < 2) return { headers, rows };
  const mergedName = mergedHeader.trim() || validIndices.map((i) => headers[i]).join('_');
  return {
    headers: [...headers, mergedName],
    rows: rows.map((row) => [
      ...row,
      validIndices
        .map((i) => (row[i] ?? '').trim())
        .filter((v) => v.length > 0)
        .join(separator),
    ]),
  };
}

export function sortAndFilterCsv(
  headers: string[],
  rows: string[][],
  options: {
    search?: string;
    filterColumn?: number;
    filterValue?: string;
    sortColumn?: number;
    sortDirection?: 'asc' | 'desc';
  }
): string[][] {
  const needle = (options.search ?? '').trim().toLowerCase();
  const colFilter = (options.filterValue ?? '').trim().toLowerCase();

  let result = rows.filter((row) => {
    if (needle && !row.some((cell) => cell.toLowerCase().includes(needle))) {
      return false;
    }
    if (
      colFilter &&
      options.filterColumn !== undefined &&
      options.filterColumn >= 0 &&
      options.filterColumn < headers.length
    ) {
      if (!(row[options.filterColumn] ?? '').toLowerCase().includes(colFilter)) {
        return false;
      }
    }
    return true;
  });

  if (
    options.sortColumn !== undefined &&
    options.sortColumn >= 0 &&
    options.sortColumn < headers.length
  ) {
    const idx = options.sortColumn;
    const dir = options.sortDirection === 'desc' ? -1 : 1;
    result = [...result].sort((a, b) => {
      const av = (a[idx] ?? '').trim();
      const bv = (b[idx] ?? '').trim();
      const an = Number(av.replace(/,/g, ''));
      const bn = Number(bv.replace(/,/g, ''));
      if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) {
        return (an - bn) * dir;
      }
      return av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
  }

  return result;
}

export function csvToJsonRecords(
  text: string,
  options?: { delimiter?: CsvDelimiter; inferTypes?: boolean }
): Record<string, unknown>[] {
  const parsed = parseDelimited(text, options?.delimiter);
  const infer = options?.inferTypes ?? true;
  return parsed.rows.map((row) => {
    const obj: Record<string, unknown> = {};
    parsed.headers.forEach((h, i) => {
      const raw = row[i] ?? '';
      if (!infer) {
        obj[h] = raw;
        return;
      }
      const trimmed = raw.trim();
      if (trimmed === '') {
        obj[h] = null;
      } else if (trimmed === 'true') {
        obj[h] = true;
      } else if (trimmed === 'false') {
        obj[h] = false;
      } else if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
        obj[h] = Number(trimmed);
      } else {
        obj[h] = raw;
      }
    });
    return obj;
  });
}

export function jsonRecordsToCsv(input: unknown, delimiter: CsvDelimiter = ','): string {
  const arr = Array.isArray(input) ? input : [input];
  const flattened: Record<string, unknown>[] = arr.map((item) =>
    item && typeof item === 'object' ? flattenJsonObject(item) : { value: item }
  );
  const headersSet = new Set<string>();
  for (const rec of flattened) {
    for (const k of Object.keys(rec)) headersSet.add(k);
  }
  const headers = [...headersSet];
  const rows = flattened.map((rec) =>
    headers.map((h) => {
      const val = rec[h];
      if (val === null || val === undefined) return '';
      if (typeof val === 'object') return JSON.stringify(val);
      return String(val);
    })
  );
  return serializeDelimited(headers, rows, delimiter);
}

export type SqlDialect = 'postgres' | 'mysql' | 'sqlite' | 'mssql';

function quoteSqlIdent(name: string, dialect: SqlDialect): string {
  const safe = name.replace(/["`[\]]/g, '') || 'col';
  if (dialect === 'mysql') return `\`${safe}\``;
  if (dialect === 'mssql') return `[${safe}]`;
  return `"${safe}"`;
}

function escapeSqlValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return 'NULL';
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  const s = typeof val === 'string' ? val : JSON.stringify(val);
  if (/^-?\d+(\.\d+)?$/.test(s.trim())) return s.trim();
  if (s.toLowerCase() === 'true' || s.toLowerCase() === 'false') return s.toUpperCase();
  return `'${s.replace(/'/g, "''")}'`;
}

export function generateSqlFromTable(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
  options: {
    tableName?: string;
    dialect?: SqlDialect;
    includeCreateTable?: boolean;
    batchSize?: number;
  }
): string {
  const dialect = options.dialect ?? 'postgres';
  const tableName = quoteSqlIdent((options.tableName ?? 'records').trim() || 'records', dialect);
  const batchSize = Math.max(1, Math.min(500, options.batchSize ?? 100));
  const lines: string[] = [];

  if (options.includeCreateTable) {
    const cols = headers.map((h, i) => {
      const vals = rows.map((r) => r[i]).filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
      let sqlType = 'TEXT';
      if (vals.length > 0 && vals.every((v) => typeof v === 'number' || /^-?\d+$/.test(String(v).trim()))) {
        sqlType = dialect === 'postgres' ? 'BIGINT' : 'INTEGER';
      } else if (
        vals.length > 0 &&
        vals.every((v) => typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v).trim()))
      ) {
        sqlType = 'DOUBLE PRECISION';
      } else if (
        vals.length > 0 &&
        vals.every((v) => typeof v === 'boolean' || BOOL_SET.has(String(v).toLowerCase()))
      ) {
        sqlType = 'BOOLEAN';
      }
      return `  ${quoteSqlIdent(h, dialect)} ${sqlType}`;
    });
    lines.push(`CREATE TABLE ${tableName} (\n${cols.join(',\n')}\n);\n`);
  }

  const colList = headers.map((h) => quoteSqlIdent(h, dialect)).join(', ');
  for (let start = 0; start < rows.length; start += batchSize) {
    const chunk = rows.slice(start, start + batchSize);
    const values = chunk
      .map((r) => `  (${headers.map((_, idx) => escapeSqlValue(r[idx])).join(', ')})`)
      .join(',\n');
    lines.push(`INSERT INTO ${tableName} (${colList}) VALUES\n${values};`);
  }

  return lines.join('\n');
}

export function jsonToSqlStatements(
  input: unknown,
  options: { tableName?: string; dialect?: SqlDialect; includeCreateTable?: boolean; batchSize?: number }
): string {
  const arr = Array.isArray(input) ? input : [input];
  const flat: Record<string, unknown>[] = arr.map((r) =>
    r && typeof r === 'object' ? flattenJsonObject(r) : { value: r }
  );
  const headersSet = new Set<string>();
  flat.forEach((r) => Object.keys(r).forEach((k) => headersSet.add(k)));
  const headers = [...headersSet];
  const rows = flat.map((r) => headers.map((h) => (r[h] as string | number | boolean | null | undefined) ?? null));
  return generateSqlFromTable(headers, rows, options);
}

export interface JsonValidationResult {
  valid: boolean;
  parsed?: unknown;
  line?: number;
  column?: number;
  message?: string;
}

export function validateJsonWithPosition(text: string): JsonValidationResult {
  if (!text.trim()) {
    return { valid: false, line: 1, column: 1, message: 'Empty JSON input.' };
  }
  try {
    const parsed = JSON.parse(text);
    return { valid: true, parsed };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const posMatch = msg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const offset = Number(posMatch[1]);
      const slice = text.slice(0, offset);
      const lines = slice.split('\n');
      return {
        valid: false,
        line: lines.length,
        column: (lines[lines.length - 1]?.length ?? 0) + 1,
        message: msg,
      };
    }
    const lcMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    return {
      valid: false,
      line: lcMatch ? Number(lcMatch[1]) : 1,
      column: lcMatch ? Number(lcMatch[2]) : 1,
      message: msg,
    };
  }
}

export function formatJsonPretty(text: string, indent: number | '\t' = 2): string {
  const parsed = JSON.parse(text);
  return JSON.stringify(parsed, null, indent);
}

export function minifyJson(text: string): {
  result: string;
  originalBytes: number;
  minifiedBytes: number;
  savedPct: number;
} {
  const parsed = JSON.parse(text);
  const result = JSON.stringify(parsed);
  const originalBytes = new TextEncoder().encode(text).length;
  const minifiedBytes = new TextEncoder().encode(result).length;
  const savedPct =
    originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - minifiedBytes) / originalBytes) * 1000) / 10) : 0;
  return { result, originalBytes, minifiedBytes, savedPct };
}

export function sortJsonKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonKeysDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort((a, b) => a.localeCompare(b))) {
      out[k] = sortJsonKeysDeep((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

export function flattenJsonObject(value: unknown, separator = '.'): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (node: unknown, prefix: string) => {
    if (Array.isArray(node)) {
      if (node.length === 0) {
        out[prefix || 'root'] = [];
        return;
      }
      node.forEach((item, idx) => walk(item, prefix ? `${prefix}${separator}${idx}` : String(idx)));
      return;
    }
    if (node && typeof node === 'object') {
      const entries = Object.entries(node as Record<string, unknown>);
      if (entries.length === 0 && prefix) {
        out[prefix] = {};
        return;
      }
      for (const [k, v] of entries) {
        walk(v, prefix ? `${prefix}${separator}${k}` : k);
      }
      return;
    }
    out[prefix || 'value'] = node;
  };
  walk(value, '');
  return out;
}

export function unflattenJsonObject(flat: Record<string, unknown>, separator = '.'): unknown {
  const root: Record<string, unknown> = {};
  for (const [compoundKey, val] of Object.entries(flat)) {
    const parts = compoundKey.split(separator).filter(Boolean);
    if (parts.length === 0) continue;
    let cursor: Record<string, unknown> = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const part = parts[i];
      const nextPart = parts[i + 1];
      if (!cursor[part] || typeof cursor[part] !== 'object') {
        cursor[part] = /^\d+$/.test(nextPart) ? [] : {};
      }
      cursor = cursor[part] as Record<string, unknown>;
    }
    cursor[parts[parts.length - 1]] = val;
  }
  return root;
}

export function escapeJsonString(raw: string): string {
  return JSON.stringify(raw);
}

export function unescapeJsonString(escaped: string): string {
  const trimmed = escaped.trim();
  const wrapped = trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed : `"${trimmed}"`;
  return String(JSON.parse(wrapped));
}

export interface JsonDiffEntry {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  left?: unknown;
  right?: unknown;
}

export function diffJsonDocuments(left: unknown, right: unknown, path = '$'): JsonDiffEntry[] {
  if (Object.is(left, right)) return [];
  if (typeof left !== typeof right || left === null || right === null) {
    return [{ path, kind: 'changed', left, right }];
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    const out: JsonDiffEntry[] = [];
    const maxLen = Math.max(left.length, right.length);
    for (let i = 0; i < maxLen; i += 1) {
      const subPath = `${path}[${i}]`;
      if (i >= left.length) out.push({ path: subPath, kind: 'added', right: right[i] });
      else if (i >= right.length) out.push({ path: subPath, kind: 'removed', left: left[i] });
      else out.push(...diffJsonDocuments(left[i], right[i], subPath));
    }
    return out;
  }
  if (Array.isArray(left) !== Array.isArray(right)) {
    return [{ path, kind: 'changed', left, right }];
  }
  if (typeof left === 'object' && typeof right === 'object') {
    const lObj = left as Record<string, unknown>;
    const rObj = right as Record<string, unknown>;
    const keys = new Set([...Object.keys(lObj), ...Object.keys(rObj)]);
    const out: JsonDiffEntry[] = [];
    for (const k of [...keys].sort()) {
      const subPath = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? `${path}.${k}` : `${path}["${k}"]`;
      if (!(k in lObj)) out.push({ path: subPath, kind: 'added', right: rObj[k] });
      else if (!(k in rObj)) out.push({ path: subPath, kind: 'removed', left: lObj[k] });
      else out.push(...diffJsonDocuments(lObj[k], rObj[k], subPath));
    }
    return out;
  }
  return [{ path, kind: 'changed', left, right }];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function inferJsonSchema(value: unknown, title = 'Root'): Record<string, unknown> {
  const schema = inferNodeSchema(value);
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title,
    ...schema,
  };
}

function inferNodeSchema(value: unknown): Record<string, unknown> {
  if (value === null) return { type: 'null' };
  if (typeof value === 'boolean') return { type: 'boolean' };
  if (typeof value === 'number') return { type: Number.isInteger(value) ? 'integer' : 'number' };
  if (typeof value === 'string') {
    const s: Record<string, unknown> = { type: 'string' };
    if (EMAIL_RE.test(value)) s.format = 'email';
    else if (UUID_RE.test(value)) s.format = 'uuid';
    else if (URL_RE.test(value)) s.format = 'uri';
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) s.format = 'date-time';
    else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) s.format = 'date';
    return s;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return { type: 'array', items: {} };
    const first = inferNodeSchema(value[0]);
    const allSameType = value.every((v) => inferNodeSchema(v).type === first.type);
    return {
      type: 'array',
      items: allSameType ? first : { oneOf: value.slice(0, 5).map(inferNodeSchema) },
    };
  }
  const obj = value as Record<string, unknown>;
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    properties[k] = inferNodeSchema(v);
    if (v !== null && v !== undefined) required.push(k);
  }
  return {
    type: 'object',
    properties,
    required,
    additionalProperties: false,
  };
}

function toPascalCase(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return cleaned || 'Item';
}

export function jsonToTypeScriptInterfaces(value: unknown, rootName = 'RootRecord'): string {
  const interfaces = new Map<string, string>();
  const resolveType = (node: unknown, hintName: string): string => {
    if (node === null) return 'null';
    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
      return typeof node;
    }
    if (Array.isArray(node)) {
      if (node.length === 0) return 'unknown[]';
      const elemTypes = [...new Set(node.slice(0, 10).map((item) => resolveType(item, hintName)))];
      const joined = elemTypes.length === 1 ? elemTypes[0] : `(${elemTypes.join(' | ')})`;
      return `${joined}[]`;
    }
    const obj = node as Record<string, unknown>;
    const ifaceName = toPascalCase(hintName);
    const lines = Object.entries(obj).map(([k, v]) => {
      const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
      const t = resolveType(v, k);
      return `  ${safeKey}: ${t};`;
    });
    const body = `export interface ${ifaceName} {\n${lines.join('\n')}\n}`;
    interfaces.set(ifaceName, body);
    return ifaceName;
  };

  if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object' && value[0] !== null) {
    resolveType(value[0], rootName);
  } else {
    resolveType(value, rootName);
  }
  return [...interfaces.values()].join('\n\n');
}

export function queryJsonPath(
  root: unknown,
  expression: string
): { paths: string[]; values: unknown[] } {
  const expr = expression.trim();
  if (!expr.startsWith('$')) {
    throw new Error('JSONPath expressions must start with $');
  }
  let current: { path: string; val: unknown }[] = [{ path: '$', val: root }];
  let rest = expr.slice(1);

  while (rest.length > 0) {
    if (rest.startsWith('..')) {
      rest = rest.slice(2);
      const keyMatch = rest.match(/^([a-zA-Z0-9_$-]+)/);
      if (!keyMatch) break;
      const targetKey = keyMatch[1];
      rest = rest.slice(targetKey.length);
      const nextMatches: { path: string; val: unknown }[] = [];
      const scan = (node: unknown, p: string) => {
        if (Array.isArray(node)) {
          node.forEach((el, idx) => scan(el, `${p}[${idx}]`));
        } else if (node && typeof node === 'object') {
          for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
            const np = `${p}.${k}`;
            if (k === targetKey) nextMatches.push({ path: np, val: v });
            scan(v, np);
          }
        }
      };
      current.forEach((c) => scan(c.val, c.path));
      current = nextMatches;
      continue;
    }

    if (rest.startsWith('.')) {
      rest = rest.slice(1);
      if (rest.startsWith('*')) {
        rest = rest.slice(1);
        const nextMatches: { path: string; val: unknown }[] = [];
        current.forEach((c) => {
          if (c.val && typeof c.val === 'object' && !Array.isArray(c.val)) {
            for (const [k, v] of Object.entries(c.val as Record<string, unknown>)) {
              nextMatches.push({ path: `${c.path}.${k}`, val: v });
            }
          }
        });
        current = nextMatches;
        continue;
      }
      const keyMatch = rest.match(/^([a-zA-Z0-9_$-]+)/);
      if (!keyMatch) break;
      const key = keyMatch[1];
      rest = rest.slice(key.length);
      current = current.flatMap((c) => {
        if (c.val && typeof c.val === 'object' && !Array.isArray(c.val) && key in (c.val as Record<string, unknown>)) {
          return [{ path: `${c.path}.${key}`, val: (c.val as Record<string, unknown>)[key] }];
        }
        return [];
      });
      continue;
    }

    if (rest.startsWith('[')) {
      const closeIdx = rest.indexOf(']');
      if (closeIdx === -1) break;
      const inner = rest.slice(1, closeIdx).trim();
      rest = rest.slice(closeIdx + 1);

      if (inner === '*') {
        current = current.flatMap((c) => {
          if (Array.isArray(c.val)) return c.val.map((v, idx) => ({ path: `${c.path}[${idx}]`, val: v }));
          if (c.val && typeof c.val === 'object') {
            return Object.entries(c.val as Record<string, unknown>).map(([k, v]) => ({
              path: `${c.path}["${k}"]`,
              val: v,
            }));
          }
          return [];
        });
      } else if (/^-?\d+$/.test(inner)) {
        const idx = Number(inner);
        current = current.flatMap((c) => {
          if (!Array.isArray(c.val)) return [];
          const realIdx = idx < 0 ? c.val.length + idx : idx;
          return realIdx >= 0 && realIdx < c.val.length ? [{ path: `${c.path}[${realIdx}]`, val: c.val[realIdx] }] : [];
        });
      } else if (inner.startsWith('?(') && inner.endsWith(')')) {
        const cond = inner.slice(2, -1).trim();
        const m = cond.match(/^@\.([a-zA-Z0-9_]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
        current = current.flatMap((c) => {
          if (!Array.isArray(c.val)) return [];
          return c.val.flatMap((el, idx) => {
            if (!m || !el || typeof el !== 'object') return [];
            const [, field, op, rawTarget] = m;
            const actual = (el as Record<string, unknown>)[field];
            const cleanTarget = rawTarget.replace(/^['"]|['"]$/g, '');
            const targetVal: unknown =
              cleanTarget === 'true'
                ? true
                : cleanTarget === 'false'
                  ? false
                  : /^-?\d+(\.\d+)?$/.test(cleanTarget)
                    ? Number(cleanTarget)
                    : cleanTarget;
            let ok = false;
            if (op === '==') ok = actual == targetVal; // eslint-disable-line eqeqeq
            else if (op === '!=') ok = actual != targetVal; // eslint-disable-line eqeqeq
            else if (typeof actual === 'number' && typeof targetVal === 'number') {
              if (op === '>') ok = actual > targetVal;
              if (op === '<') ok = actual < targetVal;
              if (op === '>=') ok = actual >= targetVal;
              if (op === '<=') ok = actual <= targetVal;
            }
            return ok ? [{ path: `${c.path}[${idx}]`, val: el }] : [];
          });
        });
      } else {
        const cleanKey = inner.replace(/^['"]|['"]$/g, '');
        current = current.flatMap((c) => {
          if (c.val && typeof c.val === 'object' && cleanKey in (c.val as Record<string, unknown>)) {
            return [{ path: `${c.path}["${cleanKey}"]`, val: (c.val as Record<string, unknown>)[cleanKey] }];
          }
          return [];
        });
      }
      continue;
    }
    break;
  }

  return { paths: current.map((c) => c.path), values: current.map((c) => c.val) };
}

export function jsonToYaml(value: unknown, level = 0): string {
  const pad = '  '.repeat(level);
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (value.includes('\n')) {
      return `|\n${value
        .split('\n')
        .map((line) => `${'  '.repeat(level + 1)}${line}`)
        .join('\n')}`;
    }
    if (
      value === '' ||
      /^(true|false|null|~|-?\d+(\.\d+)?)$/i.test(value) ||
      /[:#{}[\],&*?|<>=!%@`]/.test(value) ||
      value !== value.trim()
    ) {
      return JSON.stringify(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item && typeof item === 'object') {
          const rendered = jsonToYaml(item, level + 1);
          const lines = rendered.split('\n');
          return `${pad}- ${lines[0].trimStart()}\n${lines.slice(1).join('\n')}`.trimEnd();
        }
        return `${pad}- ${jsonToYaml(item, level + 1)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => {
      const safeKey = /^[a-zA-Z0-9_.-]+$/.test(k) ? k : JSON.stringify(k);
      if (v && typeof v === 'object' && (!Array.isArray(v) || v.length > 0)) {
        if (Array.isArray(v) && v.length === 0) return `${pad}${safeKey}: []`;
        if (!Array.isArray(v) && Object.keys(v).length === 0) return `${pad}${safeKey}: {}`;
        return `${pad}${safeKey}:\n${jsonToYaml(v, level + 1)}`;
      }
      return `${pad}${safeKey}: ${jsonToYaml(v, level)}`;
    })
    .join('\n');
}

function parseYamlScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === '' || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.startsWith('"') ? JSON.parse(s) : s.slice(1, -1).replace(/''/g, "'");
  }
  if ((s.startsWith('[') && s.endsWith(']')) || (s.startsWith('{') && s.endsWith('}'))) {
    try {
      return JSON.parse(s);
    } catch {
      if (s.startsWith('[')) {
        return s
          .slice(1, -1)
          .split(',')
          .map((x) => parseYamlScalar(x))
          .filter((_, idx, arr) => !(arr.length === 1 && s.slice(1, -1).trim() === ''));
      }
    }
  }
  return s;
}

function stripYamlComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle && line[i - 1] !== '\\') inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || line[i - 1] === ' ')) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line;
}

export function yamlToJson(yamlText: string): unknown {
  const rawLines = yamlText
    .split(/\r?\n/)
    .map(stripYamlComment)
    .filter((l) => l.trim().length > 0 && l.trim() !== '---' && l.trim() !== '...');

  if (rawLines.length === 0) return {};

  const tokens = rawLines.map((line) => ({
    indent: line.length - line.trimStart().length,
    text: line.trim(),
  }));

  let cursor = 0;

  const parseBlock = (minIndent: number): unknown => {
    if (cursor >= tokens.length) return null;
    if (tokens[cursor].text.startsWith('- ') || tokens[cursor].text === '-') {
      const list: unknown[] = [];
      const seqIndent = tokens[cursor].indent;
      while (cursor < tokens.length && tokens[cursor].indent === seqIndent && (tokens[cursor].text.startsWith('- ') || tokens[cursor].text === '-')) {
        const afterDash = tokens[cursor].text.slice(1).trim();
        cursor += 1;
        if (!afterDash) {
          list.push(cursor < tokens.length && tokens[cursor].indent > seqIndent ? parseBlock(seqIndent + 1) : null);
        } else {
          const kvMatch = afterDash.match(/^([^:"']+?):\s*(.*)$/);
          if (kvMatch) {
            const firstObj: Record<string, unknown> = {};
            const [, k, vRaw] = kvMatch;
            if (!vRaw && cursor < tokens.length && tokens[cursor].indent > seqIndent + 2) {
              firstObj[k.trim()] = parseBlock(seqIndent + 3);
            } else {
              firstObj[k.trim()] = parseYamlScalar(vRaw);
            }
            if (cursor < tokens.length && tokens[cursor].indent >= seqIndent + 2 && !tokens[cursor].text.startsWith('- ')) {
              const extra = parseBlock(seqIndent + 2);
              if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
                Object.assign(firstObj, extra);
              }
            }
            list.push(firstObj);
          } else {
            list.push(parseYamlScalar(afterDash));
          }
        }
      }
      return list;
    }

    const obj: Record<string, unknown> = {};
    const objIndent = tokens[cursor].indent;
    while (cursor < tokens.length && tokens[cursor].indent >= minIndent && tokens[cursor].indent === objIndent) {
      const line = tokens[cursor].text;
      if (line.startsWith('- ')) break;
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) {
        return parseYamlScalar(line);
      }
      const key = line.slice(0, colonIdx).trim().replace(/^['"]|['"]$/g, '');
      const valRaw = line.slice(colonIdx + 1).trim();
      cursor += 1;

      if (valRaw === '|' || valRaw === '>') {
        const parts: string[] = [];
        const baseBlockIndent = cursor < tokens.length ? tokens[cursor].indent : objIndent + 2;
        while (cursor < tokens.length && tokens[cursor].indent >= baseBlockIndent) {
          parts.push(tokens[cursor].text);
          cursor += 1;
        }
        obj[key] = parts.join(valRaw === '|' ? '\n' : ' ');
      } else if (valRaw === '') {
        obj[key] = cursor < tokens.length && tokens[cursor].indent > objIndent ? parseBlock(objIndent + 1) : null;
      } else {
        obj[key] = parseYamlScalar(valRaw);
      }
    }
    return obj;
  };

  return parseBlock(0);
}

export function parseNumberList(input: string): number[] {
  return input
    .split(/[\s,;|\n\t]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(Number)
    .filter((n) => Number.isFinite(n));
}

export function computePercentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const rank = (p / 100) * (sortedValues.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  const weight = rank - low;
  return sortedValues[low] * (1 - weight) + sortedValues[high] * weight;
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  if (values.length === 0) {
    return {
      count: 0,
      sum: 0,
      mean: 0,
      median: 0,
      modes: [],
      variancePop: 0,
      varianceSample: 0,
      stdDevPop: 0,
      stdDevSample: 0,
      min: 0,
      max: 0,
      range: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
      p10: 0,
      p25: 0,
      p50: 0,
      p75: 0,
      p90: 0,
      p95: 0,
      p99: 0,
      outliers: [],
      skewness: 0,
    };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;
  const min = sorted[0];
  const max = sorted[count - 1];
  const range = max - min;

  const p10 = computePercentile(sorted, 10);
  const p25 = computePercentile(sorted, 25);
  const p50 = computePercentile(sorted, 50);
  const p75 = computePercentile(sorted, 75);
  const p90 = computePercentile(sorted, 90);
  const p95 = computePercentile(sorted, 95);
  const p99 = computePercentile(sorted, 99);
  const q1 = p25;
  const q3 = p75;
  const iqr = q3 - q1;

  const freq = new Map<number, number>();
  sorted.forEach((v) => freq.set(v, (freq.get(v) ?? 0) + 1));
  const maxFreq = Math.max(...freq.values());
  const modes = maxFreq > 1 ? [...freq.entries()].filter(([, c]) => c === maxFreq).map(([v]) => v) : [];

  const sqDiffSum = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const variancePop = sqDiffSum / count;
  const varianceSample = count > 1 ? sqDiffSum / (count - 1) : 0;
  const stdDevPop = Math.sqrt(variancePop);
  const stdDevSample = Math.sqrt(varianceSample);

  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const outliers = sorted.filter((v) => v < lowerFence || v > upperFence);

  const skewness =
    stdDevPop > 0 && count > 2
      ? sorted.reduce((acc, v) => acc + ((v - mean) / stdDevPop) ** 3, 0) / count
      : 0;

  return {
    count,
    sum,
    mean,
    median: p50,
    modes,
    variancePop,
    varianceSample,
    stdDevPop,
    stdDevSample,
    min,
    max,
    range,
    q1,
    q3,
    iqr,
    p10,
    p25,
    p50,
    p75,
    p90,
    p95,
    p99,
    outliers,
    skewness,
  };
}

export type MockDatasetPreset = 'users' | 'orders' | 'products' | 'events';
export type MockFieldType = 'uuid' | 'name' | 'email' | 'country' | 'role' | 'status' | 'integer' | 'price' | 'boolean' | 'date';

const FIRST_NAMES = ['Aarav', 'Maya', 'Liam', 'Sofia', 'Noah', 'Elena', 'Kenji', 'Nadia', 'Lucas', 'Priya', 'Owen', 'Hana'];
const LAST_NAMES = ['Sharma', 'Patel', 'Garcia', 'Miller', 'Tanaka', 'Khan', 'Jensen', 'Silva', 'Bhat', 'Kim', 'Novak', 'Rossi'];
const COUNTRIES = ['United States', 'India', 'Germany', 'Japan', 'United Kingdom', 'Canada', 'Brazil', 'Singapore'];
const PLANS = ['Starter', 'Team', 'Growth', 'Enterprise'];
const STATUSES = ['active', 'pending', 'completed', 'cancelled'];
const PRODUCTS = ['Studio Headphones', 'Mechanical Keyboard', 'USB-C Dock', '4K Display', 'Webcam Pro', 'Desk Lamp'];

export function generateMockDataset(
  preset: MockDatasetPreset,
  count: number,
  customFields?: { name: string; type: MockFieldType }[],
  seed = 42
): {
  headers: string[];
  records: Record<string, unknown>[];
  json: string;
  csv: string;
  sql: string;
  ts: string;
} {
  let state = (seed >>> 0) || 1;
  const rand = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  const boundedCount = Math.max(1, Math.min(500, Math.round(count)));

  const activeFields: { name: string; type: MockFieldType }[] =
    customFields && customFields.length > 0
      ? customFields
      : preset === 'orders'
        ? [
            { name: 'id', type: 'uuid' },
            { name: 'customer', type: 'name' },
            { name: 'amount_usd', type: 'price' },
            { name: 'status', type: 'status' },
            { name: 'ordered_at', type: 'date' },
          ]
        : preset === 'products'
          ? [
              { name: 'sku_id', type: 'integer' },
              { name: 'product', type: 'name' },
              { name: 'price_usd', type: 'price' },
              { name: 'in_stock', type: 'boolean' },
              { name: 'country_origin', type: 'country' },
            ]
          : preset === 'events'
            ? [
                { name: 'event_id', type: 'uuid' },
                { name: 'actor_email', type: 'email' },
                { name: 'status', type: 'status' },
                { name: 'latency_ms', type: 'integer' },
                { name: 'timestamp', type: 'date' },
              ]
            : [
                { name: 'id', type: 'integer' },
                { name: 'name', type: 'name' },
                { name: 'email', type: 'email' },
                { name: 'plan', type: 'role' },
                { name: 'country', type: 'country' },
                { name: 'active', type: 'boolean' },
                { name: 'joined_at', type: 'date' },
              ];

  const records: Record<string, unknown>[] = [];
  for (let i = 0; i < boundedCount; i += 1) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const row: Record<string, unknown> = {};
    for (const f of activeFields) {
      switch (f.type) {
        case 'uuid':
          row[f.name] = `a1b2c3d4-${String(1000 + i).slice(-4)}-4000-8000-${String(100000000000 + Math.floor(rand() * 899999999999)).slice(0, 12)}`;
          break;
        case 'name':
          row[f.name] = preset === 'products' ? `${pick(PRODUCTS)} #${i + 1}` : `${first} ${last}`;
          break;
        case 'email':
          row[f.name] = `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@example.org`;
          break;
        case 'country':
          row[f.name] = pick(COUNTRIES);
          break;
        case 'role':
          row[f.name] = pick(PLANS);
          break;
        case 'status':
          row[f.name] = pick(STATUSES);
          break;
        case 'integer':
          row[f.name] = i + 101;
          break;
        case 'price':
          row[f.name] = Math.round((12 + rand() * 480) * 100) / 100;
          break;
        case 'boolean':
          row[f.name] = rand() > 0.28;
          break;
        case 'date': {
          const d = new Date(Date.UTC(2025, Math.floor(rand() * 12), 1 + Math.floor(rand() * 27)));
          row[f.name] = d.toISOString().slice(0, 10);
          break;
        }
      }
    }
    records.push(row);
  }

  const headers = activeFields.map((f) => f.name);
  const json = JSON.stringify(records, null, 2);
  const csv = jsonRecordsToCsv(records);
  const sql = jsonToSqlStatements(records, { tableName: preset, dialect: 'postgres', includeCreateTable: true });
  const ts = jsonToTypeScriptInterfaces(records, toPascalCase(preset));
  return { headers, records, json, csv, sql, ts };
}
