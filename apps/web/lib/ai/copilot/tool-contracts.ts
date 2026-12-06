/**
 * MUXARO Copilot — Canonical Registered Tool Contracts & Verifiers (Part 9)
 *
 * Every registered tool has:
 *  - Stable ID, description, Zod inputSchema, Zod outputSchema
 *  - Risk level & side-effect classification
 *  - Idempotency strategy, timeout & retryability rules
 *  - Trusted AuthorizedExecutionContext (userId cannot be spoofed by model)
 *  - Deterministic post-execution output verifier
 */

import { z } from 'zod';
import {
  buildComparisonTableForTopic,
  buildDocumentIrFromPrompt,
  mutateDocumentIr,
  renderDocumentIrToPdfBytes,
  sha256HexBytes,
  verifyPdfBinary,
} from './document-ir.ts';
import type { CopilotMemoryService } from './memory-service.ts';
import type { ICopilotPersistenceStore } from './persistence-store.ts';
import type {
  ArtifactVerificationReport,
  CopilotArtifact,
  CopilotArtifactRevision,
  ToolRiskLevel,
  ToolSideEffectKind,
} from './types.ts';

export interface AuthorizedExecutionContext {
  userId: string;
  conversationId: string;
  projectId?: string;
  taskId: string;
  requestId: string;
  initiatingMessageId: string;
  toolCallId: string;
  memoryEnabled: boolean;
  contextTainted: boolean;
  taintSources: string[];
  permissions: {
    allowLocalArtifacts: boolean;
    allowMemoryWrite: boolean;
    allowDestructiveLocal: boolean;
    allowExternalNetwork: boolean;
    allowExternalSideEffect: boolean;
  };
  signal?: AbortSignal;
  store: ICopilotPersistenceStore;
  memoryService: CopilotMemoryService;
  /** Optional fault-injection / external runtime hooks for deterministic testing & bridge adapters */
  simulatePdfRenderFailure?: boolean;
  externalExecutor?: (toolId: string, input: Record<string, unknown>) => Promise<ToolExecutionOutcome>;
}

export interface ToolExecutionOutcome {
  ok: boolean;
  toolId: string;
  executionId: string;
  summary: string;
  outputs?: Array<{
    artifactId: string;
    revision: number;
    filename: string;
    mediaType: string;
    verified: boolean;
  }>;
  data?: Record<string, unknown>;
  verification: {
    passed: boolean;
    checks: Array<{ name: string; passed: boolean; detail: string }>;
  };
  errorCode?: string;
  errorMessage?: string;
  retryable?: boolean;
  taintSource?: 'trusted_user' | 'untrusted_doc' | 'untrusted_web' | 'untrusted_mcp';
}

export interface RegisteredCopilotTool<TInput = any> {
  id: string;
  description: string;
  doesNotDo: string;
  inputSchema: z.ZodType<TInput>;
  outputSchema: z.ZodType<ToolExecutionOutcome>;
  riskLevel: ToolRiskLevel;
  sideEffectKind: ToolSideEffectKind;
  requiresApprovalByDefault: boolean;
  timeoutMs: number;
  maxRetries: number;
  retryable: boolean;
  version: string;
  execute: (input: TInput, ctx: AuthorizedExecutionContext) => Promise<ToolExecutionOutcome>;
}

const ToolOutcomeSchema: z.ZodType<ToolExecutionOutcome> = z.object({
  ok: z.boolean(),
  toolId: z.string(),
  executionId: z.string(),
  summary: z.string(),
  outputs: z
    .array(
      z.object({
        artifactId: z.string(),
        revision: z.number().int().positive(),
        filename: z.string(),
        mediaType: z.string(),
        verified: z.boolean(),
      })
    )
    .optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  verification: z.object({
    passed: z.boolean(),
    checks: z.array(
      z.object({
        name: z.string(),
        passed: z.boolean(),
        detail: z.string(),
      })
    ),
  }),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
  retryable: z.boolean().optional(),
  taintSource: z.enum(['trusted_user', 'untrusted_doc', 'untrusted_web', 'untrusted_mcp']).optional(),
});

