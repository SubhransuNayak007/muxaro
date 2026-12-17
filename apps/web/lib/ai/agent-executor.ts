import { sanitizeFilenameStem } from '@/lib/pdf/errors';
import { applyDestructivePiiRedaction, scanPdfForPii } from './pii-detector';
import { allTablesToJson, extractTablesFromPdf, tableToCsv } from './table-extractor';
import type { AgentRecipeStep, CopilotExecutionResult } from './types';
export { planRecipeFromPrompt } from './recipe-planner';

/**
 * Executes an approved multi-step recipe strictly in memory, passing output Files
 * cleanly from each stage to the next and returning the finalized deliverable.
 */
export async function executeAgentRecipe(
  initialFile: File,
  steps: AgentRecipeStep[],
  onStepUpdate: (updatedSteps: AgentRecipeStep[], progressPct: number, statusText: string) => void,
  signal?: AbortSignal
): Promise<CopilotExecutionResult> {
  const t0 = performance.now();
  if (!steps.length) {
    throw new Error('No runnable action steps were planned.');
  }

  const state = steps.map((s) => ({ ...s, status: 'pending' as AgentRecipeStep['status'], detail: '' }));
  let currentFile = initialFile;
  let extraTextExport: CopilotExecutionResult['extraTextExport'];
  let targetCheck: CopilotExecutionResult['targetCheck'];
  const stem = sanitizeFilenameStem(initialFile.name, 'document');

  for (let i = 0; i < state.length; i += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const step = state[i];
    step.status = 'running';
    const basePct = Math.round((i / state.length) * 100);
    onStepUpdate([...state], basePct, `Running ${step.title}…`);

    try {
      switch (step.toolId) {
        case 'ocr_pdf': {
          const { runPdfOcr } = await import('@/lib/pdf/ocr-engine');
          const ocr = await runPdfOcr(
            currentFile,
            {
              mode: 'ocr',
              maxPages: Number(step.params.maxPages || 30),
              outputFormat: 'searchable-pdf',
            },
            (p, msg) => onStepUpdate([...state], basePct + Math.round((p / 100) * (100 / state.length)), msg || step.title),
            signal
          );
          currentFile = new File([ocr.result.blob], ocr.result.fileName, { type: ocr.result.mimeType });
          step.detail = `OCR indexed ${ocr.pages.length} page(s)`;
          break;
        }
        case 'remove_blank_pages': {
          const { detectBlankPages, removeBlankPagesFromPdf } = await import('@/lib/pdf/pdf-document');
          const check = await detectBlankPages(currentFile, 0.0005, undefined, signal);
          if (check.blankPages.length > 0 && check.blankPages.length < check.totalPages) {
            const res = await removeBlankPagesFromPdf(currentFile, check.blankPages, undefined, signal);
            currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
            step.detail = `Removed ${check.blankPages.length} blank page(s)`;
          } else {
            step.detail = '0 removable blank pages found';
          }
          break;
        }
        case 'smart_redact_pii': {
          const hits = await scanPdfForPii(currentFile);
          if (hits.length > 0) {
            const res = await applyDestructivePiiRedaction(currentFile, hits);
            currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
            step.detail = res.summary || `Redacted ${hits.length} PII item(s)`;
          } else {
            step.detail = '0 matching PII entities detected';
          }
          break;
        }
        case 'sanitize_metadata': {
          const { sanitizePdfDeep } = await import('@/lib/pdf/pdf-document');
          const res = await sanitizePdfDeep(currentFile, {
            stripJavaScript: true,
            stripEmbeddedFiles: true,
            stripMetadata: true,
            stripExternalActions: true,
          });
          currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
          step.detail = res.summary || 'Metadata & scripts stripped';
          break;
        }
        case 'rotate_pages': {
          const deg = Number(step.params.degrees || 90);
          const [{ loadPdfJsDocument }, { rotatePdfPages }] = await Promise.all([
            import('@/lib/pdf/pdf-browser'),
            import('@/lib/pdf/pdf-document'),
          ]);
          const pdf = await loadPdfJsDocument(currentFile);
          const total = pdf.numPages;
          await pdf.destroy().catch(() => {});
          const map: Record<number, number> = {};
          for (let p = 1; p <= total; p += 1) map[p] = deg;
          const res = await rotatePdfPages(currentFile, map, undefined, signal);
          currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
          step.detail = `Rotated ${total} page(s) by ${deg}°`;
          break;
        }
        case 'add_watermark': {
          const text = String(step.params.text || 'CONFIDENTIAL').trim() || 'CONFIDENTIAL';
          const { addWatermarkToPdf } = await import('@/lib/pdf/pdf-document');
          const res = await addWatermarkToPdf(currentFile, {
            kind: 'text',
            text,
            fontSize: 36,
            opacity: 0.22,
            rotation: -35,
            color: '#254EDB',
            layout: 'tiled',
            layer: 'above',
          });
          currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
          step.detail = `Stamped "${text}" watermark`;
          break;
        }
        case 'add_page_numbers': {
          const { addPageNumbersToPdf } = await import('@/lib/pdf/pdf-document');
          const res = await addPageNumbersToPdf(currentFile, {
            format: String(step.params.format || 'Page {page} of {total}'),
            position: 'bottom-center',
            fontSize: 10,
            startNumber: 1,
            marginPt: 24,
            color: '#545964',
          });
          currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
          step.detail = res.summary || 'Stamped footer page numbers';
          break;
        }
        case 'compress_pdf': {
          const rawMode = String(step.params.mode || 'balanced');
          const targetSizeKb = Number(step.params.targetSizeKb || 0);
          const { compressPdfSmart } = await import('@/lib/pdf/pdf-document');

          if (targetSizeKb > 0 || rawMode === 'strong' || rawMode === 'max') {
            const targetBytes = targetSizeKb > 0 ? targetSizeKb * 1024 : currentFile.size * 0.65;
            const passes: Array<{ mode: any; quality: number; targetDpi: number }> = [
              { mode: rawMode === 'grayscale' ? 'grayscale' : 'screen', quality: 0.56, targetDpi: 108 },
              { mode: rawMode === 'grayscale' ? 'grayscale' : 'screen', quality: 0.42, targetDpi: 86 },
              { mode: 'grayscale', quality: 0.30, targetDpi: 72 },
            ];
            let bestFile = currentFile;
            let bestSummary = '';
            for (let pi = 0; pi < passes.length; pi += 1) {
              const p = passes[pi];
              onStepUpdate(
                [...state],
                basePct + Math.round(((pi + 1) / (passes.length + 1)) * 90),
                `Compressing (pass ${pi + 1}/${passes.length}, ${p.targetDpi} DPI)…`
              );
              const res = await compressPdfSmart(
                currentFile,
                { mode: p.mode, quality: p.quality, targetDpi: p.targetDpi, allowLarger: false },
                undefined,
                signal
              );
              if (res.blob.size < bestFile.size) {
                bestFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
                bestSummary = res.summary || '';
              }
              if (bestFile.size <= targetBytes) break;
            }
            currentFile = bestFile;
            const achievedKb = Number((currentFile.size / 1024).toFixed(1));
            const targetMet = targetSizeKb > 0 ? currentFile.size <= targetBytes : true;
            const compressionNote =
              targetSizeKb > 0
                ? targetMet
                  ? `Target met: compressed from ${(initialFile.size / 1024).toFixed(1)} KB to ${achievedKb} KB (limit: ${targetSizeKb} KB).`
                  : `Reached minimum lossless/grayscale PDF floor of ${achievedKb} KB (target was < ${targetSizeKb} KB). Embedded vector fonts/page streams cannot be compressed further without splitting pages or rasterizing.`
                : bestSummary || `Compressed strongly to ${achievedKb} KB`;
            if (targetSizeKb > 0) {
              targetCheck = { requestedKb: targetSizeKb, achievedKb, targetMet, compressionNote };
            }
            step.detail = compressionNote;
          } else {
            const mode = rawMode as 'balanced' | 'lossless' | 'grayscale';
            const res = await compressPdfSmart(
              currentFile,
              { mode, quality: 0.72, targetDpi: 150, allowLarger: false },
              undefined,
              signal
            );
            currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
            step.detail = res.summary || `Compressed to ${(currentFile.size / 1024).toFixed(0)} KB`;
          }
          break;
        }
        case 'extract_tables_csv': {
          const tables = await extractTablesFromPdf(currentFile);
          if (tables.length === 1) {
            extraTextExport = {
              fileName: `${stem}-table-1.csv`,
              content: tableToCsv(tables[0]),
              mimeType: 'text/csv;charset=utf-8',
            };
          } else if (tables.length > 1) {
            extraTextExport = {
              fileName: `${stem}-tables.json`,
              content: allTablesToJson(tables),
              mimeType: 'application/json;charset=utf-8',
            };
          }
          step.detail = `Extracted ${tables.length} structured table(s)`;
          break;
        }
        case 'pdf_to_word': {
          const { pdfToDocxRich } = await import('@/lib/pdf/office-convert');
          const res = await pdfToDocxRich(currentFile, undefined, signal);
          currentFile = new File([res.blob], res.fileName, { type: res.mimeType });
          step.detail = res.summary || 'Exported Word (.docx)';
          break;
        }
        case 'pdf_to_images': {
          const { pdfToImagesZip } = await import('@/lib/pdf/office-convert');
          const res = await pdfToImagesZip(currentFile, { format: 'png', dpi: 150, quality: 0.92 }, undefined, signal);
          currentFile = new File([res.blob], res.fileName, { type: res.mimeType });
          step.detail = res.summary || 'Exported PNG Zip';
          break;
        }
        case 'repair_pdf': {
          const { repairPdfMultiEngine } = await import('@/lib/pdf/pdf-document');
          const res = await repairPdfMultiEngine(currentFile, undefined, signal);
          currentFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
          step.detail = res.summary || 'Repaired PDF structure & cross-reference tables';
          break;
        }
        case 'protect_pdf': {
          const pw = String(step.params.password || '').trim();
          if (pw.length < 4) {
            throw new Error('Password must be at least 4 characters to encrypt.');
          }
          const rawBytes = new Uint8Array(await currentFile.arrayBuffer());
          const { protectPdfWithQpdf } = await import('@/lib/pdf/qpdf-browser');
          const encBytes = await protectPdfWithQpdf(rawBytes, {
            userPassword: pw,
            keyBits: 256,
            allowPrint: true,
            allowModify: false,
            allowCopy: true,
          });
          const encBlob = new Blob([new Uint8Array(encBytes)], { type: 'application/pdf' });
          currentFile = new File([encBlob], `${sanitizeFilenameStem(currentFile.name)}-locked.pdf`, {
            type: 'application/pdf',
          });
          step.detail = 'Encrypted with QPDF AES-256';
          break;
        }
        default: {
          step.detail = 'Skipped unsupported step';
        }
      }
      step.status = 'done';
    } catch (err) {
      step.status = 'error';
      step.detail = err instanceof Error ? err.message : String(err);
      onStepUpdate([...state], basePct, `Stopped at ${step.title}`);
      throw err;
    }
  }

  onStepUpdate([...state], 100, 'Pipeline completed cleanly');
  return {
    summary: `Completed ${state.length} step(s): ${state.map((s) => s.title).join(' -> ')}`,
    outputFile: currentFile,
    extraTextExport,
    steps: state,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    ...(targetCheck ? { targetCheck } : {}),
  };
}
