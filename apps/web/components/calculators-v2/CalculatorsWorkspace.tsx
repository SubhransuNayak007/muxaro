'use client';

import React, { useEffect, useMemo, useState } from 'react';
import StudioToolFrame from '@/components/shared/StudioToolFrame';
import { CalculatorsExtPanel } from '@/components/calculators-v2/CalculatorsExtPanel';
import {
  amountToChequeWords,
  analyzePrimeNumber,
  CALC_TOOL_SPEC_MAP,
  CALC_TOOL_SPECS,
  computeAgeDetails,
  computeBigFactorial,
  computeBmiAndTdee,
  computeCagr,
  computeCompoundInterest,
  computeFractionMath,
  computeGcdAndLcm,
  computeLoanEmi,
  computeRunningPace,
  computeStackedDiscount,
  computeVatTax,
  computeWorkingBusinessDays,
  convertExtendedUnit,
  evaluateScientificExpression,
  EXTENDED_UNIT_FACTORS,
  integerToEnglishWords,
  integerToRoman,
  solveQuadraticEquation,
} from '@/lib/calculators/calc-engines';

const UNIT_CATEGORY_UNITS: Record<'length' | 'weight' | 'temperature' | 'speed' | 'area' | 'volume' | 'bytes' | 'time', string[]> = {
  length: Object.keys(EXTENDED_UNIT_FACTORS.length),
  weight: Object.keys(EXTENDED_UNIT_FACTORS.weight),
  temperature: ['C', 'F', 'K'],
  speed: Object.keys(EXTENDED_UNIT_FACTORS.speed),
  area: Object.keys(EXTENDED_UNIT_FACTORS.area),
  volume: Object.keys(EXTENDED_UNIT_FACTORS.volume),
  bytes: Object.keys(EXTENDED_UNIT_FACTORS.bytes),
  time: Object.keys(EXTENDED_UNIT_FACTORS.time),
};

const WORLD_ZONES = [
  { label: 'UTC', zone: 'UTC' },
  { label: 'New York', zone: 'America/New_York' },
  { label: 'London', zone: 'Europe/London' },
  { label: 'Berlin', zone: 'Europe/Berlin' },
  { label: 'Bengaluru', zone: 'Asia/Kolkata' },
  { label: 'Tokyo', zone: 'Asia/Tokyo' },
  { label: 'Los Angeles', zone: 'America/Los_Angeles' },
];

const FIRST_NAMES = ['Aarav', 'Elena', 'Marcus', 'Nadia', 'Kenji', 'Sofia', 'Liam', 'Priya', 'Lucas', 'Maya', 'Hannah', 'Zain'];
const LAST_NAMES = ['Patel', 'Vance', 'Takahashi', 'Kowalski', 'Santos', 'Mercer', 'Lindqvist', 'Alvarez', 'Nair', 'Bennett'];

