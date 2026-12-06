import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PageSizes } from 'pdf-lib';
import {
  applyBatesNumberingPdf,
  imposeNUpPdf,
  imposeBookletPdf,
  interleaveFrontBackPdfs,
  extractOddOrEvenPdfPages,
  resizePdfPagesToStandard,
  addBindingMarginsToPdf,
  analyzePdfDeepMetadata,
  convertPdfTextToSemanticHtml,
  parsePageNumbersList,
  countPdfWordsPerPage,
} from '../pdf/pdf-imposition-ext.ts';
import { renderExtendedBusinessDocPdf, BUSINESS_DOC_EXT_TITLES } from '../pdf/business-docs-ext.ts';
import {
  markdownToSanitizedHtml,
  formatMarkdownDocument,
  extractMarkdownToc,
  redactPiiInText,
  generate30FancyTextStyles,
  fancyUnicodeToPlainText,
  findDuplicateWordsAndPhrases,
} from '../text/markdown-tools.ts';
import {
  computeCompoundInterest,
  computeCagr,
  computeLoanEmi,
  amountToChequeWords,
  integerToRoman,
  solveQuadraticEquation,
  evaluateScientificExpression,
  computeWorkingBusinessDays,
  computeBmiAndTdee,
  computeVatTax,
  computeStackedDiscount,
  computeFractionMath,
  computeGcdAndLcm,
  analyzePrimeNumber,
  computeBigFactorial,
  computeRunningPace,
  convertExtendedUnit,
  CALC_TOOL_SPECS,
} from '../calculators/calc-engines.ts';

async function makeSamplePdf(pageCount) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    const p = doc.addPage(PageSizes.Letter);
    p.drawText(`Page ${i + 1}`, { x: 50, y: 700, size: 18 });
  }
  return doc.save();
}

test('pdf-imposition-ext: Bates, N-up, Booklet, Interleave, Odd/Even, Resize, Margins & Metadata', async () => {
  const pdf6 = await makeSamplePdf(6);
  const bates = await applyBatesNumberingPdf(pdf6, { prefix: 'CASE-', startNumber: 1 });
  assert.equal((await PDFDocument.load(bates)).getPageCount(), 6);

  const nup4 = await imposeNUpPdf(pdf6, 4);
  assert.equal((await PDFDocument.load(nup4)).getPageCount(), 2);

  const booklet = await imposeBookletPdf(pdf6);
  assert.equal((await PDFDocument.load(booklet)).getPageCount(), 4);

  const odd = await extractOddOrEvenPdfPages(pdf6, 'odd');
  const even = await extractOddOrEvenPdfPages(pdf6, 'even');
  assert.equal((await PDFDocument.load(odd)).getPageCount(), 3);
  assert.equal((await PDFDocument.load(even)).getPageCount(), 3);

  const interleaved = await interleaveFrontBackPdfs(odd, even, false);
  assert.equal((await PDFDocument.load(interleaved)).getPageCount(), 6);

  const resizedA4 = await resizePdfPagesToStandard(pdf6, 'A4');
  const report = await analyzePdfDeepMetadata(await addBindingMarginsToPdf(resizedA4, 36));
  assert.equal(report.pageCount, 6);
  assert.ok(report.pages[0].widthPt > 660);

  const html = convertPdfTextToSemanticHtml(['Heading\n\nBody text line.'], 'Doc');
  assert.ok(html.includes('<section data-page="1">'));
  assert.deepEqual(parsePageNumbersList('1, 3-5', 6), [1, 3, 4, 5]);
  assert.equal(countPdfWordsPerPage(['hello world', 'foo bar baz']).totalWords, 5);
});

test('business-docs-ext: all 7 business PDF templates render valid PDF bytes', async () => {
  const kinds = Object.keys(BUSINESS_DOC_EXT_TITLES);
  assert.equal(kinds.length, 7);
  for (const kind of kinds) {
    const pdfBytes = await renderExtendedBusinessDocPdf({
      kind,
      docNumber: '2026-001',
      issueDate: '2026-12-04',
      fromName: 'MUXARO LLC',
      fromDetails: 'ops@muxaro.app',
      toName: 'Acme Corp',
      toDetails: 'billing@acme.example',
      currencySymbol: '$',
      taxPct: 10,
      notes: 'Thank you for your business.',
      items: [{ description: 'Design Consultation', quantity: 5, unitPrice: 120 }],
    });
    assert.equal(String.fromCharCode(...pdfBytes.slice(0, 5)), '%PDF-');
  }
});

