export interface CalcToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  group: 'finance' | 'marketing' | 'scientific' | 'datetime' | 'health-random' | 'converter';
  unitCategory?: 'length' | 'weight' | 'temperature' | 'speed' | 'area' | 'volume' | 'bytes' | 'time';
  keywords: string[];
}

export const CALC_TOOL_SPECS: ReadonlyArray<CalcToolSpec> = [
  { slug: 'compound-interest', title: 'Compound Interest Calculator', description: 'Compute investment compounding with monthly contributions and year-by-year schedule.', tag: 'Finance', group: 'finance', keywords: ['compound interest'] },
  { slug: 'cagr-calculator', title: 'CAGR Growth Calculator', description: 'Calculate Compound Annual Growth Rate between starting and ending values.', tag: 'CAGR', group: 'finance', keywords: ['cagr calculator'] },
  { slug: 'simple-interest', title: 'Simple Interest Calculator', description: 'Compute simple linear interest and maturity total without compounding.', tag: 'Interest', group: 'finance', keywords: ['simple interest'] },
  { slug: 'sip-calculator', title: 'SIP Investment Calculator', description: 'Project systematic monthly investment wealth accumulation locally.', tag: 'SIP', group: 'finance', keywords: ['sip calculator'] },
  { slug: 'loan-calculator', title: 'Loan Amortization Calculator', description: 'Calculate monthly payments, total interest and payoff breakdown.', tag: 'Loan', group: 'finance', keywords: ['loan calculator'] },
  { slug: 'emi-calculator', title: 'EMI Calculator', description: 'Compute equated monthly installment, interest share and amortization.', tag: 'EMI', group: 'finance', keywords: ['emi calculator'] },
  { slug: 'mortgage-calculator', title: 'Mortgage Payment Calculator', description: 'Estimate monthly principal + interest, total interest and amortization table.', tag: 'Mortgage', group: 'finance', keywords: ['mortgage calculator'] },
  { slug: 'inflation-calculator', title: 'Inflation & Purchasing Power', description: 'See future nominal cost and eroded real purchasing power over years.', tag: 'Inflation', group: 'finance', keywords: ['inflation calculator'] },
  { slug: 'savings-goal', title: 'Savings Goal Time Estimator', description: 'Compute months required to reach a target savings balance.', tag: 'Savings', group: 'finance', keywords: ['savings goal'] },
  { slug: 'rule-of-72', title: 'Rule of 72 Doubling Estimator', description: 'Estimate years to double capital from any annual return percentage.', tag: 'Rule 72', group: 'finance', keywords: ['rule of 72'] },
  { slug: 'roi-calculator', title: 'ROI & Annualized Return', description: 'Calculate net profit, return on investment % and annualized ROI.', tag: 'ROI', group: 'finance', keywords: ['roi calculator'] },
  { slug: 'profit-margin', title: 'Profit Margin & Markup Calculator', description: 'Compute gross margin %, markup % and unit profit from cost and selling price.', tag: 'Margin', group: 'finance', keywords: ['profit margin'] },
  { slug: 'markup-calculator', title: 'Selling Price Markup Calculator', description: 'Determine selling price and gross profit from unit cost and target markup %.', tag: 'Markup', group: 'finance', keywords: ['markup calculator'] },
  { slug: 'break-even-calculator', title: 'Break-Even Units Calculator', description: 'Find exact break-even units and revenue from fixed costs, unit cost and price.', tag: 'Break-Even', group: 'finance', keywords: ['break even'] },
  { slug: 'revenue-calculator', title: 'Monthly Compounding Revenue Projection', description: 'Forecast MRR/ARR compounding across 12 months with monthly growth rate.', tag: 'Revenue', group: 'finance', keywords: ['revenue calculator'] },
  { slug: 'commission-calculator', title: 'Sales Commission Calculator', description: 'Calculate commission payout plus base pay from deal closed revenue.', tag: 'Commission', group: 'finance', keywords: ['commission calculator'] },
  { slug: 'salary-calculator', title: 'Hourly ⇄ Annual Salary Converter', description: 'Convert between hourly, weekly, monthly and annual compensation.', tag: 'Salary', group: 'finance', keywords: ['salary calculator'] },
  { slug: 'freelance-rate-calculator', title: 'Freelance Hourly & Day Rate', description: 'Compute required billable rate from annual target, overhead and tax rate.', tag: 'Freelance', group: 'finance', keywords: ['freelance rate'] },
  { slug: 'vat-calculator', title: 'VAT / GST / Sales Tax Calculator', description: 'Add tax to net price or extract net price and tax from gross price.', tag: 'VAT / GST', group: 'finance', keywords: ['vat calculator', 'gst'] },
  { slug: 'discount-calculator', title: 'Discount & Stacked Sale Price', description: 'Calculate final price after percentage and stacked coupon discounts.', tag: 'Discount', group: 'finance', keywords: ['discount calculator'] },
  { slug: 'tip-calculator', title: 'Tip & Split Bill Calculator', description: 'Compute tip amount and equal per-person totals cleanly.', tag: 'Tip Split', group: 'finance', keywords: ['tip calculator', 'split bill'] },
  { slug: 'split-bill', title: 'Group Bill Splitter', description: 'Divide dinner and travel expenses with optional tip evenly.', tag: 'Split Bill', group: 'finance', keywords: ['split bill'] },
  { slug: 'unit-price', title: 'Unit Price Value Comparator', description: 'Compare cost per gram, milliliter or item across competing package sizes.', tag: 'Unit Price', group: 'finance', keywords: ['unit price'] },
  { slug: 'amount-in-words', title: 'Amount in Words (Cheque Writer)', description: 'Convert monetary totals into clean formal cheque and invoice wording.', tag: 'Cheque Words', group: 'finance', keywords: ['amount in words', 'cheque writer'] },
  { slug: 'number-to-words', title: 'Number to English Words', description: 'Spell out integers into full English words locally.', tag: 'Num Words', group: 'finance', keywords: ['number to words'] },
  { slug: 'roas-calculator', title: 'ROAS (Return on Ad Spend)', description: 'Measure revenue generated per ad dollar spent and break-even ROAS.', tag: 'ROAS', group: 'marketing', keywords: ['roas calculator'] },
  { slug: 'conversion-rate', title: 'Conversion Rate Calculator', description: 'Compute conversion percentage from total visitors and completed conversions.', tag: 'CVR', group: 'marketing', keywords: ['conversion rate'] },
  { slug: 'ctr-calculator', title: 'CTR (Click-Through Rate)', description: 'Calculate ad or search snippet CTR from impressions and clicks.', tag: 'CTR', group: 'marketing', keywords: ['ctr calculator'] },
  { slug: 'cpm-calculator', title: 'CPM Cost Per Mille Calculator', description: 'Calculate cost per 1,000 ad impressions.', tag: 'CPM', group: 'marketing', keywords: ['cpm calculator'] },
  { slug: 'cpc-calculator', title: 'CPC Cost Per Click Calculator', description: 'Determine exact average cost per click from ad spend and click count.', tag: 'CPC', group: 'marketing', keywords: ['cpc calculator'] },
  { slug: 'scientific-calculator-pro', title: 'Scientific Calculator Pro', description: 'Evaluate trig, logarithms, factorials, powers and nCr safely with zero eval().', tag: 'Scientific', group: 'scientific', keywords: ['scientific calculator'] },
  { slug: 'scientific-calculator', title: 'Scientific Expression Evaluator', description: 'Quick browser scientific math keypad and expression history.', tag: 'Math', group: 'scientific', keywords: ['math calculator'] },
  { slug: 'percentage-calculator', title: 'Percentage & Change Calculator', description: 'Compute X% of Y, percent share and % increase/decrease.', tag: 'Percent', group: 'scientific', keywords: ['percentage calculator'] },
  { slug: 'percentage-change', title: 'Percentage Change Calculator', description: 'Compute exact relative growth or drop between two numbers.', tag: '% Change', group: 'scientific', keywords: ['percentage change'] },
  { slug: 'average-calculator', title: 'Average & Weighted Average', description: 'Compute arithmetic mean, sum and weighted GPA/scores.', tag: 'Average', group: 'scientific', keywords: ['average calculator'] },
  { slug: 'weighted-average', title: 'Weighted Average Calculator', description: 'Compute weighted averages from score-weight pairs.', tag: 'Weighted', group: 'scientific', keywords: ['weighted average'] },
  { slug: 'prime-checker', title: 'Prime Checker & Factorization', description: 'Test primality, factor composite numbers and find the next prime.', tag: 'Primes', group: 'scientific', keywords: ['prime checker'] },
  { slug: 'gcd-lcm', title: 'GCD & LCM Calculator', description: 'Calculate Greatest Common Divisor and Least Common Multiple.', tag: 'GCD / LCM', group: 'scientific', keywords: ['gcd lcm'] },
  { slug: 'factorial-calculator', title: 'Factorial (n!) Calculator', description: 'Compute exact n! for arbitrarily large integers locally.', tag: 'Factorial', group: 'scientific', keywords: ['factorial calculator'] },
  { slug: 'exponent-calculator', title: 'Exponent & Root Calculator', description: 'Compute x^y and nth roots accurately.', tag: 'Exponents', group: 'scientific', keywords: ['exponent calculator'] },
  { slug: 'logarithm-calculator', title: 'Logarithm (log, ln, log2) Calculator', description: 'Compute natural, base-10, base-2 and custom-base logarithms.', tag: 'Logarithm', group: 'scientific', keywords: ['logarithm calculator'] },
  { slug: 'modulo-calculator', title: 'Modulo & Integer Quotient', description: 'Compute Euclidean modulo, JS remainder and integer division quotient.', tag: 'Modulo', group: 'scientific', keywords: ['modulo calculator'] },
  { slug: 'quadratic-solver', title: 'Quadratic Equation Solver', description: 'Solve ax² + bx + c = 0 including real and complex conjugate roots.', tag: 'Quadratic', group: 'scientific', keywords: ['quadratic solver'] },
  { slug: 'fraction-calculator', title: 'Fraction Arithmetic & Simplifier', description: 'Add, subtract, multiply and divide reduced fractions.', tag: 'Fractions', group: 'scientific', keywords: ['fraction calculator'] },
  { slug: 'ratio-calculator', title: 'Ratio Simplifier & Solver', description: 'Simplify integers or solve a : b = c : x proportions.', tag: 'Ratios', group: 'scientific', keywords: ['ratio calculator'] },
  { slug: 'proportion-calculator', title: 'Proportion Solver (a:b = c:x)', description: 'Solve direct proportions cleanly.', tag: 'Proportion', group: 'scientific', keywords: ['proportion calculator'] },
  { slug: 'roman-numerals', title: 'Roman Numeral Converter', description: 'Convert numbers 1–3999 between Arabic and Roman numerals.', tag: 'Roman', group: 'scientific', keywords: ['roman numerals'] },
  { slug: 'date-difference', title: 'Date Difference Calculator', description: 'Measure total calendar days, weeks and weekday business days between dates.', tag: 'Date Diff', group: 'datetime', keywords: ['date difference'] },
  { slug: 'working-days', title: 'Working Business Days Calculator', description: 'Count Monday–Friday business days skipping weekends and optional holidays.', tag: 'Workdays', group: 'datetime', keywords: ['working days'] },
  { slug: 'add-days', title: 'Add / Subtract Calendar Days', description: 'Compute target dates N days, weeks or months from any date.', tag: 'Add Days', group: 'datetime', keywords: ['add days'] },
  { slug: 'timezone-converter', title: 'Time Zone & World Clock Converter', description: 'Compare any date/timestamp across global IANA time zones.', tag: 'Time Zones', group: 'datetime', keywords: ['timezone converter'] },
  { slug: 'world-clock', title: 'Global World Clock Board', description: 'Live local time across UTC, New York, London, Tokyo, Berlin and Bengaluru.', tag: 'World Clock', group: 'datetime', keywords: ['world clock'] },
  { slug: 'week-number', title: 'ISO Week Number & Day of Year', description: 'Inspect ISO-8601 week number and day-of-year ordinal.', tag: 'ISO Week', group: 'datetime', keywords: ['week number'] },
  { slug: 'iso-8601-formatter', title: 'ISO 8601 / RFC 2822 Formatter', description: 'Convert timestamps into ISO 8601, RFC 2822 and epoch formats.', tag: 'ISO 8601', group: 'datetime', keywords: ['iso 8601 formatter'] },
  { slug: 'relative-time', title: 'Relative Time ("3 days ago")', description: 'Format human-friendly relative time strings for any timestamp.', tag: 'Relative', group: 'datetime', keywords: ['relative time'] },
  { slug: 'duration-calculator', title: 'Duration & Time Adder', description: 'Sum HH:MM:SS durations and emit ISO 8601 PT strings.', tag: 'Duration', group: 'datetime', keywords: ['duration calculator'] },
  { slug: 'age-calculator', title: 'Exact Age & Next Birthday', description: 'Compute exact years, months, days and days until next birthday.', tag: 'Age', group: 'datetime', keywords: ['age calculator'] },
  { slug: 'stopwatch', title: 'Precision Stopwatch + Laps', description: 'Millisecond lap stopwatch running smoothly in your browser.', tag: 'Stopwatch', group: 'datetime', keywords: ['stopwatch'] },
  { slug: 'timer', title: 'Countdown Alarm Timer', description: 'Browser countdown timer with optional WebAudio bell.', tag: 'Timer', group: 'datetime', keywords: ['countdown timer'] },
  { slug: 'pomodoro-timer', title: 'Pomodoro Focus Timer (25/5/15)', description: 'Focus sprint timer with automatic work and break presets.', tag: 'Pomodoro', group: 'datetime', keywords: ['pomodoro timer'] },
  { slug: 'bmi-calculator', title: 'BMI & Healthy Weight Range', description: 'Compute Body Mass Index and healthy reference range in metric units.', tag: 'BMI', group: 'health-random', keywords: ['bmi calculator'] },
  { slug: 'calorie-calculator', title: 'TDEE Daily Calorie Estimator', description: 'Estimate basal BMR and activity-adjusted daily calorie maintenance.', tag: 'Calories', group: 'health-random', keywords: ['calorie calculator', 'tdee'] },
  { slug: 'pace-calculator', title: 'Running Pace & Race Time Predictor', description: 'Calculate min/km, min/mile and 5K / 10K / Half / Marathon finish projections.', tag: 'Run Pace', group: 'health-random', keywords: ['pace calculator'] },
  { slug: 'fuel-cost-calculator', title: 'Trip Fuel Cost Calculator', description: 'Estimate fuel volume and trip cost from distance, efficiency and price.', tag: 'Fuel Cost', group: 'health-random', keywords: ['fuel cost'] },
  { slug: 'electricity-cost-calculator', title: 'Appliance Electricity Cost', description: 'Estimate daily, monthly and annual electricity cost from wattage and kWh tariff.', tag: 'Power Cost', group: 'health-random', keywords: ['electricity cost'] },
  { slug: 'dice-roller', title: 'Dice Roller (d4–d100) & Coin Flip', description: 'Cryptographically fair dice rolls and coin tosses locally.', tag: 'Dice / Coin', group: 'health-random', keywords: ['dice roller'] },
  { slug: 'random-number', title: 'Random Number Generator', description: 'Generate secure unique or sorted random integers in any range.', tag: 'Random Num', group: 'health-random', keywords: ['random number'] },
  { slug: 'random-picker', title: 'Fair Random List Picker & Shuffler', description: 'Shuffle names or draw random winners using crypto.getRandomValues.', tag: 'Picker', group: 'health-random', keywords: ['random picker'] },
  { slug: 'random-name', title: 'Random Test Name Generator', description: 'Generate realistic test names and handles for QA datasets.', tag: 'Names', group: 'health-random', keywords: ['random name'] },
  { slug: 'unit-converter', title: 'All-in-One Unit Converter', description: 'Convert length, weight, temperature, speed, area, volume, digital storage and time.', tag: 'Units', group: 'converter', unitCategory: 'length', keywords: ['unit converter', 'metric imperial'] },
  { slug: 'length-converter', title: 'Length & Distance Converter', description: 'Convert mm, cm, m, km, inches, feet, yards and miles instantly.', tag: 'Length', group: 'converter', unitCategory: 'length', keywords: ['length converter'] },
  { slug: 'weight-converter', title: 'Weight & Mass Converter', description: 'Convert mg, g, kg, metric tons, ounces and pounds locally.', tag: 'Weight', group: 'converter', unitCategory: 'weight', keywords: ['weight converter'] },
  { slug: 'temperature-converter', title: 'Temperature Scale Converter', description: 'Convert Celsius, Fahrenheit and Kelvin instantaneously.', tag: 'Temp', group: 'converter', unitCategory: 'temperature', keywords: ['temperature converter'] },
  { slug: 'speed-converter', title: 'Speed & Velocity Converter', description: 'Convert m/s, km/h, mph and knots accurately.', tag: 'Speed', group: 'converter', unitCategory: 'speed', keywords: ['speed converter'] },
  { slug: 'area-converter', title: 'Area & Land Size Converter', description: 'Convert sq m, sq km, sq ft, acres and hectares.', tag: 'Area', group: 'converter', unitCategory: 'area', keywords: ['area converter'] },
  { slug: 'volume-converter', title: 'Liquid & Volume Converter', description: 'Convert mL, liters, gallons, quarts, cups and fluid ounces.', tag: 'Volume', group: 'converter', unitCategory: 'volume', keywords: ['volume converter'] },
  { slug: 'bytes-converter', title: 'Data Size & Bandwidth Converter', description: 'Convert Bytes, KB, MB, GB, TB (binary KiB/MiB & SI KB/MB) cleanly.', tag: 'Bytes', group: 'converter', unitCategory: 'bytes', keywords: ['bytes converter', 'data size'] },
  { slug: 'time-calculator', title: 'Time Unit Converter', description: 'Convert milliseconds, seconds, minutes, hours, days and weeks.', tag: 'Time', group: 'converter', unitCategory: 'time', keywords: ['time converter'] },
  { slug: 'resolution-calculator', title: 'Screen Resolution & Megapixel Calculator', description: 'Compute total pixels, megapixels, simplified aspect ratio and PPI.', tag: 'Resolution', group: 'scientific', keywords: ['resolution calculator', 'ppi'] },
  { slug: 'military-time-converter', title: 'Military, Zulu & Julian Time Converter', description: 'Convert standard 12h time to 24h military format, phonetic spoken hours, Zulu UTC and Julian day.', tag: 'Military Time', group: 'datetime', keywords: ['military time', 'zulu time', 'julian day', '24 hour converter'] },
  { slug: 'life-in-weeks-calendar', title: 'Life in Weeks Visual Calendar Poster', description: 'Visualize weeks lived and remaining on a printable 52-column Memento Mori poster PNG.', tag: 'Life Weeks', group: 'health-random', keywords: ['life in weeks', 'memento mori calendar'] },
  { slug: 'wheel-spinner', title: 'Weighted Random Decision Wheel Spinner', description: 'Spin an animated Canvas decision wheel powered by crypto.getRandomValues for fair picks.', tag: 'Wheel Spin', group: 'health-random', keywords: ['wheel spinner', 'random picker wheel', 'prize wheel'] },
];

