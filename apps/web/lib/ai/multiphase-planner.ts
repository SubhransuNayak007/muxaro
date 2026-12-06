import { planRecipeFromPrompt } from './recipe-planner.ts';
import type { AgentRecipeStep } from './types.ts';

export type OfflinePhaseActionKind =
  | 'excel_generate'
  | 'pdf_to_excel'
  | 'pdf_generate'
  | 'images_to_pdf'
  | 'docx_to_pdf'
  | 'pptx_to_pdf'
  | 'pdf_recipe'
  | 'open_tool';

export interface OfflinePhasePlanStep {
  id: string;
  phaseLabel: string;
  title: string;
  detail: string;
  action: OfflinePhaseActionKind;
  href?: string;
  recipeSteps?: AgentRecipeStep[];
}

export interface OfflineMultiPhasePlan {
  title: string;
  summary: string;
  requiresAllow: boolean;
  steps: OfflinePhasePlanStep[];
  targetHref?: string;
  targetLabel?: string;
}

export interface MatchedStudioTool {
  title: string;
  href: string;
  domain: 'pdf' | 'image' | 'video' | 'audio' | 'data' | 'dev';
  description: string;
}

const STUDIO_TOOL_RULES: Array<{ pattern: RegExp; tool: MatchedStudioTool }> = [
  {
    pattern: /\b(pdf\s*(?:to|into|->)\s*(?:excel|xlsx|spreadsheet)|convert\b.*\bpdf\b.*\b(?:excel|xlsx))\b/i,
    tool: {
      title: 'PDF to Excel',
      href: '/tools/pdf/pdf-to-excel',
      domain: 'pdf',
      description: 'Extract tables from PDF pages into downloadable .xlsx spreadsheets.',
    },
  },
  {
    pattern: /\b((?:excel|xlsx|xls|csv)\s*(?:to|into|->)\s*pdf)\b/i,
    tool: {
      title: 'Excel to PDF',
      href: '/tools/pdf/excel-to-pdf',
      domain: 'pdf',
      description: 'Convert spreadsheet sheets cleanly into formatted PDF pages.',
    },
  },
  {
    pattern: /\b((?:word|docx?)\s*(?:to|into|->)\s*pdf)\b/i,
    tool: {
      title: 'Word to PDF',
      href: '/tools/pdf/word-to-pdf',
      domain: 'pdf',
      description: 'Convert Word (.docx) documents into print-ready PDF offline.',
    },
  },
  {
    pattern: /\b(pdf\s*(?:to|into|->)\s*(?:word|docx?))\b/i,
    tool: {
      title: 'PDF to Word',
      href: '/tools/pdf/pdf-to-word',
      domain: 'pdf',
      description: 'Convert PDF pages into editable Word (.docx) documents.',
    },
  },
  {
    pattern: /\b((?:ppt|pptx|powerpoint)\s*(?:to|into|->)\s*pdf)\b/i,
    tool: {
      title: 'PowerPoint to PDF',
      href: '/tools/pdf/powerpoint-to-pdf',
      domain: 'pdf',
      description: 'Convert presentation slides (.pptx) into PDF.',
    },
  },
  {
    pattern: /\b(pdf\s*(?:to|into|->)\s*(?:ppt|pptx|powerpoint|slides))\b/i,
    tool: {
      title: 'PDF to PowerPoint',
      href: '/tools/pdf/pdf-to-pptx',
      domain: 'pdf',
      description: 'Convert PDF pages into presentation slides (.pptx).',
    },
  },
  {
    pattern: /\b(pdf\s*(?:to|into|->)\s*(?:md|markdown))\b/i,
    tool: {
      title: 'PDF to Markdown',
      href: '/tools/pdf/pdf-to-markdown',
      domain: 'pdf',
      description: 'Convert PDF content into clean Markdown text.',
    },
  },
  {
    pattern: /\b(pdf\s*(?:to|into|->)\s*(?:jpg|jpeg|png|images?|photos?))\b/i,
    tool: {
      title: 'PDF to Images',
      href: '/tools/pdf/pdf-to-jpg',
      domain: 'pdf',
      description: 'Render every PDF page as crisp JPG or PNG images.',
    },
  },
  {
    pattern: /\b((?:jpg|jpeg|png|webp|images?|photos?)\s*(?:to|into|->)\s*pdf)\b/i,
    tool: {
      title: 'Images to PDF',
      href: '/tools/pdf/image-to-pdf',
      domain: 'pdf',
      description: 'Combine JPG, PNG, or WebP images into a clean PDF.',
    },
  },
  {
    pattern: /\b(html\s*(?:to|into|->)\s*pdf)\b/i,
    tool: {
      title: 'HTML to PDF',
      href: '/tools/pdf/html-to-pdf',
      domain: 'pdf',
      description: 'Render HTML pages or snippets cleanly into PDF.',
    },
  },
  {
    pattern: /\b(sign\s*pdf|signature\s*pdf|add\s*signature)\b/i,
    tool: {
      title: 'Sign PDF',
      href: '/tools/pdf/sign',
      domain: 'pdf',
      description: 'Place handwritten or typed signatures directly onto PDF pages.',
    },
  },
  {
    pattern: /\b(merge\s*pdf|combine\s*pdfs?)\b/i,
    tool: {
      title: 'Merge PDF',
      href: '/tools/pdf/merge',
      domain: 'pdf',
      description: 'Combine multiple PDF documents in custom order.',
    },
  },
  {
    pattern: /\b(split\s*pdf|extract\s*pages\s*from\s*pdf)\b/i,
    tool: {
      title: 'Split PDF',
      href: '/tools/pdf/split',
      domain: 'pdf',
      description: 'Split a PDF by page ranges or extract single pages.',
    },
  },
  {
    pattern: /\b(edit\s*pdf|annotate\s*pdf)\b/i,
    tool: {
      title: 'Edit PDF',
      href: '/tools/pdf/edit',
      domain: 'pdf',
      description: 'Add text, highlights, shapes, or drawings to PDF pages.',
    },
  },
  {
    pattern: /\b(compress\s*image|shrink\s*image|optimize\s*image)\b/i,
    tool: {
      title: 'Compress Image',
      href: '/tools/image/compress',
      domain: 'image',
      description: 'Reduce image file size cleanly offline.',
    },
  },
  {
    pattern: /\b(resize\s*image)\b/i,
    tool: {
      title: 'Resize Image',
      href: '/tools/image/resize',
      domain: 'image',
      description: 'Resize image width and height locally.',
    },
  },
  {
    pattern: /\b(remove\s*background|transparent\s*background|cutout)\b/i,
    tool: {
      title: 'Remove Background',
      href: '/tools/image/background-remove',
      domain: 'image',
      description: 'Remove image backgrounds locally in the browser.',
    },
  },
  {
    pattern: /\b(convert\s*image|png\s*to\s*jpg|jpg\s*to\s*png|webp\s*to\s*png|heic\s*to\s*jpg)\b/i,
    tool: {
      title: 'Convert Image',
      href: '/tools/image/convert',
      domain: 'image',
      description: 'Convert between PNG, JPG, WebP, and AVIF.',
    },
  },
];

