'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, RotateCcw, Upload } from 'lucide-react';
import {
  analyzeStlBytes,
  buildLithophaneBinaryStl,
  inspectGcodeText,
  type GcodeInspection,
  type StlAnalysisReport,
} from '@/lib/design/stl-tools';

function downloadBytes(bytes: Uint8Array, filename: string, mime = 'application/octet-stream') {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const LOADER_PRESETS = [
  {
    id: 'ring',
    name: 'Dual Ring Spinner',
    css: (color: string, size: number, ms: number) =>
      `.mux-loader{width:${size}px;height:${size}px;border-radius:50%;border:${Math.max(2, Math.round(size / 9))}px solid color-mix(in srgb,${color} 20%,transparent);border-top-color:${color};animation:mux-spin ${ms}ms linear infinite}@keyframes mux-spin{to{transform:rotate(360deg)}}`,
  },
  {
    id: 'pulse',
    name: 'Sonar Pulse',
    css: (color: string, size: number, ms: number) =>
      `.mux-loader{width:${size}px;height:${size}px;border-radius:50%;background:${color};animation:mux-pulse ${ms}ms ease-out infinite}@keyframes mux-pulse{0%{transform:scale(.2);opacity:1}100%{transform:scale(1);opacity:0}}`,
  },
  {
    id: 'dots',
    name: 'Orbital Bars',
    css: (color: string, size: number, ms: number) =>
      `.mux-loader{width:${size}px;height:${size}px;border-radius:50%;background:conic-gradient(from 0deg,transparent 20%,${color});-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - ${Math.max(3, Math.round(size / 7))}px),#000 0);animation:mux-spin ${ms}ms linear infinite}@keyframes mux-spin{to{transform:rotate(360deg)}}`,
  },
];

export function CssMicroGeneratorPanel({ mode }: { mode: string }) {
  const [accent, setAccent] = useState('#3b82f6');
  const [sizePx, setSizePx] = useState(44);
  const [speedMs, setSpeedMs] = useState(900);
  const [loaderIdx, setLoaderIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  // Clip-path polygon presets & vertices
  const [clipPreset, setClipPreset] = useState<'hexagon' | 'diamond' | 'chevron' | 'ticket'>('hexagon');
  // Cubic-bezier control points
  const [x1, setX1] = useState(0.22);
  const [y1, setY1] = useState(1);
  const [x2, setX2] = useState(0.36);
  const [y2, setY2] = useState(1);
  const [playAnim, setPlayAnim] = useState(false);
  // Triangle
  const [triDir, setTriDir] = useState<'up' | 'right' | 'down' | 'left'>('up');
  // React Native shadow
  const [rnElev, setRnElev] = useState(8);
  const [rnOpacity, setRnOpacity] = useState(0.24);
  const [rnRadius, setRnRadius] = useState(12);
  // Glitch / Blob
  const [glitchText, setGlitchText] = useState('MUXARO');
  const [blobSeed, setBlobSeed] = useState(42);
  const [checkedDemo, setCheckedDemo] = useState(true);
  const [waveLayers, setWaveLayers] = useState(3);
  const [waveCrests, setWaveCrests] = useState(3);
  const [waveAmp, setWaveAmp] = useState(42);
  const [waveFlip, setWaveFlip] = useState(false);
  const [kfPreset, setKfPreset] = useState<'float' | 'pulse' | 'rubber' | 'slide-up'>('float');

  const generatedCode = useMemo(() => {
    if (mode === 'loader') {
      return LOADER_PRESETS[loaderIdx].css(accent, sizePx, speedMs);
    }
    if (mode === 'clip-path') {
      const shapes: Record<string, string> = {
        hexagon: 'polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0% 50%)',
        diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
        chevron: 'polygon(0% 0%, 75% 0%, 100% 50%, 75% 100%, 0% 100%, 25% 50%)',
        ticket: 'polygon(0 0, 100% 0, 100% 38%, 94% 50%, 100% 62%, 100% 100%, 0 100%, 0 62%, 6% 50%, 0 38%)',
      };
      return `.clipped-box {\n  clip-path: ${shapes[clipPreset]};\n}`;
    }
    if (mode === 'bezier') {
      return `.animated-item {\n  transition: transform ${speedMs}ms cubic-bezier(${x1}, ${y1}, ${x2}, ${y2});\n}`;
    }
    if (mode === 'triangle') {
      const s = Math.round(sizePx / 2);
      const map: Record<string, string> = {
        up: `border-left: ${s}px solid transparent; border-right: ${s}px solid transparent; border-bottom: ${sizePx}px solid ${accent};`,
        down: `border-left: ${s}px solid transparent; border-right: ${s}px solid transparent; border-top: ${sizePx}px solid ${accent};`,
        left: `border-top: ${s}px solid transparent; border-bottom: ${s}px solid transparent; border-right: ${sizePx}px solid ${accent};`,
        right: `border-top: ${s}px solid transparent; border-bottom: ${s}px solid transparent; border-left: ${sizePx}px solid ${accent};`,
      };
      return `.css-triangle {\n  width: 0;\n  height: 0;\n  ${map[triDir]}\n}`;
    }
    if (mode === 'rn-shadow') {
      return `shadowColor: "${accent}",\nshadowOffset: { width: 0, height: ${Math.round(rnElev / 2)} },\nshadowOpacity: ${rnOpacity},\nshadowRadius: ${rnRadius},\nelevation: ${rnElev},`;
    }
    if (mode === 'switch') {
      return `.mux-switch { width: ${sizePx + 12}px; height: ${Math.round(sizePx * 0.6)}px; border-radius: 999px; background: ${checkedDemo ? accent : '#cbd5e1'}; padding: 3px; transition: background 200ms ease; }`;
    }
    if (mode === 'checkbox') {
      return `.mux-check { appearance: none; width: ${Math.max(18, Math.round(sizePx * 0.55))}px; height: ${Math.max(18, Math.round(sizePx * 0.55))}px; border-radius: 6px; border: 2px solid ${accent}; background: ${checkedDemo ? accent : 'transparent'}; }`;
    }
    if (mode === 'glitch') {
      return `.glitch {\n  position: relative;\n  font-weight: 800;\n  color: ${accent};\n  text-shadow: 2px 0 #ef4444, -2px 0 #06b6d4;\n  animation: glitch-shift ${speedMs}ms steps(2, end) infinite;\n}\n@keyframes glitch-shift { 0%,100%{transform:translate(0)} 50%{transform:translate(2px,-1px)} }`;
    }
    if (mode === 'svg-wave') {
      const w = 800;
      const h = 220;
      const paths = Array.from({ length: waveLayers }).map((_, lIdx) => {
        const baseY = 95 + lIdx * 24;
        const opacity = Math.max(0.22, Number((1 - lIdx * 0.25).toFixed(2)));
        const step = w / waveCrests;
        let d = waveFlip ? `M 0 ${h} L 0 ${baseY}` : `M 0 0 L 0 ${baseY}`;
        for (let k = 0; k < waveCrests; k += 1) {
          const x0 = k * step;
          const x1 = (k + 0.5) * step;
          const x2 = (k + 1) * step;
          const dir = (k + lIdx) % 2 === 0 ? -1 : 1;
          const cy = baseY + dir * waveAmp;
          d += ` Q ${x1.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${baseY}`;
        }
        d += waveFlip ? ` L ${w} ${h} Z` : ` L ${w} 0 Z`;
        return `  <path d="${d}" fill="${accent}" fill-opacity="${opacity}"/>`;
      });
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">\n${paths.join('\n')}\n</svg>`;
    }
    if (mode === 'keyframes') {
      const bodies: Record<typeof kfPreset, string> = {
        float: `0%,100%{transform:translateY(0)} 50%{transform:translateY(-14px)}`,
        pulse: `0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.09);opacity:.82}`,
        rubber: `0%{transform:scale3d(1,1,1)} 30%{transform:scale3d(1.2,.8,1)} 50%{transform:scale3d(.88,1.12,1)} 100%{transform:scale3d(1,1,1)}`,
        'slide-up': `0%{transform:translateY(22px);opacity:0} 60%,100%{transform:translateY(0);opacity:1}`,
      };
      return `.mux-anim{animation:mux-${kfPreset} ${speedMs}ms ease-in-out infinite}\n@keyframes mux-${kfPreset}{${bodies[kfPreset]}}`;
    }
    // svg-blob
    const pts = Array.from({ length: 8 }).map((_, i) => {
      const ang = (i / 8) * Math.PI * 2;
      const r = 72 + Math.sin(blobSeed * 1.7 + i * 2.1) * 18;
      return [120 + Math.cos(ang) * r, 120 + Math.sin(ang) * r];
    });
    const d = `M ${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} ` + pts.map((p, idx) => {
      const next = pts[(idx + 1) % pts.length];
      const mx = ((p[0] + next[0]) / 2).toFixed(1);
      const my = ((p[1] + next[1]) / 2).toFixed(1);
      return `Q ${p[0].toFixed(1)},${p[1].toFixed(1)} ${mx},${my}`;
    }).join(' ') + ' Z';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">\n  <path fill="${accent}" d="${d}"/>\n</svg>`;
  }, [mode, loaderIdx, accent, sizePx, speedMs, clipPreset, x1, y1, x2, y2, triDir, rnElev, rnOpacity, rnRadius, checkedDemo, blobSeed, waveLayers, waveCrests, waveAmp, waveFlip, kfPreset]);

  const copyCode = async () => {
    await navigator.clipboard.writeText(generatedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="min-h-[200px] rounded-2xl border border-line bg-surface-elevated flex items-center justify-center p-6 overflow-hidden">
          {mode === 'loader' && (
            <>
              <style>{generatedCode}</style>
              <div className="mux-loader" />
            </>
          )}
          {mode === 'clip-path' && (
            <div
              className="w-36 h-36 transition-transform"
              style={{
                background: accent,
                clipPath:
                  clipPreset === 'hexagon'
                    ? 'polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0% 50%)'
                    : clipPreset === 'diamond'
                      ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
                      : clipPreset === 'chevron'
                        ? 'polygon(0% 0%, 75% 0%, 100% 50%, 75% 100%, 0% 100%, 25% 50%)'
                        : 'polygon(0 0, 100% 0, 100% 38%, 94% 50%, 100% 62%, 100% 100%, 0 100%, 0 62%, 6% 50%, 0 38%)',
              }}
            />
          )}
          {mode === 'bezier' && (
            <div className="w-full space-y-3">
              <svg aria-hidden="true" viewBox="0 0 120 120" className="w-36 h-36 mx-auto rounded-xl border border-line bg-base p-2">
                <line x1="10" y1="110" x2="110" y2="10" stroke="currentColor" strokeOpacity="0.2" strokeDasharray="3 3" />
                <path
                  d={`M 10 110 C ${10 + x1 * 100} ${110 - y1 * 100}, ${10 + x2 * 100} ${110 - y2 * 100}, 110 10`}
                  fill="none"
                  stroke={accent}
                  strokeWidth="3"
                />
              </svg>
              <div className="relative h-8 rounded-full bg-base border border-line px-2 flex items-center">
                <div
                  className="w-5 h-5 rounded-full"
                  style={{
                    background: accent,
                    transform: playAnim ? 'translateX(190px)' : 'translateX(0px)',
                    transition: `transform ${speedMs}ms cubic-bezier(${x1},${y1},${x2},${y2})`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => setPlayAnim((v) => !v)}
                className="w-full py-1.5 rounded-lg border border-line bg-surface text-xs font-semibold text-content"
              >
                Toggle Easing Preview
              </button>
            </div>
          )}
          {mode === 'triangle' && (
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: triDir === 'up' || triDir === 'down' ? `${Math.round(sizePx / 2)}px solid transparent` : triDir === 'left' ? `${sizePx}px solid ${accent}` : undefined,
                borderRight: triDir === 'up' || triDir === 'down' ? `${Math.round(sizePx / 2)}px solid transparent` : triDir === 'right' ? `${sizePx}px solid ${accent}` : undefined,
                borderTop: triDir === 'left' || triDir === 'right' ? `${Math.round(sizePx / 2)}px solid transparent` : triDir === 'down' ? `${sizePx}px solid ${accent}` : undefined,
                borderBottom: triDir === 'left' || triDir === 'right' ? `${Math.round(sizePx / 2)}px solid transparent` : triDir === 'up' ? `${sizePx}px solid ${accent}` : undefined,
              }}
            />
          )}
          {mode === 'rn-shadow' && (
            <div
              className="w-32 h-24 rounded-2xl bg-surface flex items-center justify-center text-xs font-semibold text-content"
              style={{ boxShadow: `0 ${Math.round(rnElev / 2)}px ${rnRadius}px rgba(0,0,0,${rnOpacity})` }}
            >
              Elevation {rnElev}
            </div>
          )}
          {(mode === 'switch' || mode === 'checkbox') && (
            <button
              type="button"
              onClick={() => setCheckedDemo((v) => !v)}
              className="px-4 py-2 rounded-xl border border-line bg-surface text-xs font-semibold text-content inline-flex items-center gap-3"
            >
              <span
                className="inline-flex items-center transition-colors"
                style={
                  mode === 'switch'
                    ? { width: 48, height: 26, borderRadius: 999, background: checkedDemo ? accent : 'var(--muxaro-text-tertiary)', padding: 3 }
                    : { width: 22, height: 22, borderRadius: 6, border: `2px solid ${accent}`, background: checkedDemo ? accent : 'transparent', color: 'var(--muxaro-btn-fg)', justifyContent: 'center' }
                }
              >
                {mode === 'switch' ? (
                  <span className="w-5 h-5 rounded-full bg-white transition-transform" style={{ transform: checkedDemo ? 'translateX(22px)' : 'translateX(0)' }} />
                ) : (
                  checkedDemo && <Check className="w-3.5 h-3.5" />
                )}
              </span>
              <span>{checkedDemo ? 'Active' : 'Inactive'}</span>
            </button>
          )}
          {mode === 'glitch' && (
            <span
              className="text-3xl font-black tracking-tight"
              style={{ color: accent, textShadow: '2px 0 var(--muxaro-error), -2px 0 var(--muxaro-cyan)' }}
            >
              {glitchText}
            </span>
          )}
          {(mode === 'svg-blob' || mode === 'svg-wave') && (
            <div className="w-full max-w-xs" dangerouslySetInnerHTML={{ __html: generatedCode }} />
          )}
          {mode === 'keyframes' && (
            <>
              <style>{generatedCode}</style>
              <div className="mux-anim w-24 h-24 rounded-2xl flex items-center justify-center text-xs font-bold text-white shadow-lg" style={{ background: accent }}>
                {kfPreset}
              </div>
            </>
          )}
        </div>

        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-medium text-content-secondary">
              <span>Accent</span>
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="w-8 h-8 rounded border border-line" />
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-content-secondary">
              <span>Size ({sizePx}px)</span>
              <input type="range" min={20} max={96} value={sizePx} onChange={(e) => setSizePx(Number(e.target.value))} />
            </label>
          </div>

          {mode === 'loader' && (
            <div className="flex flex-wrap gap-1.5">
              {LOADER_PRESETS.map((p, idx) => (
                <button key={p.id} type="button" onClick={() => setLoaderIdx(idx)} className={`px-3 py-1.5 rounded-lg border ${loaderIdx === idx ? 'border-brand text-brand font-semibold' : 'border-line text-content-secondary'}`}>
                  {p.name}
                </button>
              ))}
            </div>
          )}

          {mode === 'clip-path' && (
            <div className="flex flex-wrap gap-1.5">
              {(['hexagon', 'diamond', 'chevron', 'ticket'] as const).map((p) => (
                <button key={p} type="button" onClick={() => setClipPreset(p)} className={`px-3 py-1.5 rounded-lg border capitalize ${clipPreset === p ? 'border-brand text-brand font-semibold' : 'border-line text-content-secondary'}`}>
                  {p}
                </button>
              ))}
            </div>
          )}

          {mode === 'triangle' && (
            <div className="flex flex-wrap gap-1.5">
              {(['up', 'right', 'down', 'left'] as const).map((d) => (
                <button key={d} type="button" onClick={() => setTriDir(d)} className={`px-3 py-1.5 rounded-lg border capitalize ${triDir === d ? 'border-brand text-brand font-semibold' : 'border-line text-content-secondary'}`}>
                  {d}
                </button>
              ))}
            </div>
          )}

          {mode === 'bezier' && (
            <div className="grid grid-cols-2 gap-2">
              <label>X1 ({x1})<input type="range" min={0} max={1} step={0.02} value={x1} onChange={(e) => setX1(Number(e.target.value))} className="w-full" /></label>
              <label>Y1 ({y1})<input type="range" min={-0.4} max={1.4} step={0.02} value={y1} onChange={(e) => setY1(Number(e.target.value))} className="w-full" /></label>
              <label>X2 ({x2})<input type="range" min={0} max={1} step={0.02} value={x2} onChange={(e) => setX2(Number(e.target.value))} className="w-full" /></label>
              <label>Y2 ({y2})<input type="range" min={-0.4} max={1.4} step={0.02} value={y2} onChange={(e) => setY2(Number(e.target.value))} className="w-full" /></label>
            </div>
          )}

          {mode === 'rn-shadow' && (
            <div className="grid grid-cols-3 gap-2">
              <label>Elevation ({rnElev})<input type="range" min={1} max={24} value={rnElev} onChange={(e) => setRnElev(Number(e.target.value))} className="w-full" /></label>
              <label>Opacity ({rnOpacity})<input type="range" min={0.05} max={0.6} step={0.01} value={rnOpacity} onChange={(e) => setRnOpacity(Number(e.target.value))} className="w-full" /></label>
              <label>Radius ({rnRadius})<input type="range" min={2} max={32} value={rnRadius} onChange={(e) => setRnRadius(Number(e.target.value))} className="w-full" /></label>
            </div>
          )}

          {mode === 'glitch' && (
            <input type="text" value={glitchText} onChange={(e) => setGlitchText(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base text-content font-semibold" />
          )}

          {mode === 'svg-blob' && (
            <button type="button" onClick={() => setBlobSeed((s) => s + 7)} className="px-3.5 py-2 rounded-xl border border-line bg-surface-elevated font-semibold text-content">
              Randomize Blob Shape
            </button>
          )}
          {mode === 'svg-wave' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label>Layers ({waveLayers})<input type="range" min={1} max={4} value={waveLayers} onChange={(e) => setWaveLayers(Number(e.target.value))} className="w-full" /></label>
              <label>Crests ({waveCrests})<input type="range" min={1} max={6} value={waveCrests} onChange={(e) => setWaveCrests(Number(e.target.value))} className="w-full" /></label>
              <label>Height ({waveAmp}px)<input type="range" min={14} max={75} value={waveAmp} onChange={(e) => setWaveAmp(Number(e.target.value))} className="w-full" /></label>
              <label className="flex items-center gap-1.5 cursor-pointer pt-2"><input type="checkbox" checked={waveFlip} onChange={(e) => setWaveFlip(e.target.checked)} /> Bottom Wave</label>
            </div>
          )}
          {mode === 'keyframes' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {(['float', 'pulse', 'rubber', 'slide-up'] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setKfPreset(k)} className={`px-3 py-1 rounded-lg border capitalize ${kfPreset === k ? 'border-brand text-brand font-semibold' : 'border-line text-content-secondary'}`}>
                    {k}
                  </button>
                ))}
              </div>
              <label className="block">Duration ({speedMs} ms)<input type="range" min={350} max={3000} step={50} value={speedMs} onChange={(e) => setSpeedMs(Number(e.target.value))} className="w-full" /></label>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="font-semibold text-content-secondary">Generated Output</span>
              <button type="button" onClick={copyCode} className="inline-flex items-center gap-1 text-brand font-semibold">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-3 rounded-xl border border-line bg-base font-mono text-[11px] text-content overflow-x-auto">{generatedCode}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThreeDPrintingPanel({ mode }: { mode: string }) {
  const [stlReport, setStlReport] = useState<StlAnalysisReport | null>(null);
  const [gcodeReport, setGcodeReport] = useState<GcodeInspection | null>(null);
  const [density, setDensity] = useState(1.24);
  const [costPerKg, setCostPerKg] = useState(22);
  const [lithoWidth, setLithoWidth] = useState(100);
  const [status, setStatus] = useState('');
  const [renderStyle, setRenderStyle] = useState<'solid' | 'wireframe' | 'xray'>('solid');
  const [orbit, setOrbit] = useState({ yaw: 0.65, pitch: 0.48, zoom: 1 });
  const stlCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!stlReport?.meshTris || mode !== 'stl') return;
    const c = stlCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, w, h);

    const tris = stlReport.meshTris;
    const nTris = Math.floor(tris.length / 9);
    const cosY = Math.cos(orbit.yaw);
    const sinY = Math.sin(orbit.yaw);
    const cosX = Math.cos(orbit.pitch);
    const sinX = Math.sin(orbit.pitch);
    const scale = Math.min(w, h) * 0.72 * orbit.zoom;
    const cx = w / 2;
    const cy = h / 2;

    const rot = (vx: number, vy: number, vz: number): [number, number, number] => {
      const x1 = vx * cosY - vy * sinY;
      const y1 = vx * sinY + vy * cosY;
      const z1 = vz;
      const y2 = y1 * cosX - z1 * sinX;
      const z2 = y1 * sinX + z1 * cosX;
      return [x1, y2, z2];
    };

    const drawOrder: Array<{
      p1: [number, number];
      p2: [number, number];
      p3: [number, number];
      depth: number;
      shade: number;
    }> = [];

    for (let i = 0; i < nTris; i += 1) {
      const off = i * 9;
      const a = rot(tris[off], tris[off + 1], tris[off + 2]);
      const b = rot(tris[off + 3], tris[off + 4], tris[off + 5]);
      const d = rot(tris[off + 6], tris[off + 7], tris[off + 8]);

      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;

      if (renderStyle === 'solid' && nz <= 0) continue;
      const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const light = Math.max(0.18, Math.min(1, (nx * 0.45 + ny * -0.55 + Math.abs(nz) * 0.7) / nLen));

      drawOrder.push({
        p1: [cx + a[0] * scale, cy - a[2] * scale + a[1] * 0.15 * scale],
        p2: [cx + b[0] * scale, cy - b[2] * scale + b[1] * 0.15 * scale],
        p3: [cx + d[0] * scale, cy - d[2] * scale + d[1] * 0.15 * scale],
        depth: (a[1] + b[1] + d[1]) / 3,
        shade: light,
      });
    }

    drawOrder.sort((u, v) => v.depth - u.depth);

    for (const tri of drawOrder) {
      ctx.beginPath();
      ctx.moveTo(tri.p1[0], tri.p1[1]);
      ctx.lineTo(tri.p2[0], tri.p2[1]);
      ctx.lineTo(tri.p3[0], tri.p3[1]);
      ctx.closePath();
      if (renderStyle === 'solid') {
        const r = Math.round(45 + tri.shade * 65);
        const g = Math.round(135 + tri.shade * 85);
        const bl = Math.round(210 + tri.shade * 45);
        ctx.fillStyle = `rgb(${r},${g},${bl})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 0.4;
        ctx.stroke();
      } else if (renderStyle === 'xray') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }
    }
  }, [stlReport, orbit, renderStyle, mode]);

  const handleStlFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setStlReport(analyzeStlBytes(bytes));
      setStatus(`Parsed ${file.name} locally.`);
    } catch (err: any) {
      setStatus(err?.message || 'Could not parse STL mesh.');
    }
  };

  const handleGcodeFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setGcodeReport(inspectGcodeText(text));
    setStatus(`Inspected ${file.name} locally.`);
  };

  const handleLithophane = async (file: File | undefined) => {
    if (!file) return;
    setStatus('Generating binary STL mesh…');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('Image load failed'));
        im.src = url;
      });
      const c = document.createElement('canvas');
      c.width = Math.min(256, img.naturalWidth);
      c.height = Math.min(256, img.naturalHeight);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      const out = buildLithophaneBinaryStl(rgba, c.width, c.height, { widthMm: lithoWidth });
      downloadBytes(out.bytes, `${file.name.replace(/\.[^.]+$/, '')}-lithophane.stl`);
      setStatus(`Exported ${out.triangleCount.toLocaleString()} triangles (${out.widthMm}×${out.heightMm} mm) binary .STL.`);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  if (mode === 'gcode') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <label className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-line bg-surface-elevated cursor-pointer">
          <Upload className="w-4 h-4 text-brand" />
          <span className="text-xs font-semibold text-content">Open .gcode file to inspect toolpaths &amp; filament</span>
          <input type="file" accept=".gcode,.gco,.nc,.txt" className="sr-only" onChange={(e) => void handleGcodeFile(e.target.files?.[0])} />
        </label>
        {gcodeReport && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="rounded-xl overflow-hidden border border-line" dangerouslySetInnerHTML={{ __html: gcodeReport.previewSvg }} />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Layers</div><div className="text-lg font-bold">{gcodeReport.layerCount}</div></div>
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Max Z</div><div className="text-lg font-bold">{gcodeReport.maxZMm} mm</div></div>
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Filament</div><div className="text-lg font-bold">{(gcodeReport.filamentMm / 1000).toFixed(2)} m</div></div>
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">G0/G1 Moves</div><div className="text-lg font-bold">{gcodeReport.totalMoves.toLocaleString()}</div></div>
            </div>
          </div>
        )}
        {status && <p className="text-xs font-mono text-content-secondary">{status}</p>}
      </div>
    );
  }

  if (mode === 'lithophane') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <label className="block text-xs font-medium text-content-secondary">
          Lithophane Width: <span className="font-mono font-bold text-content">{lithoWidth} mm</span>
          <input type="range" min={40} max={200} value={lithoWidth} onChange={(e) => setLithoWidth(Number(e.target.value))} className="block w-full max-w-xs mt-1" />
        </label>
        <label className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-line bg-surface-elevated cursor-pointer">
          <Download className="w-4 h-4 text-brand" />
          <span className="text-xs font-semibold text-content">Select PNG/JPG photo to generate watertight .STL lithophane</span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleLithophane(e.target.files?.[0])} />
        </label>
        {status && <p className="text-xs font-mono text-content-secondary">{status}</p>}
      </div>
    );
  }

  const estGrams = stlReport ? stlReport.volumeCm3 * density : 0;
  const estCost = (estGrams / 1000) * costPerKg;

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
      <div className="flex flex-wrap gap-4 items-center text-xs">
        <label className="flex items-center gap-2">
          <span className="text-content-secondary">Material:</span>
          <select value={density} onChange={(e) => setDensity(Number(e.target.value))} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated">
            <option value={1.24}>PLA (1.24 g/cm³)</option>
            <option value={1.27}>PETG (1.27 g/cm³)</option>
            <option value={1.04}>ABS (1.04 g/cm³)</option>
            <option value={1.1}>Resin (1.10 g/cm³)</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-content-secondary">Spool $/kg:</span>
          <input type="number" value={costPerKg} onChange={(e) => setCostPerKg(Number(e.target.value) || 0)} className="w-20 px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated" />
        </label>
      </div>
      <label className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-line bg-surface-elevated cursor-pointer">
        <Upload className="w-4 h-4 text-brand" />
        <span className="text-xs font-semibold text-content">Drop binary or ASCII .STL file to inspect mesh &amp; estimate print cost</span>
        <input type="file" accept=".stl" className="sr-only" onChange={(e) => void handleStlFile(e.target.files?.[0])} />
      </label>
      {stlReport && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              {(['solid', 'wireframe', 'xray'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRenderStyle(st)}
                  className={`px-3 py-1 rounded-lg border capitalize font-medium ${renderStyle === st ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}
                >
                  {st === 'xray' ? 'X-Ray' : st}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setOrbit((o) => ({ ...o, zoom: Math.min(3.5, o.zoom + 0.25) }))} className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated">+</button>
              <button type="button" onClick={() => setOrbit((o) => ({ ...o, zoom: Math.max(0.45, o.zoom - 0.25) }))} className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated">-</button>
              <button type="button" onClick={() => setOrbit({ yaw: 0.65, pitch: 0.48, zoom: 1 })} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-surface-elevated">
                <RotateCcw className="w-3 h-3" aria-hidden="true" /> Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="rounded-xl overflow-hidden border border-line bg-cinema">
              <canvas
                ref={stlCanvasRef}
                width={520}
                height={380}
                onPointerDown={(e) => {
                  dragRef.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current) return;
                  const dx = e.clientX - dragRef.current.x;
                  const dy = e.clientY - dragRef.current.y;
                  dragRef.current = { x: e.clientX, y: e.clientY };
                  setOrbit((o) => ({ ...o, yaw: o.yaw + dx * 0.01, pitch: Math.max(-1.4, Math.min(1.4, o.pitch + dy * 0.01)) }));
                }}
                onPointerUp={() => { dragRef.current = null; }}
                onPointerLeave={() => { dragRef.current = null; }}
                aria-label="Interactive 3D STL orbit canvas (drag to rotate)"
                className="w-full h-64 cursor-grab active:cursor-grabbing"
              />
              <div className="px-3 py-1.5 text-[11px] font-mono text-slate-400 border-t border-slate-800">
                Drag canvas to orbit 360° • Zoom {orbit.zoom.toFixed(2)}×
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Triangles</div><div className="text-base font-bold">{stlReport.triangleCount.toLocaleString()}</div></div>
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Dimensions (mm)</div><div className="text-sm font-bold">{stlReport.widthMm} × {stlReport.heightMm} × {stlReport.depthMm}</div></div>
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Volume / Mass</div><div className="text-base font-bold">{stlReport.volumeCm3} cm³ ({estGrams.toFixed(1)} g)</div></div>
              <div className="p-3 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Est. Filament Cost</div><div className="text-base font-bold">${estCost.toFixed(2)}</div></div>
            </div>
          </div>
        </div>
      )}
      {status && <p className="text-xs font-mono text-content-secondary">{status}</p>}
    </div>
  );
}
