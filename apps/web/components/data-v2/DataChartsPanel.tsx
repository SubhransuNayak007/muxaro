'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { ColumnProfile } from '@/lib/data/data-engine';

export type ChartKind = 'bar' | 'line' | 'histogram' | 'scatter' | 'pie';

const PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

export default function DataChartsPanel({
  headers,
  rows,
  profiles,
}: {
  headers: string[];
  rows: string[][];
  profiles: ColumnProfile[];
}) {
  const numericCols = profiles.filter((p) => p.inferredType === 'number');
  const [chartType, setChartType] = useState<ChartKind>('bar');
  const [labelCol, setLabelCol] = useState<number>(0);
  const [valueCol, setValueCol] = useState<number>(numericCols[0]?.index ?? Math.min(1, headers.length - 1));
  const [yCol, setYCol] = useState<number>(numericCols[1]?.index ?? numericCols[0]?.index ?? 0);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const seriesData = useMemo(() => {
    const sliced = rows.slice(0, 60);
    if (chartType === 'histogram') {
      const nums = rows
        .map((r) => Number((r[valueCol] ?? '').replace(/,/g, '')))
        .filter((n) => Number.isFinite(n));
      if (nums.length === 0) return { kind: 'empty' as const };
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const binCount = 8;
      const step = max > min ? (max - min) / binCount : 1;
      const bins = Array.from({ length: binCount }, (_, i) => ({
        label: `${(min + i * step).toFixed(1)}`,
        value: 0,
      }));
      for (const n of nums) {
        const idx = Math.min(binCount - 1, Math.max(0, Math.floor((n - min) / step)));
        bins[idx].value += 1;
      }
      return { kind: 'bars' as const, items: bins };
    }

    if (chartType === 'scatter') {
      const pts = sliced
        .map((r) => ({
          x: Number((r[valueCol] ?? '').replace(/,/g, '')),
          y: Number((r[yCol] ?? '').replace(/,/g, '')),
          label: r[labelCol] ?? '',
        }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      return { kind: 'scatter' as const, pts };
    }

    const items = sliced.slice(0, chartType === 'pie' ? 7 : 18).map((r, i) => ({
      label: (r[labelCol] ?? `Row ${i + 1}`).slice(0, 14),
      value: Number((r[valueCol] ?? '').replace(/,/g, '')) || 0,
    }));
    return { kind: chartType as 'bar' | 'line' | 'pie', items };
  }, [chartType, labelCol, valueCol, yCol, rows]);

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `muxaro-${chartType}-chart.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-2">
          {(['bar', 'line', 'histogram', 'scatter', 'pie'] as ChartKind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setChartType(kind)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                chartType === kind
                  ? 'bg-brand text-white border-brand'
                  : 'bg-surface-elevated border-line text-content-secondary hover:text-content'
              }`}
            >
              {kind}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {chartType !== 'histogram' && chartType !== 'scatter' && (
            <label className="flex items-center gap-1.5 text-content-secondary">
              Label
              <select
                value={labelCol}
                onChange={(e) => setLabelCol(Number(e.target.value))}
                className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-content"
              >
                {headers.map((h, i) => (
                  <option key={h + i} value={i}>{h}</option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-1.5 text-content-secondary">
            {chartType === 'scatter' ? 'X' : 'Value'}
            <select
              value={valueCol}
              onChange={(e) => setValueCol(Number(e.target.value))}
              className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-content"
            >
              {headers.map((h, i) => (
                <option key={h + i} value={i}>{h}</option>
              ))}
            </select>
          </label>
          {chartType === 'scatter' && (
            <label className="flex items-center gap-1.5 text-content-secondary">
              Y
              <select
                value={yCol}
                onChange={(e) => setYCol(Number(e.target.value))}
                className="px-2 py-1 rounded-lg border border-line bg-surface-elevated text-content"
              >
                {headers.map((h, i) => (
                  <option key={h + i} value={i}>{h}</option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content font-medium hover:border-line-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export SVG
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox="0 0 720 320"
          className="w-full h-auto min-w-[460px]"
          role="img"
          aria-label={`${chartType} chart visualization`}
        >
          <rect x="0" y="0" width="720" height="320" fill="transparent" />
          {(seriesData.kind === 'bar' || seriesData.kind === 'bars') && (() => {
            const items = seriesData.items;
            const maxVal = Math.max(1, ...items.map((x) => Math.abs(x.value)));
            const bw = Math.max(12, Math.floor(600 / Math.max(1, items.length)) - 6);
            return (
              <g>
                <line x1="60" y1="260" x2="690" y2="260" stroke="#4b5563" strokeWidth="1" />
                {items.map((item, i) => {
                  const h = (Math.max(0, item.value) / maxVal) * 210;
                  const x = 70 + i * (bw + 6);
                  const y = 260 - h;
                  return (
                    <g key={item.label + i}>
                      <rect x={x} y={y} width={bw} height={h} rx="4" fill={PALETTE[i % PALETTE.length]} />
                      <text x={x + bw / 2} y="278" textAnchor="middle" fontSize="10" fill="#9ca3af">
                        {item.label.slice(0, 8)}
                      </text>
                      <text x={x + bw / 2} y={Math.max(18, y - 6)} textAnchor="middle" fontSize="10" fill="#d1d5db">
                        {item.value}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {seriesData.kind === 'line' && (() => {
            const items = seriesData.items;
            const vals = items.map((x) => x.value);
            const min = Math.min(...vals, 0);
            const max = Math.max(...vals, 1);
            const span = max - min || 1;
            const coords = items.map((item, i) => ({
              x: 70 + (i / Math.max(1, items.length - 1)) * 600,
              y: 250 - ((item.value - min) / span) * 200,
              label: item.label,
              value: item.value,
            }));
            const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
            return (
              <g>
                <line x1="60" y1="250" x2="690" y2="250" stroke="#4b5563" strokeWidth="1" />
                <polyline fill="none" stroke="#3b82f6" strokeWidth="2.5" points={polyline} />
                {coords.map((c, i) => (
                  <g key={c.label + i}>
                    <circle cx={c.x} cy={c.y} r="4.5" fill="#60a5fa" />
                    {i % 2 === 0 && (
                      <text x={c.x} y="272" textAnchor="middle" fontSize="10" fill="#9ca3af">
                        {c.label.slice(0, 8)}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            );
          })()}

          {seriesData.kind === 'scatter' && (() => {
            const pts = seriesData.pts;
            if (pts.length === 0) {
              return (
                <text x="360" y="160" textAnchor="middle" fontSize="13" fill="#9ca3af">
                  Select two numeric columns for Scatter Plot
                </text>
              );
            }
            const minX = Math.min(...pts.map((p) => p.x));
            const maxX = Math.max(...pts.map((p) => p.x));
            const minY = Math.min(...pts.map((p) => p.y));
            const maxY = Math.max(...pts.map((p) => p.y));
            const sx = maxX - minX || 1;
            const sy = maxY - minY || 1;
            return (
              <g>
                <line x1="60" y1="260" x2="690" y2="260" stroke="#4b5563" strokeWidth="1" />
                <line x1="60" y1="30" x2="60" y2="260" stroke="#4b5563" strokeWidth="1" />
                {pts.map((p, i) => {
                  const cx = 70 + ((p.x - minX) / sx) * 600;
                  const cy = 250 - ((p.y - minY) / sy) * 200;
                  return <circle key={i} cx={cx} cy={cy} r="5" fill="#10b981" fillOpacity="0.85" />;
                })}
              </g>
            );
          })()}

          {seriesData.kind === 'pie' && (() => {
            const items = seriesData.items.filter((i) => i.value > 0);
            const total = items.reduce((a, b) => a + b.value, 0) || 1;
            let acc = -Math.PI / 2;
            const cx = 240;
            const cy = 160;
            const r = 110;
            return (
              <g>
                {items.map((item, idx) => {
                  const angle = (item.value / total) * Math.PI * 2;
                  const x1 = cx + r * Math.cos(acc);
                  const y1 = cy + r * Math.sin(acc);
                  acc += angle;
                  const x2 = cx + r * Math.cos(acc);
                  const y2 = cy + r * Math.sin(acc);
                  const large = angle > Math.PI ? 1 : 0;
                  const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
                  return (
                    <g key={item.label + idx}>
                      <path d={d} fill={PALETTE[idx % PALETTE.length]} />
                      <rect x="400" y={50 + idx * 28} width="12" height="12" rx="3" fill={PALETTE[idx % PALETTE.length]} />
                      <text x="422" y={60 + idx * 28} fontSize="12" fill="#d1d5db">
                        {item.label} ({Math.round((item.value / total) * 100)}%)
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()}
        </svg>
      </div>
    </div>
  );
}