export const CALC_TOOL_SPEC_MAP: Record<string, CalcToolSpec> = Object.fromEntries(
  CALC_TOOL_SPECS.map((s) => [s.slug, s])
);

export function computeCompoundInterest(
  principal: number,
  monthlyContrib: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear = 12
): { finalBalance: number; totalContributions: number; totalInterest: number; schedule: { year: number; balance: number; interest: number }[] } {
  const schedule: { year: number; balance: number; interest: number }[] = [];
  const rate = annualRatePct / 100;
  let balance = principal;
  let contributed = principal;
  const totalMonths = Math.max(1, Math.round(years * 12));

  for (let m = 1; m <= totalMonths; m += 1) {
    if (compoundsPerYear === 12) {
      balance = balance * (1 + rate / 12) + monthlyContrib;
    } else {
      balance = balance * (1 + rate) ** (1 / 12) + monthlyContrib;
    }
    contributed += monthlyContrib;
    if (m % 12 === 0 || m === totalMonths) {
      schedule.push({
        year: Math.ceil(m / 12),
        balance: Math.round(balance * 100) / 100,
        interest: Math.round((balance - contributed) * 100) / 100,
      });
    }
  }
  return {
    finalBalance: Math.round(balance * 100) / 100,
    totalContributions: Math.round(contributed * 100) / 100,
    totalInterest: Math.round((balance - contributed) * 100) / 100,
    schedule,
  };
}

