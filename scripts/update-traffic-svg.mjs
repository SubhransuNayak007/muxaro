#!/usr/bin/env node
/**
 * MUXARO — GitHub Repository Traffic & Clones History SVG Generator
 * Queries GitHub REST API via `gh api` (when available) or accepts cached snapshots
 * and renders a warm archival cotton-paper SVG chart matching the MUXARO web theme.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const repo = process.env.MUXARO_GH_REPO || 'SubhransuNayak007/muxaro';
const outPath = path.resolve(import.meta.dirname, '..', 'assets', 'diagrams', 'traffic-history.svg');

function fetchGhJson(endpoint) {
  const raw = execFileSync('gh', ['api', `repos/${repo}/traffic/${endpoint}`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(raw);
}

function buildPolyline(points) {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function buildArea(points, baselineY) {
  if (!points.length) return '';
  const top = buildPolyline(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `M ${first.x.toFixed(1)},${baselineY} L ${top.replace(/ /g, ' L ')} L ${last.x.toFixed(1)},${baselineY} Z`;
}

function formatShortDate(iso) {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function renderTrafficSvg(viewsData, clonesData) {
  const days = (clonesData.clones || []).map((c, idx) => {
    const viewRow = (viewsData.views || []).find((v) => v.timestamp === c.timestamp) || {
      count: 0,
      uniques: 0,
    };
    return {
      date: formatShortDate(c.timestamp),
      clones: Number(c.count || 0),
      uniqueCloners: Number(c.uniques || 0),
      views: Number(viewRow.count || 0),
      uniqueVisitors: Number(viewRow.uniques || 0),
    };
  });

  const width = 920;
  const height = 410;

  // Panel 1 (left): Git Clones + Unique Cloners
  const p1 = { x: 28, y: 88, w: 416, h: 266 };
  const c1 = { x: p1.x + 48, y: p1.y + 44, w: p1.w - 68, h: 174 };
  const maxClones = Math.max(10, ...days.map((d) => d.clones));
  const yMax1 = Math.ceil(maxClones / 50) * 50;

  // Panel 2 (right): Repository Views + Unique Visitors
  const p2 = { x: 476, y: 88, w: 416, h: 266 };
  const c2 = { x: p2.x + 48, y: p2.y + 44, w: p2.w - 68, h: 174 };
  const maxViews = Math.max(10, ...days.map((d) => d.views));
  const yMax2 = Math.ceil(maxViews / 5) * 5;

  const clonePoints = days.map((d, i) => ({
    x: c1.x + (i / Math.max(1, days.length - 1)) * c1.w,
    y: c1.y + c1.h - (d.clones / yMax1) * c1.h,
    d,
  }));
  const clonerPoints = days.map((d, i) => ({
    x: c1.x + (i / Math.max(1, days.length - 1)) * c1.w,
    y: c1.y + c1.h - (d.uniqueCloners / yMax1) * c1.h,
    d,
  }));

  const viewPoints = days.map((d, i) => ({
    x: c2.x + (i / Math.max(1, days.length - 1)) * c2.w,
    y: c2.y + c2.h - (d.views / yMax2) * c2.h,
    d,
  }));
  const visitorPoints = days.map((d, i) => ({
    x: c2.x + (i / Math.max(1, days.length - 1)) * c2.w,
    y: c2.y + c2.h - (d.uniqueVisitors / yMax2) * c2.h,
    d,
  }));

  const dateRangeLabel = days.length
    ? `${days[0].date} – ${days[days.length - 1].date}, 2026 (14-Day GitHub API)`
    : '14-Day GitHub Traffic';

  const gridLines1 = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const y = c1.y + c1.h * (1 - f);
      const val = Math.round(yMax1 * f);
      return `<line x1="${c1.x}" y1="${y.toFixed(1)}" x2="${c1.x + c1.w}" y2="${y.toFixed(1)}" stroke="#E6DEC8" stroke-width="1"/>
      <text x="${c1.x - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#6C6255" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10">${val}</text>`;
    })
    .join('\n      ');

  const gridLines2 = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const y = c2.y + c2.h * (1 - f);
      const val = Math.round(yMax2 * f);
      return `<line x1="${c2.x}" y1="${y.toFixed(1)}" x2="${c2.x + c2.w}" y2="${y.toFixed(1)}" stroke="#E6DEC8" stroke-width="1"/>
      <text x="${c2.x - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#6C6255" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="10">${val}</text>`;
    })
    .join('\n      ');

  const xLabels = (chartBox) =>
    days
      .map((d, i) => {
        if (i !== 0 && i !== 4 && i !== 9 && i !== days.length - 1) return '';
        const x = chartBox.x + (i / Math.max(1, days.length - 1)) * chartBox.w;
        return `<text x="${x.toFixed(1)}" y="${chartBox.y + chartBox.h + 18}" text-anchor="middle" fill="#6C6255" font-family="'Inter', system-ui, sans-serif" font-size="10">${d.date}</text>`;
      })
      .filter(Boolean)
      .join('\n      ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="none" role="img" aria-label="MUXARO GitHub Clones and Visitors Traffic History">
  <title>MUXARO GitHub Visitors &amp; Clones History (${dateRangeLabel})</title>
  <defs>
    <linearGradient id="clonesArea" x1="0" y1="${c1.y}" x2="0" y2="${c1.y + c1.h}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E4ED0" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#1E4ED0" stop-opacity="0.01"/>
    </linearGradient>
    <linearGradient id="viewsArea" x1="0" y1="${c2.y}" x2="0" y2="${c2.y + c2.h}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#047857" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#047857" stop-opacity="0.01"/>
    </linearGradient>
  </defs>

  <!-- Warm Cotton Paper Canvas matching MUXARO web theme -->
  <rect x="2" y="2" width="${width - 4}" height="${height - 4}" rx="20" fill="#F6F1E7" stroke="#D9D0C0" stroke-width="1.5"/>

  <!-- Header Bar -->
  <text x="28" y="40" fill="#1A1612" font-family="'Inter', -apple-system, BlinkMacSystemFont, sans-serif" font-size="18" font-weight="800" letter-spacing="-0.3">Repository Visitors &amp; Clones History</text>
  <text x="28" y="60" fill="#4D453B" font-family="'Inter', -apple-system, BlinkMacSystemFont, sans-serif" font-size="12" font-weight="500">Telemetry window: ${dateRangeLabel}</text>

  <!-- Summary KPI Pills -->
  <rect x="572" y="26" width="152" height="32" rx="16" fill="#FCF9F2" stroke="#D8CFC0"/>
  <circle cx="589" cy="42" r="4" fill="#1E4ED0"/>
  <text x="654" y="46" text-anchor="middle" fill="#1A1612" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="11.5" font-weight="700">${Number(clonesData.count || 0).toLocaleString('en-US')} Clones (${clonesData.uniques} uniq)</text>

  <rect x="734" y="26" width="158" height="32" rx="16" fill="#FCF9F2" stroke="#D8CFC0"/>
  <circle cx="751" cy="42" r="4" fill="#047857"/>
  <text x="818" y="46" text-anchor="middle" fill="#1A1612" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="11.5" font-weight="700">${Number(viewsData.count || 0).toLocaleString('en-US')} Views (${viewsData.uniques} uniq)</text>

  <!-- Left Card: Git Clones -->
  <rect x="${p1.x}" y="${p1.y}" width="${p1.w}" height="${p1.h}" rx="14" fill="#FCF9F2" stroke="#DDD4C5" stroke-width="1.25"/>
  <text x="${p1.x + 18}" y="${p1.y + 24}" fill="#1A1612" font-family="'Inter', system-ui, sans-serif" font-size="13.5" font-weight="700">Git Clones per Day</text>
  <rect x="${p1.x + 258}" y="${p1.y + 10}" width="64" height="18" rx="9" fill="#ECE5D8"/>
  <text x="${p1.x + 290}" y="${p1.y + 22.5}" text-anchor="middle" fill="#1E4ED0" font-family="'Inter', system-ui, sans-serif" font-size="10" font-weight="700">Clones</text>
  <rect x="${p1.x + 328}" y="${p1.y + 10}" width="72" height="18" rx="9" fill="#ECE5D8"/>
  <text x="${p1.x + 364}" y="${p1.y + 22.5}" text-anchor="middle" fill="#0978B4" font-family="'Inter', system-ui, sans-serif" font-size="10" font-weight="700">Unique</text>

  <g>
      ${gridLines1}
      ${xLabels(c1)}
      <path d="${buildArea(clonePoints, c1.y + c1.h)}" fill="url(#clonesArea)"/>
      <polyline points="${buildPolyline(clonePoints)}" fill="none" stroke="#1E4ED0" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      <polyline points="${buildPolyline(clonerPoints)}" fill="none" stroke="#0978B4" stroke-width="2" stroke-dasharray="4 3" stroke-linejoin="round" stroke-linecap="round"/>
      ${clonePoints.map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.2" fill="#FCF9F2" stroke="#1E4ED0" stroke-width="1.8"/>`).join('\n      ')}
  </g>

  <!-- Right Card: Repo Views -->
  <rect x="${p2.x}" y="${p2.y}" width="${p2.w}" height="${p2.h}" rx="14" fill="#FCF9F2" stroke="#DDD4C5" stroke-width="1.25"/>
  <text x="${p2.x + 18}" y="${p2.y + 24}" fill="#1A1612" font-family="'Inter', system-ui, sans-serif" font-size="13.5" font-weight="700">Page Views &amp; Visitors per Day</text>
  <rect x="${p2.x + 258}" y="${p2.y + 10}" width="64" height="18" rx="9" fill="#ECE5D8"/>
  <text x="${p2.x + 290}" y="${p2.y + 22.5}" text-anchor="middle" fill="#047857" font-family="'Inter', system-ui, sans-serif" font-size="10" font-weight="700">Views</text>
  <rect x="${p2.x + 328}" y="${p2.y + 10}" width="72" height="18" rx="9" fill="#ECE5D8"/>
  <text x="${p2.x + 364}" y="${p2.y + 22.5}" text-anchor="middle" fill="#0F766E" font-family="'Inter', system-ui, sans-serif" font-size="10" font-weight="700">Visitors</text>

  <g>
      ${gridLines2}
      ${xLabels(c2)}
      <path d="${buildArea(viewPoints, c2.y + c2.h)}" fill="url(#viewsArea)"/>
      <polyline points="${buildPolyline(viewPoints)}" fill="none" stroke="#047857" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      <polyline points="${buildPolyline(visitorPoints)}" fill="none" stroke="#0F766E" stroke-width="2" stroke-dasharray="4 3" stroke-linejoin="round" stroke-linecap="round"/>
      ${viewPoints.map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.2" fill="#FCF9F2" stroke="#047857" stroke-width="1.8"/>`).join('\n      ')}
  </g>

  <!-- Footer Attribution -->
  <text x="28" y="386" fill="#6C6255" font-family="'Inter', system-ui, sans-serif" font-size="11">Generated directly from GitHub Insights Traffic API via scripts/update-traffic-svg.mjs · github.com/${repo}</text>
</svg>
`;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, svg, 'utf8');
  console.log(`[traffic-svg] Updated ${outPath} (${days.length} days, clones=${clonesData.count}, views=${viewsData.count})`);
}

const views = fetchGhJson('views');
const clones = fetchGhJson('clones');
renderTrafficSvg(views, clones);
