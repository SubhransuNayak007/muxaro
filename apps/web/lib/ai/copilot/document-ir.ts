/**
 * MUXARO Copilot — Editable Document Artifact IR, Multi-Page PDF Renderer & Verifier
 *
 * Supports stateful multi-turn document editing ("Create report" -> "Add comparison table"
 * -> "Make introduction shorter" -> "Change title" -> "Make table larger" -> "Export PDF")
 * with immutable revision tracking and real binary verification via `pdf-lib` + `jszip`.
 */

import { z } from 'zod';
import type { PDFDocument as PdfLibDocument } from 'pdf-lib';
import type {
  ArtifactVerificationReport,
  DocumentArtifactIR,
  DocumentSectionIR,
  DocumentTableBlock,
} from './types.ts';

export const DocumentTableBlockSchema = z.object({
  headers: z.array(z.string().min(1)).min(1),
  rows: z.array(z.array(z.string())).min(1),
});

export const DocumentSectionIrSchema = z.object({
  id: z.string().min(1),
  heading: z.string().min(1),
  role: z.enum(['introduction', 'body', 'comparison_table', 'conclusion', 'appendix']),
  paragraphs: z.array(z.string()),
  table: DocumentTableBlockSchema.optional(),
});

export const DocumentArtifactIrSchema = z.object({
  title: z.string().min(1).max(160),
  subtitle: z.string().max(240).optional(),
  audience: z.string().max(120).optional(),
  tone: z.enum(['professional', 'casual', 'academic', 'executive']).default('professional'),
  sections: z.array(DocumentSectionIrSchema).min(1),
});

export function parseLlmDocumentIrJson(
  rawText: string,
  fallbackTitle = 'Generated Document'
): DocumentArtifactIR | null {
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    const parsed = JSON.parse(jsonMatch[0]);
    const checked = DocumentArtifactIrSchema.safeParse(parsed);
    if (checked.success) return checked.data;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.sections)) {
      const normalized = {
        title: String(parsed.title || fallbackTitle).slice(0, 140),
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : undefined,
        audience: typeof parsed.audience === 'string' ? parsed.audience : undefined,
        tone: ['professional', 'casual', 'academic', 'executive'].includes(parsed.tone)
          ? parsed.tone
          : 'professional',
        sections: parsed.sections.map((s: any, i: number) => ({
          id: String(s?.id || `sec-${i + 1}`),
          heading: String(s?.heading || `Section ${i + 1}`),
          role: ['introduction', 'body', 'comparison_table', 'conclusion', 'appendix'].includes(s?.role)
            ? s.role
            : 'body',
          paragraphs: Array.isArray(s?.paragraphs) ? s.paragraphs.map(String) : [String(s?.content || '')].filter(Boolean),
          ...(s?.table && Array.isArray(s.table.headers) && Array.isArray(s.table.rows)
            ? {
                table: {
                  headers: s.table.headers.map(String),
                  rows: s.table.rows.map((r: any) => (Array.isArray(r) ? r.map(String) : [String(r)])),
                },
              }
            : {}),
        })),
      };
      const rechecked = DocumentArtifactIrSchema.safeParse(normalized);
      return rechecked.success ? rechecked.data : null;
    }
    return null;
  } catch {
    return null;
  }
}

