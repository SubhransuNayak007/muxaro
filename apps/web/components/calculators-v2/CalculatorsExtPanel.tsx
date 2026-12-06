'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeMilitaryTimeBreakdown } from '@/lib/calculators/calc-engines';

const WHEEL_PALETTE = [
  '#2563eb',
  '#0f766e',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#059669',
  '#db2777',
  '#4f46e5',
];

function secureRandomFraction(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return Math.random();
}

export function CalculatorsExtPanel({ slug }: { slug: string }) {
  const [timeInput, setTimeInput] = useState('14:30');
  const [utcOffset, setUtcOffset] = useState(0);

  const [dob, setDob] = useState('1996-06-15');
  const [lifeExpectancyYears, setLifeExpectancyYears] = useState(85);
  const lifeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [wheelEntriesRaw, setWheelEntriesRaw] = useState(
    'Design Sprint\nRefactor Core\nWrite Unit Tests\nShip Release\nCoffee Break\nSecurity Audit'
  );
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState('');
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelAngleRef = useRef(0);

  const mil = useMemo(() => {
    const [hh, mm] = timeInput.split(':').map((n) => Number(n) || 0);
    return computeMilitaryTimeBreakdown(hh, mm, utcOffset);
  }, [timeInput, utcOffset]);

  const lifeStats = useMemo(() => {
    const birth = new Date(`${dob}T00:00:00Z`);
    const now = new Date();
    const totalWeeks = Math.max(52, Math.min(5200, Math.round(lifeExpectancyYears * 52)));
    const weeksLived = Number.isNaN(birth.getTime())
      ? 0
      : Math.max(0, Math.min(totalWeeks, Math.floor((now.getTime() - birth.getTime()) / (7 * 86400000))));
    const remaining = Math.max(0, totalWeeks - weeksLived);
    const pct = totalWeeks > 0 ? ((weeksLived / totalWeeks) * 100).toFixed(1) : '0.0';
    return { totalWeeks, weeksLived, remaining, pct };
  }, [dob, lifeExpectancyYears]);

  useEffect(() => {
    if (slug !== 'life-in-weeks-calendar') return;
    const c = lifeCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const cols = 52;
    const rows = Math.ceil(lifeStats.totalWeeks / cols);
    const cell = 11;
    const gap = 3;
    const padX = 48;
    const padY = 64;
    c.width = padX * 2 + cols * (cell + gap);
    c.height = padY + rows * (cell + gap) + 32;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `LIFE IN WEEKS — ${lifeStats.weeksLived.toLocaleString()} lived / ${lifeStats.totalWeeks.toLocaleString()} total (${lifeStats.pct}%)`,
      padX,
      36
    );

    for (let w = 0; w < lifeStats.totalWeeks; w += 1) {
      const r = Math.floor(w / cols);
      const col = w % cols;
      const x = padX + col * (cell + gap);
      const y = padY + r * (cell + gap);
      if (w < lifeStats.weeksLived) {
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(x, y, cell, cell);
      } else if (w === lifeStats.weeksLived) {
        ctx.fillStyle = '#d97706';
        ctx.fillRect(x, y, cell, cell);
      } else {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      }
    }
  }, [slug, lifeStats]);

  const wheelItems = useMemo(
    () =>
      wheelEntriesRaw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 24),
    [wheelEntriesRaw]
  );

  useEffect(() => {
    if (slug !== 'wheel-spinner') return;
    const c = wheelCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const size = c.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 18;
    ctx.clearRect(0, 0, size, size);

    const items = wheelItems.length > 0 ? wheelItems : ['Add items'];
    const slice = (Math.PI * 2) / items.length;

    items.forEach((label, i) => {
      const a0 = wheelAngle + i * slice;
      const a1 = a0 + slice;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = WHEEL_PALETTE[i % WHEEL_PALETTE.length];
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + slice / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(label.slice(0, 18), r - 14, 0);
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pointer triangle on right edge (angle = 0 rad)
    ctx.beginPath();
    ctx.moveTo(size - 2, cy - 11);
    ctx.lineTo(size - 24, cy);
    ctx.lineTo(size - 2, cy + 11);
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();
  }, [slug, wheelItems, wheelAngle]);

  const spinWheel = () => {
    if (spinning || wheelItems.length === 0) return;
    setSpinning(true);
    setWinner('');
    const startAngle = wheelAngleRef.current;
    const extraSpins = (5 + secureRandomFraction() * 4) * Math.PI * 2;
    const targetAngle = startAngle + extraSpins;
    const durationMs = 3200;
    const t0 = performance.now();

    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - (1 - p) ** 3;
      const cur = startAngle + (targetAngle - startAngle) * eased;
      wheelAngleRef.current = cur;
      setWheelAngle(cur);
      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        setSpinning(false);
        const slice = (Math.PI * 2) / wheelItems.length;
        const norm = (((-cur) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(norm / slice) % wheelItems.length;
        setWinner(wheelItems[idx]);
      }
    };
    requestAnimationFrame(frame);
  };

  if (slug === 'military-time-converter') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-content-secondary">
            Local Clock Time (24h picker)
            <input
              type="time"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content"
            />
          </label>
          <label className="space-y-1 text-content-secondary">
            UTC Offset Hours (-12 to +14)
            <input
              type="number"
              min={-12}
              max={14}
              step={0.5}
              value={utcOffset}
              onChange={(e) => setUtcOffset(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 font-mono">
          <div className="p-3.5 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary">Military Time</div>
            <div className="text-lg font-bold text-brand mt-0.5">{mil.military}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary">Standard 12-Hour</div>
            <div className="text-lg font-bold text-content mt-0.5">{mil.twelveHour}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary">UTC / Zulu Time</div>
            <div className="text-lg font-bold text-content mt-0.5">{mil.zulu}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-elevated sm:col-span-2">
            <div className="text-content-tertiary">Phonetic Spoken</div>
            <div className="text-sm font-semibold text-content mt-0.5">{mil.spoken}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-surface-elevated">
            <div className="text-content-tertiary">Julian Day of Year</div>
            <div className="text-lg font-bold text-content mt-0.5">Day {mil.julianDayOfYear}</div>
          </div>
        </div>
      </div>
    );
  }

  if (slug === 'life-in-weeks-calendar') {
    const downloadPoster = () => {
      const c = lifeCanvasRef.current;
      if (!c) return;
      c.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'life-in-weeks.png';
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };

    return (
      <div className="space-y-4 text-xs">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="space-y-1 text-content-secondary">
              Birth Date
              <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            </label>
            <label className="space-y-1 text-content-secondary">
              Horizon Years ({lifeExpectancyYears})
              <input type="number" min={10} max={110} value={lifeExpectancyYears} onChange={(e) => setLifeExpectancyYears(Number(e.target.value) || 85)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            </label>
            <button
              type="button"
              onClick={downloadPoster}
              className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Download Poster PNG
            </button>
          </div>
          <div className="flex flex-wrap gap-4 font-mono text-content-secondary">
            <span>Lived: <strong className="text-brand">{lifeStats.weeksLived.toLocaleString()} wks</strong></span>
            <span>Remaining: <strong className="text-content">{lifeStats.remaining.toLocaleString()} wks</strong></span>
            <span>Elapsed: <strong className="text-content">{lifeStats.pct}%</strong></span>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3 overflow-x-auto">
          <canvas ref={lifeCanvasRef} aria-label="Life in weeks grid poster" className="mx-auto rounded-lg border border-line" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-content">Wheel Choices ({wheelItems.length}/24)</span>
          <button
            type="button"
            onClick={spinWheel}
            disabled={spinning || wheelItems.length === 0}
            className="px-4 py-1.5 rounded-lg bg-brand text-white font-medium disabled:opacity-50"
          >
            {spinning ? 'Spinning...' : 'Spin Wheel'}
          </button>
        </div>
        <textarea
          rows={9}
          value={wheelEntriesRaw}
          onChange={(e) => setWheelEntriesRaw(e.target.value)}
          placeholder="One item per line"
          className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        />
        {winner && (
          <div className="p-3 rounded-xl border border-brand/40 bg-brand/10 text-content font-semibold">
            Selected Result: <span className="text-brand">{winner}</span>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-line bg-surface p-4 flex items-center justify-center">
        <canvas ref={wheelCanvasRef} width={360} height={360} aria-label="Spin the wheel picker canvas" className="max-w-full" />
      </div>
    </div>
  );
}