test('markdown-tools: MD HTML sanitize, TOC, PII redact, duplicates & 30 fancy styles', () => {
  const html = markdownToSanitizedHtml('# Hello World\n<script>evil()</script>\n- Item 1');
  assert.ok(html.includes('<h1 id="hello-world">Hello World</h1>'));
  assert.ok(!html.includes('<script>'));

  const toc = extractMarkdownToc('# Intro\n## Setup\n## Setup');
  assert.equal(toc[2].anchor, 'setup-1');

  const red = redactPiiInText('Contact a@b.com or +1-555-234-5678 from 10.0.0.1');
  assert.equal(red.redactionCount, 3);

  const dup = findDuplicateWordsAndPhrases('the the quick fox and quick fox saw');
  assert.equal(dup.adjacentDoubles[0].word, 'the');

  const styles = generate30FancyTextStyles('Muxaro');
  assert.equal(styles.length, 30);
  const plain = fancyUnicodeToPlainText(styles[0].output);
  assert.equal(plain, 'Muxaro');
  assert.equal(formatMarkdownDocument('#Title\n* item 1\n\n\n\nend'), '# Title\n- item 1\n\nend\n');
});

test('calc-engines: finance, scientific parser, quadratic complex, working days, cheque words & BMI', () => {
  assert.ok(CALC_TOOL_SPECS.length >= 65);
  const ci = computeCompoundInterest(1000, 100, 12, 1, 12);
  assert.ok(ci.finalBalance > 2300);

  assert.ok(Math.abs(computeCagr(100, 200, 5) - 14.87) < 0.05);
  const emi = computeLoanEmi(10000, 12, 12);
  assert.ok(emi.monthlyPayment > 880 && emi.monthlyPayment < 890);

  assert.equal(amountToChequeWords(1250.5), 'One Thousand Two Hundred Fifty Dollars and Fifty Cents Only');
  assert.equal(integerToRoman(2026), 'MMXXVI');

  const quad = solveQuadraticEquation(1, 0, 4);
  assert.equal(quad.kind, 'complex');
  assert.ok(quad.roots[0].includes('2.0000i'));

  assert.equal(evaluateScientificExpression('2 + 3 * 4^2 - 4!'), 2 + 3 * 16 - 24);
  assert.ok(Math.abs(evaluateScientificExpression('sin(0) + log(100)') - 2) < 1e-6);

  const work = computeWorkingBusinessDays('2026-12-07', '2026-12-13'); // Mon..Sun = 5 workdays
  assert.equal(work.workingDays, 5);
  assert.equal(work.weekendDays, 2);

  const health = computeBmiAndTdee({ weightKg: 70, heightCm: 175, ageYears: 30, sex: 'male', activityFactor: 1.55 });
  assert.equal(health.bmi, 22.9);
  assert.equal(health.category, 'Healthy weight');

  assert.equal(computeVatTax(100, 20, false).gross, 120);
  assert.equal(computeVatTax(120, 20, true).net, 100);
  assert.equal(computeStackedDiscount(100, 20, 10).finalPrice, 72);
  assert.deepEqual(computeFractionMath(1, 2, 1, 3, '+'), { numerator: 5, denominator: 6, decimal: 0.83333 });
  assert.deepEqual(computeGcdAndLcm(12, 18), { gcd: 6, lcm: 36 });
  assert.equal(analyzePrimeNumber(17).isPrime, true);
  assert.equal(analyzePrimeNumber(18).nextPrime, 19);
  assert.equal(computeBigFactorial(5).valueStr, '120');
  assert.equal(computeRunningPace(10, 50).minPerKmLabel, '5:00 /km');
  assert.equal(convertExtendedUnit(1, 'length', 'km', 'm'), 1000);
  assert.equal(convertExtendedUnit(100, 'temperature', 'C', 'F'), 212);
});