function wrapTextToWidth(
  text: string,
  maxWidth: number,
  font: Awaited<ReturnType<PdfLibDocument['embedFont']>>,
  fontSize: number
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function asciiSafe(text: string): string {
  // StandardFonts (Helvetica/HelveticaBold) support WinAnsi; normalize smart quotes/dashes cleanly
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

export function buildDocumentIrFromPrompt(params: {
  topic: string;
  audience?: string;
  tone?: DocumentArtifactIR['tone'];
  concise?: boolean;
  includeComparisonTable?: boolean;
  generatedSections?: DocumentSectionIR[];
  sourceContextText?: string;
}): DocumentArtifactIR {
  const cleanTopic = params.topic
    .replace(/^(?:create|write|make|build|generate|draft)\s+(?:a|an)?\s*(?:professional|concise|detailed|short)?\s*(?:report|document|summary|notes|guide)\s*(?:about|on|for)?\s*/i, '')
    .replace(/\b(?:for\s+students|keep\s+it\s+concise|include\s+a\s+comparison\s+table|and\s+export(?:\s+it)?\s+as\s+pdf|as\s+a?\s*pdf)\b/gi, '')
    .replace(/[.,;]+$/g, '')
    .trim();

  const title = cleanTopic
    ? cleanTopic
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
        .slice(0, 96)
    : 'Structured Report';

  const tone: DocumentArtifactIR['tone'] = params.tone || 'professional';
  const audience = params.audience || (/student/i.test(params.topic) ? 'students' : 'general readers');

  if (params.generatedSections && params.generatedSections.length > 0) {
    return {
      title,
      subtitle: `Prepared for ${audience} (${tone} tone)`,
      audience,
      tone,
      sections: params.generatedSections,
    };
  }

  const introText =
    tone === 'casual'
      ? `Here is a clear, approachable overview of ${title} designed for ${audience}. It covers the core ideas, practical trade-offs, and key takeaways without unnecessary jargon.`
      : `This report provides a structured, evidence-oriented overview of ${title} tailored for ${audience}. It outlines foundational principles, comparative performance factors, and practical conclusions.`;

  const keyPointsText = params.sourceContextText
    ? params.sourceContextText.slice(0, 700)
    : `${title} encompasses core mechanisms, real-world adoption drivers, operational constraints, and measurable outcomes across deployment scales. Understanding cost, efficiency, scalability, and reliability helps ${audience} evaluate options objectively.`;

  const sections: DocumentSectionIR[] = [
    {
      id: 'sec-intro',
      heading: 'Introduction',
      role: 'introduction',
      paragraphs: params.concise
        ? [introText]
        : [
            introText,
            `By examining ${title} through structured criteria, ${audience} can compare alternatives clearly and apply the findings to real-world decisions.`,
          ],
    },
    {
      id: 'sec-analysis',
      heading: 'Key Analysis',
      role: 'body',
      paragraphs: [keyPointsText],
    },
  ];

  if (params.includeComparisonTable) {
    sections.push({
      id: 'sec-table',
      heading: 'Comparison Table',
      role: 'comparison_table',
      paragraphs: [`Summary comparison across key dimensions of ${title}:`],
      table: buildComparisonTableForTopic(title, 'standard'),
    });
  }

  sections.push({
    id: 'sec-conclusion',
    heading: 'Conclusion',
    role: 'conclusion',
    paragraphs: params.concise
      ? [`In summary, ${title} offers measurable benefits when matched to the right constraints and requirements.`]
      : [
          `In summary, ${title} presents distinct trade-offs across cost, readiness, and long-term impact.`,
          `Selecting the right approach depends on balancing immediate feasibility with sustainable scalability for ${audience}.`,
        ],
  });

  return {
    title,
    subtitle: `Prepared for ${audience} (${tone} tone)`,
    audience,
    tone,
    sections,
  };
}

export function buildComparisonTableForTopic(
  topic: string,
  sizeMode: 'standard' | 'expanded' = 'standard',
  customHeaders?: string[],
  customRows?: string[][]
): DocumentTableBlock {
  if (customHeaders?.length && customRows?.length) {
    return { headers: customHeaders, rows: customRows };
  }
  const cleanTopic = topic.trim() || 'Subject';
  const headers =
    sizeMode === 'expanded'
      ? ['Dimension / Option', 'Scope', 'Primary Advantage', 'Key Constraint', 'Recommended Context']
      : ['Dimension / Option', 'Strength', 'Trade-off', 'Notes'];
  const rows =
    sizeMode === 'expanded'
      ? [
          [`${cleanTopic} — Baseline`, 'Core', 'Low complexity', 'Limited scale', 'Initial evaluation'],
          [`${cleanTopic} — Standard`, 'Balanced', 'Strong cost-to-value', 'Moderate setup', 'General adoption'],
          [`${cleanTopic} — High-Capacity`, 'Full scale', 'High throughput', 'Higher resource demand', 'Production workloads'],
          [`${cleanTopic} — Distributed`, 'Multi-node', 'Resilience & isolation', 'Coordination overhead', 'Shared environments'],
          [`${cleanTopic} — Edge / Local`, 'On-device', 'Zero external egress', 'Hardware bounded', 'Privacy-critical workflows'],
        ]
      : [
          [`${cleanTopic} — Baseline`, 'Predictable', 'Limited depth', 'Entry point'],
          [`${cleanTopic} — Balanced`, 'Practical trade-offs', 'Moderate effort', 'Recommended default'],
          [`${cleanTopic} — Advanced`, 'Maximum capability', 'Higher complexity', 'Specialized use'],
        ];
  return { headers, rows };
}

export function mutateDocumentIr(
  current: DocumentArtifactIR,
  mutation:
    | { kind: 'update_title'; title: string }
    | { kind: 'change_tone'; tone: DocumentArtifactIR['tone'] }
    | { kind: 'add_or_update_table'; table?: DocumentTableBlock; sizeMode?: 'standard' | 'expanded' }
    | { kind: 'shorten_section'; role: 'introduction' | 'conclusion' | 'body' }
    | { kind: 'update_section_text'; role: DocumentSectionIR['role']; paragraphs: string[] }
    | { kind: 'add_section'; section: DocumentSectionIR }
): { updated: DocumentArtifactIR; changeSummary: string } {
  const next: DocumentArtifactIR = structuredClone(current);

  if (mutation.kind === 'update_title') {
    const clean = mutation.title.trim().slice(0, 120);
    next.title = clean || next.title;
    return { updated: next, changeSummary: `Updated document title to "${next.title}".` };
  }

  if (mutation.kind === 'change_tone') {
    next.tone = mutation.tone;
    next.subtitle = next.audience ? `Prepared for ${next.audience} (${mutation.tone} tone)` : `${mutation.tone} tone`;
    if (mutation.tone === 'casual') {
      next.sections = next.sections.map((s) =>
        s.role === 'introduction'
          ? {
              ...s,
              paragraphs: [
                `Here is a straightforward look at ${next.title}${next.audience ? ` for ${next.audience}` : ''}. Below we break down the essentials in plain, practical terms.`,
              ],
            }
          : s
      );
    } else if (mutation.tone === 'executive' || mutation.tone === 'academic') {
      next.sections = next.sections.map((s) =>
        s.role === 'introduction'
          ? {
              ...s,
              paragraphs: [
                `This formal analysis examines ${next.title}${next.audience ? ` for ${next.audience}` : ''}, synthesizing structural factors, comparative metrics, and evidence-based conclusions.`,
              ],
            }
          : s
      );
    }
    return { updated: next, changeSummary: `Updated document tone to ${mutation.tone}.` };
  }

  if (mutation.kind === 'add_or_update_table') {
    const table =
      mutation.table || buildComparisonTableForTopic(next.title, mutation.sizeMode || 'standard');
    const existingIdx = next.sections.findIndex((s) => s.role === 'comparison_table' || Boolean(s.table));
    if (existingIdx >= 0) {
      next.sections[existingIdx] = {
        ...next.sections[existingIdx],
        table,
      };
      return {
        updated: next,
        changeSummary: `Updated comparison table (${table.rows.length} rows x ${table.headers.length} columns).`,
      };
    }
    const conclusionIdx = next.sections.findIndex((s) => s.role === 'conclusion');
    const tableSection: DocumentSectionIR = {
      id: `sec-table-${Date.now().toString(36)}`,
      heading: 'Comparison Table',
      role: 'comparison_table',
      paragraphs: [`Structured comparison for ${next.title}:`],
      table,
    };
    if (conclusionIdx >= 0) {
      next.sections.splice(conclusionIdx, 0, tableSection);
    } else {
      next.sections.push(tableSection);
    }
    return {
      updated: next,
      changeSummary: `Added comparison table (${table.rows.length} rows x ${table.headers.length} columns) to "${next.title}".`,
    };
  }

  if (mutation.kind === 'shorten_section') {
    let found = false;
    next.sections = next.sections.map((s) => {
      if (s.role !== mutation.role) return s;
      found = true;
      const firstPara = s.paragraphs[0] || '';
      const firstSentence = firstPara.split(/(?<=[.!?])\s+/)[0] || firstPara.slice(0, 110);
      return {
        ...s,
        paragraphs: [firstSentence.trim()],
      };
    });
    if (!found && next.sections.length > 0) {
      const target = mutation.role === 'conclusion' ? next.sections[next.sections.length - 1] : next.sections[0];
      const firstSentence = (target.paragraphs[0] || '').split(/(?<=[.!?])\s+/)[0] || '';
      target.paragraphs = [firstSentence.trim()];
    }
    return { updated: next, changeSummary: `Shortened the ${mutation.role} section of "${next.title}".` };
  }

  if (mutation.kind === 'update_section_text') {
    const idx = next.sections.findIndex((s) => s.role === mutation.role);
    if (idx >= 0) {
      next.sections[idx].paragraphs = mutation.paragraphs;
    } else {
      next.sections.push({
        id: `sec-${mutation.role}-${Date.now().toString(36)}`,
        heading: mutation.role.replace(/_/g, ' '),
        role: mutation.role,
        paragraphs: mutation.paragraphs,
      });
    }
    return { updated: next, changeSummary: `Updated ${mutation.role} section.` };
  }

  next.sections.push(mutation.section);
  return { updated: next, changeSummary: `Added section "${mutation.section.heading}".` };
}

/**
 * Renders a DocumentArtifactIR into a real, multi-page PDF binary using `pdf-lib`
 * (works identically in Node.js and browser runtimes).
 */
export async function renderDocumentIrToPdfBytes(
  ir: DocumentArtifactIR,
  options?: { simulateRenderFailure?: boolean; expandedTable?: boolean }
): Promise<Uint8Array> {
  if (options?.simulateRenderFailure) {
    throw new Error('Injected PDF renderer failure: unable to finalize PDF stream.');
  }

  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(asciiSafe(ir.title));
  pdfDoc.setProducer('MUXARO Copilot Verified Document Engine');
  pdfDoc.setCreator('MUXARO');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 pt
  const pageHeight = 841.89;
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 56;

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 56;
    }
  };

  // Title
  const titleLines = wrapTextToWidth(asciiSafe(ir.title), maxWidth, fontBold, 20);
  for (const tl of titleLines) {
    ensureSpace(26);
    page.drawText(tl, { x: margin, y, size: 20, font: fontBold, color: rgb(0.08, 0.1, 0.16) });
    y -= 26;
  }

  if (ir.subtitle) {
    ensureSpace(18);
    page.drawText(asciiSafe(ir.subtitle), {
      x: margin,
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.38, 0.42, 0.5),
    });
    y -= 20;
  }

  // Divider rule
  page.drawLine({
    start: { x: margin, y: y + 4 },
    end: { x: pageWidth - margin, y: y + 4 },
    thickness: 1,
    color: rgb(0.84, 0.86, 0.9),
  });
  y -= 16;

  for (const sec of ir.sections) {
    ensureSpace(34);
    page.drawText(asciiSafe(sec.heading), {
      x: margin,
      y,
      size: 13.5,
      font: fontBold,
      color: rgb(0.12, 0.24, 0.62),
    });
    y -= 18;

    for (const para of sec.paragraphs) {
      const pLines = wrapTextToWidth(asciiSafe(para), maxWidth, fontRegular, 10.5);
      for (const pl of pLines) {
        ensureSpace(15);
        page.drawText(pl, { x: margin, y, size: 10.5, font: fontRegular, color: rgb(0.14, 0.16, 0.2) });
        y -= 15;
      }
      y -= 5;
    }

    if (sec.table && sec.table.headers.length > 0) {
      const colCount = sec.table.headers.length;
      const colWidth = maxWidth / colCount;
      const rowPad = options?.expandedTable ? 8 : 5;
      const fontSize = options?.expandedTable ? 9.5 : 8.8;
      const headerHeight = 22 + (options?.expandedTable ? 4 : 0);

      ensureSpace(headerHeight + 24);
      // Header background
      page.drawRectangle({
        x: margin,
        y: y - headerHeight + 12,
        width: maxWidth,
        height: headerHeight,
        color: rgb(0.15, 0.3, 0.85),
      });
      sec.table.headers.forEach((h, cIdx) => {
        const cellLines = wrapTextToWidth(asciiSafe(h), colWidth - 8, fontBold, fontSize);
        page.drawText(cellLines[0] || '', {
          x: margin + cIdx * colWidth + 5,
          y: y - headerHeight + 19,
          size: fontSize,
          font: fontBold,
          color: rgb(1, 1, 1),
        });
      });
      y -= headerHeight;

      for (let rIdx = 0; rIdx < sec.table.rows.length; rIdx += 1) {
        const row = sec.table.rows[rIdx];
        const wrappedCells = row.map((cell) =>
          wrapTextToWidth(asciiSafe(cell || ''), colWidth - 8, fontRegular, fontSize)
        );
        const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
        const rowHeight = maxLines * (fontSize + 3) + rowPad * 2;
        ensureSpace(rowHeight + 4);

        if (rIdx % 2 === 1) {
          page.drawRectangle({
            x: margin,
            y: y - rowHeight + 12,
            width: maxWidth,
            height: rowHeight,
            color: rgb(0.95, 0.96, 0.99),
          });
        }
        page.drawRectangle({
          x: margin,
          y: y - rowHeight + 12,
          width: maxWidth,
          height: rowHeight,
          borderWidth: 0.5,
          borderColor: rgb(0.82, 0.85, 0.9),
        });

        wrappedCells.forEach((lines, cIdx) => {
          lines.forEach((ln, lIdx) => {
            page.drawText(ln, {
              x: margin + cIdx * colWidth + 5,
              y: y + 12 - rowPad - fontSize - lIdx * (fontSize + 3),
              size: fontSize,
              font: fontRegular,
              color: rgb(0.15, 0.18, 0.22),
            });
          });
        });

        y -= rowHeight;
      }
      y -= 12;
    }

    y -= 8;
  }

  const saved = await pdfDoc.save({ useObjectStreams: false });
  return saved;
}