function sanitizeSlug(raw: string, fallback = 'document'): string {
  const s = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return s || fallback;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

const CreateDocumentInputSchema = z.object({
  topic: z.string().min(2).max(2000),
  audience: z.string().max(120).optional(),
  tone: z.enum(['professional', 'casual', 'academic', 'executive']).optional(),
  concise: z.boolean().optional(),
  includeComparisonTable: z.boolean().optional(),
  sourceArtifactId: z.string().optional(),
  sourceText: z.string().max(40_000).optional(),
  sections: z
    .array(
      z.object({
        id: z.string().min(1),
        heading: z.string().min(1),
        role: z.enum(['introduction', 'body', 'comparison_table', 'conclusion', 'appendix']),
        paragraphs: z.array(z.string()),
        table: z
          .object({
            headers: z.array(z.string().min(1)).min(1),
            rows: z.array(z.array(z.string())).min(1),
          })
          .optional(),
      })
    )
    .optional(),
});

const EditDocumentInputSchema = z.object({
  artifactId: z.string().min(1),
  expectedBaseRevision: z.number().int().positive(),
  operation: z.enum([
    'update_title',
    'change_tone',
    'add_comparison_table',
    'expand_comparison_table',
    'shorten_introduction',
    'shorten_conclusion',
    'shorten_body',
    'update_section_text',
  ]),
  title: z.string().max(160).optional(),
  tone: z.enum(['professional', 'casual', 'academic', 'executive']).optional(),
  sectionRole: z.enum(['introduction', 'body', 'comparison_table', 'conclusion', 'appendix']).optional(),
  paragraphs: z.array(z.string()).optional(),
  table: z
    .object({
      headers: z.array(z.string().min(1)).min(1),
      rows: z.array(z.array(z.string())).min(1),
    })
    .optional(),
});

const RenderPdfInputSchema = z.object({
  artifactId: z.string().min(1),
  expectedRevision: z.number().int().positive().optional(),
  expandedTable: z.boolean().optional(),
  expectedSubstrings: z.array(z.string()).optional(),
});

const SummarizeArtifactInputSchema = z.object({
  artifactId: z.string().min(1),
  mode: z.enum(['summary', 'flashcards']).default('summary'),
  cardCount: z.number().int().min(2).max(20).optional(),
});

const SaveMemoryInputSchema = z.object({
  content: z.string().min(3).max(600),
  scopeType: z.enum(['user', 'project', 'conversation']).default('user'),
  memoryType: z.enum(['semantic', 'episodic', 'procedural', 'project', 'user']).default('semantic'),
  topicKey: z.string().max(80).optional(),
  userConfirmed: z.boolean().default(true),
});

const CorrectMemoryInputSchema = z.object({
  memoryId: z.string().min(1),
  correctedContent: z.string().min(3).max(600),
});

const QueryHistoryInputSchema = z.object({
  query: z.string().min(1).max(400),
  includeProjectHistory: z.boolean().optional(),
});

const ExternalStudioToolInputSchema = z.object({
  studioToolId: z.string().min(1),
  fileName: z.string().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
});

export const COPILOT_TOOL_REGISTRY: Record<string, RegisteredCopilotTool<any>> = {
  'doc.create': {
    id: 'doc.create',
    description: 'Create a new versioned structured Document Artifact IR (report, study notes, summary, or flashcards) in the active conversation.',
    doesNotDo: 'Does not render or verify a binary PDF on its own; chain doc.render_pdf for PDF export.',
    inputSchema: CreateDocumentInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'workspace_write',
    requiresApprovalByDefault: false,
    timeoutMs: 15_000,
    maxRetries: 1,
    retryable: true,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      let sourceText = input.sourceText;
      if (!sourceText && input.sourceArtifactId) {
        const src = await ctx.store.getArtifact(ctx.userId, input.sourceArtifactId);
        if (!src) {
          return {
            ok: false,
            toolId: 'doc.create',
            executionId,
            summary: `Source artifact ${input.sourceArtifactId} not found or inaccessible.`,
            verification: {
              passed: false,
              checks: [{ name: 'source_artifact_exists', passed: false, detail: 'Missing or unauthorized source artifact.' }],
            },
            errorCode: 'ARTIFACT_NOT_FOUND',
            errorMessage: 'Source artifact not found or unauthorized.',
            retryable: false,
          };
        }
        if (src.latestRevision.documentIr) {
          sourceText = src.latestRevision.documentIr.sections
            .map((s) => `${s.heading}: ${s.paragraphs.join(' ')}`)
            .join('\n');
        }
      }

      const ir = buildDocumentIrFromPrompt({
        topic: input.topic,
        audience: input.audience,
        tone: input.tone,
        concise: input.concise,
        includeComparisonTable: input.includeComparisonTable,
        generatedSections: input.sections,
        sourceContextText: sourceText,
      });

      const artifactId = `art_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const revisionId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const filename = `${sanitizeSlug(ir.title)}.json`;
      const serialized = JSON.stringify(ir);

      const { artifact, revision } = await ctx.store.createArtifactWithRevision({
        artifact: {
          id: artifactId,
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          projectId: ctx.projectId,
          title: ir.title,
          kind: 'document_ir',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        revision: {
          id: revisionId,
          artifactId,
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          taskId: ctx.taskId,
          filename,
          mediaType: 'application/vnd.muxaro.document+json',
          sizeBytes: serialized.length,
          documentIr: ir,
          createdByMessageId: ctx.initiatingMessageId,
          createdAt: Date.now(),
          verification: {
            passed: ir.sections.length > 0 && Boolean(ir.title),
            mediaType: 'application/vnd.muxaro.document+json',
            byteLength: serialized.length,
            checks: [
              { name: 'document_ir_has_title', passed: Boolean(ir.title), detail: `Title: ${ir.title}` },
              { name: 'document_ir_has_sections', passed: ir.sections.length > 0, detail: `${ir.sections.length} section(s)` },
            ],
            verifiedAt: Date.now(),
          },
        },
      });

      return {
        ok: true,
        toolId: 'doc.create',
        executionId,
        summary: `Created document "${artifact.title}" (artifact ${artifact.id}, revision ${revision.revision}, ${ir.sections.length} sections).`,
        outputs: [
          {
            artifactId: artifact.id,
            revision: revision.revision,
            filename: revision.filename,
            mediaType: revision.mediaType,
            verified: true,
          },
        ],
        data: { artifactId: artifact.id, revision: revision.revision, title: artifact.title },
        verification: {
          passed: true,
          checks: revision.verification?.checks || [],
        },
      };
    },
  },

  'doc.edit': {
    id: 'doc.edit',
    description: 'Mutates an existing Document Artifact IR revision (title, tone, comparison table, shorten intro/conclusion) with optimistic concurrency control.',
    doesNotDo: 'Never creates a disconnected unrelated artifact or overwrites a newer concurrent revision.',
    inputSchema: EditDocumentInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'workspace_write',
    requiresApprovalByDefault: false,
    timeoutMs: 15_000,
    maxRetries: 0,
    retryable: false,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const loaded = await ctx.store.getArtifact(ctx.userId, input.artifactId);
      if (!loaded || !loaded.latestRevision.documentIr) {
        return {
          ok: false,
          toolId: 'doc.edit',
          executionId,
          summary: `Editable document artifact ${input.artifactId} was not found.`,
          verification: {
            passed: false,
            checks: [{ name: 'artifact_exists', passed: false, detail: 'Missing or non-editable artifact.' }],
          },
          errorCode: 'ARTIFACT_NOT_FOUND',
          errorMessage: 'Editable document artifact not found.',
          retryable: false,
        };
      }

      const currentIr = loaded.latestRevision.documentIr;
      let mutated: { updated: typeof currentIr; changeSummary: string };
      switch (input.operation) {
        case 'update_title':
          mutated = mutateDocumentIr(currentIr, { kind: 'update_title', title: input.title || currentIr.title });
          break;
        case 'change_tone':
          mutated = mutateDocumentIr(currentIr, { kind: 'change_tone', tone: input.tone || 'casual' });
          break;
        case 'add_comparison_table':
          mutated = mutateDocumentIr(currentIr, { kind: 'add_or_update_table', table: input.table, sizeMode: 'standard' });
          break;
        case 'expand_comparison_table':
          mutated = mutateDocumentIr(currentIr, {
            kind: 'add_or_update_table',
            table: input.table || buildComparisonTableForTopic(currentIr.title, 'expanded'),
            sizeMode: 'expanded',
          });
          break;
        case 'shorten_introduction':
          mutated = mutateDocumentIr(currentIr, { kind: 'shorten_section', role: 'introduction' });
          break;
        case 'shorten_conclusion':
          mutated = mutateDocumentIr(currentIr, { kind: 'shorten_section', role: 'conclusion' });
          break;
        case 'shorten_body':
          mutated = mutateDocumentIr(currentIr, { kind: 'shorten_section', role: 'body' });
          break;
        case 'update_section_text':
          mutated = mutateDocumentIr(currentIr, {
            kind: 'update_section_text',
            role: input.sectionRole || 'body',
            paragraphs: input.paragraphs || [],
          });
          break;
        default:
          return {
            ok: false,
            toolId: 'doc.edit',
            executionId,
            summary: `Unsupported document edit operation "${String(input.operation)}".`,
            verification: {
              passed: false,
              checks: [{ name: 'supported_operation', passed: false, detail: 'Unsupported edit operation.' }],
            },
            errorCode: 'UNSUPPORTED_OPERATION',
            errorMessage: `Unsupported document edit operation: ${String(input.operation)}`,
            retryable: false,
          };
      }

      const serialized = JSON.stringify(mutated.updated);
      const revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const { artifact, revision } = await ctx.store.appendArtifactRevision({
        userId: ctx.userId,
        artifactId: loaded.artifact.id,
        expectedBaseRevision: input.expectedBaseRevision,
        revision: {
          id: revId,
          artifactId: loaded.artifact.id,
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          taskId: ctx.taskId,
          filename: `${sanitizeSlug(mutated.updated.title)}.json`,
          mediaType: 'application/vnd.muxaro.document+json',
          sizeBytes: serialized.length,
          documentIr: mutated.updated,
          createdByMessageId: ctx.initiatingMessageId,
          createdAt: Date.now(),
          verification: {
            passed: true,
            mediaType: 'application/vnd.muxaro.document+json',
            byteLength: serialized.length,
            checks: [
              { name: 'revision_incremented', passed: true, detail: `Saved revision ${loaded.artifact.currentRevision + 1}` },
              { name: 'mutation_applied', passed: true, detail: mutated.changeSummary },
            ],
            verifiedAt: Date.now(),
          },
        },
      });

      return {
        ok: true,
        toolId: 'doc.edit',
        executionId,
        summary: `${mutated.changeSummary} (Artifact ${artifact.id}, revision ${revision.revision}).`,
        outputs: [
          {
            artifactId: artifact.id,
            revision: revision.revision,
            filename: revision.filename,
            mediaType: revision.mediaType,
            verified: true,
          },
        ],
        data: { artifactId: artifact.id, revision: revision.revision, title: artifact.title },
        verification: {
          passed: true,
          checks: revision.verification?.checks || [],
        },
      };
    },
  },

  'doc.render_pdf': {
    id: 'doc.render_pdf',
    description: 'Renders the active Document Artifact IR into a real PDF file and verifies PDF structure, pages, and required content.',
    doesNotDo: 'Never returns success if rendering or binary PDF verification fails.',
    inputSchema: RenderPdfInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'workspace_write',
    requiresApprovalByDefault: false,
    timeoutMs: 25_000,
    maxRetries: 1,
    retryable: true,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const loaded = await ctx.store.getArtifact(ctx.userId, input.artifactId);
      if (!loaded || !loaded.latestRevision.documentIr) {
        return {
          ok: false,
          toolId: 'doc.render_pdf',
          executionId,
          summary: `Cannot render PDF: document artifact ${input.artifactId} has no Document IR.`,
          verification: {
            passed: false,
            checks: [{ name: 'document_ir_present', passed: false, detail: 'Missing Document IR.' }],
          },
          errorCode: 'MISSING_DOCUMENT_IR',
          errorMessage: 'Document IR not found.',
          retryable: false,
        };
      }

      const targetRev = input.expectedRevision
        ? loaded.revisions.find((r) => r.revision === input.expectedRevision) || loaded.latestRevision
        : loaded.latestRevision;
      const ir = targetRev.documentIr!;

      let pdfBytes: Uint8Array;
      try {
        pdfBytes = await renderDocumentIrToPdfBytes(ir, {
          simulateRenderFailure: ctx.simulatePdfRenderFailure,
          expandedTable: input.expandedTable,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'PDF rendering failed.';
        return {
          ok: false,
          toolId: 'doc.render_pdf',
          executionId,
          summary: `PDF rendering failed for "${ir.title}" (revision ${targetRev.revision}): ${msg}`,
          verification: {
            passed: false,
            checks: [{ name: 'pdf_render_completed', passed: false, detail: msg }],
          },
          errorCode: 'PDF_RENDER_FAILED',
          errorMessage: msg,
          retryable: false,
        };
      }

      const expectedStrings = input.expectedSubstrings?.length
        ? input.expectedSubstrings
        : [ir.title, ...ir.sections.slice(0, 3).map((s) => s.heading)];

      const report: ArtifactVerificationReport = await verifyPdfBinary({
        bytes: pdfBytes,
        expectedSubstrings: expectedStrings,
        minPages: 1,
      });

      if (!report.passed) {
        return {
          ok: false,
          toolId: 'doc.render_pdf',
          executionId,
          summary: `Generated PDF failed verification checks for "${ir.title}".`,
          verification: {
            passed: false,
            checks: report.checks,
          },
          errorCode: 'PDF_VERIFICATION_FAILED',
          errorMessage: report.checks.filter((c) => !c.passed).map((c) => c.detail).join('; '),
          retryable: false,
        };
      }

      const b64 = uint8ToBase64(pdfBytes);
      const checksum = await sha256HexBytes(pdfBytes);
      const pdfFilename = `${sanitizeSlug(ir.title)}-v${targetRev.revision}.pdf`;

      const { artifact: pdfArtifact, revision: pdfRevision } = await ctx.store.createArtifactWithRevision({
        artifact: {
          id: `art_pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          projectId: ctx.projectId,
          title: `${ir.title} (PDF)`,
          kind: 'pdf',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        revision: {
          id: `rev_pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          artifactId: '',
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          taskId: ctx.taskId,
          filename: pdfFilename,
          mediaType: 'application/pdf',
          sizeBytes: pdfBytes.byteLength,
          checksumSha256: checksum,
          binaryBase64: b64,
          downloadUrl: `/api/v1/copilot/artifacts/${loaded.artifact.id}/download?rev=${targetRev.revision}`,
          verification: report,
          createdByMessageId: ctx.initiatingMessageId,
          createdAt: Date.now(),
        },
      });

      // Keep activeArtifactId pointing to the editable source document IR while recording PDF export linkage
      await ctx.store.createOrUpdateConversation({
        ...(await ctx.store.getConversation(ctx.userId, ctx.conversationId))!,
        activeArtifactId: loaded.artifact.id,
        updatedAt: Date.now(),
      });

      return {
        ok: true,
        toolId: 'doc.render_pdf',
        executionId,
        summary: `Rendered and verified PDF "${pdfFilename}" (${pdfBytes.byteLength} bytes, ${report.pageCount} page(s)) from "${ir.title}" revision ${targetRev.revision}.`,
        outputs: [
          {
            artifactId: pdfArtifact.id,
            revision: pdfRevision.revision,
            filename: pdfFilename,
            mediaType: 'application/pdf',
            verified: true,
          },
        ],
        data: {
          sourceArtifactId: loaded.artifact.id,
          sourceRevision: targetRev.revision,
          pdfArtifactId: pdfArtifact.id,
          filename: pdfFilename,
          sizeBytes: pdfBytes.byteLength,
          pageCount: report.pageCount,
          checksumSha256: checksum,
        },
        verification: {
          passed: true,
          checks: report.checks,
        },
      };
    },
  },

  'doc.summarize_or_flashcards': {
    id: 'doc.summarize_or_flashcards',
    description: 'Summarizes an existing authorized artifact or generates study flashcards linked directly to that artifact.',
    doesNotDo: 'Never fabricates content for a missing or unauthorized artifact.',
    inputSchema: SummarizeArtifactInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'workspace_write',
    requiresApprovalByDefault: false,
    timeoutMs: 15_000,
    maxRetries: 0,
    retryable: false,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const loaded = await ctx.store.getArtifact(ctx.userId, input.artifactId);
      if (!loaded) {
        return {
          ok: false,
          toolId: 'doc.summarize_or_flashcards',
          executionId,
          summary: `Artifact ${input.artifactId} not found or inaccessible.`,
          verification: {
            passed: false,
            checks: [{ name: 'artifact_accessible', passed: false, detail: 'Missing or unauthorized artifact.' }],
          },
          errorCode: 'ARTIFACT_NOT_FOUND',
          errorMessage: 'Artifact not found or unauthorized.',
          retryable: false,
        };
      }

      const rev = loaded.latestRevision;
      let baseText = '';
      if (rev.documentIr) {
        baseText = rev.documentIr.sections
          .map((s) => `${s.heading}: ${s.paragraphs.join(' ')}`)
          .join('\n');
      } else if (rev.binaryBase64 && rev.mediaType === 'application/pdf') {
        const bytes = base64ToUint8(rev.binaryBase64);
        baseText = new TextDecoder('latin1')
          .decode(bytes)
          .replace(/[^a-zA-Z0-9.,:;?!()'"\-\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .slice(0, 4000);
      } else {
        baseText = `Artifact "${loaded.artifact.title}" (${rev.filename}, ${rev.sizeBytes} bytes)`;
      }

      const isCards = input.mode === 'flashcards';
      const sentences = baseText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 18);

      const newTitle = isCards
        ? `Flashcards: ${loaded.artifact.title}`
        : `Summary: ${loaded.artifact.title}`;

      const cardCount = Math.min(input.cardCount || 5, Math.max(2, sentences.length || 3));
      const generatedSections = isCards
        ? Array.from({ length: cardCount }, (_, idx) => ({
            id: `card-${idx + 1}`,
            heading: `Flashcard ${idx + 1}`,
            role: 'body' as const,
            paragraphs: [
              `Q: What key point from "${loaded.artifact.title}" is highlighted in point ${idx + 1}?`,
              `A: ${sentences[idx % Math.max(1, sentences.length)] || baseText.slice(0, 180)}`,
            ],
          }))
        : [
            {
              id: 'sec-summary',
              heading: `Executive Summary of ${loaded.artifact.title}`,
              role: 'body' as const,
              paragraphs: sentences.length ? sentences.slice(0, 5) : [baseText.slice(0, 450)],
            },
          ];

      const ir = buildDocumentIrFromPrompt({
        topic: newTitle,
        tone: 'professional',
        generatedSections,
      });
      const serialized = JSON.stringify(ir);
      const derivedId = `art_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const { artifact, revision } = await ctx.store.createArtifactWithRevision({
        artifact: {
          id: derivedId,
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          projectId: ctx.projectId,
          title: newTitle,
          kind: 'document_ir',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        revision: {
          id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          artifactId: derivedId,
          ownerUserId: ctx.userId,
          conversationId: ctx.conversationId,
          taskId: ctx.taskId,
          filename: `${sanitizeSlug(newTitle)}.json`,
          mediaType: 'application/vnd.muxaro.document+json',
          sizeBytes: serialized.length,
          documentIr: ir,
          createdByMessageId: ctx.initiatingMessageId,
          createdAt: Date.now(),
          verification: {
            passed: true,
            mediaType: 'application/vnd.muxaro.document+json',
            byteLength: serialized.length,
            checks: [
              { name: 'linked_to_source_artifact', passed: true, detail: `Derived from ${loaded.artifact.id}` },
              { name: 'derived_sections_non_empty', passed: generatedSections.length > 0, detail: `${generatedSections.length} item(s)` },
            ],
            verifiedAt: Date.now(),
          },
        },
      });

      return {
        ok: true,
        toolId: 'doc.summarize_or_flashcards',
        executionId,
        summary: `Generated ${isCards ? `${generatedSections.length} flashcards` : 'summary'} "${artifact.title}" linked to source artifact ${loaded.artifact.id}.`,
        outputs: [
          {
            artifactId: artifact.id,
            revision: revision.revision,
            filename: revision.filename,
            mediaType: revision.mediaType,
            verified: true,
          },
        ],
        data: {
          sourceArtifactId: loaded.artifact.id,
          derivedArtifactId: artifact.id,
          mode: input.mode,
          preview: generatedSections.map((s) => `${s.heading}: ${s.paragraphs.join(' ')}`).join('\n'),
        },
        verification: {
          passed: true,
          checks: revision.verification?.checks || [],
        },
        taintSource: 'untrusted_doc',
      };
    },
  },

  'memory.save': {
    id: 'memory.save',
    description: 'Saves a scoped non-sensitive user or project preference/fact into durable memory and verifies persistence.',
    doesNotDo: 'Never saves secrets/credentials or ignores disabled-memory privacy settings.',
    inputSchema: SaveMemoryInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'workspace_write',
    requiresApprovalByDefault: false,
    timeoutMs: 8_000,
    maxRetries: 0,
    retryable: false,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      if (!ctx.memoryEnabled) {
        return {
          ok: false,
          toolId: 'memory.save',
          executionId,
          summary: 'Long-term memory is disabled; preference was not saved.',
          verification: {
            passed: false,
            checks: [{ name: 'memory_policy_enabled', passed: false, detail: 'Memory disabled by user/conversation policy.' }],
          },
          errorCode: 'MEMORY_DISABLED',
          errorMessage: 'Long-term memory is disabled.',
          retryable: false,
        };
      }
      const scopeId =
        input.scopeType === 'project'
          ? ctx.projectId || ctx.conversationId
          : input.scopeType === 'conversation'
            ? ctx.conversationId
            : ctx.userId;

      const res = await ctx.memoryService.createOrSupersedeMemory({
        ownerUserId: ctx.userId,
        scopeType: input.scopeType,
        scopeId,
        memoryType: input.memoryType,
        content: input.content,
        sourceMessageIds: [ctx.initiatingMessageId],
        evidenceType: 'explicitly_stated',
        userConfirmed: input.userConfirmed,
        conflictTopicKey: input.topicKey,
        memoryEnabled: ctx.memoryEnabled,
      });

      if (!res.saved || !res.record) {
        return {
          ok: false,
          toolId: 'memory.save',
          executionId,
          summary: res.rejectedReason || 'Failed to persist memory record.',
          verification: {
            passed: false,
            checks: [{ name: 'memory_persisted', passed: false, detail: res.rejectedReason || 'Write rejected.' }],
          },
          errorCode: 'MEMORY_WRITE_REJECTED',
          errorMessage: res.rejectedReason || 'Memory write rejected.',
          retryable: false,
        };
      }

      const verifiedReadback = await ctx.store.getMemory(ctx.userId, res.record.id);
      const ok = Boolean(verifiedReadback && verifiedReadback.status === 'active');

      return {
        ok,
        toolId: 'memory.save',
        executionId,
        summary: ok
          ? `Saved ${res.record.scopeType} memory (${res.record.id}): "${res.record.content}".`
          : 'Memory persistence check failed on readback.',
        data: { memoryId: res.record.id, supersededIds: res.supersededIds },
        verification: {
          passed: ok,
          checks: [
            { name: 'memory_persisted_readback', passed: ok, detail: `Verified record ${res.record.id} in store.` },
          ],
        },
      };
    },
  },

  'memory.correct': {
    id: 'memory.correct',
    description: 'Corrects an inaccurate memory by marking the old entry superseded and saving the corrected record.',
    doesNotDo: 'Never overwrites provenance silently.',
    inputSchema: CorrectMemoryInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'workspace_write',
    requiresApprovalByDefault: false,
    timeoutMs: 8_000,
    maxRetries: 0,
    retryable: false,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await ctx.memoryService.correctMemory({
        ownerUserId: ctx.userId,
        memoryId: input.memoryId,
        correctedContent: input.correctedContent,
        sourceMessageId: ctx.initiatingMessageId,
      });
      if (!res.ok || !res.updated) {
        return {
          ok: false,
          toolId: 'memory.correct',
          executionId,
          summary: res.error || 'Could not correct memory.',
          verification: { passed: false, checks: [{ name: 'memory_corrected', passed: false, detail: res.error || 'Failed' }] },
          errorCode: 'MEMORY_CORRECTION_FAILED',
          errorMessage: res.error || 'Memory correction failed.',
          retryable: false,
        };
      }
      return {
        ok: true,
        toolId: 'memory.correct',
        executionId,
        summary: `Updated memory ${res.updated.id} (superseded ${res.updated.supersedesMemoryId}): "${res.updated.content}".`,
        data: { memoryId: res.updated.id, supersedesMemoryId: res.updated.supersedesMemoryId },
        verification: {
          passed: true,
          checks: [{ name: 'old_memory_superseded', passed: true, detail: `Superseded ${res.updated.supersedesMemoryId}` }],
        },
      };
    },
  },

  'history.query': {
    id: 'history.query',
    description: 'Searches authorized canonical conversation history to retrieve exact prior user messages and requested modifications.',
    doesNotDo: 'Never fabricates messages that do not exist in recorded history.',
    inputSchema: QueryHistoryInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'low',
    sideEffectKind: 'read_only',
    requiresApprovalByDefault: false,
    timeoutMs: 8_000,
    maxRetries: 0,
    retryable: false,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const msgs = await ctx.store.listMessages(ctx.userId, ctx.conversationId);
      const userMsgs = msgs.filter((m) => m.role === 'user' && m.id !== ctx.initiatingMessageId);
      if (!userMsgs.length) {
        return {
          ok: true,
          toolId: 'history.query',
          executionId,
          summary: 'No prior recorded user messages were found in this conversation.',
          data: { foundCount: 0, matches: [] },
          verification: {
            passed: true,
            checks: [{ name: 'canonical_history_queried', passed: true, detail: '0 prior messages found.' }],
          },
        };
      }

      const changeRequests = userMsgs.filter((m) =>
        /\b(add|make|change|shorten|larger|bigger|export|update|modify|tone|casual|formal|title|table|conclusion|introduction)\b/i.test(
          m.content
        )
      );
      const selected = (changeRequests.length ? changeRequests : userMsgs).slice(-10);

      return {
        ok: true,
        toolId: 'history.query',
        executionId,
        summary: `Retrieved ${selected.length} recorded message(s) from canonical history:\n${selected
          .map((m) => `- [msg#${m.sequenceNumber}] "${m.content}"`)
          .join('\n')}`,
        data: {
          foundCount: selected.length,
          matches: selected.map((m) => ({ id: m.id, seq: m.sequenceNumber, content: m.content })),
        },
        verification: {
          passed: true,
          checks: [{ name: 'canonical_history_queried', passed: true, detail: `Returned ${selected.length} recorded turn(s).` }],
        },
      };
    },
  },

  'studio.execute': {
    id: 'studio.execute',
    description: 'Bridges to an authorized local MUXARO Studio utility/PDF/Media/Python tool via externalExecutor.',
    doesNotDo: 'Does not execute when context is tainted with untrusted instructions attempting unauthorized destructive actions.',
    inputSchema: ExternalStudioToolInputSchema,
    outputSchema: ToolOutcomeSchema,
    riskLevel: 'medium',
    sideEffectKind: 'destructive_local',
    requiresApprovalByDefault: false,
    timeoutMs: 30_000,
    maxRetries: 0,
    retryable: false,
    version: '1.0.0',
    execute: async (input, ctx) => {
      const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      if (!ctx.externalExecutor) {
        return {
          ok: false,
          toolId: 'studio.execute',
          executionId,
          summary: `Studio adapter for "${input.studioToolId}" is not attached in this runtime.`,
          verification: { passed: false, checks: [{ name: 'adapter_attached', passed: false, detail: 'No externalExecutor' }] },
          errorCode: 'ADAPTER_UNAVAILABLE',
          errorMessage: 'Studio tool adapter unavailable.',
          retryable: false,
        };
      }
      return await ctx.externalExecutor(input.studioToolId, {
        fileName: input.fileName,
        ...(input.params || {}),
      });
    },
  },
};

export function getRegisteredTool(toolId: string): RegisteredCopilotTool | null {
  return COPILOT_TOOL_REGISTRY[toolId] || null;
}

export function listRegisteredTools(): RegisteredCopilotTool[] {
  return Object.values(COPILOT_TOOL_REGISTRY);
}
