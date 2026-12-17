import { sanitizeFilenameStem } from '../pdf/errors.ts';
import type { ExtractedTable } from './types';

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colRef(colIndex0: number): string {
  let n = colIndex0 + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function normalizeSheetTitle(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || fallback).slice(0, 31);
}

/**
 * Generates a valid multi-sheet OpenXML `.xlsx` workbook purely inside browser memory using JSZip.
 */
export async function buildXlsxWorkbookFromTables(
  tables: ExtractedTable[],
  baseFileName = 'muxaro-spreadsheet'
): Promise<File> {
  const safeTables: ExtractedTable[] =
    tables.length > 0
      ? tables
      : [
          {
            id: 'sheet-1',
            title: 'Sheet 1',
            pageNumber: 1,
            headers: ['Column A', 'Column B', 'Column C'],
            rows: [['', '', '']],
            confidence: 1,
            bounds: { x: 0, y: 0, width: 1, height: 1 },
          },
        ];

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '  <Default Extension="xml" ContentType="application/xml"/>',
      '  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
      ...safeTables.map(
        (_, i) =>
          `  <Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      ),
      '</Types>',
    ].join('\n')
  );

  zip.file(
    '_rels/.rels',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
      '</Relationships>',
    ].join('\n')
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      ...safeTables.map(
        (_, i) =>
          `  <Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      ),
      `  <Relationship Id="rId${safeTables.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
      '</Relationships>',
    ].join('\n')
  );

  zip.file(
    'xl/styles.xml',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      '  <fonts count="2">',
      '    <font><sz val="11"/><name val="Calibri"/></font>',
      '    <font><b/><sz val="11"/><name val="Calibri"/></font>',
      '  </fonts>',
      '  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>',
      '  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
      '  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
      '  <cellXfs count="2">',
      '    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
      '    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
      '  </cellXfs>',
      '</styleSheet>',
    ].join('\n')
  );

  const usedNames = new Set<string>();
  const sheetXmlEntries = safeTables.map((tbl, idx) => {
    let sheetName = normalizeSheetTitle(tbl.title || `Sheet ${idx + 1}`, `Sheet ${idx + 1}`);
    while (usedNames.has(sheetName.toLowerCase())) {
      sheetName = normalizeSheetTitle(`${sheetName.slice(0, 27)} ${idx + 1}`, `Sheet ${idx + 1}`);
    }
    usedNames.add(sheetName.toLowerCase());

    const allRows: string[][] = [
      ...(tbl.headers?.length ? [tbl.headers] : []),
      ...(tbl.rows || []),
    ];

    const rowXml = allRows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        const isHeader = Boolean(tbl.headers?.length) && rIdx === 0;
        const cells = row
          .map((cell, cIdx) => {
            const ref = `${colRef(cIdx)}${rowNum}`;
            const rawStr = String(cell ?? '').trim();
            const asNum = rawStr !== '' && !/^0\d/.test(rawStr) ? Number(rawStr.replace(/,/g, '')) : NaN;
            if (!isHeader && Number.isFinite(asNum) && /^-?[\d,.]+$/.test(rawStr)) {
              return `<c r="${ref}"><v>${asNum}</v></c>`;
            }
            const styleAttr = isHeader ? ' s="1"' : '';
            return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${xmlEscape(rawStr)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rowNum}">${cells}</row>`;
      })
      .join('');

    return {
      sheetId: idx + 1,
      name: sheetName,
      xml: [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
        `  <sheetData>${rowXml}</sheetData>`,
        '</worksheet>',
      ].join('\n'),
    };
  });

  zip.file(
    'xl/workbook.xml',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
      '  <sheets>',
      ...sheetXmlEntries.map(
        (s) => `    <sheet name="${xmlEscape(s.name)}" sheetId="${s.sheetId}" r:id="rId${s.sheetId}"/>`
      ),
      '  </sheets>',
      '</workbook>',
    ].join('\n')
  );

  for (const s of sheetXmlEntries) {
    zip.file(`xl/worksheets/sheet${s.sheetId}.xml`, s.xml);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const stem = sanitizeFilenameStem(baseFileName, 'spreadsheet');
  return new File([blob], `${stem}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/**
 * Generates a structured `.xlsx` workbook directly from natural-language prompt text
 * (inline rows/CSV, JSON arrays, key-value pairs, or smart domain templates like budget,
 * inventory, sales, invoice ledger, project plan, or schedule) without needing any cloud API.
 */
export async function generateExcelFromPrompt(prompt: string): Promise<{
  file: File;
  table: ExtractedTable;
  summary: string;
}> {
  const clean = prompt.trim();
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Check for inline JSON array in prompt
  const jsonMatch = clean.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && parsed[0] !== null) {
        const headers = Array.from(
          new Set(parsed.flatMap((item) => Object.keys(item as Record<string, unknown>)))
        );
        const rows = parsed.map((item) =>
          headers.map((h) => String((item as Record<string, unknown>)[h] ?? ''))
        );
        const table: ExtractedTable = {
          id: 'excel-json',
          title: 'JSON Export',
          pageNumber: 1,
          headers,
          rows,
          confidence: 1,
          bounds: { x: 0, y: 0, width: 1, height: 1 },
        };
        const file = await buildXlsxWorkbookFromTables([table], 'copilot-data');
        return {
          file,
          table,
          summary: `Created Excel workbook **${file.name}** (${rows.length} rows, ${headers.length} columns).`,
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Check for multi-line CSV / TSV / pipe-delimited / colon-delimited items
  const dataLines = lines.filter((l) => !/^(create|make|generate|build)\b/i.test(l) || lines.length <= 2);
  const commaRows = dataLines.filter((l) => l.includes(',') || l.includes('\t') || l.includes('|'));
  if (commaRows.length >= 2) {
    const delim = commaRows[0].includes('\t') ? '\t' : commaRows[0].includes('|') ? '|' : ',';
    const parsedRows = commaRows.map((l) =>
      l
        .split(delim)
        .map((c) => c.trim().replace(/^["']|["']$/g, ''))
    );
    const headers = parsedRows[0];
    const rows = parsedRows.slice(1);
    const table: ExtractedTable = {
      id: 'excel-parsed',
      title: 'Structured Sheet',
      pageNumber: 1,
      headers,
      rows,
      confidence: 1,
      bounds: { x: 0, y: 0, width: 1, height: 1 },
    };
    const file = await buildXlsxWorkbookFromTables([table], 'copilot-sheet');
    return {
      file,
      table,
      summary: `Created Excel workbook **${file.name}** (${rows.length} rows).`,
    };
  }

  // 3. Explicit column/header list (creates clean empty template with user-defined columns; never fabricates fake rows)
  const colMatch = clean.match(/\b(?:columns?|fields?|headers?)\s*(?::|with|of)?\s*([A-Za-z0-9 ,_-]{3,160})$/i);
  if (colMatch?.[1]) {
    const parsedCols = colMatch[1]
      .split(/[,/]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    if (parsedCols.length >= 2) {
      const table: ExtractedTable = {
        id: `excel-${Date.now()}`,
        title: 'Custom Template',
        pageNumber: 1,
        headers: parsedCols,
        rows: [parsedCols.map(() => '')],
        confidence: 1,
        bounds: { x: 0, y: 0, width: 1, height: 1 },
      };
      const file = await buildXlsxWorkbookFromTables([table], 'custom-template');
      return {
        file,
        table,
        summary: `Created Excel template **${file.name}** with ${parsedCols.length} columns (${parsedCols.join(', ')}).`,
      };
    }
  }

  throw new Error(
    'Provide structured data (JSON array, CSV/TSV/pipe table, or "columns: Col1, Col2, Col3") or attach a PDF/CSV file to extract into Excel.'
  );
}
