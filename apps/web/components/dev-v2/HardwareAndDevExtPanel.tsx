'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Maximize2, Mic, Play, RefreshCw, Square, Upload, Video } from 'lucide-react';

function copyToClipboard(txt: string, onDone: () => void) {
  navigator.clipboard?.writeText(txt).then(onDone).catch(() => {});
}

export function HardwareAndDevExtPanel({ mode }: { mode: string }) {
  const [copied, setCopied] = useState('');
  const markCopied = (k: string) => {
    setCopied(k);
    setTimeout(() => setCopied(''), 1400);
  };

  // --- UNIX TIMESTAMP & DISCORD TIMESTAMP ---
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [epochInput, setEpochInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [isoInput, setIsoInput] = useState(() => new Date().toISOString().slice(0, 16));

  useEffect(() => {
    if (mode !== 'unix-timestamp' && mode !== 'discord-ts') return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [mode]);

  const parsedEpoch = useMemo(() => {
    const raw = Number(epochInput.trim());
    if (!Number.isFinite(raw)) return null;
    const abs = Math.abs(raw);
    const ms = abs > 1e16 ? raw / 1e6 : abs > 1e13 ? raw / 1e3 : abs > 1e11 ? raw : raw * 1000;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    const unit = abs > 1e16 ? 'nanoseconds' : abs > 1e13 ? 'microseconds' : abs > 1e11 ? 'milliseconds' : 'seconds';
    return {
      unit,
      sec: Math.floor(ms / 1000),
      ms: Math.round(ms),
      iso: d.toISOString(),
      utc: d.toUTCString(),
      local: d.toLocaleString(),
    };
  }, [epochInput]);

  // --- HAR VIEWER & SANITIZER ---
  const [harEntries, setHarEntries] = useState<Array<{ method: string; status: number; url: string; mime: string; timeMs: number; size: number }>>([]);
  const [harSanitizedText, setHarSanitizedText] = useState('');
  const [harError, setHarError] = useState('');

  // --- SORTING VISUALIZER ---
  const [sortAlgo, setSortAlgo] = useState<'bubble' | 'insertion' | 'quick'>('quick');
  const [sortBars, setSortBars] = useState<number[]>(() => Array.from({ length: 28 }, (_, i) => ((i * 37 + 13) % 90) + 10));
  const [sorting, setSorting] = useState(false);
  const [sortStats, setSortStats] = useState({ comparisons: 0, swaps: 0 });
  const sortCancelRef = useRef(false);

  // --- RESISTOR COLOR CODE ---
  const RES_COLORS = [
    { name: 'Black', hex: '#111827', digit: 0, mult: 1, tol: '' },
    { name: 'Brown', hex: '#78350f', digit: 1, mult: 10, tol: '±1%' },
    { name: 'Red', hex: '#dc2626', digit: 2, mult: 100, tol: '±2%' },
    { name: 'Orange', hex: '#ea580c', digit: 3, mult: 1e3, tol: '' },
    { name: 'Yellow', hex: '#eab308', digit: 4, mult: 1e4, tol: '' },
    { name: 'Green', hex: '#16a34a', digit: 5, mult: 1e5, tol: '±0.5%' },
    { name: 'Blue', hex: '#2563eb', digit: 6, mult: 1e6, tol: '±0.25%' },
    { name: 'Violet', hex: '#7c3aed', digit: 7, mult: 1e7, tol: '±0.1%' },
    { name: 'Grey', hex: '#64748b', digit: 8, mult: 1e8, tol: '±0.05%' },
    { name: 'White', hex: '#f8fafc', digit: 9, mult: 1e9, tol: '' },
    { name: 'Gold', hex: '#ca8a04', digit: -1, mult: 0.1, tol: '±5%' },
    { name: 'Silver', hex: '#cbd5e1', digit: -1, mult: 0.01, tol: '±10%' },
  ];
  const [b1, setB1] = useState(1);
  const [b2, setB2] = useState(0);
  const [b3, setB3] = useState(2);
  const [b4, setB4] = useState(10);
  const [smdCode, setSmdCode] = useState('472');

  // --- IBAN TEST GENERATOR ---
  const [ibanCountry, setIbanCountry] = useState<'DE' | 'FR' | 'GB' | 'NL' | 'ES'>('DE');
  const [ibanOut, setIbanOut] = useState('');
  const [ibanCheckInput, setIbanCheckInput] = useState('');

  // --- MOUSE & CONTROLLER ---
  const [mouseLog, setMouseLog] = useState({ left: 0, middle: 0, right: 0, wheelUp: 0, wheelDown: 0, hz: 0 });
  const lastMoveRef = useRef<number[]>([]);
  const [gamepads, setGamepads] = useState<Array<{ id: string; buttons: number[]; axes: number[] }>>([]);

  useEffect(() => {
    if (mode !== 'controller') return;
    let raf = 0;
    const poll = () => {
      const gps = navigator.getGamepads?.() || [];
      const list = Array.from(gps)
        .filter((g): g is Gamepad => Boolean(g))
        .map((g) => ({
          id: g.id,
          buttons: g.buttons.map((b) => (b.pressed ? 1 : 0)),
          axes: Array.from(g.axes),
        }));
      setGamepads(list);
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  // --- MIC & WEBCAM & SPEAKER ---
  const [micLevel, setMicLevel] = useState(0);
  const [micActive, setMicActive] = useState(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const speakerAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const [camMeta, setCamMeta] = useState('');

  useEffect(() => {
    return () => {
      if (micRafRef.current) {
        cancelAnimationFrame(micRafRef.current);
        micRafRef.current = null;
      }
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (micAudioCtxRef.current && micAudioCtxRef.current.state !== 'closed') {
        void micAudioCtxRef.current.close().catch(() => {});
        micAudioCtxRef.current = null;
      }
      if (speakerAudioCtxRef.current && speakerAudioCtxRef.current.state !== 'closed') {
        void speakerAudioCtxRef.current.close().catch(() => {});
        speakerAudioCtxRef.current = null;
      }
      sortCancelRef.current = true;
    };
  }, []);

  // --- DEAD PIXEL ---
  const PIXEL_COLORS = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff'];
  const [pixelIdx, setPixelIdx] = useState(0);
  const pixelStageRef = useRef<HTMLDivElement | null>(null);

  // --- REFRESH RATE ---
  const [measuredHz, setMeasuredHz] = useState(0);
  const [frameMs, setFrameMs] = useState(0);
  const [ufoX, setUfoX] = useState(0);

  useEffect(() => {
    if (mode !== 'refresh-rate') return;
    let raf = 0;
    const times: number[] = [];
    const tick = (t: number) => {
      times.push(t);
      if (times.length > 60) times.shift();
      if (times.length >= 10) {
        const avgDelta = (times[times.length - 1] - times[0]) / (times.length - 1);
        setFrameMs(Number(avgDelta.toFixed(2)));
        setMeasuredHz(Math.round(1000 / Math.max(1, avgDelta)));
      }
      setUfoX((t * 0.25) % 280);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  // --- REACTION & CPS ---
  const [reactPhase, setReactPhase] = useState<'idle' | 'waiting' | 'go' | 'done'>('idle');
  const [reactMs, setReactMs] = useState<number | null>(null);
  const reactStartRef = useRef(0);
  const reactTimerRef = useRef<number | null>(null);
  const [cpsClicks, setCpsClicks] = useState(0);
  const [cpsActive, setCpsActive] = useState(false);
  const [cpsScore, setCpsScore] = useState<number | null>(null);

  // --- TYPING WPM ---
  const TYPING_SAMPLE = 'Local browser engines process PDFs, images, audio, and code without uploading a single byte to remote servers.';
  const [typedText, setTypedText] = useState('');
  const [typingStart, setTypingStart] = useState<number | null>(null);

  if (mode === 'unix-timestamp') {
    const dtEpoch = Math.floor(new Date(isoInput).getTime() / 1000);
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-line bg-surface-elevated">
          <div>
            <div className="text-content-tertiary">Current Unix Epoch (Seconds)</div>
            <div className="text-2xl font-mono font-bold text-brand tabular-nums">{nowSec}</div>
          </div>
          <button type="button" onClick={() => { setEpochInput(String(nowSec)); copyToClipboard(String(nowSec), () => markCopied('now')); }} className="px-3.5 py-2 rounded-xl bg-brand text-white font-semibold">
            {copied === 'now' ? 'Copied!' : 'Use & Copy Now'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="font-semibold text-content">Epoch → Human Date (sec / ms / µs / ns)</label>
            <input value={epochInput} onChange={(e) => setEpochInput(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            {parsedEpoch && (
              <div className="p-3 rounded-xl border border-line bg-surface-elevated space-y-1.5 font-mono">
                <div>Detected: <strong className="text-brand">{parsedEpoch.unit}</strong></div>
                <div>ISO 8601: {parsedEpoch.iso}</div>
                <div>UTC: {parsedEpoch.utc}</div>
                <div>Local: {parsedEpoch.local}</div>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <label className="font-semibold text-content">Date/Time → Unix Epoch</label>
            <input type="datetime-local" value={isoInput} onChange={(e) => setIsoInput(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
            <div className="p-3 rounded-xl border border-line bg-surface-elevated font-mono space-y-1">
              <div>Seconds: <strong>{Number.isFinite(dtEpoch) ? dtEpoch : 'Invalid'}</strong></div>
              <div>Milliseconds: <strong>{Number.isFinite(dtEpoch) ? dtEpoch * 1000 : 'Invalid'}</strong></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'discord-ts') {
    const ts = Math.floor(new Date(isoInput).getTime() / 1000) || nowSec;
    const formats = ['t', 'T', 'd', 'D', 'f', 'F', 'R'];
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <label className="font-semibold text-content">Target Date &amp; Time:</label>
          <input type="datetime-local" value={isoInput} onChange={(e) => setIsoInput(e.target.value)} className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {formats.map((f) => {
            const code = `<t:${ts}:${f}>`;
            return (
              <button key={f} type="button" onClick={() => copyToClipboard(code, () => markCopied(f))} className="p-3 rounded-xl border border-line bg-surface-elevated flex items-center justify-between font-mono hover:border-brand">
                <span>{code}</span>
                <span className="text-brand">{copied === f ? 'Copied' : 'Copy'}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'har-viewer') {
    const handleHar = async (file: File | undefined) => {
      if (!file) return;
      setHarError('');
      try {
        const json = JSON.parse(await file.text());
        const entries = Array.isArray(json?.log?.entries) ? json.log.entries : [];
        setHarEntries(
          entries.slice(0, 300).map((e: any) => ({
            method: String(e?.request?.method || 'GET'),
            status: Number(e?.response?.status || 0),
            url: String(e?.request?.url || ''),
            mime: String(e?.response?.content?.mimeType || '-'),
            timeMs: Math.round(Number(e?.time || 0)),
            size: Number(e?.response?.bodySize || e?.response?.content?.size || 0),
          }))
        );
        const secretHeaderRx = /^(authorization|cookie|set-cookie|x-api-key|x-auth-token|proxy-authorization)$/i;
        for (const e of entries) {
          for (const h of [...(e?.request?.headers || []), ...(e?.response?.headers || [])]) {
            if (secretHeaderRx.test(String(h?.name || ''))) h.value = '[REDACTED_BY_MUXARO]';
          }
          if (e?.request?.cookies) e.request.cookies = [];
          if (e?.response?.cookies) e.response.cookies = [];
        }
        setHarSanitizedText(JSON.stringify(json, null, 2));
      } catch {
        setHarError('Invalid HAR JSON file.');
      }
    };

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <label className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-line bg-surface-elevated cursor-pointer">
          <Upload className="w-4 h-4 text-brand" />
          <span className="font-semibold text-content">Open .HAR HTTP Archive to inspect waterfall &amp; strip Cookie/Auth secrets</span>
          <input type="file" accept=".har,.json" className="sr-only" onChange={(e) => void handleHar(e.target.files?.[0])} />
        </label>
        {harError && <p className="text-error">{harError}</p>}
        {harEntries.length > 0 && (
          <>
            <div className="flex justify-between items-center">
              <span className="font-mono text-content-secondary">{harEntries.length} HTTP entries parsed</span>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([harSanitizedText], { type: 'application/json' });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = u;
                  a.download = 'sanitized.har';
                  a.click();
                  URL.revokeObjectURL(u);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Export Sanitized .HAR
              </button>
            </div>
            <div className="overflow-x-auto max-h-72 rounded-xl border border-line">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="bg-surface-elevated text-content-secondary">
                  <tr><th className="p-2">Method</th><th className="p-2">Status</th><th className="p-2">Time</th><th className="p-2">URL</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {harEntries.map((r, i) => (
                    <tr key={i}><td className="p-2 font-bold">{r.method}</td><td className="p-2">{r.status}</td><td className="p-2">{r.timeMs}ms</td><td className="p-2 truncate max-w-md">{r.url}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    );
  }

  if (mode === 'sorting-vis') {
    const runSort = async () => {
      sortCancelRef.current = false;
      setSorting(true);
      const arr = [...sortBars];
      let comps = 0, swaps = 0;
      const stepWait = () => new Promise<void>((res) => setTimeout(res, 22));
      const commit = () => {
        setSortBars([...arr]);
        setSortStats({ comparisons: comps, swaps });
      };

      if (sortAlgo === 'bubble') {
        for (let i = 0; i < arr.length; i += 1) {
          for (let j = 0; j < arr.length - i - 1; j += 1) {
            if (sortCancelRef.current) return;
            comps += 1;
            if (arr[j] > arr[j + 1]) {
              [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
              swaps += 1;
            }
            commit();
            await stepWait();
          }
        }
      } else if (sortAlgo === 'insertion') {
        for (let i = 1; i < arr.length; i += 1) {
          let j = i;
          while (j > 0 && arr[j - 1] > arr[j]) {
            if (sortCancelRef.current) return;
            comps += 1;
            [arr[j - 1], arr[j]] = [arr[j], arr[j - 1]];
            swaps += 1;
            j -= 1;
            commit();
            await stepWait();
          }
        }
      } else {
        const qs = async (lo: number, hi: number) => {
          if (lo >= hi || sortCancelRef.current) return;
          const pivot = arr[hi];
          let p = lo;
          for (let i = lo; i < hi; i += 1) {
            if (sortCancelRef.current) return;
            comps += 1;
            if (arr[i] < pivot) {
              [arr[i], arr[p]] = [arr[p], arr[i]];
              swaps += 1;
              p += 1;
            }
            commit();
            await stepWait();
          }
          [arr[p], arr[hi]] = [arr[hi], arr[p]];
          swaps += 1;
          commit();
          await qs(lo, p - 1);
          await qs(p + 1, hi);
        };
        await qs(0, arr.length - 1);
      }
      setSorting(false);
    };

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(['quick', 'bubble', 'insertion'] as const).map((a) => (
              <button key={a} type="button" disabled={sorting} onClick={() => setSortAlgo(a)} className={`px-3 py-1.5 rounded-lg border capitalize ${sortAlgo === a ? 'border-brand text-brand font-semibold' : 'border-line text-content-secondary'}`}>
                {a} sort
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-content-secondary">Cmp: {sortStats.comparisons} · Swaps: {sortStats.swaps}</span>
            <button type="button" disabled={sorting} onClick={() => { setSortBars(Array.from({ length: 28 }, () => Math.floor(Math.random() * 88) + 12)); setSortStats({ comparisons: 0, swaps: 0 }); }} className="px-3 py-1.5 rounded-lg border border-line bg-surface-elevated">Shuffle</button>
            <button type="button" disabled={sorting} onClick={() => void runSort()} className="px-3.5 py-1.5 rounded-lg bg-brand text-white font-semibold inline-flex items-center gap-1"><Play className="w-3.5 h-3.5" /> Sort</button>
          </div>
        </div>
        <div className="h-52 flex items-end gap-1 p-3 rounded-xl border border-line bg-base">
          {sortBars.map((val, idx) => (
            <div key={idx} className="flex-1 rounded-t bg-brand" style={{ height: `${val}%` }} />
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'resistor') {
    const ohms = (RES_COLORS[b1].digit * 10 + RES_COLORS[b2].digit) * RES_COLORS[b3].mult;
    const fmtOhms = ohms >= 1e6 ? `${(ohms / 1e6).toFixed(2)} MΩ` : ohms >= 1e3 ? `${(ohms / 1e3).toFixed(2)} kΩ` : `${ohms.toFixed(2)} Ω`;
    const smdClean = smdCode.trim().toUpperCase();
    const smdOhms = /^\d{3}$/.test(smdClean)
      ? Number(smdClean.slice(0, 2)) * 10 ** Number(smdClean[2])
      : /^\d{4}$/.test(smdClean)
        ? Number(smdClean.slice(0, 3)) * 10 ** Number(smdClean[3])
        : null;
    const fmtSmd = smdOhms === null ? 'Enter 3 or 4 digits (e.g. 472, 1002)' : smdOhms >= 1e6 ? `${smdOhms / 1e6} MΩ` : smdOhms >= 1e3 ? `${smdOhms / 1e3} kΩ` : `${smdOhms} Ω`;

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-5 text-xs">
        <div className="p-4 rounded-xl border border-line bg-surface-elevated flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-1 bg-zinc-400" />
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-100 dark:bg-amber-900/40 border border-amber-300">
              {[b1, b2, b3, b4].map((bi, idx) => (
                <span key={idx} className="w-3.5 h-8 rounded-sm border border-black/20" style={{ background: RES_COLORS[bi].hex }} />
              ))}
            </div>
            <div className="w-8 h-1 bg-zinc-400" />
          </div>
          <div className="font-mono">
            <div className="text-2xl font-bold text-brand">{fmtOhms} {RES_COLORS[b4].tol}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Band 1', val: b1, set: setB1, opts: RES_COLORS.slice(1, 10), offset: 1 },
            { label: 'Band 2', val: b2, set: setB2, opts: RES_COLORS.slice(0, 10), offset: 0 },
            { label: 'Multiplier', val: b3, set: setB3, opts: RES_COLORS, offset: 0 },
            { label: 'Tolerance', val: b4, set: setB4, opts: RES_COLORS.filter((c) => c.tol), offset: -1 },
          ].map((grp) => (
            <label key={grp.label} className="space-y-1">
              <span className="font-semibold text-content-secondary">{grp.label}</span>
              <select
                value={grp.val}
                onChange={(e) => grp.set(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-line bg-base text-content"
              >
                {grp.opts.map((c) => {
                  const idx = RES_COLORS.indexOf(c);
                  return <option key={c.name} value={idx}>{c.name} {c.tol || ''}</option>;
                })}
              </select>
            </label>
          ))}
        </div>
        <div className="pt-3 border-t border-line flex flex-wrap items-center gap-3">
          <span className="font-semibold text-content">SMD Resistor Code:</span>
          <input value={smdCode} onChange={(e) => setSmdCode(e.target.value)} className="w-28 px-3 py-1.5 rounded-lg border border-line bg-base font-mono" />
          <span className="font-mono font-bold text-brand">{fmtSmd}</span>
        </div>
      </div>
    );
  }

  if (mode === 'iban') {
    const IBAN_LENS: Record<string, number> = { DE: 22, FR: 27, GB: 22, NL: 18, ES: 24 };
    const mod97 = (ibanStr: string) => {
      const clean = ibanStr.replace(/\s+/g, '').toUpperCase();
      const rearranged = clean.slice(4) + clean.slice(0, 4);
      const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
      let rem = 0;
      for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
      return rem;
    };
    const genTestIban = () => {
      const len = IBAN_LENS[ibanCountry];
      const bbanLen = len - 4;
      let bban = '';
      for (let i = 0; i < bbanLen; i += 1) {
        bban += String(Math.floor(Math.random() * 10));
      }
      const check = String(98 - mod97(`${ibanCountry}00${bban}`)).padStart(2, '0');
      const full = `${ibanCountry}${check}${bban}`.replace(/(.{4})/g, '$1 ').trim();
      setIbanOut(full);
    };
    const cleanCheck = ibanCheckInput.replace(/\s+/g, '').toUpperCase();
    const isIbanValid = cleanCheck.length >= 15 && mod97(cleanCheck) === 1;

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-warning/30 bg-warning-bg text-warning">
          For QA / software testing only: generates mathematically valid ISO 13616 MOD-97 test IBANs, not real bank accounts.
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <select value={ibanCountry} onChange={(e) => setIbanCountry(e.target.value as any)} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated">
            {Object.keys(IBAN_LENS).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button type="button" onClick={genTestIban} className="px-4 py-2 rounded-xl bg-brand text-white font-semibold">Generate Test IBAN</button>
          {ibanOut && <span className="font-mono font-bold text-content">{ibanOut}</span>}
        </div>
        <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-line">
          <input value={ibanCheckInput} onChange={(e) => setIbanCheckInput(e.target.value)} placeholder="Paste IBAN to verify MOD-97 checksum..." className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-line bg-base font-mono" />
          {cleanCheck.length > 0 && (
            <span className={`font-semibold ${isIbanValid ? 'text-success' : 'text-error'}`}>
              {isIbanValid ? 'Valid MOD-97 Checksum' : 'Invalid IBAN Checksum'}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'mouse') {
    return (
      <div
        className="rounded-2xl border border-line bg-surface p-6 space-y-4 text-xs select-none"
        onMouseDown={(e) => {
          e.preventDefault();
          setMouseLog((m) => ({
            ...m,
            left: e.button === 0 ? m.left + 1 : m.left,
            middle: e.button === 1 ? m.middle + 1 : m.middle,
            right: e.button === 2 ? m.right + 1 : m.right,
          }));
        }}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => setMouseLog((m) => ({ ...m, wheelUp: e.deltaY < 0 ? m.wheelUp + 1 : m.wheelUp, wheelDown: e.deltaY > 0 ? m.wheelDown + 1 : m.wheelDown }))}
        onMouseMove={() => {
          const now = performance.now();
          const arr = lastMoveRef.current;
          arr.push(now);
          while (arr.length > 1 && now - arr[0] > 1000) arr.shift();
          setMouseLog((m) => ({ ...m, hz: arr.length }));
        }}
      >
        <p className="text-content-secondary font-medium">Click Left / Middle / Right, scroll wheel, and move cursor inside this box to measure polling rate.</p>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 font-mono">
          <div className="p-3 rounded-xl border border-line bg-surface-elevated">Left: <strong>{mouseLog.left}</strong></div>
          <div className="p-3 rounded-xl border border-line bg-surface-elevated">Middle: <strong>{mouseLog.middle}</strong></div>
          <div className="p-3 rounded-xl border border-line bg-surface-elevated">Right: <strong>{mouseLog.right}</strong></div>
          <div className="p-3 rounded-xl border border-line bg-surface-elevated">Wheel Up: <strong>{mouseLog.wheelUp}</strong></div>
          <div className="p-3 rounded-xl border border-line bg-surface-elevated">Wheel Dn: <strong>{mouseLog.wheelDown}</strong></div>
          <div className="p-3 rounded-xl border border-line bg-surface-elevated text-brand">Rate: <strong>{mouseLog.hz} Hz</strong></div>
        </div>
      </div>
    );
  }

  if (mode === 'controller') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        {gamepads.length === 0 ? (
          <p className="text-content-secondary">Connect a USB or Bluetooth gamepad and press any button to wake browser Gamepad API.</p>
        ) : (
          gamepads.map((gp, gi) => (
            <div key={gi} className="space-y-3 p-4 rounded-xl border border-line bg-surface-elevated">
              <div className="font-semibold text-content">{gp.id}</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                {gp.axes.map((ax, ai) => (
                  <div key={ai} className="p-2 rounded-lg border border-line bg-base">
                    Axis {ai}: <strong className={Math.abs(ax) > 0.08 ? 'text-brand' : ''}>{ax.toFixed(3)}</strong>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono">
                {gp.buttons.map((b, bi) => (
                  <span key={bi} className={`px-2 py-1 rounded border ${b ? 'bg-brand text-white border-brand' : 'bg-base border-line text-content-tertiary'}`}>
                    B{bi}
                  </span>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  if (mode === 'mic') {
    const toggleMic = async () => {
      if (micActive) {
        if (micRafRef.current) {
          cancelAnimationFrame(micRafRef.current);
          micRafRef.current = null;
        }
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
        if (micAudioCtxRef.current && micAudioCtxRef.current.state !== 'closed') {
          await micAudioCtxRef.current.close().catch(() => {});
          micAudioCtxRef.current = null;
        }
        setMicActive(false);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicActive(true);
      const ctx = micAudioCtxRef.current && micAudioCtxRef.current.state !== 'closed'
        ? micAudioCtxRef.current
        : new AudioContext();
      micAudioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        if (!micStreamRef.current?.active) return;
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
        setMicLevel(Math.round(peak * 100));
        micRafRef.current = requestAnimationFrame(loop);
      };
      loop();
    };

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <button type="button" onClick={() => void toggleMic()} className="px-4 py-2 rounded-xl bg-brand text-white font-semibold inline-flex items-center gap-2">
          {micActive ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{micActive ? 'Stop Mic Test' : 'Start Live Mic Test'}</span>
        </button>
        <div className="space-y-1">
          <div className="flex justify-between font-mono"><span>Input Signal Level</span><span>{micLevel}%</span></div>
          <div className="h-4 rounded-full bg-surface-elevated border border-line overflow-hidden">
            <div className="h-full w-full bg-success origin-left transition-transform duration-150 motion-reduce:transition-none" style={{ transform: `scaleX(${Math.max(0, Math.min(1, micLevel / 100))})` }} />
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'webcam') {
    const startCam = async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (webcamRef.current) {
        webcamRef.current.srcObject = stream;
        await webcamRef.current.play();
        setCamMeta(`${webcamRef.current.videoWidth} × ${webcamRef.current.videoHeight}`);
      }
    };
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => void startCam()} className="px-4 py-2 rounded-xl bg-brand text-white font-semibold inline-flex items-center gap-2">
            <Video className="w-3.5 h-3.5" /> Start Webcam Preview
          </button>
          {camMeta && <span className="font-mono text-content-secondary">Resolution: {camMeta}</span>}
        </div>
        <video ref={webcamRef} muted playsInline poster="/visuals/showcase-video-frame.webp" className="w-full max-w-lg rounded-xl border border-line bg-cinema" />
      </div>
    );
  }

  if (mode === 'dead-pixel') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => pixelStageRef.current?.requestFullscreen?.().catch(() => {})} className="px-4 py-2 rounded-xl bg-brand text-white font-semibold inline-flex items-center gap-1.5">
            <Maximize2 className="w-3.5 h-3.5" /> Enter Fullscreen Test
          </button>
          <span className="text-content-secondary">Click the color box below to cycle through Red / Green / Blue / White / Black.</span>
        </div>
        <div
          ref={pixelStageRef}
          onClick={() => setPixelIdx((i) => (i + 1) % PIXEL_COLORS.length)}
          className="h-64 rounded-2xl border border-line cursor-pointer flex items-end justify-end p-4"
          style={{ backgroundColor: PIXEL_COLORS[pixelIdx] }}
        >
          <span className="px-2.5 py-1 rounded bg-black/60 text-white font-mono">{PIXEL_COLORS[pixelIdx]} ({pixelIdx + 1}/{PIXEL_COLORS.length})</span>
        </div>
      </div>
    );
  }

  if (mode === 'refresh-rate') {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-4 font-mono">
          <div className="p-4 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Estimated Refresh Rate</div><div className="text-2xl font-bold text-brand">{measuredHz} Hz</div></div>
          <div className="p-4 rounded-xl border border-line bg-surface-elevated"><div className="text-content-tertiary">Frame Delta</div><div className="text-2xl font-bold text-content">{frameMs} ms</div></div>
        </div>
        <div className="h-16 rounded-xl border border-line bg-zinc-950 relative overflow-hidden flex items-center">
          <div className="w-10 h-6 rounded-full bg-emerald-400" style={{ transform: `translateX(${ufoX}px)` }} />
        </div>
      </div>
    );
  }

  if (mode === 'reaction') {
    const startReact = () => {
      setReactPhase('waiting');
      setReactMs(null);
      const delay = 1200 + Math.random() * 2500;
      reactTimerRef.current = window.setTimeout(() => {
        reactStartRef.current = performance.now();
        setReactPhase('go');
      }, delay);
    };
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <button
          type="button"
          onClick={() => {
            if (reactPhase === 'idle' || reactPhase === 'done') startReact();
            else if (reactPhase === 'waiting') {
              if (reactTimerRef.current) clearTimeout(reactTimerRef.current);
              setReactPhase('idle');
              setReactMs(-1);
            } else if (reactPhase === 'go') {
              setReactMs(Math.round(performance.now() - reactStartRef.current));
              setReactPhase('done');
            }
          }}
          className={`h-48 rounded-2xl border text-center p-6 font-bold text-base transition-colors ${
            reactPhase === 'go' ? 'bg-emerald-500 text-white border-emerald-600' : reactPhase === 'waiting' ? 'bg-rose-600 text-white border-rose-700' : 'bg-surface border-line text-content'
          }`}
        >
          {reactPhase === 'idle' && (reactMs === -1 ? 'Too early! Click to retry' : 'Click to Start Reaction Test')}
          {reactPhase === 'waiting' && 'Wait for Green…'}
          {reactPhase === 'go' && 'CLICK NOW!'}
          {reactPhase === 'done' && `${reactMs} ms — Click to Test Again`}
        </button>
        <div className="rounded-2xl border border-line bg-surface p-5 flex flex-col items-center justify-center gap-3">
          <div className="text-lg font-bold font-mono">{cpsScore !== null ? `${cpsScore} CPS` : `${cpsClicks} clicks (5s window)`}</div>
          <button
            type="button"
            onClick={() => {
              if (!cpsActive) {
                setCpsActive(true);
                setCpsScore(null);
                setCpsClicks(1);
                setTimeout(() => {
                  setCpsActive(false);
                  setCpsClicks((c) => {
                    setCpsScore(Number((c / 5).toFixed(1)));
                    return c;
                  });
                }, 5000);
              } else {
                setCpsClicks((c) => c + 1);
              }
            }}
            className="w-full h-24 rounded-xl bg-brand text-white font-bold text-sm"
          >
            {cpsActive ? 'KEEP CLICKING!' : 'Start 5s CPS Click Speed Test'}
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'typing') {
    const elapsedMin = typingStart ? Math.max(0.02, (Date.now() - typingStart) / 60000) : 0.02;
    let correct = 0;
    for (let i = 0; i < typedText.length; i += 1) {
      if (typedText[i] === TYPING_SAMPLE[i]) correct += 1;
    }
    const wpm = typedText.length > 0 ? Math.round((correct / 5) / elapsedMin) : 0;
    const acc = typedText.length > 0 ? Math.round((correct / typedText.length) * 100) : 100;

    return (
      <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between font-mono">
          <span>WPM: <strong className="text-brand text-base">{wpm}</strong> · Accuracy: <strong>{acc}%</strong></span>
          <button type="button" onClick={() => { setTypedText(''); setTypingStart(null); }} className="px-3 py-1 rounded-lg border border-line bg-surface-elevated inline-flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Reset</button>
        </div>
        <p className="p-4 rounded-xl border border-line bg-surface-elevated font-mono text-sm leading-relaxed select-none">
          {TYPING_SAMPLE.split('').map((ch, idx) => {
            const cls = idx >= typedText.length ? 'text-content-tertiary' : typedText[idx] === ch ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 underline';
            return <span key={idx} className={cls}>{ch}</span>;
          })}
        </p>
        <textarea
          rows={3}
          value={typedText}
          onChange={(e) => {
            if (!typingStart && e.target.value.length > 0) setTypingStart(Date.now());
            setTypedText(e.target.value);
          }}
          placeholder="Start typing the prompt above..."
          className="w-full p-3 rounded-xl border border-line bg-base font-mono text-sm text-content"
        />
      </div>
    );
  }

  // speaker-sound-test
  const playChannel = (pan: number, freq: number) => {
    const ctx = speakerAudioCtxRef.current && speakerAudioCtxRef.current.state !== 'closed'
      ? speakerAudioCtxRef.current
      : new AudioContext();
    speakerAudioCtxRef.current = ctx;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    osc.frequency.value = freq;
    panner.pan.value = pan;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    osc.connect(panner).connect(gain).connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      panner.disconnect();
      gain.disconnect();
    };
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
      <p className="text-content-secondary">Verify Left / Right stereo balance, center imaging, and sub-bass response locally via Web Audio API.</p>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => playChannel(-1, 440)} className="px-4 py-2.5 rounded-xl border border-line bg-surface-elevated font-semibold hover:border-brand">Left Channel (440 Hz)</button>
        <button type="button" onClick={() => playChannel(0, 523.25)} className="px-4 py-2.5 rounded-xl border border-line bg-surface-elevated font-semibold hover:border-brand">Center Stereo (523 Hz)</button>
        <button type="button" onClick={() => playChannel(1, 440)} className="px-4 py-2.5 rounded-xl border border-line bg-surface-elevated font-semibold hover:border-brand">Right Channel (440 Hz)</button>
        <button type="button" onClick={() => playChannel(0, 65)} className="px-4 py-2.5 rounded-xl border border-line bg-surface-elevated font-semibold hover:border-brand">Sub-Bass Test (65 Hz)</button>
      </div>
    </div>
  );
}
