'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Upload } from 'lucide-react';
import type { SocialToolSpec } from '@/lib/social/social-tools';

function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function SocialExtStickerOgPanel({ spec }: { spec: SocialToolSpec }) {
  const [stickerText, setStickerText] = useState('MUXARO');
  const [stickerEmoji, setStickerEmoji] = useState('⚡');
  const [stickerBg, setStickerBg] = useState('#1d4ed8');
  const [borderPx, setBorderPx] = useState(14);
  const [shape, setShape] = useState<'pill' | 'circle' | 'hex'>('pill');
  const [stickerImg, setStickerImg] = useState<HTMLImageElement | null>(null);
  const stickerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [ogTitle, setOgTitle] = useState('MUXARO — Zero-Upload Local Creator Studio');
  const [ogDesc, setOgDesc] = useState(
    'Edit PDFs, remove backgrounds, run data transforms, and synthesize audio directly inside your browser.'
  );
  const [ogUrl, setOgUrl] = useState('https://muxaro.app/tools');
  const [ogImage, setOgImage] = useState('https://muxaro.app/og-cover.png');
  const [ogSiteName, setOgSiteName] = useState('MUXARO');
  const [ogType, setOgType] = useState<'website' | 'article' | 'product'>('website');
  const [twitterCard, setTwitterCard] = useState<'summary_large_image' | 'summary'>('summary_large_image');
  const [copiedOg, setCopiedOg] = useState(false);

  React.useEffect(() => {
    if (spec.panel !== 'sticker') return;
    const c = stickerCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const size = 512;
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;

    const traceShape = (pad: number) => {
      ctx.beginPath();
      if (shape === 'circle') {
        ctx.arc(cx, cy, 210 + pad, 0, Math.PI * 2);
      } else if (shape === 'hex') {
        const r = 220 + pad;
        for (let i = 0; i < 6; i += 1) {
          const ang = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + r * Math.cos(ang);
          const py = cy + r * Math.sin(ang);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        const w = 420 + pad * 2;
        const h = 250 + pad * 2;
        const x = cx - w / 2;
        const y = cy - h / 2;
        const r = 64 + pad * 0.5;
        ctx.roundRect(x, y, w, h, r);
      }
    };

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    traceShape(borderPx);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceShape(0);
    ctx.clip();
    if (stickerImg) {
      const sc = Math.max(size / stickerImg.width, size / stickerImg.height);
      const dw = stickerImg.width * sc;
      const dh = stickerImg.height * sc;
      ctx.drawImage(stickerImg, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.fillStyle = stickerBg;
      ctx.fillRect(0, 0, size, size);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (stickerEmoji.trim()) {
      ctx.font = '74px system-ui, sans-serif';
      ctx.fillText(stickerEmoji.trim(), cx, stickerText.trim() ? cy - 36 : cy);
    }
    if (stickerText.trim()) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
      ctx.fillText(stickerText.trim().slice(0, 18), cx, stickerEmoji.trim() ? cy + 44 : cy, 380);
    }
    ctx.restore();
  }, [spec.panel, stickerText, stickerEmoji, stickerBg, borderPx, shape, stickerImg]);

  const exportStickerPng = () => {
    const c = stickerCanvasRef.current;
    if (!c) return;
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sticker-512x512.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

  const ogMetaSnippet = useMemo(() => {
    const t = escapeHtmlAttr(ogTitle);
    const d = escapeHtmlAttr(ogDesc);
    const u = escapeHtmlAttr(ogUrl);
    const img = escapeHtmlAttr(ogImage);
    const site = escapeHtmlAttr(ogSiteName);
    return [
      `<title>${t}</title>`,
      `<meta name="description" content="${d}" />`,
      `<meta property="og:type" content="${ogType}" />`,
      `<meta property="og:site_name" content="${site}" />`,
      `<meta property="og:title" content="${t}" />`,
      `<meta property="og:description" content="${d}" />`,
      `<meta property="og:url" content="${u}" />`,
      `<meta property="og:image" content="${img}" />`,
      `<meta name="twitter:card" content="${twitterCard}" />`,
      `<meta name="twitter:title" content="${t}" />`,
      `<meta name="twitter:description" content="${d}" />`,
      `<meta name="twitter:image" content="${img}" />`,
    ].join('\n');
  }, [ogTitle, ogDesc, ogUrl, ogImage, ogSiteName, ogType, twitterCard]);

  if (spec.panel === 'sticker') {
    return (
      <div className="space-y-4 text-xs">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <input
              value={stickerText}
              onChange={(e) => setStickerText(e.target.value)}
              placeholder="Sticker label"
              className="px-3 py-1.5 rounded-lg border border-line bg-base text-content"
            />
            <input
              value={stickerEmoji}
              onChange={(e) => setStickerEmoji(e.target.value)}
              placeholder="Badge symbol or glyph"
              className="px-3 py-1.5 rounded-lg border border-line bg-base text-content"
            />
            <select
              value={shape}
              onChange={(e) => setShape(e.target.value as 'pill' | 'circle' | 'hex')}
              className="px-3 py-1.5 rounded-lg border border-line bg-base text-content"
            >
              <option value="pill">Die-Cut Pill</option>
              <option value="circle">Die-Cut Circle</option>
              <option value="hex">Hexagon Badge</option>
            </select>
            <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line bg-base text-content-secondary">
              Fill <input type="color" value={stickerBg} onChange={(e) => setStickerBg(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-content-secondary">
              Die-Cut Border ({borderPx}px)
              <input type="range" min={0} max={28} value={borderPx} onChange={(e) => setBorderPx(Number(e.target.value))} />
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Photo Fill
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const u = URL.createObjectURL(f);
                    const im = new Image();
                    im.onload = () => setStickerImg(im);
                    im.src = u;
                  }}
                />
              </label>
              <button
                type="button"
                onClick={exportStickerPng}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export 512×512 PNG
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 flex justify-center">
          <canvas
            ref={stickerCanvasRef}
            width={512}
            height={512}
            aria-label="512 by 512 transparent sticker canvas"
            className="w-64 h-64 rounded-xl border border-line bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px]"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <label className="block space-y-1 text-content-secondary">
          Page / OG Title ({ogTitle.length}/60 recommended)
          <input value={ogTitle} onChange={(e) => setOgTitle(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
        </label>
        <label className="block space-y-1 text-content-secondary">
          Meta Description ({ogDesc.length}/155 recommended)
          <textarea rows={3} value={ogDesc} onChange={(e) => setOgDesc(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1 text-content-secondary">
            Canonical URL
            <input value={ogUrl} onChange={(e) => setOgUrl(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
          </label>
          <label className="space-y-1 text-content-secondary">
            Site Name
            <input value={ogSiteName} onChange={(e) => setOgSiteName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
          </label>
        </div>
        <label className="block space-y-1 text-content-secondary">
          OG Image URL (1200×630)
          <input value={ogImage} onChange={(e) => setOgImage(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-line bg-base text-content" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-content-secondary">
            og:type
            <select value={ogType} onChange={(e) => setOgType(e.target.value as 'website' | 'article' | 'product')} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content">
              <option value="website">website</option>
              <option value="article">article</option>
              <option value="product">product</option>
            </select>
          </label>
          <label className="space-y-1 text-content-secondary">
            twitter:card
            <select value={twitterCard} onChange={(e) => setTwitterCard(e.target.value as 'summary_large_image' | 'summary')} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base text-content">
              <option value="summary_large_image">summary_large_image</option>
              <option value="summary">summary</option>
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-content-tertiary">
              Social Link Card Preview (Click any field to edit)
            </span>
            <button
              type="button"
              onClick={() => {
                setOgTitle('');
                setOgDesc('');
                setOgSiteName('');
              }}
              className="text-[11px] text-rose-500 font-semibold hover:underline"
            >
              Clear Card Text
            </button>
          </div>
          <div className="rounded-xl border border-line bg-base overflow-hidden">
            <div className="aspect-[1200/630] bg-gradient-to-br from-brand/20 via-surface-elevated to-surface flex flex-col items-center justify-center p-4 text-center gap-1">
              <input
                type="text"
                value={ogImage}
                onChange={(e) => setOgImage(e.target.value)}
                placeholder="OG Image URL..."
                className="w-full text-center bg-transparent font-mono text-[11px] text-content-tertiary focus:outline-none focus:bg-white/10 rounded px-2"
              />
              <input
                type="text"
                value={ogSiteName}
                onChange={(e) => setOgSiteName(e.target.value)}
                placeholder="Site Name..."
                className="w-full text-center bg-transparent font-semibold text-sm text-content focus:outline-none focus:bg-white/10 rounded px-2"
              />
            </div>
            <div className="p-3.5 space-y-1 border-t border-line">
              <input
                type="text"
                value={ogUrl}
                onChange={(e) => setOgUrl(e.target.value)}
                placeholder="https://..."
                className="w-full bg-transparent text-[11px] text-content-tertiary focus:outline-none focus:bg-surface rounded px-1 -mx-1"
              />
              <input
                type="text"
                value={ogTitle}
                onChange={(e) => setOgTitle(e.target.value)}
                placeholder="Card Title..."
                className="w-full bg-transparent font-semibold text-sm text-content focus:outline-none focus:bg-surface rounded px-1 -mx-1"
              />
              <textarea
                rows={2}
                value={ogDesc}
                onChange={(e) => setOgDesc(e.target.value)}
                placeholder="Card Description..."
                className="w-full bg-transparent text-xs text-content-secondary resize-none focus:outline-none focus:bg-surface rounded px-1 -mx-1"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-content">Generated HTML Head Tags</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(ogMetaSnippet);
                  setCopiedOg(true);
                  setTimeout(() => setCopiedOg(false), 1400);
                } catch {
                  /* ignore */
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-brand text-white font-medium"
            >
              {copiedOg ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copiedOg ? 'Copied' : 'Copy HTML'}
            </button>
          </div>
          <textarea readOnly rows={9} value={ogMetaSnippet} className="w-full rounded-xl border border-line bg-base p-3 font-mono text-[11px] text-content" />
        </div>
      </div>
    </div>
  );
}
