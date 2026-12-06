'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, RefreshCw } from 'lucide-react';
import {
  computeDescriptiveStats,
  generateMockDataset,
  parseNumberList,
  type MockDatasetPreset,
  type MockFieldType,
} from '@/lib/data/data-engine';

export function StatisticsCalculatorPanel({ mode = 'all' }: { mode?: string }) {
  const [rawNumbers, setRawNumbers] = useState('14, 18, 19, 21, 21, 24, 27, 30, 32, 85');
  const values = useMemo(() => parseNumberList(rawNumbers), [rawNumbers]);
  const stats = useMemo(() => computeDescriptiveStats(values), [values]);

  const cards = [
    { label: 'Count', value: String(stats.count) },
    { label: 'Sum', value: stats.sum.toFixed(4).replace(/\.?0+$/, '') },
    { label: 'Mean', value: stats.mean.toFixed(4) },
    { label: 'Median (P50)', value: stats.median.toFixed(4) },
    { label: 'Mode', value: stats.modes.length > 0 ? stats.modes.join(', ') : 'None (no repeats)' },
    { label: 'Sample Std Dev (s)', value: stats.stdDevSample.toFixed(4), highlight: mode === 'stddev' },
    { label: 'Pop Std Dev (σ)', value: stats.stdDevPop.toFixed(4), highlight: mode === 'stddev' },
    { label: 'Sample Variance', value: stats.varianceSample.toFixed(4) },
    { label: 'Min / Max', value: `${stats.min} / ${stats.max}` },
    { label: 'Q1 (P25) / Q3 (P75)', value: `${stats.q1.toFixed(3)} / ${stats.q3.toFixed(3)}`, highlight: mode === 'percentiles' },
    { label: 'IQR', value: stats.iqr.toFixed(4), highlight: mode === 'percentiles' },
    { label: 'P10 / P90 / P95 / P99', value: `${stats.p10.toFixed(2)} / ${stats.p90.toFixed(2)} / ${stats.p95.toFixed(2)} / ${stats.p99.toFixed(2)}`, highlight: mode === 'percentiles' },
    { label: 'Outliers (1.5×IQR)', value: stats.outliers.length > 0 ? stats.outliers.join(', ') : 'None' },
    { label: 'Skewness', value: stats.skewness.toFixed(4) },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
        <label className="block text-xs font-semibold text-content">
          Dataset Numbers (comma, space, tab or newline separated)
        </label>
        <textarea
          value={rawNumbers}
          onChange={(e) => setRawNumbers(e.target.value)}
          rows={4}
          className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div
            key={c.label}
            className={`rounded-2xl border p-4 space-y-1 ${
              c.highlight ? 'border-brand/40 bg-brand/5' : 'border-line bg-surface'
            }`}
          >
            <div className="text-[11px] text-content-tertiary">{c.label}</div>
            <div className="font-mono text-sm font-semibold text-content break-all">{c.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const DEFAULT_CUSTOM_FIELDS: { name: string; type: MockFieldType }[] = [
  { name: 'id', type: 'integer' },
  { name: 'full_name', type: 'name' },
  { name: 'email', type: 'email' },
  { name: 'country', type: 'country' },
  { name: 'amount', type: 'price' },
];

export function MockDatasetPanel({ defaultFormat = 'json' }: { defaultFormat?: 'json' | 'csv' | 'sql' | 'ts' }) {
  const [preset, setPreset] = useState<MockDatasetPreset | 'custom'>('users');
  const [rowsCount, setRowsCount] = useState(12);
  const [seed, setSeed] = useState(42);
  const [format, setFormat] = useState<'json' | 'csv' | 'sql' | 'ts'>(defaultFormat);
  const [customFields, setCustomFields] = useState(DEFAULT_CUSTOM_FIELDS);
  const [copied, setCopied] = useState(false);

  const generated = useMemo(
    () =>
      generateMockDataset(
        preset === 'custom' ? 'users' : preset,
        rowsCount,
        preset === 'custom' ? customFields : undefined,
        seed
      ),
    [preset, rowsCount, customFields, seed]
  );

  const activeText = generated[format];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  const handleDownload = () => {
    const ext = format === 'ts' ? 'ts' : format;
    const blob = new Blob([activeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mock-${preset}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as MockDatasetPreset | 'custom')}
              aria-label="Dataset preset"
              className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-medium"
            >
              <option value="users">Preset: Users</option>
              <option value="orders">Preset: Orders</option>
              <option value="products">Preset: Products</option>
              <option value="events">Preset: Telemetry Events</option>
              <option value="custom">Custom Schema</option>
            </select>
            <label className="flex items-center gap-1.5 text-content-secondary">
              Rows
              <input
                type="number"
                min={1}
                max={500}
                value={rowsCount}
                onChange={(e) => setRowsCount(Number(e.target.value) || 10)}
                className="w-20 px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-mono"
              />
            </label>
            <button
              type="button"
              onClick={() => setSeed((s) => s + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-medium hover:border-line-hover"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Regenerate (Seed {seed})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(['json', 'csv', 'sql', 'ts'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className={`px-3 py-1.5 rounded-lg font-mono uppercase border ${
                  format === fmt ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'
                }`}
              >
                {fmt}
              </button>
            ))}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              Copy
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white font-medium"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-line">
            {customFields.map((cf, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="text"
                  value={cf.name}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[i] = { ...cf, name: e.target.value };
                    setCustomFields(next);
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-xs text-content"
                />
                <select
                  value={cf.type}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[i] = { ...cf, type: e.target.value as MockFieldType };
                    setCustomFields(next);
                  }}
                  className="px-2 py-1.5 rounded-lg border border-line bg-base text-xs text-content"
                >
                  {(['uuid', 'name', 'email', 'country', 'role', 'status', 'integer', 'price', 'boolean', 'date'] as MockFieldType[]).map(
                    (t) => <option key={t} value={t}>{t}</option>
                  )}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      <textarea
        readOnly
        aria-label="Generated mock dataset"
        value={activeText}
        rows={14}
        className="w-full rounded-2xl border border-line bg-surface p-4 font-mono text-xs text-content"
      />
    </div>
  );
}