export default function CalculatorsWorkspace({ slug }: { slug: string }) {
  const spec = CALC_TOOL_SPEC_MAP[slug] ?? CALC_TOOL_SPECS[0];

  // Shared numeric / date / financial inputs
  const [n1, setN1] = useState(10000);
  const [n2, setN2] = useState(500);
  const [rate, setRate] = useState(10);
  const [years, setYears] = useState(5);
  const [inclusiveTax, setInclusiveTax] = useState(false);

  // Unit & pack comparisons
  const [packAPrice, setPackAPrice] = useState(4.99);
  const [packAQty, setPackAQty] = useState(500);
  const [packBPrice, setPackBPrice] = useState(7.49);
  const [packBQty, setPackBQty] = useState(850);

  // Math / Scientific / Fractions
  const [expr, setExpr] = useState('2 + 3 * sin(0) + 4!');
  const [fracA, setFracA] = useState({ n: 3, d: 4 });
  const [fracB, setFracB] = useState({ n: 2, d: 5 });
  const [fracOp, setFracOp] = useState<'+' | '-' | '*' | '/'>('+');
  const [numListStr, setNumListStr] = useState('84, 92, 76, 95, 88');

  // Dates & Timers
  const [dateA, setDateA] = useState('2026-01-15');
  const [dateB, setDateB] = useState('2026-12-31');
  const [birthDate, setBirthDate] = useState('1996-06-15');
  const [stopwatchMs, setStopwatchMs] = useState(0);
  const [running, setRunning] = useState(false);
  const [timerRemainSec, setTimerRemainSec] = useState(spec.slug === 'pomodoro-timer' ? 1500 : 300);
  const [timerRunning, setTimerRunning] = useState(false);
  const [clockIso, setClockIso] = useState(() => new Date().toISOString().slice(0, 16));

  // Health / Energy / Random
  const [weightKg, setWeightKg] = useState(72);
  const [heightCm, setHeightCm] = useState(176);
  const [distKm, setDistKm] = useState(10);
  const [durationMin, setDurationMin] = useState(48);
  const [watts, setWatts] = useState(1200);
  const [kwhPrice, setKwhPrice] = useState(0.16);
  const [pickerList, setPickerList] = useState('Alice\nBob\nCharlie\nDiana\nEvan');
  const [randomResult, setRandomResult] = useState<string>('');
  const [diceSides, setDiceSides] = useState(20);

  // Unit Converter state
  const [unitCat, setUnitCat] = useState<'length' | 'weight' | 'temperature' | 'speed' | 'area' | 'volume' | 'bytes' | 'time'>(
    spec.unitCategory ?? 'length'
  );
  const [unitVal, setUnitVal] = useState(100);
  const [fromUnit, setFromUnit] = useState(UNIT_CATEGORY_UNITS[spec.unitCategory ?? 'length'][0]);
  const [toUnit, setToUnit] = useState(UNIT_CATEGORY_UNITS[spec.unitCategory ?? 'length'][2] ?? UNIT_CATEGORY_UNITS[spec.unitCategory ?? 'length'][1]);

  useEffect(() => {
    const cat = spec.unitCategory ?? unitCat;
    const list = UNIT_CATEGORY_UNITS[cat];
    if (!list.includes(fromUnit)) setFromUnit(list[0]);
    if (!list.includes(toUnit)) setToUnit(list[Math.min(2, list.length - 1)]);
  }, [spec.unitCategory, unitCat, fromUnit, toUnit]);

  useEffect(() => {
    if (!running) return;
    const t0 = performance.now() - stopwatchMs;
    const id = setInterval(() => setStopwatchMs(Math.round(performance.now() - t0)), 40);
    return () => clearInterval(id);
  }, [running, stopwatchMs]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerRemainSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          try {
            const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              const osc = ctx.createOscillator();
              osc.frequency.value = 880;
              osc.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.28);
            }
          } catch {
            /* ignore audio block */
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const siblings = useMemo(
    () =>
      CALC_TOOL_SPECS.filter((s) => s.group === spec.group && s.slug !== spec.slug)
        .slice(0, 4)
        .map((s) => ({ href: `/tools/calculators/${s.slug}`, title: s.title, tag: s.tag })),
    [spec.group, spec.slug]
  );

  const sciOut = useMemo(() => {
    try { return String(evaluateScientificExpression(expr)); } catch (e) { return e instanceof Error ? e.message : 'Syntax error'; }
  }, [expr]);

  const ci = useMemo(() => computeCompoundInterest(n1, n2, rate, years, 12), [n1, n2, rate, years]);
  const emi = useMemo(() => computeLoanEmi(n1, rate, years * 12), [n1, rate, years]);
  const cagr = useMemo(() => computeCagr(Math.max(1, n1), Math.max(1, n2), years), [n1, n2, years]);
  const vat = useMemo(() => computeVatTax(n1, rate, inclusiveTax), [n1, rate, inclusiveTax]);
  const discount = useMemo(() => computeStackedDiscount(n1, rate, n2 > 100 ? 0 : n2), [n1, rate, n2]);
  const quad = useMemo(() => solveQuadraticEquation(n1 || 1, n2, rate), [n1, n2, rate]);
  const fracRes = useMemo(() => computeFractionMath(fracA.n, fracA.d, fracB.n, fracB.d, fracOp), [fracA, fracB, fracOp]);
  const gcdLcm = useMemo(() => computeGcdAndLcm(n1, n2), [n1, n2]);
  const primeInfo = useMemo(() => analyzePrimeNumber(n1), [n1]);
  const factInfo = useMemo(() => computeBigFactorial(years), [years]);
  const bmi = useMemo(() => computeBmiAndTdee({ weightKg, heightCm, ageYears: 30, sex: 'male', activityFactor: 1.55 }), [weightKg, heightCm]);
  const ageInfo = useMemo(() => computeAgeDetails(birthDate), [birthDate]);
  const paceInfo = useMemo(() => computeRunningPace(distKm, durationMin), [distKm, durationMin]);
  const workDays = useMemo(() => {
    try { return computeWorkingBusinessDays(dateA, dateB); } catch { return { calendarDays: 0, weekendDays: 0, holidayWeekdays: 0, workingDays: 0 }; }
  }, [dateA, dateB]);

  const rollRandom = (kind: 'dice' | 'coin' | 'numbers' | 'picker' | 'names') => {
    const rng = (max: number) => {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % Math.max(1, max);
    };
    if (kind === 'dice') {
      const roll = rng(diceSides) + 1;
      setRandomResult(`Rolled d${diceSides}: ${roll}`);
    } else if (kind === 'coin') {
      setRandomResult(rng(2) === 0 ? 'Coin Flip: Heads' : 'Coin Flip: Tails');
    } else if (kind === 'numbers') {
      const lo = Math.min(n1, n2);
      const hi = Math.max(n1, n2);
      const span = Math.max(1, Math.floor(hi - lo + 1));
      const picks = Array.from({ length: Math.max(1, Math.min(20, Math.floor(years))) }, () => Math.floor(lo) + rng(span));
      setRandomResult(`Numbers [${lo}..${hi}]: ${picks.join(', ')}`);
    } else if (kind === 'picker') {
      const lines = pickerList.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length === 0) return;
      const shuffled = [...lines];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = rng(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      setRandomResult(`Winner: ${shuffled[0]} | Order: ${shuffled.join(' > ')}`);
    } else {
      const batch = Array.from({ length: 6 }, () => {
        const f = FIRST_NAMES[rng(FIRST_NAMES.length)];
        const l = LAST_NAMES[rng(LAST_NAMES.length)];
        return `${f} ${l} (@${f.toLowerCase()}.${l.toLowerCase()})`;
      });
      setRandomResult(batch.join('\n'));
    }
  };

  return (
    <StudioToolFrame
      categoryLabel="Calculators & Finance"
      categoryHref="/tools?section=calculators"
      title={spec.title}
      description={spec.description}
      toolHref={`/tools/calculators/${spec.slug}`}
      badges={[spec.tag, 'Instant Local']}
      siblings={siblings}
      steps={[
        'Adjust parameters, dates, expressions, or units directly above.',
        'Every calculation runs instantaneously in browser memory.',
        'Use CSPRNG dice/pickers or live countdown alarms with zero tracking.',
      ]}
    >
      {spec.group === 'converter' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(UNIT_CATEGORY_UNITS) as Array<keyof typeof UNIT_CATEGORY_UNITS>).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setUnitCat(cat)}
                className={`px-3 py-1.5 rounded-lg capitalize border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  unitCat === cat ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-content-secondary">
              Value
              <input type="number" step="any" value={unitVal} onChange={(e) => setUnitVal(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            </label>
            <label className="space-y-1 text-content-secondary">
              From Unit
              <select value={fromUnit} onChange={(e) => setFromUnit(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                {UNIT_CATEGORY_UNITS[unitCat].map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-content-secondary">
              To Unit
              <select value={toUnit} onChange={(e) => setToUnit(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                {UNIT_CATEGORY_UNITS[unitCat].map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
          </div>
          <div className="p-4 rounded-xl bg-surface-elevated font-mono text-lg font-bold text-brand">
            {unitVal} {fromUnit} = {convertExtendedUnit(unitVal, unitCat, fromUnit, toUnit).toLocaleString()} {toUnit}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            {UNIT_CATEGORY_UNITS[unitCat].map((u) => (
              <div key={u} className="p-2.5 rounded-xl bg-surface-elevated flex justify-between">
                <span className="text-content-tertiary">{u}</span>
                <span className="text-content">{convertExtendedUnit(unitVal, unitCat, fromUnit, u)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {spec.group === 'finance' && (
        <div className="space-y-4 text-xs">
          {spec.slug === 'unit-price' ? (
            <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1 text-content-secondary">Pack A Price ($) <input type="number" step="0.01" value={packAPrice} onChange={(e) => setPackAPrice(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                <label className="space-y-1 text-content-secondary">Pack A Size / Qty <input type="number" step="any" value={packAQty} onChange={(e) => setPackAQty(Number(e.target.value) || 1)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                <label className="space-y-1 text-content-secondary">Pack B Price ($) <input type="number" step="0.01" value={packBPrice} onChange={(e) => setPackBPrice(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
                <label className="space-y-1 text-content-secondary">Pack B Size / Qty <input type="number" step="any" value={packBQty} onChange={(e) => setPackBQty(Number(e.target.value) || 1)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
              </div>
              {(() => {
                const uA = packAPrice / Math.max(0.0001, packAQty);
                const uB = packBPrice / Math.max(0.0001, packBQty);
                const best = uA <= uB ? 'Pack A is better value' : 'Pack B is better value';
                const diffPct = Math.abs(uA - uB) / Math.max(uA, uB) * 100;
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                    <div className="p-4 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Pack A Unit Cost</div><div className="text-lg font-bold text-content">${uA.toFixed(4)} / unit</div></div>
                    <div className="p-4 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Pack B Unit Cost</div><div className="text-lg font-bold text-content">${uB.toFixed(4)} / unit</div></div>
                    <div className="p-4 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Recommendation</div><div className="text-sm font-bold text-brand">{best} ({diffPct.toFixed(1)}% cheaper)</div></div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-line bg-surface p-5">
                <label className="space-y-1 text-content-secondary">
                  {spec.slug === 'vat-calculator' ? 'Amount ($)' : spec.slug === 'tip-calculator' || spec.slug === 'split-bill' ? 'Subtotal ($)' : spec.slug === 'break-even-calculator' ? 'Fixed Costs ($)' : spec.slug === 'salary-calculator' ? 'Annual Salary ($)' : 'Base / Cost / Principal ($)'}
                  <input type="number" value={n1} onChange={(e) => setN1(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                </label>
                <label className="space-y-1 text-content-secondary">
                  {spec.slug === 'discount-calculator' ? 'Extra Coupon (%)' : spec.slug === 'break-even-calculator' ? 'Selling Price / Unit ($)' : spec.slug === 'salary-calculator' ? 'Hours / Week' : 'Monthly Contrib / End Value ($)'}
                  <input type="number" value={n2} onChange={(e) => setN2(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                </label>
                <label className="space-y-1 text-content-secondary">
                  {spec.slug === 'tip-calculator' ? 'Tip %' : spec.slug === 'vat-calculator' ? 'Tax Rate %' : spec.slug === 'discount-calculator' ? 'Primary Discount %' : 'Annual Rate / Tax %'}
                  <input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                </label>
                <label className="space-y-1 text-content-secondary">
                  {spec.slug === 'tip-calculator' || spec.slug === 'split-bill' ? 'Split People' : spec.slug === 'break-even-calculator' ? 'Variable Cost / Unit ($)' : 'Years / Periods'}
                  <input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                </label>
              </div>
              {spec.slug === 'vat-calculator' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setInclusiveTax(false)} className={`px-3 py-1.5 rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${!inclusiveTax ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-content-secondary'}`}>Add Tax (Net → Gross)</button>
                  <button type="button" onClick={() => setInclusiveTax(true)} className={`px-3 py-1.5 rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${inclusiveTax ? 'bg-brand text-white border-brand' : 'bg-surface border-line text-content-secondary'}`}>Extract Tax (Gross → Net)</button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                {spec.slug === 'vat-calculator' ? (
                  <>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Net Price</div><div className="text-lg font-bold text-content">${vat.net.toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">VAT / GST Tax ({rate}%)</div><div className="text-lg font-bold text-brand">${vat.tax.toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Gross Total</div><div className="text-lg font-bold text-success">${vat.gross.toLocaleString()}</div></div>
                  </>
                ) : spec.slug === 'discount-calculator' ? (
                  <>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Final Sale Price</div><div className="text-lg font-bold text-brand">${discount.finalPrice.toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Total You Save</div><div className="text-lg font-bold text-success">${discount.totalSaved.toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Combined Discount</div><div className="text-lg font-bold text-content">{discount.effectiveDiscountPct}%</div></div>
                  </>
                ) : spec.slug === 'tip-calculator' || spec.slug === 'split-bill' ? (
                  <>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Tip Amount ({rate}%)</div><div className="text-lg font-bold text-content">${((n1 * rate) / 100).toFixed(2)}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Total With Tip</div><div className="text-lg font-bold text-brand">${(n1 * (1 + rate / 100)).toFixed(2)}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Per Person ({Math.max(1, years)})</div><div className="text-lg font-bold text-success">${((n1 * (1 + rate / 100)) / Math.max(1, years)).toFixed(2)}</div></div>
                  </>
                ) : spec.slug === 'break-even-calculator' ? (
                  <>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Break-Even Units</div><div className="text-lg font-bold text-brand">{n2 > years ? Math.ceil(n1 / (n2 - years)).toLocaleString() : 'Price must exceed var cost'}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Break-Even Revenue</div><div className="text-lg font-bold text-content">${n2 > years ? (Math.ceil(n1 / (n2 - years)) * n2).toLocaleString() : '0'}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Contribution Margin</div><div className="text-lg font-bold text-success">${(n2 - years).toFixed(2)} / unit</div></div>
                  </>
                ) : spec.slug === 'salary-calculator' ? (
                  <>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Hourly Rate</div><div className="text-lg font-bold text-brand">${(n1 / (52 * Math.max(1, n2))).toFixed(2)} / hr</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Monthly Gross</div><div className="text-lg font-bold text-content">${(n1 / 12).toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Weekly Gross</div><div className="text-lg font-bold text-success">${(n1 / 52).toLocaleString()}</div></div>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Compound Final Balance</div><div className="text-lg font-bold text-brand">${ci.finalBalance.toLocaleString()}</div><div className="text-content-secondary">Interest: ${ci.totalInterest.toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">Monthly EMI / Loan</div><div className="text-lg font-bold text-content">${emi.monthlyPayment.toLocaleString()}/mo</div><div className="text-content-secondary">Interest: ${emi.totalInterest.toLocaleString()}</div></div>
                    <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">CAGR / Rule of 72</div><div className="text-sm font-bold text-success">{cagr}% annualized / {(72 / Math.max(0.1, rate)).toFixed(1)}y</div><div className="text-content-secondary">{amountToChequeWords(n1)}</div></div>
                  </>
                )}
              </div>
              <div className="rounded-2xl border border-line bg-surface p-4 font-mono text-content-secondary">
                English Words: {integerToEnglishWords(n1)} | Cheque Line: {amountToChequeWords(n1)}
              </div>
            </>
          )}
        </div>
      )}

      {spec.group === 'marketing' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-line bg-surface p-5">
            <label className="space-y-1 text-content-secondary">Ad Spend / Impressions <input type="number" value={n1} onChange={(e) => setN1(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
            <label className="space-y-1 text-content-secondary">Revenue / Clicks <input type="number" value={n2} onChange={(e) => setN2(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
            <label className="space-y-1 text-content-secondary">Conversions <input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
            <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">ROAS</div><div className="text-lg font-bold text-brand">{(n2 / Math.max(1, n1)).toFixed(2)}x</div></div>
            <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">CTR / Ratio</div><div className="text-lg font-bold text-content">{((n2 / Math.max(1, n1)) * 100).toFixed(2)}%</div></div>
            <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">CPM</div><div className="text-lg font-bold text-content">${((n1 / Math.max(1, n2)) * 1000).toFixed(2)}</div></div>
            <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">CPC</div><div className="text-lg font-bold text-content">${(n1 / Math.max(1, n2)).toFixed(2)}</div></div>
            <div className="rounded-2xl border border-line bg-surface p-4"><div className="text-content-tertiary">CVR</div><div className="text-lg font-bold text-success">{((years / Math.max(1, n2)) * 100).toFixed(2)}%</div></div>
          </div>
        </div>
      )}

      {spec.group === 'scientific' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          {spec.slug === 'fraction-calculator' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <input type="number" value={fracA.n} onChange={(e) => setFracA((s) => ({ ...s, n: Number(e.target.value) || 0 }))} aria-label="First numerator" className="w-20 px-2.5 py-2 rounded-lg border border-line bg-base text-content" />
                <span>/</span>
                <input type="number" value={fracA.d} onChange={(e) => setFracA((s) => ({ ...s, d: Number(e.target.value) || 1 }))} aria-label="First denominator" className="w-20 px-2.5 py-2 rounded-lg border border-line bg-base text-content" />
                <select value={fracOp} onChange={(e) => setFracOp(e.target.value as '+' | '-' | '*' | '/')} aria-label="Fraction operation" className="px-3 py-2 rounded-lg border border-line bg-base text-content">
                  <option value="+">+</option><option value="-">-</option><option value="*">×</option><option value="/">÷</option>
                </select>
                <input type="number" value={fracB.n} onChange={(e) => setFracB((s) => ({ ...s, n: Number(e.target.value) || 0 }))} aria-label="Second numerator" className="w-20 px-2.5 py-2 rounded-lg border border-line bg-base text-content" />
                <span>/</span>
                <input type="number" value={fracB.d} onChange={(e) => setFracB((s) => ({ ...s, d: Number(e.target.value) || 1 }))} aria-label="Second denominator" className="w-20 px-2.5 py-2 rounded-lg border border-line bg-base text-content" />
              </div>
              <div className="p-4 rounded-xl bg-surface-elevated font-mono text-lg font-bold text-brand">
                Simplified Result: {fracRes.numerator} / {fracRes.denominator} ({fracRes.decimal})
              </div>
            </div>
          ) : (spec.slug === 'average-calculator' || spec.slug === 'weighted-average') ? (
            <div className="space-y-3">
              <textarea rows={3} value={numListStr} onChange={(e) => setNumListStr(e.target.value)} aria-label="Comma-separated values" className="w-full p-3 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              {(() => {
                const nums = numListStr.split(/[,\s]+/).map(Number).filter((x) => !Number.isNaN(x));
                const sum = nums.reduce((a, b) => a + b, 0);
                const avg = nums.length > 0 ? sum / nums.length : 0;
                return (
                  <div className="grid grid-cols-3 gap-3 font-mono">
                    <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Count</div><div className="text-lg font-bold text-content">{nums.length}</div></div>
                    <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Sum</div><div className="text-lg font-bold text-content">{sum}</div></div>
                    <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Arithmetic Mean</div><div className="text-lg font-bold text-brand">{avg.toFixed(4)}</div></div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {['sin(', 'cos(', 'tan(', 'sqrt(', 'log(', 'ln(', 'pi', 'e', '^2', '!'].map((tok) => (
                  <button key={tok} type="button" onClick={() => setExpr((prev) => prev + tok)} className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated font-mono text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                    {tok}
                  </button>
                ))}
              </div>
              <input value={expr} onChange={(e) => setExpr(e.target.value)} aria-label="Scientific math expression" className="w-full px-4 py-3 rounded-xl border border-line bg-base font-mono text-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              <div className="p-4 rounded-xl bg-surface-elevated font-mono text-xl font-bold text-brand">= {sciOut}</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1 text-content-secondary">A / Number 1 <input type="number" value={n1} onChange={(e) => setN1(Number(e.target.value) || 0)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
                <label className="space-y-1 text-content-secondary">B / Number 2 <input type="number" value={n2} onChange={(e) => setN2(Number(e.target.value) || 0)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
                <label className="space-y-1 text-content-secondary">C / Base <input type="number" value={rate} onChange={(e) => setRate(Number(e.target.value) || 1)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
                <label className="space-y-1 text-content-secondary">Factorial / Scale n <input type="number" min={0} max={200} value={years} onChange={(e) => setYears(Number(e.target.value) || 0)} className="w-full px-2.5 py-1.5 rounded-lg border border-line bg-base font-mono text-content" /></label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-surface-elevated">GCD / LCM: {gcdLcm.gcd} / {gcdLcm.lcm.toLocaleString()}</div>
                <div className="p-3 rounded-xl bg-surface-elevated">Prime ({primeInfo.n}): {primeInfo.isPrime ? 'PRIME' : `Factors: ${primeInfo.factors.join(' × ')}`} (next: {primeInfo.nextPrime})</div>
                <div className="p-3 rounded-xl bg-surface-elevated">{factInfo.n}! ({factInfo.digits} digits): {factInfo.valueStr.slice(0, 22)}{factInfo.valueStr.length > 22 ? '...' : ''}</div>
                <div className="p-3 rounded-xl bg-surface-elevated">Quadratic: {quad.roots.join(', ')}</div>
                <div className="p-3 rounded-xl bg-surface-elevated">Modulo A % B: {n2 !== 0 ? n1 % n2 : 0} (Euclidean: {n2 !== 0 ? ((n1 % n2) + Math.abs(n2)) % Math.abs(n2) : 0})</div>
                <div className="p-3 rounded-xl bg-surface-elevated">Roman: {(() => { try { return integerToRoman(Math.max(1, Math.min(3999, Math.round(years)))); } catch { return 'N/A'; } })()}</div>
              </div>
            </>
          )}
        </div>
      )}

      {spec.group === 'datetime' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          {(spec.slug === 'timer' || spec.slug === 'pomodoro-timer') ? (
            <div className="space-y-4">
              <div className="text-4xl font-mono font-bold text-brand">
                {String(Math.floor(timerRemainSec / 60)).padStart(2, '0')}:{String(timerRemainSec % 60).padStart(2, '0')}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setTimerRunning((r) => !r)} className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">{timerRunning ? 'Pause' : 'Start Countdown'}</button>
                <button type="button" onClick={() => { setTimerRunning(false); setTimerRemainSec(1500); }} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Focus 25m</button>
                <button type="button" onClick={() => { setTimerRunning(false); setTimerRemainSec(300); }} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Short Break 5m</button>
                <button type="button" onClick={() => { setTimerRunning(false); setTimerRemainSec(900); }} className="px-3 py-2 rounded-xl border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Long Break 15m</button>
              </div>
            </div>
          ) : (spec.slug === 'timezone-converter' || spec.slug === 'world-clock') ? (
            <div className="space-y-3">
              <label className="block space-y-1 text-content-secondary">
                Reference Local Date & Time
                <input type="datetime-local" value={clockIso} onChange={(e) => setClockIso(e.target.value)} className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
                {WORLD_ZONES.map((z) => {
                  const dt = new Date(clockIso || Date.now());
                  const formatted = Number.isNaN(dt.getTime())
                    ? 'Invalid date'
                    : new Intl.DateTimeFormat('en-US', { timeZone: z.zone, dateStyle: 'medium', timeStyle: 'short' }).format(dt);
                  return (
                    <div key={z.zone} className="p-3 rounded-xl bg-surface-elevated">
                      <div className="text-content-tertiary">{z.label} ({z.zone})</div>
                      <div className="text-content font-semibold mt-1">{formatted}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : spec.slug === 'military-time-converter' ? (
            <CalculatorsExtPanel slug={spec.slug} />
          ) : spec.slug === 'age-calculator' ? (
            <div className="space-y-4">
              <label className="block space-y-1 text-content-secondary">Date of Birth <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" /></label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Exact Age</div><div className="text-lg font-bold text-brand">{ageInfo.years}y {ageInfo.months}m {ageInfo.days}d</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Total Days Lived</div><div className="text-lg font-bold text-content">{ageInfo.totalDays.toLocaleString()} days</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Next Birthday</div><div className="text-lg font-bold text-success">In {ageInfo.daysUntilNextBirthday} days</div></div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="date" value={dateA} onChange={(e) => setDateA(e.target.value)} aria-label="Start date" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
                <input type="date" value={dateB} onChange={(e) => setDateB(e.target.value)} aria-label="End date" className="px-3 py-2 rounded-xl border border-line bg-base font-mono text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Working Days</div><div className="text-lg font-bold text-brand">{workDays.workingDays}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Calendar Days</div><div className="text-lg font-bold text-content">{workDays.calendarDays}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Weekends</div><div className="text-lg font-bold text-content">{workDays.weekendDays}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated">
                  <div className="text-content-tertiary">Stopwatch</div>
                  <div className="text-lg font-bold text-content">{(stopwatchMs / 1000).toFixed(2)}s</div>
                  <button type="button" onClick={() => setRunning((r) => !r)} className="mt-1 px-2 py-0.5 rounded bg-brand text-white text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">{running ? 'Pause' : 'Start'}</button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {spec.group === 'health-random' && (
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
          {(spec.slug === 'life-in-weeks-calendar' || spec.slug === 'wheel-spinner') ? (
            <CalculatorsExtPanel slug={spec.slug} />
          ) : spec.slug === 'pace-calculator' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-content-secondary">Distance (km) <input type="number" step="0.1" value={distKm} onChange={(e) => setDistKm(Number(e.target.value) || 1)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                <label className="space-y-1 text-content-secondary">Duration (minutes) <input type="number" step="0.5" value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value) || 1)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Pace (km)</div><div className="text-lg font-bold text-brand">{paceInfo.minPerKmLabel}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Pace (mile)</div><div className="text-lg font-bold text-content">{paceInfo.minPerMileLabel}</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Average Speed</div><div className="text-lg font-bold text-success">{paceInfo.speedKmh} km/h</div></div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                {paceInfo.predictions.map((p) => (
                  <div key={p.race} className="p-2.5 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">{p.race}</div><div className="text-content font-semibold">{p.timeLabel}</div></div>
                ))}
              </div>
            </div>
          ) : (spec.slug === 'fuel-cost-calculator' || spec.slug === 'electricity-cost-calculator') ? (
            <div className="space-y-4">
              {spec.slug === 'fuel-cost-calculator' ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1 text-content-secondary">Distance (km) <input type="number" value={distKm} onChange={(e) => setDistKm(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                    <label className="space-y-1 text-content-secondary">L / 100km <input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                    <label className="space-y-1 text-content-secondary">Fuel Price ($/L) <input type="number" step="0.05" value={kwhPrice} onChange={(e) => setKwhPrice(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                  </div>
                  <div className="p-4 rounded-xl bg-surface-elevated font-mono text-brand text-base font-bold">
                    Fuel Required: {((distKm / 100) * rate).toFixed(2)} L | Total Trip Cost: ${(((distKm / 100) * rate) * kwhPrice).toFixed(2)}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1 text-content-secondary">Power (Watts) <input type="number" value={watts} onChange={(e) => setWatts(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                    <label className="space-y-1 text-content-secondary">Hours / Day <input type="number" step="0.5" value={years} onChange={(e) => setYears(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                    <label className="space-y-1 text-content-secondary">Tariff ($/kWh) <input type="number" step="0.01" value={kwhPrice} onChange={(e) => setKwhPrice(Number(e.target.value) || 0)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                  </div>
                  {(() => {
                    const dayKwh = (watts * years) / 1000;
                    const dayCost = dayKwh * kwhPrice;
                    return (
                      <div className="grid grid-cols-3 gap-3 font-mono">
                        <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Daily</div><div className="text-brand font-bold">${dayCost.toFixed(2)} ({dayKwh.toFixed(2)} kWh)</div></div>
                        <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Monthly (30d)</div><div className="text-content font-bold">${(dayCost * 30).toFixed(2)}</div></div>
                        <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">Annual (365d)</div><div className="text-success font-bold">${(dayCost * 365).toFixed(2)}</div></div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          ) : (spec.slug === 'dice-roller' || spec.slug === 'random-number' || spec.slug === 'random-picker' || spec.slug === 'random-name') ? (
            <div className="space-y-4">
              {spec.slug === 'random-picker' && (
                <textarea rows={5} value={pickerList} onChange={(e) => setPickerList(e.target.value)} aria-label="Items to shuffle and pick from" className="w-full p-3 rounded-xl border border-line bg-base font-mono text-content" />
              )}
              {spec.slug === 'dice-roller' && (
                <div className="flex flex-wrap gap-2">
                  {[4, 6, 8, 10, 12, 20, 100].map((d) => (
                    <button key={d} type="button" onClick={() => setDiceSides(d)} className={`px-3 py-1.5 rounded-lg border font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${diceSides === d ? 'bg-brand text-white border-brand' : 'bg-surface-elevated border-line text-content-secondary'}`}>
                      d{d}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {spec.slug === 'dice-roller' && (
                  <>
                    <button type="button" onClick={() => rollRandom('dice')} className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Roll d{diceSides}</button>
                    <button type="button" onClick={() => rollRandom('coin')} className="px-4 py-2 rounded-xl border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Flip Coin</button>
                  </>
                )}
                {spec.slug === 'random-number' && (
                  <button type="button" onClick={() => rollRandom('numbers')} className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Generate CSPRNG Numbers</button>
                )}
                {spec.slug === 'random-picker' && (
                  <button type="button" onClick={() => rollRandom('picker')} className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Pick Random Winner & Shuffle</button>
                )}
                {spec.slug === 'random-name' && (
                  <button type="button" onClick={() => rollRandom('names')} className="px-4 py-2 rounded-xl bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">Generate QA Test Names</button>
                )}
              </div>
              {randomResult && (
                <pre className="p-4 rounded-xl bg-surface-elevated font-mono text-brand whitespace-pre-wrap">{randomResult}</pre>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-content-secondary">Weight (kg) <input type="number" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value) || 1)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
                <label className="space-y-1 text-content-secondary">Height (cm) <input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value) || 50)} className="w-full px-3 py-2 rounded-xl border border-line bg-base font-mono text-content" /></label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">BMI</div><div className="text-lg font-bold text-brand">{bmi.bmi} ({bmi.category})</div></div>
                <div className="p-3 rounded-xl bg-surface-elevated"><div className="text-content-tertiary">BMR / TDEE Maintenance</div><div className="text-lg font-bold text-content">{bmi.bmr} / {bmi.tdee} kcal</div></div>
              </div>
            </>
          )}
        </div>
      )}
    </StudioToolFrame>
  );
}
