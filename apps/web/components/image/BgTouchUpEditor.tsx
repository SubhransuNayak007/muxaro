'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Paintbrush } from 'lucide-react';

export function BgTouchUpEditor({
  originalSrcUrl,
  cutoutSrcUrl,
  onApplyBlob,
}: {
  originalSrcUrl: string;
  cutoutSrcUrl: string;
  onApplyBlob: (blob: Blob, width: number, height: number) => void;
}) {
  const [brushMode, setBrushMode] = useState<'erase' | 'restore'>('erase');
  const [brushPx, setBrushPx] = useState(24);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const load = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('Image load failed'));
        im.src = src;
      });

    Promise.all([load(originalSrcUrl), load(cutoutSrcUrl)])
      .then(([origImg, cutImg]) => {
        if (cancelled) return;
        const c = canvasRef.current;
        const oc = origCanvasRef.current;
        if (!c || !oc) return;
        const w = cutImg.naturalWidth || origImg.naturalWidth;
        const h = cutImg.naturalHeight || origImg.naturalHeight;
        c.width = w;
        c.height = h;
        oc.width = w;
        oc.height = h;
        const ctx = c.getContext('2d');
        const octx = oc.getContext('2d');
        if (!ctx || !octx) return;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(cutImg, 0, 0, w, h);
        octx.clearRect(0, 0, w, h);
        octx.drawImage(origImg, 0, 0, w, h);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [originalSrcUrl, cutoutSrcUrl]);

  const paintAt = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    const oc = origCanvasRef.current;
    if (!c || !oc) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const rect = c.getBoundingClientRect();
    const x = ((clientX - rect.left) * c.width) / Math.max(1, rect.width);
    const y = ((clientY - rect.top) * c.height) / Math.max(1, rect.height);
    const scaleR = (brushPx * c.width) / Math.max(240, rect.width);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, scaleR, 0, Math.PI * 2);
    ctx.clip();
    if (brushMode === 'erase') {
      ctx.clearRect(x - scaleR - 1, y - scaleR - 1, scaleR * 2 + 2, scaleR * 2 + 2);
    } else {
      ctx.drawImage(
        oc,
        Math.max(0, x - scaleR),
        Math.max(0, y - scaleR),
        scaleR * 2,
        scaleR * 2,
        Math.max(0, x - scaleR),
        Math.max(0, y - scaleR),
        scaleR * 2,
        scaleR * 2
      );
    }
    ctx.restore();
  };

  const commitTouchUp = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.toBlob((blob) => {
      if (blob) onApplyBlob(blob, c.width, c.height);
    }, 'image/png');
  };

  return (
    <div className="rounded-xl border border-line bg-surface-elevated p-3 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBrushMode('erase')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${brushMode === 'erase' ? 'bg-brand text-white border-brand' : 'bg-base border-line text-content-secondary'}`}
          >
            <Eraser className="w-3.5 h-3.5" aria-hidden="true" /> Erase BG
          </button>
          <button
            type="button"
            onClick={() => setBrushMode('restore')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium ${brushMode === 'restore' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-base border-line text-content-secondary'}`}
          >
            <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" /> Restore Subject
          </button>
        </div>
        <label className="flex items-center gap-2 text-content-secondary">
          Brush ({brushPx}px)
          <input type="range" min={6} max={64} value={brushPx} onChange={(e) => setBrushPx(Number(e.target.value))} />
        </label>
        <button
          type="button"
          onClick={commitTouchUp}
          className="px-3 py-1.5 rounded-lg bg-brand text-white font-semibold"
        >
          Apply Edge Touch-Up
        </button>
      </div>
      <div className="rounded-lg border border-line overflow-hidden bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:14px_14px] flex justify-center">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            drawingRef.current = true;
            paintAt(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (drawingRef.current) paintAt(e.clientX, e.clientY);
          }}
          onPointerUp={() => { drawingRef.current = false; }}
          onPointerLeave={() => { drawingRef.current = false; }}
          aria-label="Manual background cutout brush canvas"
          className="max-h-[360px] w-auto object-contain cursor-crosshair touch-none"
        />
        <canvas ref={origCanvasRef} className="hidden" aria-hidden="true" />
      </div>
    </div>
  );
}