export function computeCagr(startVal: number, endVal: number, years: number): number {
  if (startVal <= 0 || endVal <= 0 || years <= 0) return 0;
  return Math.round((((endVal / startVal) ** (1 / years) - 1) * 100) * 1000) / 1000;
}

export function computeLoanEmi(principal: number, annualRatePct: number, months: number): {
  monthlyPayment: number;
  totalPayment: number;
  totalInterest: number;
} {
  const n = Math.max(1, Math.round(months));
  const r = annualRatePct / 100 / 12;
  const monthlyPayment = r === 0 ? principal / n : (principal * r * (1 + r) ** n) / ((1 + r) ** n - 1);
  const totalPayment = monthlyPayment * n;
  return {
    monthlyPayment: Math.round(monthlyPayment * 100) / 100,
    totalPayment: Math.round(totalPayment * 100) / 100,
    totalInterest: Math.round((totalPayment - principal) * 100) / 100,
  };
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const SCALES = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

export function integerToEnglishWords(n: number): string {
  const abs = Math.floor(Math.abs(n));
  if (abs === 0) return 'Zero';
  const convertChunk = (num: number): string => {
    const parts: string[] = [];
    if (num >= 100) {
      parts.push(`${ONES[Math.floor(num / 100)]} Hundred`);
      num %= 100;
    }
    if (num >= 20) {
      parts.push(TENS[Math.floor(num / 10)] + (num % 10 > 0 ? `-${ONES[num % 10]}` : ''));
    } else if (num > 0) {
      parts.push(ONES[num]);
    }
    return parts.join(' ');
  };
  let tmp = abs;
  let scaleIdx = 0;
  const segments: string[] = [];
  while (tmp > 0 && scaleIdx < SCALES.length) {
    const chunk = tmp % 1000;
    if (chunk > 0) {
      segments.unshift(`${convertChunk(chunk)}${SCALES[scaleIdx] ? ` ${SCALES[scaleIdx]}` : ''}`);
    }
    tmp = Math.floor(tmp / 1000);
    scaleIdx += 1;
  }
  return `${n < 0 ? 'Minus ' : ''}${segments.join(' ').trim()}`;
}

export function amountToChequeWords(amount: number, currency = 'Dollars', centUnit = 'Cents'): string {
  const whole = Math.floor(Math.abs(amount));
  const cents = Math.round((Math.abs(amount) - whole) * 100);
  const wholeWords = integerToEnglishWords(whole);
  if (cents === 0) return `${wholeWords} ${currency} Only`;
  return `${wholeWords} ${currency} and ${integerToEnglishWords(cents)} ${centUnit} Only`;
}

export function integerToRoman(num: number): string {
  const n = Math.floor(num);
  if (n < 1 || n > 3999) throw new Error('Roman numerals support 1 to 3999.');
  const table: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rem = n;
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function solveQuadraticEquation(a: number, b: number, c: number): {
  discriminant: number;
  kind: 'two-real' | 'one-real' | 'complex';
  roots: string[];
} {
  if (a === 0) {
    return b === 0 ? { discriminant: 0, kind: 'complex', roots: ['No finite solution'] } : { discriminant: 0, kind: 'one-real', roots: [String(-c / b)] };
  }
  const disc = b * b - 4 * a * c;
  if (disc > 0) {
    const sq = Math.sqrt(disc);
    return {
      discriminant: disc,
      kind: 'two-real',
      roots: [((-b + sq) / (2 * a)).toFixed(6).replace(/\.?0+$/, ''), ((-b - sq) / (2 * a)).toFixed(6).replace(/\.?0+$/, '')],
    };
  }
  if (disc === 0) {
    return { discriminant: 0, kind: 'one-real', roots: [String(-b / (2 * a))] };
  }
  const real = (-b / (2 * a)).toFixed(4);
  const imag = (Math.sqrt(-disc) / (2 * a)).toFixed(4);
  return {
    discriminant: disc,
    kind: 'complex',
    roots: [`${real} + ${imag}i`, `${real} - ${imag}i`],
  };
}

export function evaluateScientificExpression(rawExpr: string): number {
  const clean = rawExpr.trim().replace(/\s+/g, '');
  if (!clean) return 0;
  let pos = 0;

  const peek = () => clean[pos] || '';
  const consume = () => clean[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parsePostfix();
    if (peek() === '^') {
      consume();
      return base ** parsePower();
    }
    return base;
  };

  const parsePostfix = (): number => {
    let val = parseUnary();
    while (peek() === '!') {
      consume();
      let fact = 1;
      for (let i = 2; i <= Math.min(170, Math.floor(val)); i += 1) fact *= i;
      val = fact;
    }
    return val;
  };

  const parseUnary = (): number => {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      consume();
      const inside = parseExpr();
      if (consume() !== ')') throw new Error('Expected closing )');
      return inside;
    }
    const idMatch = clean.slice(pos).match(/^([a-zA-Z]+)/);
    if (idMatch) {
      const name = idMatch[1].toLowerCase();
      pos += idMatch[1].length;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (peek() !== '(') throw new Error(`Unknown constant: ${name}`);
      consume();
      const arg = parseExpr();
      if (consume() !== ')') throw new Error('Expected closing )');
      if (name === 'sin') return Math.sin(arg);
      if (name === 'cos') return Math.cos(arg);
      if (name === 'tan') return Math.tan(arg);
      if (name === 'sqrt') return Math.sqrt(arg);
      if (name === 'abs') return Math.abs(arg);
      if (name === 'log') return Math.log10(arg);
      if (name === 'ln') return Math.log(arg);
      if (name === 'log2') return Math.log2(arg);
      throw new Error(`Unsupported function: ${name}`);
    }
    const numMatch = clean.slice(pos).match(/^(\d+(?:\.\d+)?)/);
    if (!numMatch) throw new Error(`Unexpected token near "${clean.slice(pos)}"`);
    pos += numMatch[1].length;
    return Number(numMatch[1]);
  };

  const result = parseExpr();
  if (pos < clean.length) throw new Error(`Unexpected trailing character "${clean[pos]}"`);
  return Math.round(result * 1e10) / 1e10;
}

export function computeWorkingBusinessDays(
  startIso: string,
  endIso: string,
  holidayIsoDates: string[] = []
): { calendarDays: number; weekendDays: number; holidayWeekdays: number; workingDays: number } {
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error('Invalid ISO date input.');
  }
  const [from, to] = start <= end ? [start, end] : [end, start];
  const holidaySet = new Set(holidayIsoDates.map((d) => d.trim()));

  let calendarDays = 0;
  let weekendDays = 0;
  let holidayWeekdays = 0;
  let workingDays = 0;

  const cur = new Date(from);
  while (cur <= to) {
    calendarDays += 1;
    const day = cur.getUTCDay();
    const iso = cur.toISOString().slice(0, 10);
    if (day === 0 || day === 6) {
      weekendDays += 1;
    } else if (holidaySet.has(iso)) {
      holidayWeekdays += 1;
    } else {
      workingDays += 1;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return { calendarDays, weekendDays, holidayWeekdays, workingDays };
}

export function computeBmiAndTdee(options: {
  weightKg: number;
  heightCm: number;
  ageYears: number;
  sex: 'male' | 'female';
  activityFactor: number;
}): { bmi: number; category: string; bmr: number; tdee: number } {
  const hm = Math.max(0.5, options.heightCm / 100);
  const bmi = Math.round((options.weightKg / (hm * hm)) * 10) / 10;
  const category = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy weight' : bmi < 30 ? 'Overweight' : 'Obesity';
  const baseBmr = 10 * options.weightKg + 6.25 * options.heightCm - 5 * options.ageYears;
  const bmr = Math.round(options.sex === 'male' ? baseBmr + 5 : baseBmr - 161);
  const tdee = Math.round(bmr * options.activityFactor);
  return { bmi, category, bmr, tdee };
}

export function computeVatTax(amount: number, taxRatePct: number, inclusive = false): {
  net: number;
  tax: number;
  gross: number;
} {
  const rate = Math.max(0, taxRatePct) / 100;
  if (inclusive) {
    const net = amount / (1 + rate);
    return {
      net: Math.round(net * 100) / 100,
      tax: Math.round((amount - net) * 100) / 100,
      gross: Math.round(amount * 100) / 100,
    };
  }
  const tax = amount * rate;
  return {
    net: Math.round(amount * 100) / 100,
    tax: Math.round(tax * 100) / 100,
    gross: Math.round((amount + tax) * 100) / 100,
  };
}

export function computeStackedDiscount(price: number, discount1Pct: number, discount2Pct = 0): {
  finalPrice: number;
  totalSaved: number;
  effectiveDiscountPct: number;
} {
  const afterFirst = price * (1 - Math.max(0, Math.min(100, discount1Pct)) / 100);
  const finalPrice = afterFirst * (1 - Math.max(0, Math.min(100, discount2Pct)) / 100);
  const totalSaved = price - finalPrice;
  return {
    finalPrice: Math.round(finalPrice * 100) / 100,
    totalSaved: Math.round(totalSaved * 100) / 100,
    effectiveDiscountPct: price > 0 ? Math.round((totalSaved / price) * 10000) / 100 : 0,
  };
}

export function computeFractionMath(
  aNum: number,
  aDen: number,
  bNum: number,
  bDen: number,
  op: '+' | '-' | '*' | '/'
): { numerator: number; denominator: number; decimal: number } {
  const d1 = aDen === 0 ? 1 : aDen;
  const d2 = bDen === 0 ? 1 : bDen;
  let num = 0;
  let den = 1;
  if (op === '+') { num = aNum * d2 + bNum * d1; den = d1 * d2; }
  else if (op === '-') { num = aNum * d2 - bNum * d1; den = d1 * d2; }
  else if (op === '*') { num = aNum * bNum; den = d1 * d2; }
  else { num = aNum * d2; den = d1 * (bNum === 0 ? 1 : bNum); }
  if (den < 0) { num = -num; den = -den; }
  const gcd = (x: number, y: number): number => (y === 0 ? Math.abs(x) : gcd(y, x % y));
  const g = Math.max(1, gcd(Math.abs(num), Math.abs(den)));
  return {
    numerator: num / g,
    denominator: den / g,
    decimal: Math.round((num / den) * 100000) / 100000,
  };
}

export function computeGcdAndLcm(a: number, b: number): { gcd: number; lcm: number } {
  const x = Math.abs(Math.round(a));
  const y = Math.abs(Math.round(b));
  const gcdFn = (m: number, n: number): number => (n === 0 ? m : gcdFn(n, m % n));
  const gcd = gcdFn(x, y);
  const lcm = x === 0 || y === 0 ? 0 : Math.abs((x * y) / gcd);
  return { gcd, lcm };
}

export function analyzePrimeNumber(raw: number): {
  n: number;
  isPrime: boolean;
  factors: number[];
  nextPrime: number;
} {
  const n = Math.max(2, Math.floor(Math.abs(raw)));
  const factorize = (v: number): number[] => {
    const out: number[] = [];
    let rem = v;
    while (rem % 2 === 0) { out.push(2); rem /= 2; }
    for (let f = 3; f * f <= rem; f += 2) {
      while (rem % f === 0) { out.push(f); rem /= f; }
    }
    if (rem > 1) out.push(rem);
    return out;
  };
  const factors = factorize(n);
  const isPrime = factors.length === 1 && factors[0] === n;
  const isPrimeCheck = (cand: number) => {
    if (cand < 2) return false;
    for (let d = 2; d * d <= cand; d += 1) if (cand % d === 0) return false;
    return true;
  };
  let nextPrime = n + 1;
  while (!isPrimeCheck(nextPrime) && nextPrime < n + 10000) nextPrime += 1;
  return { n, isPrime, factors, nextPrime };
}

export function computeBigFactorial(nInput: number): { n: number; valueStr: string; digits: number } {
  const n = Math.max(0, Math.min(250, Math.floor(nInput)));
  let res = BigInt(1);
  for (let i = 2; i <= n; i += 1) res *= BigInt(i);
  const valueStr = res.toString();
  return { n, valueStr, digits: valueStr.length };
}

export function computeAgeDetails(birthIso: string, refIso?: string): {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  daysUntilNextBirthday: number;
} {
  const b = new Date(`${birthIso}T00:00:00Z`);
  const ref = refIso ? new Date(`${refIso}T00:00:00Z`) : new Date();
  if (Number.isNaN(b.getTime()) || Number.isNaN(ref.getTime())) {
    return { years: 0, months: 0, days: 0, totalDays: 0, daysUntilNextBirthday: 0 };
  }
  let years = ref.getUTCFullYear() - b.getUTCFullYear();
  let months = ref.getUTCMonth() - b.getUTCMonth();
  let days = ref.getUTCDate() - b.getUTCDate();
  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 0));
    days += prevMonth.getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.max(0, Math.floor((ref.getTime() - b.getTime()) / 86_400_000));
  let nextB = new Date(Date.UTC(ref.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()));
  if (nextB <= ref) nextB = new Date(Date.UTC(ref.getUTCFullYear() + 1, b.getUTCMonth(), b.getUTCDate()));
  const daysUntilNextBirthday = Math.ceil((nextB.getTime() - ref.getTime()) / 86_400_000);
  return { years: Math.max(0, years), months, days, totalDays, daysUntilNextBirthday };
}

