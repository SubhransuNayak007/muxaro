'use client';

import React, { useEffect, useRef } from 'react';

interface WaveformCanvasProps {
  bars: number[];
  widthPx: number;
  heightPx?: number;
  color?: string;
}

const WaveformCanvas = React.memo(function WaveformCanvas({
  bars,
  widthPx,
  heightPx = 24,
  color = 'rgba(30, 78, 208, 0.58)',
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bars.length || widthPx <= 0) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(40, Math.round(widthPx));
    const h = Math.max(16, Math.round(heightPx));

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = color;

    const step = w / bars.length;
    const barW = Math.max(1.5, Math.min(4, step * 0.68));
    for (let i = 0; i < bars.length; i += 1) {
      const amp = Math.max(0.1, Math.min(1, bars[i]));
      const barH = Math.max(2, amp * (h - 4));
      const x = i * step + (step - barW) / 2;
      const y = (h - barH) / 2;
      ctx.fillRect(x, y, barW, barH);
    }
  }, [bars, widthPx, heightPx, color]);

  if (!bars.length) return null;

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none block" />;
});

export default WaveformCanvas;