export function matchStudioToolIntent(text: string): MatchedStudioTool | null {
  for (const rule of STUDIO_TOOL_RULES) {
    if (rule.pattern.test(text)) {
      return rule.tool;
    }
  }
  return null;
}

export function isExplicitMultiPhaseRequest(text: string): boolean {
  return (
    /\b(phase\s*\d+|step\s*\d+|then\b|after\s*that|followed\s+by|first\b.*\bthen\b|ask\s*(?:me\s*)?before|plan\s+first|propose\s+plan)\b/i.test(
      text
    ) ||
    /\band\s+(?:then\s+|also\s+)?(?:compress|merge|split|ocr|clean|redact|rotate|watermark|protect|unlock|sign|convert|extract|export|make|create|build)\b/i.test(
      text
    ) ||
    /(?:^|\n)\s*\d+[\.\)]\s+/.test(text)
  );
}

/**
 * Builds an explicit multi-phase execution plan without requiring an external LLM or API key.
 * Users can inspect every phase ("I will do Phase 1... Phase 2... Allow?") and approve in one tap.
 */
export function buildOfflineMultiPhasePlan(
  text: string,
  ctx: {
    hasPdf: boolean;
    hasImage: boolean;
    hasDocx: boolean;
    hasPptx: boolean;
    scannedPagesCount: number;
  }
): OfflineMultiPhasePlan | null {
  const wantsMultiPhase = isExplicitMultiPhaseRequest(text);
  const matchedTool = matchStudioToolIntent(text);
  const wantsExcel = /\b(excel|xlsx|spreadsheet|workbook|to\s*csv|csv)\b/i.test(text);
  const wantsPdfToExcel =
    /\b(pdf\s*(?:to|into|->)\s*(?:excel|xlsx|csv|spreadsheet)|convert\b.*\bpdf\b.*\b(?:excel|xlsx|csv|spreadsheet))\b/i.test(
      text
    );
  const wantsPdfOutput =
    /\b(pdf|invoice|report|quote|receipt|contract)\b/i.test(text) && !/\bpdf\s*to\s*(excel|xlsx|word|csv)\b/i.test(text);
  const pdfRecipeSteps =
    ctx.hasPdf || wantsPdfToExcel ? planRecipeFromPrompt(text, { scannedPagesCount: ctx.scannedPagesCount }) : [];
  const cleanPrePdfSteps = pdfRecipeSteps.filter((s) => s.toolId !== 'extract_tables_csv');

  // PDF + Excel combined pipeline (e.g. "first clean/ocr this pdf then convert to excel" or "convert PDF to Excel and compress it")
  if (
    (ctx.hasPdf && wantsExcel && (pdfRecipeSteps.length > 0 || wantsMultiPhase)) ||
    (wantsPdfToExcel && (wantsMultiPhase || cleanPrePdfSteps.length > 0))
  ) {
    const cleanRecipe = cleanPrePdfSteps;
    const steps: OfflinePhasePlanStep[] = [];
    if (cleanRecipe.length > 0) {
      steps.push({
        id: 'phase-prepare-pdf',
        phaseLabel: `Phase ${steps.length + 1}`,
        title: cleanRecipe.map((s) => s.title).join(' + '),
        detail: cleanRecipe.map((s) => s.description).join('; '),
        action: 'pdf_recipe',
        recipeSteps: cleanRecipe,
      });
    } else if (ctx.scannedPagesCount > 0) {
      steps.push({
        id: 'phase-ocr-pdf',
        phaseLabel: `Phase ${steps.length + 1}`,
        title: 'Run Searchable OCR',
        detail: `Recognize text across ${ctx.scannedPagesCount} scanned page(s)`,
        action: 'pdf_recipe',
        recipeSteps: [
          {
            id: 'step-ocr-auto',
            toolId: 'ocr_pdf',
            title: 'Run Searchable OCR',
            description: 'Convert scanned pages into selectable text',
            destructive: false,
            params: { language: 'eng' },
            status: 'pending',
          },
        ],
      });
    }
    steps.push({
      id: 'phase-pdf-excel',
      phaseLabel: `Phase ${steps.length + 1}`,
      title: 'Extract tables & build Excel (.xlsx)',
      detail: 'Detect columns/rows offline and export a formatted .xlsx workbook.',
      action: 'pdf_to_excel',
      href: '/tools/pdf/pdf-to-excel',
    });

    return {
      title: 'PDF to Excel Multi-Phase Plan',
      summary: 'I prepared a step-by-step plan and will generate your .xlsx file locally.',
      requiresAllow: true,
      steps,
      targetHref: '/tools/pdf/pdf-to-excel',
      targetLabel: 'PDF to Excel Tool',
    };
  }

  // Compound non-PDF request needing multiple phases (e.g., "make a budget and export excel" or "draft invoice then make pdf")
  if (!ctx.hasPdf && wantsMultiPhase) {
    const steps: OfflinePhasePlanStep[] = [];
    if (wantsExcel) {
      steps.push({
        id: 'phase-parse-data',
        phaseLabel: 'Phase 1',
        title: 'Structure columns & rows from your prompt',
        detail: 'Parse headings, categories, amounts, or sample records offline.',
        action: 'excel_generate',
      });
      steps.push({
        id: 'phase-build-xlsx',
        phaseLabel: 'Phase 2',
        title: 'Compile downloadable .xlsx workbook',
        detail: 'Format column widths, headers, and preview table right in Copilot.',
        action: 'excel_generate',
      });
      return {
        title: 'Excel Workbook Creation Plan',
        summary: 'I will structure the dataset and build a downloadable .xlsx spreadsheet locally.',
        requiresAllow: true,
        steps,
      };
    }

    if (ctx.hasDocx) {
      steps.push({
        id: 'phase-docx-pdf',
        phaseLabel: 'Phase 1',
        title: 'Convert Word (.docx) to PDF',
        detail: 'Render headings, paragraphs, and tables locally in the browser.',
        action: 'docx_to_pdf',
        href: '/tools/pdf/word-to-pdf',
      });
      return {
        title: 'Word to PDF Conversion Plan',
        summary: 'I will convert your attached .docx file into a PDF locally.',
        requiresAllow: true,
        steps,
        targetHref: '/tools/pdf/word-to-pdf',
        targetLabel: 'Word to PDF Tool',
      };
    }

    if (ctx.hasPptx) {
      steps.push({
        id: 'phase-pptx-pdf',
        phaseLabel: 'Phase 1',
        title: 'Convert PowerPoint (.pptx) to PDF',
        detail: 'Extract slide frames and export a clean PDF document.',
        action: 'pptx_to_pdf',
        href: '/tools/pdf/powerpoint-to-pdf',
      });
      return {
        title: 'Presentation to PDF Plan',
        summary: 'I will convert your attached .pptx slides into a PDF locally.',
        requiresAllow: true,
        steps,
        targetHref: '/tools/pdf/powerpoint-to-pdf',
        targetLabel: 'PowerPoint to PDF Tool',
      };
    }

    if (ctx.hasImage && wantsPdfOutput) {
      steps.push({
        id: 'phase-img-pdf',
        phaseLabel: 'Phase 1',
        title: 'Normalize & combine images into PDF',
        detail: 'Fit attached images cleanly onto A4 pages offline.',
        action: 'images_to_pdf',
        href: '/tools/pdf/image-to-pdf',
      });
      return {
        title: 'Images to PDF Plan',
        summary: 'I will combine your attached image(s) into a PDF locally.',
        requiresAllow: true,
        steps,
        targetHref: '/tools/pdf/image-to-pdf',
        targetLabel: 'Images to PDF Tool',
      };
    }

    if (wantsPdfOutput) {
      steps.push({
        id: 'phase-draft-pdf',
        phaseLabel: 'Phase 1',
        title: 'Draft structured document layout',
        detail: 'Organize title, sections, and summary points from your instructions.',
        action: 'pdf_generate',
      });
      steps.push({
        id: 'phase-export-pdf',
        phaseLabel: 'Phase 2',
        title: 'Export downloadable PDF',
        detail: 'Render clean printable pages and attach the .pdf output.',
        action: 'pdf_generate',
      });
      return {
        title: 'Document Creation Plan',
        summary: 'I will draft the content and export a finished PDF document locally.',
        requiresAllow: true,
        steps,
      };
    }

    if (matchedTool) {
      return {
        title: `${matchedTool.title} Workflow`,
        summary: matchedTool.description,
        requiresAllow: true,
        steps: [
          {
            id: 'phase-open-tool',
            phaseLabel: 'Phase 1',
            title: `Open ${matchedTool.title}`,
            detail: matchedTool.description,
            action: 'open_tool',
            href: matchedTool.href,
          },
        ],
        targetHref: matchedTool.href,
        targetLabel: matchedTool.title,
      };
    }
  }

  return null;
}
