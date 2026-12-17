import { z } from 'zod';

export const TOOL_ARG_SCHEMAS: Record<string, z.ZodType<Record<string, unknown>>> = {
  run_pdf_tool: z.object({
    toolId: z.enum([
      'ocr_pdf',
      'remove_blank_pages',
      'smart_redact_pii',
      'add_header_footer',
      'add_watermark',
      'compress_pdf',
      'extract_tables_csv',
      'pdf_to_word',
      'pdf_to_images',
      'repair_pdf',
      'protect_pdf',
    ]),
    fileName: z.string().min(1).optional(),
    params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  }),
  run_media_tool: z.object({
    tool: z.enum(['compress', 'trim', 'extract_audio', 'aspect', 'normalizer', 'scrub', 'convert']).default('compress'),
    fileName: z.string().min(1).optional(),
    targetFormat: z.string().min(1).optional(),
    targetSizeMb: z.number().positive().max(2000).optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    aspectRatio: z.string().optional(),
  }),
  python_exec: z.object({
    code: z.string().min(1, 'Expected non-empty Python code string.'),
  }),
  query_workspace_docs: z.object({
    query: z.string().optional().default(''),
    topK: z.number().int().min(1).max(20).optional(),
  }),
  web_search: z.object({
    query: z.string().min(2, 'Expected search query >= 2 chars.'),
    limit: z.number().int().min(1).max(10).optional(),
  }),
  web_fetch: z.object({
    url: z.string().url('Expected valid http(s) URL.'),
  }),
  run_utility_tool: z.object({
    action: z.enum(['scan_secrets', 'hash_sha256', 'inspect_json_csv', 'generate_zod_schema', 'audit_csp', 'cron_next_runs']),
    inputText: z.string().min(1, 'Expected non-empty inputText string.'),
  }),
  save_episodic_note: z.object({
    ruleText: z.string().min(3, 'Expected concise preference/rule text >= 3 chars.').max(220),
  }),
  convert_document_to_pdf: z.object({
    fileName: z.string().min(1).optional(),
    compressPdfAfter: z.boolean().optional(),
  }),
  compress_document: z.object({
    fileName: z.string().min(1).optional(),
    convertToPdfFirst: z.boolean().optional(),
    targetSizeKb: z.number().min(20).max(50000).optional(),
    mode: z.enum(['balanced', 'grayscale', 'lossless', 'strong', 'max']).optional(),
  }),
  discover_studio_tools: z.object({
    keyword: z.string().optional().default(''),
  }),
  mcp_call_tool: z.object({
    serverId: z.string().min(1),
    toolName: z.string().min(1),
    args: z.record(z.string(), z.unknown()).optional(),
  }),
};

/**
 * Validates runtime tool arguments against typed Zod contracts and produces
 * self-healing diagnostic hints for LangGraph Reflexion recovery.
 */
export function validateToolArgsWithHints(
  toolName: string,
  args: Record<string, unknown>
): { ok: true; data: Record<string, unknown> } | { ok: false; diagnostic: string } {
  const schema = TOOL_ARG_SCHEMAS[toolName];
  if (!schema) return { ok: true, data: args };
  const parsed = schema.safeParse(args || {});
  if (parsed.success) return { ok: true, data: parsed.data };
  const issues = parsed.error.issues.map((iss) => `${iss.path.join('.') || 'args'}: ${iss.message}`).join('; ');
  return {
    ok: false,
    diagnostic: `Schema validation failed for "${toolName}": ${issues}. Hint: fix parameter types/ranges and retry.`,
  };
}
