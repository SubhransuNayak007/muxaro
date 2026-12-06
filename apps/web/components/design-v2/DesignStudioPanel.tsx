'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Upload } from 'lucide-react';
import {
  computeCssSurfacePreset,
  computeDpiPrintDimensions,
  computeGoldenRatioSizes,
  computeWcagContrast,
  convertColorFormats,
  generateCssPatternCode,
  generateFluidClampCss,
  generateModularTypeScale,
  generatePaletteHarmonies,
  generateSvgNoiseDataUri,
  parseColorToRgb,
  simplifyAspectRatio,
  simulateColorBlindnessRgb,
  snapToGrid,
  type ColorBlindnessType,
} from '@/lib/design/css-design-math';
import {
  canvasToPngUint8Array,
  encodePngBuffersToIco,
  inspectAndSanitizeSvg,
  packSpriteSheet,
  renderCodeCardCanvas,
  renderFramedScreenshotCanvas,
  renderLetterFaviconCanvas,
  stitchImagesGrid,
  type MockupFrameStyle,
} from '@/lib/design/mockup-engine';
import type { DesignToolSpec } from '@/lib/design/design-catalog';
import { BentoBuilderPanel, ShotreelStudioPanel } from './ShowcaseDesignPanels';
import { CssMicroGeneratorPanel, ThreeDPrintingPanel } from './CssAnd3dPanels';

