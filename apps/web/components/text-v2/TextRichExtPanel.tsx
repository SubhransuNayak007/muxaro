'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Pause, Play, RotateCcw } from 'lucide-react';
import {
  renderLatexToCleanHtml,
  toBionicReadingHtml,
  type TextToolSpec,
} from '@/lib/text/markdown-tools';

const LATEX_PRESETS: { label: string; tex: string }[] = [
  { label: 'Quadratic Formula', tex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { label: 'Gaussian Integral', tex: '\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}' },
  { label: 'Euler Identity', tex: 'e^{i\\pi} + 1 = 0' },
  { label: 'Fourier Series', tex: 'f(x) = \\frac{a_0}{2} + \\sum_{n=1}^{\\infty} (a_n \\cos(nx) + b_n \\sin(nx))' },
  { label: 'Bayes Theorem', tex: 'P(A|B) = \\frac{P(B|A) \\cdot P(A)}{P(B)}' },
];

type PaperStyle = 'ruled' | 'dotted' | 'grid' | 'cream';
type InkStyle = 'blue' | 'black' | 'crimson' | 'graphite';

const INK_HEX: Record<InkStyle, string> = {
  blue: '#1a428a',
  black: '#1f2328',
  crimson: '#8a1c33',
  graphite: '#4a525d',
};

export function TextRichExtPanel({ spec }: { spec: TextToolSpec }) {
  const [texInput, setTexInput] = useState(LATEX_PRESETS[0].tex);
  const [mathTheme, setMathTheme] = useState<'light' | 'dark' | 'transparent'>('light');
  const [mathScale, setMathScale] = useState(2);

  const [bionicInput, setBionicInput] = useState(
    'Reading faster happens when your eyes lock onto initial word stems instead of scanning every individual character. Bionic fixation guides saccades smoothly across dense technical prose, research papers, and study notes.'
  );
  const [fixationRatio, setFixationRatio] = useState(0.5);
  const [wpm, setWpm] = useState(380);
  const [rsvpPlaying, setRsvpPlaying] = useState(false);
  const [rsvpIndex, setRsvpIndex] = useState(0);

  const [hwText, setHwText] = useState(
    'Lecture Notes — Quantum Optics\n\n1. Photon energy depends purely on frequency: E = h * f.\n2. Wave-particle duality becomes observable when slit spacing approaches de Broglie wavelength.\n3. Action item: derive cavity resonance condition before lab section.'
  );
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('ruled');
  const [inkStyle, setInkStyle] = useState<InkStyle>('blue');
  const [fontChoice, setFontChoice] = useState<'cursive' | 'kalam' | 'mono-hand'>('cursive');
  const [fontSizePx, setFontSizePx] = useState(24);
  const [inkJitter, setInkJitter] = useState(true);
  const hwCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [copied, setCopied] = useState('');

  const latexHtml = useMemo(() => renderLatexToCleanHtml(texInput), [texInput]);
  const bionicHtml = useMemo(
    () => toBionicReadingHtml(bionicInput, fixationRatio),
    [bionicInput, fixationRatio]
  );

  const rsvpWords = useMemo(
    () => bionicInput.trim().split(/\s+/).filter(Boolean),
    [bionicInput]
  );

  useEffect(() => {
    if (!rsvpPlaying || rsvpWords.length === 0) return;
    const ms = Math.max(55, Math.round(60000 / Math.max(120, wpm)));
    const id = window.setInterval(() => {
      setRsvpIndex((prev) => {
        if (prev + 1 >= rsvpWords.length) {
          setRsvpPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [rsvpPlaying, wpm, rsvpWords.length]);

  useEffect(() => {
    if (spec.panel !== 'handwriting') return;
    const canvas = hwCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const lineStep = Math.round(fontSizePx * 1.65);

    ctx.fillStyle = paperStyle === 'cream' ? '#fbf6ea' : '#fcfcfd';
    ctx.fillRect(0, 0, w, h);

    if (paperStyle === 'ruled' || paperStyle === 'cream') {
      ctx.strokeStyle = paperStyle === 'cream' ? '#dfd3ba' : '#cbdcf0';
      ctx.lineWidth = 1;
      for (let y = 84; y < h - 30; y += lineStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#e7a1a4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(76, 0);
      ctx.lineTo(76, h);
      ctx.stroke();
    } else if (paperStyle === 'grid') {
      ctx.strokeStyle = '#dbe5f1';
      ctx.lineWidth = 1;
      const step = 28;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (paperStyle === 'dotted') {
      ctx.fillStyle = '#9aa8bd';
      for (let x = 28; x < w - 14; x += 28) {
        for (let y = 28; y < h - 14; y += 28) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }

    const fontFamily =
      fontChoice === 'cursive'
        ? '"Segoe Print", "Bradley Hand", "Apple Chancery", cursive'
        : fontChoice === 'kalam'
          ? '"Comic Sans MS", "Segoe Script", cursive'
          : 'Georgia, "Times New Roman", serif';
    ctx.font = `${fontSizePx}px ${fontFamily}`;
    ctx.fillStyle = INK_HEX[inkStyle];
    ctx.textBaseline = 'alphabetic';

    const leftMargin = paperStyle === 'ruled' || paperStyle === 'cream' ? 92 : 44;
    const maxLineW = w - leftMargin - 44;
    let cursorY = 82;

    const paragraphs = hwText.split(/\r?\n/);
    for (let p = 0; p < paragraphs.length; p += 1) {
      const para = paragraphs[p];
      if (!para.trim()) {
        cursorY += lineStep;
        continue;
      }
      const words = para.split(/\s+/);
      let line = '';
      const flushLine = (txt: string, lineSeed: number) => {
        if (cursorY > h - 24) return;
        let x = leftMargin;
        for (let i = 0; i < txt.length; i += 1) {
          const ch = txt[i];
          const hash = ((lineSeed * 31 + i * 17 + ch.charCodeAt(0)) % 11) - 5;
          const dy = inkJitter ? hash * 0.28 : 0;
          const dx = inkJitter ? (hash % 3) * 0.2 : 0;
          ctx.fillText(ch, x + dx, cursorY + dy);
          x += ctx.measureText(ch).width;
        }
        cursorY += lineStep;
      };

      for (let wi = 0; wi < words.length; wi += 1) {
        const candidate = line ? `${line} ${words[wi]}` : words[wi];
        if (ctx.measureText(candidate).width > maxLineW && line) {
          flushLine(line, p * 100 + wi);
          line = words[wi];
        } else {
          line = candidate;
        }
      }
      if (line) flushLine(line, p * 100 + 999);
    }
  }, [spec.panel, hwText, paperStyle, inkStyle, fontChoice, fontSizePx, inkJitter]);

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(label);
      setTimeout(() => setCopied(''), 1400);
    } catch {
      /* ignore */
    }
  };

  const downloadLatexSvg = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="280">
  <rect width="100%" height="100%" fill="${mathTheme === 'dark' ? '#0f172a' : mathTheme === 'light' ? '#ffffff' : 'none'}" rx="16"/>
  <foreignObject x="24" y="24" width="912" height="232">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Georgia, Cambria, 'Times New Roman', serif; font-size: 32px; color: ${mathTheme === 'dark' ? '#f8fafc' : '#0f172a'}; display:flex; align-items:center; justify-content:center; height:100%;">
      ${latexHtml}
    </div>
  </foreignObject>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'equation.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadLatexPng = () => {
    const w = 960 * mathScale;
    const h = 260 * mathScale;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (mathTheme !== 'transparent') {
      ctx.fillStyle = mathTheme === 'dark' ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    const readable = texInput
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1) / ($2)')
      .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
      .replace(/\\pm/g, '±')
      .replace(/\\times/g, '×')
      .replace(/\\cdot/g, '·')
      .replace(/\\infty/g, '∞')
      .replace(/\\pi/g, 'π')
      .replace(/\\sum/g, '∑')
      .replace(/\\int/g, '∫');
    ctx.fillStyle = mathTheme === 'dark' ? '#f8fafc' : '#0f172a';
    ctx.font = `${28 * mathScale}px Georgia, Cambria, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(readable, w / 2, h / 2, w - 60);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'equation.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  const downloadHandwritingPng = () => {
    const canvas = hwCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'handwriting-sheet.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  if (spec.panel === 'latex') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {LATEX_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setTexInput(p.tex)}
                className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-xs text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {p.label}
              </button>
            ))}
          </div>
          <textarea
            value={texInput}
            onChange={(e) => setTexInput(e.target.value)}
            rows={4}
            placeholder="Enter LaTeX equation, e.g. \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}"
            className="w-full rounded-xl border border-line bg-base p-3 font-mono text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-content-secondary">
              Theme
              <select
                value={mathTheme}
                onChange={(e) => setMathTheme(e.target.value as 'light' | 'dark' | 'transparent')}
                className="px-2.5 py-1 rounded-lg border border-line bg-base text-content"
              >
                <option value="light">Paper White</option>
                <option value="dark">Chalkboard Dark</option>
                <option value="transparent">Transparent</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-content-secondary">
              PNG Scale
              <select
                value={mathScale}
                onChange={(e) => setMathScale(Number(e.target.value))}
                className="px-2.5 py-1 rounded-lg border border-line bg-base text-content"
              >
                <option value={1}>1x</option>
                <option value={2}>2x Retina</option>
                <option value={3}>3x Print</option>
              </select>
            </label>
          </div>
        </div>

        <div
          className={`rounded-2xl border border-line p-8 flex items-center justify-center min-h-[160px] text-2xl sm:text-3xl font-serif ${
            mathTheme === 'dark'
              ? 'bg-slate-900 text-slate-50'
              : mathTheme === 'light'
                ? 'bg-white text-slate-900'
                : 'bg-surface-elevated text-content'
          }`}
          dangerouslySetInnerHTML={{ __html: latexHtml }}
        />

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={downloadLatexSvg}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export SVG
          </button>
          <button
            type="button"
            onClick={downloadLatexPng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export PNG
          </button>
          <button
            type="button"
            onClick={() => copyText(texInput, 'tex')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface text-content-secondary font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            {copied === 'tex' ? 'Copied LaTeX' : 'Copy LaTeX'}
          </button>
        </div>
      </div>
    );
  }

  if (spec.panel === 'bionic') {
    const activeWord = rsvpWords[rsvpIndex] ?? 'Done';
    const orpPivot = activeWord.length <= 1 ? 0 : Math.min(3, Math.floor(activeWord.length * 0.35));

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-content-secondary">
              Bold Fixation Strength: {Math.round(fixationRatio * 100)}%
              <input
                type="range"
                min={0.3}
                max={0.7}
                step={0.05}
                value={fixationRatio}
                onChange={(e) => setFixationRatio(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1 text-content-secondary">
              RSVP Speed: {wpm} WPM
              <input
                type="range"
                min={180}
                max={800}
                step={20}
                value={wpm}
                onChange={(e) => setWpm(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>
          <textarea
            value={bionicInput}
            onChange={(e) => {
              setBionicInput(e.target.value);
              setRsvpIndex(0);
              setRsvpPlaying(false);
            }}
            rows={5}
            className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-content">
              RSVP Focal Reader ({Math.min(rsvpIndex + 1, Math.max(1, rsvpWords.length))}/{Math.max(1, rsvpWords.length)})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (rsvpIndex >= rsvpWords.length - 1) setRsvpIndex(0);
                  setRsvpPlaying((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {rsvpPlaying ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
                {rsvpPlaying ? 'Pause' : 'Play RSVP'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRsvpPlaying(false);
                  setRsvpIndex(0);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-base py-6 px-4 text-center text-2xl sm:text-3xl font-mono tracking-wide">
            <span className="text-content-secondary">{activeWord.slice(0, orpPivot)}</span>
            <span className="text-brand font-bold">{activeWord.slice(orpPivot, orpPivot + 1)}</span>
            <span className="text-content">{activeWord.slice(orpPivot + 1)}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-content">Bionic Reading Formatted Output</span>
            <button
              type="button"
              onClick={() => copyText(bionicHtml, 'bionic')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-line bg-surface-elevated text-content font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              {copied === 'bionic' ? 'Copied HTML' : 'Copy HTML'}
            </button>
          </div>
          <div
            className="text-sm sm:text-base leading-relaxed text-content"
            dangerouslySetInnerHTML={{ __html: bionicHtml }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="space-y-1 text-content-secondary">
            Paper Style
            <select
              value={paperStyle}
              onChange={(e) => setPaperStyle(e.target.value as PaperStyle)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content"
            >
              <option value="ruled">Ruled Notebook</option>
              <option value="cream">Vintage Cream Ruled</option>
              <option value="dotted">Dot Grid</option>
              <option value="grid">Engineering Graph</option>
            </select>
          </label>
          <label className="space-y-1 text-content-secondary">
            Ink Color
            <select
              value={inkStyle}
              onChange={(e) => setInkStyle(e.target.value as InkStyle)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content"
            >
              <option value="blue">Ballpoint Blue</option>
              <option value="black">Archival Black</option>
              <option value="crimson">Red Margin Pen</option>
              <option value="graphite">Graphite Pencil</option>
            </select>
          </label>
          <label className="space-y-1 text-content-secondary">
            Script Font
            <select
              value={fontChoice}
              onChange={(e) => setFontChoice(e.target.value as 'cursive' | 'kalam' | 'mono-hand')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content"
            >
              <option value="cursive">Print Cursive</option>
              <option value="kalam">Casual Marker</option>
              <option value="mono-hand">Classic Serif</option>
            </select>
          </label>
          <label className="space-y-1 text-content-secondary">
            Ink Size ({fontSizePx}px)
            <input
              type="range"
              min={18}
              max={34}
              value={fontSizePx}
              onChange={(e) => setFontSizePx(Number(e.target.value))}
              className="w-full mt-2"
            />
          </label>
        </div>

        <label className="inline-flex items-center gap-2 text-content-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={inkJitter}
            onChange={(e) => setInkJitter(e.target.checked)}
          />
          Natural pen baseline & spacing variation
        </label>

        <textarea
          value={hwText}
          onChange={(e) => setHwText(e.target.value)}
          rows={5}
          className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />

        <button
          type="button"
          onClick={downloadHandwritingPng}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Download Handwritten PNG (1000×1280)
        </button>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-3 overflow-x-auto">
        <canvas
          ref={hwCanvasRef}
          width={1000}
          height={1280}
          aria-label="Handwriting sheet preview"
          className="w-full max-w-2xl mx-auto rounded-lg border border-line shadow-sm"
        />
      </div>
    </div>
  );
}
