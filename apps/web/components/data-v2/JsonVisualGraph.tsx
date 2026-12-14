'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

interface GraphNode {
  id: string;
  title: string;
  rows: Array<{ key: string; val: string; isObj: boolean }>;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GraphEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  label: string;
}

function buildJsonGraph(root: unknown): { nodes: GraphNode[]; edges: GraphEdge[]; totalW: number; totalH: number } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const leafRowYByDepth = new Map<number, number>();
  let nodeCounter = 0;

  const colW = 280;
  const boxW = 220;
  const maxNodes = 80;

  const visit = (value: unknown, title: string, depth: number, parentPos?: { x: number; y: number }): number | null => {
    if (nodes.length >= maxNodes) return null;
    const id = `n-${nodeCounter++}`;
    const rows: GraphNode['rows'] = [];
    const childBranches: Array<{ key: string; val: unknown }> = [];

    if (Array.isArray(value)) {
      value.slice(0, 12).forEach((item, idx) => {
        if (item !== null && typeof item === 'object') {
          rows.push({ key: `[${idx}]`, val: Array.isArray(item) ? `[${item.length}]` : `{${Object.keys(item).length}}`, isObj: true });
          childBranches.push({ key: `[${idx}]`, val: item });
        } else {
          rows.push({ key: `[${idx}]`, val: JSON.stringify(item), isObj: false });
        }
      });
      if (value.length > 12) rows.push({ key: '...', val: `+${value.length - 12} more`, isObj: false });
    } else if (value !== null && typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>);
      entries.slice(0, 12).forEach(([k, v]) => {
        if (v !== null && typeof v === 'object') {
          rows.push({ key: k, val: Array.isArray(v) ? `[${v.length}]` : `{${Object.keys(v).length}}`, isObj: true });
          childBranches.push({ key: k, val: v });
        } else {
          rows.push({ key: k, val: JSON.stringify(v), isObj: false });
        }
      });
      if (entries.length > 12) rows.push({ key: '...', val: `+${entries.length - 12} keys`, isObj: false });
    } else {
      rows.push({ key: title, val: JSON.stringify(value), isObj: false });
    }

    const h = Math.max(46, 28 + rows.length * 20);
    const x = 28 + depth * colW;
    const prevY = leafRowYByDepth.get(depth) ?? 28;
    const y = prevY;
    leafRowYByDepth.set(depth, y + h + 22);

    nodes.push({ id, title, rows, x, y, w: boxW, h });

    if (parentPos) {
      edges.push({
        fromX: parentPos.x,
        fromY: parentPos.y,
        toX: x,
        toY: y + h / 2,
        label: title,
      });
    }

    childBranches.forEach((br, idx) => {
      const anchorY = y + 26 + idx * 20;
      visit(br.val, br.key, depth + 1, { x: x + boxW, y: anchorY });
    });

    return y;
  };

  visit(root, '$ root', 0);
  const maxX = Math.max(640, ...nodes.map((n) => n.x + n.w + 48));
  const maxY = Math.max(360, ...nodes.map((n) => n.y + n.h + 48));
  return { nodes, edges, totalW: maxX, totalH: maxY };
}

export default function JsonVisualGraph({ data }: { data: unknown }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [searchTerm, setSearchTerm] = useState('');
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const graph = useMemo(() => buildJsonGraph(data), [data]);
  const q = searchTerm.trim().toLowerCase();

  return (
    <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Highlight keys or values in graph..."
          aria-label="Filter JSON graph nodes"
          className="px-3 py-1.5 rounded-lg border border-line bg-base text-content min-w-[220px]"
        />
        <div className="flex items-center gap-1.5">
          <span className="text-content-tertiary font-mono mr-1">{graph.nodes.length} nodes • Drag to pan</span>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.45, z - 0.15))} aria-label="Zoom out graph" className="p-1.5 rounded-lg border border-line bg-surface-elevated">
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.min(2, z + 0.15))} aria-label="Zoom in graph" className="p-1.5 rounded-lg border border-line bg-surface-elevated">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} aria-label="Reset graph camera" className="p-1.5 rounded-lg border border-line bg-surface-elevated">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="h-[460px] rounded-xl border border-line bg-cinema overflow-hidden cursor-grab active:cursor-grabbing select-none"
        onPointerDown={(e) => { dragRef.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current = { x: e.clientX, y: e.clientY };
          setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onPointerLeave={() => { dragRef.current = null; }}
      >
        <svg
          width="100%"
          height="100%"
          aria-label="JSON visual dependency graph"
          viewBox={`0 0 ${graph.totalW} ${graph.totalH}`}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'top left' }}
        >
          {graph.edges.map((e, i) => {
            const midX = (e.fromX + e.toX) / 2;
            const d = `M ${e.fromX} ${e.fromY} C ${midX} ${e.fromY}, ${midX} ${e.toY}, ${e.toX} ${e.toY}`;
            return <path key={i} d={d} fill="none" stroke="#334155" strokeWidth={1.75} />;
          })}

          {graph.nodes.map((node) => {
            const matches =
              q.length > 0 &&
              (node.title.toLowerCase().includes(q) ||
                node.rows.some((r) => r.key.toLowerCase().includes(q) || r.val.toLowerCase().includes(q)));
            return (
              <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                <rect
                  width={node.w}
                  height={node.h}
                  rx={10}
                  fill="#111827"
                  stroke={matches ? '#38bdf8' : '#334155'}
                  strokeWidth={matches ? 2.2 : 1.2}
                />
                <rect width={node.w} height={24} rx={10} fill="#1e293b" />
                <text x={10} y={16} fill="#93c5fd" fontSize="11" fontWeight="700" fontFamily="monospace">
                  {node.title.slice(0, 26)}
                </text>
                {node.rows.map((r, rIdx) => (
                  <g key={rIdx} transform={`translate(10, ${39 + rIdx * 20})`}>
                    <text fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                      <tspan fill="#7dd3fc">{r.key.slice(0, 14)}</tspan>
                      <tspan fill="#64748b">: </tspan>
                      <tspan fill={r.isObj ? '#fbbf24' : '#e2e8f0'}>{r.val.slice(0, 18)}</tspan>
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