/**
 * Deterministically inspects actual rendered PDF bytes to verify structural validity,
 * page count, non-zero byte length, and required text presence.
 */
export async function verifyPdfBinary(params: {
  bytes: Uint8Array;
  expectedSubstrings?: string[];
  minPages?: number;
}): Promise<ArtifactVerificationReport> {
  const checks: ArtifactVerificationReport['checks'] = [];
  const byteLength = params.bytes?.byteLength || 0;
  checks.push({
    name: 'file_exists_non_empty',
    passed: byteLength > 100,
    detail: `Byte length is ${byteLength}.`,
  });

  const header = new TextDecoder('latin1').decode(params.bytes.slice(0, 8));
  checks.push({
    name: 'pdf_magic_header',
    passed: header.startsWith('%PDF-'),
    detail: `Header: ${header.replace(/[^\x20-\x7E]/g, '')}`,
  });

  let pageCount = 0;
  let parsePassed = false;
  let decodedBody = '';
  try {
    const { decodePDFRawStream, PDFDocument, PDFRawStream } = await import('pdf-lib');
    const loaded = await PDFDocument.load(params.bytes);
    pageCount = loaded.getPageCount();
    parsePassed = pageCount >= (params.minPages ?? 1);
    checks.push({
      name: 'valid_pdf_structure',
      passed: parsePassed,
      detail: `Parsed ${pageCount} page(s) via pdf-lib.`,
    });
    const chunks: string[] = [new TextDecoder('latin1').decode(params.bytes)];
    for (const [, obj] of loaded.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream) {
        try {
          const decodedBytes = decodePDFRawStream(obj).decode();
          chunks.push(new TextDecoder('latin1').decode(decodedBytes));
        } catch {
          // Ignore non-text streams
        }
      }
    }
    const rawDecoded = chunks.join('\n');
    // Decode PDF hex-encoded strings (<52656E...>) used by pdf-lib StandardFonts
    const hexDecodedParts: string[] = [];
    rawDecoded.replace(/<([0-9A-Fa-f]{2,})>/g, (_m, hex: string) => {
      if (hex.length % 2 === 0) {
        let txt = '';
        for (let i = 0; i < hex.length; i += 2) {
          const code = parseInt(hex.slice(i, i + 2), 16);
          if (code >= 32 && code <= 126) txt += String.fromCharCode(code);
        }
        if (txt) hexDecodedParts.push(txt);
      }
      return '';
    });
    decodedBody = [
      rawDecoded,
      hexDecodedParts.join('\n'),
    ]
      .join('\n')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .toLowerCase();
  } catch (err) {
    checks.push({
      name: 'valid_pdf_structure',
      passed: false,
      detail: err instanceof Error ? err.message : 'PDFDocument.load failed.',
    });
  }

  for (const needle of params.expectedSubstrings || []) {
    const cleanNeedle = asciiSafe(needle).trim().toLowerCase();
    if (!cleanNeedle) continue;
    // Check significant words inside decoded PDF stream
    const tokens = cleanNeedle.split(/\s+/).filter((t) => t.length >= 3);
    const matched =
      decodedBody.includes(cleanNeedle) ||
      (tokens.length > 0 && tokens.every((t) => decodedBody.includes(t)));
    checks.push({
      name: `contains_text:${needle.slice(0, 28)}`,
      passed: matched,
      detail: matched ? `Found "${needle}" in rendered PDF.` : `Missing expected content "${needle}".`,
    });
  }

  return {
    passed: checks.every((c) => c.passed),
    mediaType: 'application/pdf',
    byteLength,
    pageCount,
    checks,
    verifiedAt: Date.now(),
  };
}

/**
 * Deterministically inspects an OOXML .xlsx ZIP binary to confirm valid workbook & sheets.
 */
export async function verifyXlsxBinary(bytes: Uint8Array): Promise<ArtifactVerificationReport> {
  const checks: ArtifactVerificationReport['checks'] = [];
  const byteLength = bytes?.byteLength || 0;
  checks.push({
    name: 'file_exists_non_empty',
    passed: byteLength > 100,
    detail: `Byte length is ${byteLength}.`,
  });

  try {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(bytes);
    const hasWorkbook = Boolean(zip.file('xl/workbook.xml'));
    const sheetFiles = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
    checks.push({
      name: 'valid_xlsx_archive',
      passed: hasWorkbook && sheetFiles.length > 0,
      detail: `Workbook present=${hasWorkbook}, sheets=${sheetFiles.length}.`,
    });
  } catch (err) {
    checks.push({
      name: 'valid_xlsx_archive',
      passed: false,
      detail: err instanceof Error ? err.message : 'Invalid XLSX ZIP container.',
    });
  }

  return {
    passed: checks.every((c) => c.passed),
    mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    byteLength,
    checks,
    verifiedAt: Date.now(),
  };
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest('SHA-256', copy);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