export function computeRunningPace(distanceKm: number, totalMinutes: number): {
  minPerKmLabel: string;
  minPerMileLabel: string;
  speedKmh: number;
  predictions: { race: string; timeLabel: string }[];
} {
  const km = Math.max(0.1, distanceKm);
  const mins = Math.max(0.1, totalMinutes);
  const fmt = (mTotal: number) => {
    const hrs = Math.floor(mTotal / 60);
    const remM = Math.floor(mTotal % 60);
    const secs = Math.round((mTotal - Math.floor(mTotal)) * 60);
    if (hrs > 0) return `${hrs}h ${String(remM).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
    return `${remM}:${String(secs).padStart(2, '0')}`;
  };
  const paceKm = mins / km;
  const paceMi = paceKm * 1.609344;
  return {
    minPerKmLabel: `${fmt(paceKm)} /km`,
    minPerMileLabel: `${fmt(paceMi)} /mi`,
    speedKmh: Math.round((km / (mins / 60)) * 100) / 100,
    predictions: [
      { race: '5K', timeLabel: fmt(paceKm * 5) },
      { race: '10K', timeLabel: fmt(paceKm * 10) },
      { race: 'Half Marathon', timeLabel: fmt(paceKm * 21.0975) },
      { race: 'Marathon', timeLabel: fmt(paceKm * 42.195) },
    ],
  };
}

export const EXTENDED_UNIT_FACTORS: Record<'length' | 'weight' | 'speed' | 'area' | 'volume' | 'bytes' | 'time', Record<string, number>> = {
  length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
  weight: { mg: 0.001, g: 1, kg: 1000, t: 1_000_000, oz: 28.349523, lb: 453.59237 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444 },
  area: { 'sq mm': 1e-6, 'sq cm': 1e-4, 'sq m': 1, 'sq km': 1e6, 'sq ft': 0.09290304, acre: 4046.8564, hectare: 10000 },
  volume: { mL: 0.001, L: 1, 'fl oz (US)': 0.0295735, cup: 0.236588, quart: 0.946353, 'gal (US)': 3.7854118, 'cubic m': 1000 },
  bytes: { B: 1, KB: 1000, KiB: 1024, MB: 1_000_000, MiB: 1024 ** 2, GB: 1_000_000_000, GiB: 1024 ** 3, TB: 1_000_000_000_000, TiB: 1024 ** 4 },
  time: { ms: 0.001, s: 1, min: 60, hr: 3600, day: 86400, week: 604800 },
};

export function convertExtendedUnit(
  value: number,
  category: 'length' | 'weight' | 'temperature' | 'speed' | 'area' | 'volume' | 'bytes' | 'time',
  fromUnit: string,
  toUnit: string
): number {
  if (category === 'temperature') {
    const toC = fromUnit === 'F' ? ((value - 32) * 5) / 9 : fromUnit === 'K' ? value - 273.15 : value;
    const out = toUnit === 'F' ? (toC * 9) / 5 + 32 : toUnit === 'K' ? toC + 273.15 : toC;
    return Math.round(out * 10000) / 10000;
  }
  const tbl = EXTENDED_UNIT_FACTORS[category];
  if (!tbl || !tbl[fromUnit] || !tbl[toUnit]) return value;
  const res = (value * tbl[fromUnit]) / tbl[toUnit];
  return Math.abs(res) < 1e-4 ? Number(res.toPrecision(5)) : Math.round(res * 100000) / 100000;
}

export function computeMilitaryTimeBreakdown(
  hour24: number,
  minute: number,
  utcOffsetHours = 0
): {
  military: string;
  twelveHour: string;
  spoken: string;
  zulu: string;
  julianDayOfYear: number;
} {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  const m = ((Math.floor(minute) % 60) + 60) % 60;
  const military = `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')} hrs`;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const twelveHour = `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  const digitsSpoken = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const hhStr = String(h).padStart(2, '0');
  const mmStr = String(m).padStart(2, '0');
  const spoken =
    m === 0
      ? `${h < 10 ? `zero ${digitsSpoken[h]}` : hhStr} hundred hours`
      : `${digitsSpoken[Number(hhStr[0])]} ${digitsSpoken[Number(hhStr[1])]} ${digitsSpoken[Number(mmStr[0])]} ${digitsSpoken[Number(mmStr[1])]} hours`;

  const totalUtcMin = ((Math.round(h * 60 + m - utcOffsetHours * 60) % 1440) + 1440) % 1440;
  const zh = Math.floor(totalUtcMin / 60);
  const zm = totalUtcMin % 60;
  const zulu = `${String(zh).padStart(2, '0')}${String(zm).padStart(2, '0')}Z`;

  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const cur = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const julianDayOfYear = Math.floor((cur.getTime() - start.getTime()) / 86400000) + 1;

  return { military, twelveHour, spoken, zulu, julianDayOfYear };
}