async function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function DesignStudioPanel({ spec }: { spec: DesignToolSpec }) {
  const [hex, setHex] = useState('#3b82f6');
  const [fgHex, setFgHex] = useState('#ffffff');
  const [bgHex, setBgHex] = useState('#0b0c0f');
  const [minPx, setMinPx] = useState(16);
  const [maxPx, setMaxPx] = useState(40);
  const [basePx, setBasePx] = useState(24);
  const [ratio, setRatio] = useState(1.25);
  const [svgInput, setSvgInput] = useState(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">\n  <rect width="120" height="120" rx="24" fill="#3b82f6"/>\n  <circle cx="60" cy="60" r="28" fill="#ffffff"/>\n</svg>'
  );
  const [fontName, setFontName] = useState('');
  const [sampleFontText, setSampleFontText] = useState('The quick brown fox jumps over 12345 lazy glyphs.');
  const [codeSnippet, setCodeSnippet] = useState(
    'export async function processLocally(file: File) {\n  const bytes = new Uint8Array(await file.arrayBuffer());\n  return bytes.byteLength;\n}'
  );
  const [glyph, setGlyph] = useState('M');
  const [frameStyle, setFrameStyle] = useState<MockupFrameStyle>(
    (spec.mode as MockupFrameStyle) || 'macos'
  );
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);

  // Interactive controls for CSS Effects, Scale/Ratio/DPI, Font Pairing & Backgrounds
  const [fxBlur, setFxBlur] = useState(20);
  const [fxX, setFxX] = useState(6);
  const [fxY, setFxY] = useState(12);
  const [fxSpread, setFxSpread] = useState(0);
  const [fxOpacity, setFxOpacity] = useState(0.22);
  const [rTL, setRTL] = useState(18);
  const [rTR, setRTR] = useState(18);
  const [rBR, setRBR] = useState(18);
  const [rBL, setRBL] = useState(18);
  const [noiseFreq, setNoiseFreq] = useState(0.65);
  const [btnVariant, setBtnVariant] = useState<'solid' | 'outline' | 'brutal'>('solid');
  const [btnLabel, setBtnLabel] = useState('Continue Action');

  const [dimW, setDimW] = useState(1920);
  const [dimH, setDimH] = useState(1080);
  const [dpiVal, setDpiVal] = useState(300);
  const [rootPx, setRootPx] = useState(16);
  const [targetPx, setTargetPx] = useState(24);
  const [vpW, setVpW] = useState(1440);
  const [vpH, setVpH] = useState(900);

  const [pairIdx, setPairIdx] = useState(0);
  const [patternKind, setPatternKind] = useState<'dots' | 'grid' | 'stripes' | 'checker'>('dots');
  const [patternSize, setPatternSize] = useState(24);
  const [bgAccentHex, setBgAccentHex] = useState('#111827');
  const [placeholderText, setPlaceholderText] = useState('1200 × 630');
  const [placeholderFmt, setPlaceholderFmt] = useState<'png' | 'webp' | 'jpeg' | 'svg'>('png');
  const [gradType, setGradType] = useState<'linear' | 'radial' | 'conic'>('linear');
  const [gradAngle, setGradAngle] = useState(135);
  const [spriteResult, setSpriteResult] = useState<{ css: string; json: string; url: string } | null>(null);
  const [mockupCaption, setMockupCaption] = useState('');
  const [mockupPad, setMockupPad] = useState(48);
  const [mockupRadius, setMockupRadius] = useState(16);

  const colorInfo = useMemo(() => {
    try {
      return convertColorFormats(hex);
    } catch {
      return convertColorFormats('#3b82f6');
    }
  }, [hex]);

  const contrast = useMemo(() => {
    try {
      return computeWcagContrast(fgHex, bgHex);
    } catch {
      return { ratio: 1, aaNormal: false, aaLarge: false, aaaNormal: false, aaaLarge: false };
    }
  }, [fgHex, bgHex]);

  const harmonies = useMemo(() => generatePaletteHarmonies(colorInfo.hex), [colorInfo.hex]);
  const svgReport = useMemo(() => inspectAndSanitizeSvg(svgInput, spec.mode === 'minify'), [svgInput, spec.mode]);
  const cssClamp = useMemo(() => generateFluidClampCss(minPx, maxPx), [minPx, maxPx]);
  const typeScale = useMemo(() => generateModularTypeScale(16, ratio), [ratio]);
  const gridSnap = useMemo(() => snapToGrid(basePx, 8), [basePx]);
  const golden = useMemo(() => computeGoldenRatioSizes(Math.max(100, basePx * 40)), [basePx]);

  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  if (spec.panel === 'css-micro') {
    return <CssMicroGeneratorPanel mode={spec.mode || 'loader'} />;
  }

  if (spec.panel === '3d-print') {
    return <ThreeDPrintingPanel mode={spec.mode || 'stl'} />;
  }

  if (spec.panel === 'color' || spec.panel === 'contrast') {
    const cbTypes: ColorBlindnessType[] = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];
    const baseRgb = parseColorToRgb(colorInfo.hex);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={colorInfo.hex}
                onChange={(e) => setHex(e.target.value)}
                aria-label="Pick base color"
                className="w-14 h-12 rounded-xl border border-line bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
              <input
                type="text"
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                aria-label="Color hex or rgb input"
                className="flex-1 px-3 py-2 rounded-xl border border-line bg-base font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              />
            </div>
            <div className="space-y-1.5 font-mono text-xs">
              {[colorInfo.hex, colorInfo.rgb, colorInfo.hsl, colorInfo.hsv, colorInfo.oklch].map((fmt) => (
                <div key={fmt} className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-elevated">
                  <span className="text-content">{fmt}</span>
                  <button type="button" onClick={() => copyText(fmt)} className="text-brand text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
            <span className="text-xs font-semibold text-content">WCAG 2 Contrast Ratio: {contrast.ratio}:1</span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 text-content-secondary">
                Foreground
                <input type="color" value={fgHex} onChange={(e) => setFgHex(e.target.value)} className="h-8 w-10 rounded border border-line" />
              </label>
              <label className="flex items-center gap-2 text-content-secondary">
                Background
                <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} className="h-8 w-10 rounded border border-line" />
              </label>
            </div>
            <div className="p-4 rounded-xl border border-line text-sm font-medium" style={{ color: fgHex, backgroundColor: bgHex }}>
              Sample interface text contrast check ({contrast.ratio}:1)
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className={`px-3 py-1.5 rounded-lg ${contrast.aaNormal ? 'bg-success-bg text-success' : 'bg-error-bg text-error'}`}>AA Normal: {contrast.aaNormal ? 'PASS' : 'FAIL'}</div>
              <div className={`px-3 py-1.5 rounded-lg ${contrast.aaaNormal ? 'bg-success-bg text-success' : 'bg-error-bg text-error'}`}>AAA Normal: {contrast.aaaNormal ? 'PASS' : 'FAIL'}</div>
              <div className={`px-3 py-1.5 rounded-lg ${contrast.aaLarge ? 'bg-success-bg text-success' : 'bg-error-bg text-error'}`}>AA Large: {contrast.aaLarge ? 'PASS' : 'FAIL'}</div>
              <div className={`px-3 py-1.5 rounded-lg ${contrast.aaaLarge ? 'bg-success-bg text-success' : 'bg-error-bg text-error'}`}>AAA Large: {contrast.aaaLarge ? 'PASS' : 'FAIL'}</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <h3 className="text-xs font-semibold text-content">Color Vision Deficiency Simulation</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {cbTypes.map((kind) => {
              const sim = simulateColorBlindnessRgb(baseRgb, kind);
              const simHex = `#${[sim.r, sim.g, sim.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
              return (
                <div key={kind} className="p-3 rounded-xl bg-surface-elevated space-y-2 text-xs">
                  <div className="h-10 rounded-lg border border-line" style={{ backgroundColor: simHex }} />
                  <div className="font-medium capitalize text-content">{kind}</div>
                  <div className="font-mono text-content-tertiary">{simHex}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (spec.panel === 'palette' || spec.panel === 'gradient') {
    const gradBg =
      gradType === 'radial'
        ? `radial-gradient(circle at center, ${colorInfo.hex} 0%, ${harmonies.triadic[1]} 55%, ${harmonies.triadic[2]} 100%)`
        : gradType === 'conic'
          ? `conic-gradient(from ${gradAngle}deg, ${colorInfo.hex}, ${harmonies.triadic[1]}, ${harmonies.triadic[2]}, ${colorInfo.hex})`
          : `linear-gradient(${gradAngle}deg, ${colorInfo.hex} 0%, ${harmonies.triadic[1]} 55%, ${harmonies.triadic[2]} 100%)`;
    const gradCss = `background: ${gradBg};`;
    const tailwindThemeCss = `@theme {\n${harmonies.scale.map((s) => `  --color-brand-${s.step}: ${s.hex};`).join('\n')}\n}`;
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <input type="color" value={colorInfo.hex} onChange={(e) => setHex(e.target.value)} className="w-12 h-10 rounded-lg border border-line" />
          <input value={hex} onChange={(e) => setHex(e.target.value)} className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
          <select value={gradType} onChange={(e) => setGradType(e.target.value as 'linear' | 'radial' | 'conic')} className="px-2.5 py-2 rounded-xl border border-line bg-base text-content">
            <option value="linear">Linear</option>
            <option value="radial">Radial</option>
            <option value="conic">Conic</option>
          </select>
          {gradType !== 'radial' && (
            <label className="flex items-center gap-2 text-content-secondary font-mono">
              {gradAngle}°
              <input type="range" min={0} max={360} value={gradAngle} onChange={(e) => setGradAngle(Number(e.target.value))} />
            </label>
          )}
          <button type="button" onClick={() => copyText(gradCss)} className="px-3 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            Copy Gradient CSS
          </button>
          <button type="button" onClick={() => copyText(tailwindThemeCss)} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium">
            Copy Tailwind @theme
          </button>
        </div>
        <div className="h-32 rounded-2xl border border-line" style={{ background: gradBg }} />
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {harmonies.scale.map((s) => (
            <button key={s.step} type="button" onClick={() => copyText(s.hex)} className="text-left space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-lg">
              <div className="h-12 rounded-lg border border-line" style={{ backgroundColor: s.hex }} />
              <div className="font-mono text-[10px] text-content-secondary">{s.step}</div>
            </button>
          ))}
        </div>
        <pre className="p-3 rounded-xl bg-base border border-line font-mono text-[11px] text-content-secondary overflow-x-auto">{tailwindThemeCss}</pre>
      </div>
    );
  }

  if (spec.panel === 'shotreel') {
    return <ShotreelStudioPanel />;
  }

  if (spec.panel === 'bento') {
    return <BentoBuilderPanel />;
  }

  if (spec.panel === 'css-effects') {
    const slug = spec.slug;
    let cssOut = '';
    let previewStyle: React.CSSProperties = {
      backgroundColor: colorInfo.hex,
      color: '#ffffff',
      borderRadius: `${rTL}px ${rTR}px ${rBR}px ${rBL}px`,
    };
    let previewNode: React.ReactNode = <span className="text-xs font-semibold">Live CSS Surface</span>;

    if (slug === 'css-noise-generator') {
      const rule = generateSvgNoiseDataUri(noiseFreq, fxOpacity);
      cssOut = `background-color: ${bgHex};\n${rule}`;
      const svgUrl = rule.replace(/^background-image:\s*/, '').replace(/;$/, '');
      previewStyle = { backgroundColor: bgHex, backgroundImage: svgUrl, borderRadius: 16, border: '1px solid var(--muxaro-border)' };
      previewNode = <span className="text-xs font-semibold text-white">SVG Noise Overlay</span>;
    } else if (slug === 'text-shadow-generator') {
      const rule = `${fxX}px ${fxY}px ${fxBlur}px rgba(0, 0, 0, ${fxOpacity})`;
      cssOut = `color: ${colorInfo.hex};\ntext-shadow: ${rule};`;
      previewStyle = { color: colorInfo.hex, textShadow: rule };
      previewNode = <span className="text-3xl font-bold tracking-tight">Heading Depth</span>;
    } else if (slug === 'border-radius') {
      const rad = `${rTL}px ${rTR}px ${rBR}px ${rBL}px`;
      cssOut = `border-radius: ${rad};\nbackground: ${colorInfo.hex};`;
      previewStyle = { backgroundColor: colorInfo.hex, borderRadius: rad, color: '#ffffff' };
      previewNode = <span className="font-mono text-xs">{rad}</span>;
    } else if (slug === 'css-button-generator') {
      if (btnVariant === 'solid') {
        cssOut = `.btn {\n  background: ${colorInfo.hex};\n  color: #ffffff;\n  padding: 12px 22px;\n  border-radius: ${rTL}px;\n  font-weight: 600;\n  box-shadow: 0 ${fxY}px ${fxBlur}px rgba(0,0,0,${fxOpacity});\n}`;
        previewStyle = { backgroundColor: colorInfo.hex, color: '#ffffff', padding: '12px 22px', borderRadius: rTL, fontWeight: 600, boxShadow: `0 ${fxY}px ${fxBlur}px rgba(0,0,0,${fxOpacity})` };
      } else if (btnVariant === 'outline') {
        cssOut = `.btn {\n  background: transparent;\n  color: ${colorInfo.hex};\n  border: 2px solid ${colorInfo.hex};\n  padding: 10px 20px;\n  border-radius: ${rTL}px;\n  font-weight: 600;\n}`;
        previewStyle = { backgroundColor: 'transparent', color: colorInfo.hex, border: `2px solid ${colorInfo.hex}`, padding: '10px 20px', borderRadius: rTL, fontWeight: 600 };
      } else {
        cssOut = `.btn {\n  background: ${colorInfo.hex};\n  color: #ffffff;\n  border: 3px solid var(--muxaro-text-primary);\n  padding: 10px 20px;\n  border-radius: ${Math.min(12, rTL)}px;\n  box-shadow: ${fxX}px ${fxX}px 0 var(--muxaro-text-primary);\n}`;
        previewStyle = { backgroundColor: colorInfo.hex, color: '#ffffff', border: '3px solid var(--muxaro-text-primary)', padding: '10px 20px', borderRadius: Math.min(12, rTL), fontWeight: 600, boxShadow: `${fxX}px ${fxX}px 0 var(--muxaro-text-primary)` };
      }
      previewNode = <button type="button" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" style={previewStyle}>{btnLabel}</button>;
      previewStyle = {};
    } else if (slug === 'css-shadow') {
      const sh = `${fxX}px ${fxY}px ${fxBlur}px ${fxSpread}px rgba(0, 0, 0, ${fxOpacity})`;
      cssOut = `box-shadow: ${sh};\nborder-radius: ${rTL}px;`;
      previewStyle = { backgroundColor: 'var(--muxaro-bg-surface)', border: '1px solid var(--muxaro-border)', boxShadow: sh, borderRadius: rTL };
    } else {
      const presetKind =
        spec.mode === 'glassmorphism' || spec.mode === 'neumorphism' || spec.mode === 'neo-brutalism' || spec.mode === 'blob'
          ? spec.mode
          : 'shadow';
      cssOut = computeCssSurfacePreset(presetKind, { color: colorInfo.hex, blur: fxBlur, opacity: fxOpacity, radius: rTL });
      if (presetKind === 'neo-brutalism') {
        previewStyle = { backgroundColor: colorInfo.hex, border: '3px solid var(--muxaro-text-primary)', boxShadow: `${fxX}px ${fxX}px 0px var(--muxaro-text-primary)`, borderRadius: Math.min(12, rTL), color: '#ffffff' };
      } else if (presetKind === 'glassmorphism') {
        previewStyle = { backgroundColor: `rgba(255,255,255,${fxOpacity})`, backdropFilter: `blur(${fxBlur}px)`, borderRadius: rTL, border: '1px solid rgba(255,255,255,0.28)' };
      } else if (presetKind === 'neumorphism') {
        previewStyle = { backgroundColor: 'var(--muxaro-surface-elevated)', borderRadius: rTL, boxShadow: `${fxX}px ${fxX}px ${fxBlur}px rgba(0,0,0,0.25), -${fxX}px -${fxX}px ${fxBlur}px rgba(255,255,255,0.08)` };
      } else if (presetKind === 'blob') {
        const blobRad = `${rTL + 44}% ${100 - (rTL + 44)}% ${rBR + 28}% ${100 - (rBR + 28)}% / ${rTR + 40}% ${rBL + 24}% ${100 - (rBL + 24)}% ${100 - (rTR + 40)}%`;
        cssOut = `border-radius: ${blobRad};\nbackground: linear-gradient(135deg, ${colorInfo.hex}, ${bgAccentHex});`;
        previewStyle = { borderRadius: blobRad, background: `linear-gradient(135deg, ${colorInfo.hex}, ${bgAccentHex})`, color: '#ffffff' };
      }
    }

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1 text-content-secondary">
            Accent Color
            <input type="color" value={colorInfo.hex} onChange={(e) => setHex(e.target.value)} className="w-full h-9 rounded-lg border border-line" />
          </label>
          {slug === 'css-noise-generator' ? (
            <label className="space-y-1 text-content-secondary">
              Frequency ({noiseFreq})
              <input type="range" min={0.15} max={1.5} step={0.05} value={noiseFreq} onChange={(e) => setNoiseFreq(Number(e.target.value))} className="w-full" />
            </label>
          ) : (
            <label className="space-y-1 text-content-secondary">
              Blur ({fxBlur}px)
              <input type="range" min={0} max={48} value={fxBlur} onChange={(e) => setFxBlur(Number(e.target.value))} className="w-full" />
            </label>
          )}
          <label className="space-y-1 text-content-secondary">
            Offset X ({fxX}px)
            <input type="range" min={-24} max={32} value={fxX} onChange={(e) => setFxX(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1 text-content-secondary">
            Opacity ({fxOpacity})
            <input type="range" min={0.05} max={0.9} step={0.05} value={fxOpacity} onChange={(e) => setFxOpacity(Number(e.target.value))} className="w-full" />
          </label>
          {(slug === 'border-radius' || slug === 'css-blob-generator') && (
            <>
              <label className="space-y-1 text-content-secondary">TL ({rTL}px)<input type="range" min={0} max={48} value={rTL} onChange={(e) => setRTL(Number(e.target.value))} className="w-full" /></label>
              <label className="space-y-1 text-content-secondary">TR ({rTR}px)<input type="range" min={0} max={48} value={rTR} onChange={(e) => setRTR(Number(e.target.value))} className="w-full" /></label>
              <label className="space-y-1 text-content-secondary">BR ({rBR}px)<input type="range" min={0} max={48} value={rBR} onChange={(e) => setRBR(Number(e.target.value))} className="w-full" /></label>
              <label className="space-y-1 text-content-secondary">BL ({rBL}px)<input type="range" min={0} max={48} value={rBL} onChange={(e) => setRBL(Number(e.target.value))} className="w-full" /></label>
            </>
          )}
          {slug === 'css-shadow' && (
            <>
              <label className="space-y-1 text-content-secondary">Offset Y ({fxY}px)<input type="range" min={-24} max={48} value={fxY} onChange={(e) => setFxY(Number(e.target.value))} className="w-full" /></label>
              <label className="space-y-1 text-content-secondary">Spread ({fxSpread}px)<input type="range" min={-16} max={24} value={fxSpread} onChange={(e) => setFxSpread(Number(e.target.value))} className="w-full" /></label>
            </>
          )}
          {slug === 'css-button-generator' && (
            <>
              <label className="space-y-1 text-content-secondary col-span-2">
                Button Label
                <input value={btnLabel} onChange={(e) => setBtnLabel(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              </label>
              <div className="col-span-2 flex items-end gap-2">
                {(['solid', 'outline', 'brutal'] as const).map((v) => (
                  <button key={v} type="button" onClick={() => setBtnVariant(v)} className={`px-3 py-1.5 rounded-lg capitalize border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${btnVariant === v ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>
                    {v}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-line bg-surface p-8 flex items-center justify-center min-h-[200px]">
            {slug === 'css-button-generator' ? (
              previewNode
            ) : (
              <div className="w-56 h-36 flex items-center justify-center p-4 text-center" style={previewStyle}>
                {previewNode}
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
            <div className="flex justify-between items-center text-xs font-semibold text-content">
              <span>Generated CSS</span>
              <button type="button" onClick={() => copyText(cssOut)} className="text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                {copied ? 'Copied' : 'Copy CSS'}
              </button>
            </div>
            <textarea readOnly rows={7} value={cssOut} aria-label="Generated CSS code" className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          </div>
        </div>
      </div>
    );
  }

  if (spec.panel === 'scale-grid') {
    const aspectInfo = simplifyAspectRatio(dimW, dimH);
    const dpiInfo = computeDpiPrintDimensions(dimW, dimH, dpiVal);
    const remOut = (targetPx / Math.max(1, rootPx)).toFixed(4);
    const vwOut = ((targetPx / Math.max(1, vpW)) * 100).toFixed(3);
    const vhOut = ((targetPx / Math.max(1, vpH)) * 100).toFixed(3);
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-5 text-xs">
        {(spec.slug === 'aspect-ratio' || spec.slug === 'dpi-calculator') && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1 text-content-secondary">Width (px) <input type="number" min={1} value={dimW} onChange={(e) => setDimW(Number(e.target.value) || 1)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
              <label className="space-y-1 text-content-secondary">Height (px) <input type="number" min={1} value={dimH} onChange={(e) => setDimH(Number(e.target.value) || 1)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
              <label className="space-y-1 text-content-secondary">Print DPI <input type="number" min={72} max={1200} value={dpiVal} onChange={(e) => setDpiVal(Number(e.target.value) || 72)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
              <div className="flex flex-wrap items-end gap-1.5">
                {([[1920, 1080, '16:9'], [1080, 1350, '4:5'], [3840, 2160, '4K']] as const).map(([w, h, lbl]) => (
                  <button key={lbl} type="button" onClick={() => { setDimW(w); setDimH(h); }} className="px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">{lbl}</button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Simplified Ratio</div><div className="text-base font-bold text-brand mt-1">{aspectInfo.ratioLabel}</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Megapixels / Float</div><div className="text-content mt-1">{aspectInfo.megapixels} MP ({aspectInfo.decimal})</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Print Size (in)</div><div className="text-content mt-1">{dpiInfo.widthInches} × {dpiInfo.heightInches} in</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Print Size (mm)</div><div className="text-content mt-1">{dpiInfo.widthMm} × {dpiInfo.heightMm} mm</div></div>
            </div>
          </div>
        )}

        {(spec.slug === 'px-to-rem' || spec.slug === 'viewport-calculator') && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1 text-content-secondary">Target (px) <input type="number" value={targetPx} onChange={(e) => setTargetPx(Number(e.target.value) || 0)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
            <label className="space-y-1 text-content-secondary">Root (px) <input type="number" min={8} value={rootPx} onChange={(e) => setRootPx(Number(e.target.value) || 16)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
            <label className="space-y-1 text-content-secondary">Viewport W (px) <input type="number" min={320} value={vpW} onChange={(e) => setVpW(Number(e.target.value) || 1440)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
            <label className="space-y-1 text-content-secondary">Viewport H (px) <input type="number" min={320} value={vpH} onChange={(e) => setVpH(Number(e.target.value) || 900)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
            <div className="col-span-2 sm:col-span-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">rem / em</div><div className="text-brand font-bold mt-1">{remOut}rem</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Viewport Width</div><div className="text-content mt-1">{vwOut}vw</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Viewport Height</div><div className="text-content mt-1">{vhOut}vh</div></div>
              <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">vmin / vmax</div><div className="text-content mt-1">{Math.min(Number(vwOut), Number(vhOut)).toFixed(2)}vmin / {Math.max(Number(vwOut), Number(vhOut)).toFixed(2)}vmax</div></div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="space-y-1 text-content-secondary">Min px <input type="number" value={minPx} onChange={(e) => setMinPx(Number(e.target.value) || 12)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
          <label className="space-y-1 text-content-secondary">Max px <input type="number" value={maxPx} onChange={(e) => setMaxPx(Number(e.target.value) || 32)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
          <label className="space-y-1 text-content-secondary">Sample px <input type="number" value={basePx} onChange={(e) => setBasePx(Number(e.target.value) || 16)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
          <label className="space-y-1 text-content-secondary">Scale Ratio <input type="number" step="0.05" value={ratio} onChange={(e) => setRatio(Number(e.target.value) || 1.25)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary mb-1">Fluid CSS clamp()</div>
            <div className="text-brand break-all">{cssClamp}</div>
          </div>
          <div className="p-3 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary mb-1">8px Grid / rem</div>
            <div className="text-content">{gridSnap.snapped}px ({gridSnap.rem})</div>
          </div>
          <div className="p-3 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary mb-1">Golden Ratio φ Split</div>
            <div className="text-content">{golden.major}px / {golden.minor}px</div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          {typeScale.map((t) => (
            <div key={t.name} className="p-2.5 rounded-xl bg-surface-elevated flex justify-between">
              <span className="text-brand">{t.name}</span>
              <span className="text-content-secondary">{t.px}px ({t.rem})</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (spec.panel === 'font') {
    const pairings = [
      { id: 'Editorial Serif + Sans', heading: 'Georgia, Cambria, "Times New Roman", serif', body: 'system-ui, -apple-system, sans-serif', mono: 'ui-monospace, SFMono-Regular, monospace' },
      { id: 'Geometric Sans + Mono', heading: 'system-ui, "Segoe UI", sans-serif', body: 'system-ui, "Segoe UI", sans-serif', mono: 'ui-monospace, Consolas, monospace' },
      { id: 'Monospace Technical', heading: 'ui-monospace, SFMono-Regular, monospace', body: 'system-ui, sans-serif', mono: 'ui-monospace, Consolas, monospace' },
      { id: 'Book Garamond + Clean UI', heading: '"Palatino Linotype", "Book Antiqua", Palatino, serif', body: 'Verdana, Geneva, sans-serif', mono: 'ui-monospace, monospace' },
    ];
    const activePair = pairings[pairIdx] ?? pairings[0];
    const loadFontFile = async (file: File) => {
      const fam = `muxaro-preview-${Date.now()}`;
      const buf = await file.arrayBuffer();
      const face = new FontFace(fam, buf);
      await face.load();
      document.fonts.add(face);
      setFontName(fam);
      setStatus(`Loaded font specimen: ${file.name}`);
    };
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {pairings.map((p, idx) => (
              <button key={p.id} type="button" onClick={() => { setPairIdx(idx); setFontName(''); }} className={`px-3 py-1.5 rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${pairIdx === idx && !fontName ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>
                {p.id}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => copyText(`--font-heading: ${activePair.heading};\n--font-body: ${activePair.body};`)} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              {copied ? 'Copied CSS' : 'Copy Pairing CSS'}
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-white text-xs font-medium cursor-pointer focus-within:ring-2 focus-within:ring-focus">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Open .TTF / .OTF / .WOFF2
              <input type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFontFile(f).catch(() => {}); }} />
            </label>
          </div>
        </div>
        {status && <p className="text-xs text-success">{status}</p>}
        <input value={sampleFontText} onChange={(e) => setSampleFontText(e.target.value)} aria-label="Sample specimen text" className="w-full px-3 py-2 rounded-xl border border-line bg-base text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
        <div className="space-y-3 p-5 rounded-xl bg-surface-elevated">
          <p className="text-3xl font-bold text-content" style={{ fontFamily: fontName || activePair.heading }}>{sampleFontText}</p>
          <p className="text-base text-content-secondary" style={{ fontFamily: fontName || activePair.body }}>
            Body copy sample designed for comfortable reading density alongside the display pairing above. Numbers: 0123456789.
          </p>
          <p className="text-xs text-content-tertiary" style={{ fontFamily: fontName || activePair.mono }}>ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789</p>
        </div>
      </div>
    );
  }

  if (spec.panel === 'svg') {
    const exportSvgPng = async () => {
      const svgBlob = new Blob([svgReport.sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 512;
        c.height = img.naturalHeight || 512;
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((png) => { if (png) downloadBlob(png, 'svg-export.png'); }, 'image/png');
        URL.revokeObjectURL(url);
      };
      img.src = url;
    };
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <textarea value={svgInput} onChange={(e) => setSvgInput(e.target.value)} rows={10} className="rounded-2xl border border-line bg-surface p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
          <div className="rounded-2xl border border-line bg-surface p-6 flex flex-col items-center justify-center gap-3">
            <img src={`data:image/svg+xml;utf8,${encodeURIComponent(svgReport.sanitizedSvg)}`} alt="Sanitized SVG preview" className="max-h-44 max-w-full" />
            <div className="text-xs font-mono text-content-secondary">
              viewBox: {svgReport.viewBox} | Elements: {svgReport.elementCount} | Safe: {svgReport.safe ? 'Yes' : 'Sanitized'}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={exportSvgPng} className="px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Export PNG</button>
              <button type="button" onClick={() => copyText(svgReport.sanitizedSvg)} className="px-3.5 py-1.5 rounded-xl border border-line bg-surface-elevated text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Copy Optimized SVG</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (spec.panel === 'code-image') {
    const handleExportCodeCard = async () => {
      const canvas = await renderCodeCardCanvas({
        code: codeSnippet,
        title: 'muxaro-local.ts',
        bgFrom: '#1d4ed8',
        bgTo: '#0f766e',
        lineNumbers: true,
      });
      canvas.toBlob((b) => b && downloadBlob(b, 'code-card.png'), 'image/png');
    };
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
        <textarea value={codeSnippet} onChange={(e) => setCodeSnippet(e.target.value)} rows={8} className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
        <button type="button" onClick={() => handleExportCodeCard().catch(() => {})} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export Code Image (PNG)
        </button>
      </div>
    );
  }

  if (spec.panel === 'favicon') {
    const generateLetterFaviconBundle = async () => {
      const base = await renderLetterFaviconCanvas(glyph, colorInfo.hex, '#ffffff', 512, 22);
      const entries = await Promise.all(
        [16, 32, 48].map(async (sz) => ({
          width: sz,
          height: sz,
          pngBytes: await canvasToPngUint8Array(base, sz),
        }))
      );
      const ico = encodePngBuffersToIco(entries);
      const icoCopy = new Uint8Array(ico.byteLength);
      icoCopy.set(ico);
      downloadBlob(new Blob([icoCopy.buffer], { type: 'image/x-icon' }), 'favicon.ico');
      setStatus('Generated multi-size favicon.ico (16px, 32px, 48px) locally.');
    };
    const handleImageToIco = async (file: File) => {
      const img = await loadHtmlImage(file);
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      c.getContext('2d')?.drawImage(img, 0, 0, 256, 256);
      const entries = await Promise.all(
        [16, 32, 48, 64].map(async (sz) => ({ width: sz, height: sz, pngBytes: await canvasToPngUint8Array(c, sz) }))
      );
      const ico = encodePngBuffersToIco(entries);
      const copy = new Uint8Array(ico.byteLength);
      copy.set(ico);
      downloadBlob(new Blob([copy.buffer], { type: 'image/x-icon' }), 'favicon.ico');
      setStatus(`Converted ${file.name} into multi-resolution favicon.ico.`);
    };
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input value={glyph} onChange={(e) => setGlyph(e.target.value)} maxLength={2} aria-label="Favicon letter or emoji" className="w-20 px-3 py-2 rounded-xl border border-line bg-base font-mono text-lg text-center text-content" />
          <input type="color" value={colorInfo.hex} onChange={(e) => setHex(e.target.value)} className="w-12 h-10 rounded-lg border border-line" />
          <button type="button" onClick={() => generateLetterFaviconBundle().catch(() => {})} className="px-4 py-2 rounded-xl bg-brand text-white text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            Download Letter/Emoji .ICO
          </button>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs text-content cursor-pointer">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Convert Image to .ICO
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageToIco(f).catch(() => {}); }} />
          </label>
        </div>
        {status && <p className="text-xs text-success">{status}</p>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {spec.panel === 'screenshot' &&
          (['macos', 'browser', 'windows', 'phone', 'laptop', 'none'] as MockupFrameStyle[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFrameStyle(st)}
              className={`px-3 py-1.5 rounded-lg capitalize border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                frameStyle === st ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'
              }`}
            >
              {st}
            </button>
          ))}
        {spec.panel === 'background' && (() => {
          const cssPattern = generateCssPatternCode(patternKind, colorInfo.hex, bgAccentHex, patternSize);
          const exportBgAsset = () => {
            const w = Math.max(64, Math.min(4096, dimW));
            const h = Math.max(64, Math.min(4096, dimH));
            if (spec.mode === 'placeholder' && placeholderFmt === 'svg') {
              const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bgAccentHex}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${colorInfo.hex}" font-family="system-ui, sans-serif" font-size="${Math.max(18, Math.round(Math.min(w, h) / 10))}" font-weight="600">${placeholderText || `${w} × ${h}`}</text></svg>`;
              downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `placeholder-${w}x${h}.svg`);
              setStatus(`Exported ${w}×${h} SVG placeholder.`);
              return;
            }
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            if (!ctx) return;
            if (spec.mode === 'noise') {
              ctx.fillStyle = bgAccentHex;
              ctx.fillRect(0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const d = imgData.data;
              const amp = Math.round(fxOpacity * 255);
              for (let i = 0; i < d.length; i += 4) {
                const n = Math.round((Math.random() - 0.5) * amp);
                d[i] = Math.max(0, Math.min(255, d[i] + n));
                d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
                d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
              }
              ctx.putImageData(imgData, 0, 0);
            } else if (spec.mode === 'pattern') {
              ctx.fillStyle = bgAccentHex;
              ctx.fillRect(0, 0, w, h);
              ctx.fillStyle = colorInfo.hex;
              ctx.strokeStyle = colorInfo.hex;
              ctx.lineWidth = 1.5;
              const s = Math.max(8, patternSize);
              for (let y = 0; y < h; y += s) {
                for (let x = 0; x < w; x += s) {
                  if (patternKind === 'dots') {
                    ctx.beginPath();
                    ctx.arc(x + s / 2, y + s / 2, 2.2, 0, Math.PI * 2);
                    ctx.fill();
                  } else if (patternKind === 'checker') {
                    if (((Math.floor(x / s) + Math.floor(y / s)) % 2) === 0) {
                      ctx.globalAlpha = 0.25;
                      ctx.fillRect(x, y, s, s);
                      ctx.globalAlpha = 1;
                    }
                  }
                }
              }
              if (patternKind === 'grid') {
                ctx.globalAlpha = 0.35;
                for (let x = 0; x < w; x += s) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
                for (let y = 0; y < h; y += s) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
                ctx.globalAlpha = 1;
              } else if (patternKind === 'stripes') {
                ctx.globalAlpha = 0.28;
                for (let x = -h; x < w + h; x += s) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke(); }
                ctx.globalAlpha = 1;
              }
            } else if (spec.mode === 'placeholder') {
              ctx.fillStyle = bgAccentHex;
              ctx.fillRect(0, 0, w, h);
              ctx.fillStyle = colorInfo.hex;
              ctx.font = `600 ${Math.max(18, Math.round(Math.min(w, h) / 10))}px system-ui, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(placeholderText || `${w} × ${h}`, w / 2, h / 2);
            } else {
              const g = ctx.createLinearGradient(0, 0, w, h);
              g.addColorStop(0, colorInfo.hex);
              g.addColorStop(1, bgAccentHex);
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, w, h);
              ctx.globalAlpha = 0.55;
              const rad = ctx.createRadialGradient(w * 0.25, h * 0.3, 10, w * 0.25, h * 0.3, w * 0.55);
              rad.addColorStop(0, colorInfo.hex);
              rad.addColorStop(1, 'transparent');
              ctx.fillStyle = rad;
              ctx.fillRect(0, 0, w, h);
              ctx.globalAlpha = 1;
            }
            const mime = spec.mode === 'placeholder' ? `image/${placeholderFmt}` : 'image/png';
            const ext = spec.mode === 'placeholder' ? (placeholderFmt === 'jpeg' ? 'jpg' : placeholderFmt) : 'png';
            c.toBlob((b) => {
              if (b) {
                downloadBlob(b, `muxaro-${spec.slug}-${w}x${h}.${ext}`);
                setStatus(`Exported ${w}×${h} ${ext.toUpperCase()} asset.`);
              }
            }, mime);
          };

          return (
            <div className="w-full space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1 text-content-secondary">Primary <input type="color" value={colorInfo.hex} onChange={(e) => setHex(e.target.value)} className="w-full h-9 rounded-lg border border-line" /></label>
                <label className="space-y-1 text-content-secondary">Base / Bg <input type="color" value={bgAccentHex} onChange={(e) => setBgAccentHex(e.target.value)} className="w-full h-9 rounded-lg border border-line" /></label>
                <label className="space-y-1 text-content-secondary">Width (px) <input type="number" min={64} max={4096} value={dimW} onChange={(e) => setDimW(Number(e.target.value) || 1200)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                <label className="space-y-1 text-content-secondary">Height (px) <input type="number" min={64} max={4096} value={dimH} onChange={(e) => setDimH(Number(e.target.value) || 630)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
              </div>
              {spec.mode === 'pattern' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {(['dots', 'grid', 'stripes', 'checker'] as const).map((k) => (
                      <button key={k} type="button" onClick={() => setPatternKind(k)} className={`px-3 py-1.5 rounded-lg capitalize border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${patternKind === k ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>
                        {k}
                      </button>
                    ))}
                    <label className="inline-flex items-center gap-2 text-content-secondary ml-2">
                      Tile ({patternSize}px)
                      <input type="range" min={8} max={96} value={patternSize} onChange={(e) => setPatternSize(Number(e.target.value))} />
                    </label>
                    <button type="button" onClick={() => copyText(cssPattern)} className="ml-auto text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">
                      {copied ? 'Copied CSS' : 'Copy Pure CSS'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-base border border-line font-mono text-content overflow-x-auto">{cssPattern}</pre>
                </div>
              )}
              {spec.mode === 'placeholder' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-content-secondary">Label Text <input value={placeholderText} onChange={(e) => setPlaceholderText(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                  <label className="space-y-1 text-content-secondary">Format
                    <select value={placeholderFmt} onChange={(e) => setPlaceholderFmt(e.target.value as 'png' | 'webp' | 'jpeg' | 'svg')} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                      <option value="png">PNG</option>
                      <option value="webp">WebP</option>
                      <option value="jpeg">JPG</option>
                      <option value="svg">SVG</option>
                    </select>
                  </label>
                </div>
              )}
              <button type="button" onClick={exportBgAsset} className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                Generate & Download {dimW}×{dimH} Asset
              </button>
            </div>
          );
        })()}
      </div>

      {spec.panel !== 'background' && (
        <div className="space-y-4">
          {spec.panel === 'screenshot' && (
            <div className="rounded-2xl border border-line bg-surface p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1 text-content-secondary">
                Frame Chrome
                <select value={frameStyle} onChange={(e) => setFrameStyle(e.target.value as MockupFrameStyle)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content">
                  <option value="macos">macOS Window</option>
                  <option value="browser">Browser Bar</option>
                  <option value="windows">Windows Frame</option>
                  <option value="phone">Phone Bezel</option>
                  <option value="laptop">Laptop Display</option>
                </select>
              </label>
              <label className="space-y-1 text-content-secondary">
                Grad Start
                <input type="color" value={colorInfo.hex} onChange={(e) => setHex(e.target.value)} className="w-full h-8 rounded-lg border border-line" />
              </label>
              <label className="space-y-1 text-content-secondary">
                Grad End
                <input type="color" value={bgAccentHex} onChange={(e) => setBgAccentHex(e.target.value)} className="w-full h-8 rounded-lg border border-line" />
              </label>
              <label className="space-y-1 text-content-secondary">
                Padding ({mockupPad}px)
                <input type="range" min={16} max={120} value={mockupPad} onChange={(e) => setMockupPad(Number(e.target.value))} className="w-full" />
              </label>
              <label className="space-y-1 text-content-secondary">
                Radius ({mockupRadius}px)
                <input type="range" min={0} max={40} value={mockupRadius} onChange={(e) => setMockupRadius(Number(e.target.value))} className="w-full" />
              </label>
              <label className="space-y-1 text-content-secondary sm:col-span-2">
                Caption Text
                <input value={mockupCaption} onChange={(e) => setMockupCaption(e.target.value)} placeholder="Optional caption" className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content" />
              </label>
            </div>
          )}

          <label className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-line-hover bg-surface-elevated cursor-pointer text-xs text-content-secondary hover:text-content">
            <Upload className="w-5 h-5 mb-2 text-brand" aria-hidden="true" />
            <span>
              {spec.panel === 'stitch' || spec.panel === 'sprite'
                ? 'Select multiple PNG / JPG / WebP images'
                : 'Select screenshot image to apply frame'}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple={spec.panel === 'stitch' || spec.panel === 'sprite'}
              className="hidden"
              onChange={async (e) => {
                const list = Array.from(e.target.files ?? []);
                if (list.length === 0) return;
                if (spec.panel === 'sprite') {
                  const imgs = await Promise.all(list.map(async (f) => ({ name: f.name, img: await loadHtmlImage(f) })));
                  const res = await packSpriteSheet(imgs);
                  const url = res.canvas.toDataURL('image/png');
                  setSpriteResult({ css: res.css, json: res.json, url });
                  res.canvas.toBlob((b) => b && downloadBlob(b, 'sprite.png'), 'image/png');
                  setStatus(`Packed ${imgs.length} sprites (${res.canvas.width}x${res.canvas.height}) + CSS + JSON coordinates.`);
                } else if (spec.panel === 'stitch') {
                  const imgs = await Promise.all(list.map(loadHtmlImage));
                  const canvas = await stitchImagesGrid(imgs, spec.mode === 'horizontal' ? 'horizontal' : 'vertical', 8);
                  canvas.toBlob((b) => b && downloadBlob(b, 'stitched.png'), 'image/png');
                  setStatus(`Stitched ${imgs.length} images locally.`);
                } else {
                  const img = await loadHtmlImage(list[0]);
                  const canvas = await renderFramedScreenshotCanvas(img, {
                    frame: frameStyle,
                    bgFrom: colorInfo.hex,
                    bgTo: bgAccentHex,
                    padding: mockupPad,
                    radius: mockupRadius,
                    shadowBlur: 32,
                    caption: mockupCaption.trim() || undefined,
                  });
                  canvas.toBlob((b) => b && downloadBlob(b, `${spec.slug}.png`), 'image/png');
                  setStatus(`Rendered ${spec.title} PNG locally.`);
                }
              }}
            />
          </label>

          {spec.panel === 'sprite' && spriteResult && (
            <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-content">Generated CSS Sprites &amp; JSON Coordinate Atlas</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => copyText(spriteResult.css)} className="px-3 py-1 rounded-lg bg-brand text-white font-medium">Copy CSS</button>
                  <button type="button" onClick={() => copyText(spriteResult.json)} className="px-3 py-1 rounded-lg border border-line bg-surface-elevated text-content font-medium">Copy JSON</button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <textarea readOnly rows={8} value={spriteResult.css} aria-label="Sprite sheet CSS" className="w-full rounded-xl border border-line bg-base p-3 font-mono text-[11px] text-content" />
                <textarea readOnly rows={8} value={spriteResult.json} aria-label="Sprite sheet JSON" className="w-full rounded-xl border border-line bg-base p-3 font-mono text-[11px] text-content" />
              </div>
            </div>
          )}
        </div>
      )}
      {status && (
        <div className="flex items-center gap-2 text-xs text-success">
          <Check className="w-4 h-4" aria-hidden="true" />
          <span>{status}</span>
        </div>
      )}
    </div>
  );
}
