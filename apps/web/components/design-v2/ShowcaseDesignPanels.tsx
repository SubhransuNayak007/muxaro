'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Film, Grid, Pause, Play, Sparkles, Upload } from 'lucide-react';

/**
 * Showcase-inspired interactive 3D Motion Shotreel Studio (shotreel.app / motionin.design)
 * Renders animated 3D perspective product showcase frames on Canvas 2D with local .webm / PNG export.
 */
export function ShotreelStudioPanel() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [titleText, setTitleText] = useState('Muxaro Local-First Studio');
  const [subText, setSubText] = useState('WebAssembly + WebGPU · Zero server uploads');
  const [tiltDeg, setTiltDeg] = useState(10);
  const [speed, setSpeed] = useState(1.2);
  const [darkTheme, setDarkTheme] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [recording, setRecording] = useState(false);
  const [customImg, setCustomImg] = useState<HTMLImageElement | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let start = performance.now();

    const drawFrame = (now: number) => {
      const t = playing ? ((now - start) / 1000) * speed : 0.7;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Rich studio backdrop gradient
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (darkTheme) {
        bg.addColorStop(0, '#0b0e17');
        bg.addColorStop(0.5, '#11182c');
        bg.addColorStop(1, '#080a10');
      } else {
        bg.addColorStop(0, '#f3f6fc');
        bg.addColorStop(1, '#e4ebf8');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Ambient specular glow
      const glow = ctx.createRadialGradient(
        w * (0.5 + 0.14 * Math.sin(t)),
        h * 0.38,
        12,
        w * 0.5,
        h * 0.45,
        w * 0.48
      );
      glow.addColorStop(0, darkTheme ? 'rgba(59, 130, 246, 0.28)' : 'rgba(30, 78, 208, 0.14)');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Smooth orbital motion + perspective skew
      const cardW = w * 0.72;
      const cardH = h * 0.66;
      const floatY = Math.sin(t * 1.4) * 9;
      const skew = Math.sin(t * 0.9) * (tiltDeg * 0.008);
      const scale = 0.96 + 0.04 * Math.cos(t * 1.1);

      ctx.save();
      ctx.translate(w / 2, h / 2 + 10 + floatY);
      ctx.transform(scale, skew * 0.35, -skew * 0.25, scale, 0, 0);

      // Drop shadow
      ctx.shadowColor = darkTheme ? 'rgba(0,0,0,0.65)' : 'rgba(15,23,42,0.22)';
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 20;

      // Frosted window shell
      const x0 = -cardW / 2;
      const y0 = -cardH / 2;
      ctx.fillStyle = darkTheme ? '#131722' : '#ffffff';
      ctx.beginPath();
      ctx.roundRect(x0, y0, cardW, cardH, 20);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = darkTheme ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
      ctx.stroke();

      // Window chrome dots
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x0 + 22 + idx * 14, y0 + 20, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });

      if (customImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x0 + 12, y0 + 38, cardW - 24, cardH - 50, 12);
        ctx.clip();
        const imgAspect = customImg.width / customImg.height;
        const boxW = cardW - 24;
        const boxH = cardH - 50;
        const boxAspect = boxW / boxH;
        let dw = boxW;
        let dh = boxH;
        if (imgAspect > boxAspect) dw = boxH * imgAspect;
        else dh = boxW / imgAspect;
        ctx.drawImage(customImg, x0 + 12 + (boxW - dw) / 2, y0 + 38 + (boxH - dh) / 2, dw, dh);
        ctx.restore();
      } else {
        // Pre-loaded UI preview mockup (no empty canvas!)
        ctx.fillStyle = darkTheme ? '#f8fafc' : '#0f172a';
        ctx.font = '600 22px system-ui, sans-serif';
        ctx.fillText(titleText, x0 + 28, y0 + 78);

        ctx.fillStyle = darkTheme ? '#94a3b8' : '#475569';
        ctx.font = '400 13px system-ui, sans-serif';
        ctx.fillText(subText, x0 + 28, y0 + 102);

        // Mini bento tiles inside preview
        for (let i = 0; i < 3; i += 1) {
          const bw = (cardW - 80) / 3;
          const bx = x0 + 28 + i * (bw + 12);
          const by = y0 + 128;
          ctx.fillStyle = darkTheme ? 'rgba(255,255,255,0.05)' : '#f8fafc';
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, cardH - 154, 14);
          ctx.fill();
          ctx.strokeStyle = darkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)';
          ctx.stroke();
        }
      }
      ctx.restore();

      if (playing) rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [titleText, subText, tiltDeg, speed, darkTheme, playing, customImg]);

  const exportWebmReel = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      setStatus('WebM recording is unavailable in this browser; exporting PNG frame instead.');
      canvas?.toBlob((b) => {
        if (!b) return;
        const u = URL.createObjectURL(b);
        const a = document.createElement('a');
        a.href = u;
        a.download = 'muxaro-shotreel.png';
        a.click();
        URL.revokeObjectURL(u);
      }, 'image/png');
      return;
    }

    setRecording(true);
    setPlaying(true);
    setStatus('Capturing 3-second looping Shotreel WebM locally…');
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = 'muxaro-shotreel-promo.webm';
      a.click();
      URL.revokeObjectURL(u);
      setRecording(false);
      setStatus(`Exported ${(blob.size / 1024).toFixed(1)} KB looping WebM video locally.`);
    };
    recorder.start();
    setTimeout(() => recorder.stop(), 3000);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-hidden border border-line bg-cinema">
        <canvas ref={canvasRef} width={960} height={540} aria-label="Kinetic motion preview canvas" className="w-full h-auto block" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-content-secondary">Showcase Headline</span>
          <input
            type="text"
            value={titleText}
            onChange={(e) => setTitleText(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-content-secondary">Subtitle</span>
          <input
            type="text"
            value={subText}
            onChange={(e) => setSubText(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <span className="text-content-secondary font-medium">3D Perspective Tilt</span>
            <span className="font-mono text-content tabular-nums">{tiltDeg}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={tiltDeg}
            onChange={(e) => setTiltDeg(Number(e.target.value))}
            aria-label="3D Perspective Tilt"
            className="w-full"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <span className="text-content-secondary font-medium">Orbit Speed</span>
            <span className="font-mono text-content tabular-nums">{speed.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min={0.4}
            max={2.4}
            step={0.2}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            aria-label="Orbit Speed"
            className="w-full"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="ios-glass-pill px-3.5 py-2 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{playing ? 'Pause' : 'Play'}</span>
        </button>

        <button
          type="button"
          onClick={() => setDarkTheme((d) => !d)}
          className="ios-glass-pill px-3.5 py-2 rounded-full text-xs font-semibold text-content"
        >
          Theme: {darkTheme ? 'Dark' : 'Light'}
        </button>

        <label className="ios-glass-pill px-3.5 py-2 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5 cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Screenshot</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const u = URL.createObjectURL(f);
              const img = new Image();
              img.onload = () => {
                setCustomImg(img);
                URL.revokeObjectURL(u);
              };
              img.src = u;
            }}
          />
        </label>

        <button
          type="button"
          disabled={recording}
          onClick={exportWebmReel}
          className="px-4 py-2 rounded-full bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Film className="w-3.5 h-3.5" />
          <span>{recording ? 'Recording 3s…' : 'Export 3s WebM Motion'}</span>
        </button>
      </div>
      {status && <p className="text-xs text-emerald-600 dark:text-emerald-400">{status}</p>}
    </div>
  );
}

/**
 * Interactive Asymmetric Bento Grid Builder (modulify.ai / wedoflow.com / cta.gallery inspired)
 */
export function BentoBuilderPanel() {
  const [cols, setCols] = useState(3);
  const [gapPx, setGapPx] = useState(16);
  const [radiusPx, setRadiusPx] = useState(20);
  const [copied, setCopied] = useState(false);

  const codeOut = `<div className="grid grid-cols-1 md:grid-cols-${cols}" style={{ gap: '${gapPx}px' }}>
  <div className="md:col-span-2 border border-white/10 p-6" style={{ borderRadius: '${radiusPx}px' }}>
    Spotlight Feature
  </div>
  <div className="border border-white/10 p-6" style={{ borderRadius: '${radiusPx}px' }}>
    Metric Tile
  </div>
  <div className="border border-white/10 p-6" style={{ borderRadius: '${radiusPx}px' }}>
    Action Card
  </div>
  <div className="md:col-span-2 border border-white/10 p-6" style={{ borderRadius: '${radiusPx}px' }}>
    Interactive Workspace
  </div>
</div>`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <span className="text-content-secondary font-medium">Columns</span>
            <span className="font-mono">{cols}</span>
          </div>
          <input
            type="range"
            min={2}
            max={4}
            step={1}
            value={cols}
            onChange={(e) => setCols(Number(e.target.value))}
            aria-label="Grid columns"
            className="w-full"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <span className="text-content-secondary font-medium">Gap (px)</span>
            <span className="font-mono">{gapPx}px</span>
          </div>
          <input
            type="range"
            min={8}
            max={32}
            step={4}
            value={gapPx}
            onChange={(e) => setGapPx(Number(e.target.value))}
            aria-label="Grid gap"
            className="w-full"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <span className="text-content-secondary font-medium">Corner Radius</span>
            <span className="font-mono">{radiusPx}px</span>
          </div>
          <input
            type="range"
            min={8}
            max={32}
            step={2}
            value={radiusPx}
            onChange={(e) => setRadiusPx(Number(e.target.value))}
            aria-label="Corner radius"
            className="w-full"
          />
        </div>
      </div>

      <div
        className="p-4 rounded-2xl border border-line bg-cinema grid"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gap: `${gapPx}px`,
        }}
      >
        <div
          className="col-span-2 border border-white/15 bg-white/[0.04] p-5 text-white space-y-1.5"
          style={{ borderRadius: `${radiusPx}px` }}
        >
          <span className="text-[11px] font-mono text-blue-400">Spotlight Card (col-span-2)</span>
          <div className="text-sm font-semibold">Primary Interactive Feature</div>
        </div>
        <div
          className="border border-white/15 bg-white/[0.04] p-5 text-white space-y-1.5"
          style={{ borderRadius: `${radiusPx}px` }}
        >
          <span className="text-[11px] font-mono text-emerald-400">Metric</span>
          <div className="text-lg font-semibold">100% Local</div>
        </div>
        <div
          className="border border-white/15 bg-white/[0.04] p-5 text-white space-y-1.5"
          style={{ borderRadius: `${radiusPx}px` }}
        >
          <Grid className="w-4 h-4 text-zinc-400" />
          <div className="text-xs font-medium">Hairline Tile</div>
        </div>
        <div
          className="col-span-2 border border-white/15 bg-white/[0.04] p-5 text-white space-y-1.5"
          style={{ borderRadius: `${radiusPx}px` }}
        >
          <Sparkles className="w-4 h-4 text-blue-400" />
          <div className="text-xs font-medium">Wide Studio Container</div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(codeOut).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="ios-glass-pill px-3.5 py-2 rounded-full text-xs font-semibold text-content inline-flex items-center gap-1.5"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied TSX' : 'Copy Bento JSX/Tailwind'}</span>
        </button>
      </div>
    </div>
  );
}
