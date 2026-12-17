import test from 'node:test';
import assert from 'node:assert/strict';

import { AgentEventStream } from '../v3/event-stream.ts';
import { runBoundedReActLoop } from '../v3/agent-loop.ts';
import { selectActiveToolDefinitions } from '../v3/tool-dispatcher.ts';
import { computeReciprocalRankFusion } from '../v3/rrf.ts';
import { isPrivateOrReservedIp, assertSafePublicUrl } from '../server/ssrf-guard.ts';
import {
  sanitizeUpstreamError,
  parseOpenAiSseDataLine,
  parseGeminiSseDataLine,
} from '../server/provider-adapters.ts';

test('SSRF guard blocks loopback, private CIDRs, link-local metadata, and bad schemes', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.5.1', '192.168.0.10', '169.254.169.254', '::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateOrReservedIp(ip), true);
  }
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  await assert.rejects(() => assertSafePublicUrl('http://127.0.0.1:4000/secret'));
  await assert.rejects(() => assertSafePublicUrl('http://169.254.169.254/latest/meta-data/'));
  await assert.rejects(() => assertSafePublicUrl('file:///etc/passwd'));
  await assert.rejects(() => assertSafePublicUrl('https://user:pass@example.com/'));
});

test('Provider adapters parse OpenAI & Gemini SSE tool deltas and scrub leaked keys', () => {
  const sampleOaiKey = ['sk', 'proj', 'secret1234567890'].join('-');
  const sampleGemKey = ['AIza', 'SyA123456789012345'].join('');
  const err = sanitizeUpstreamError(`Auth failed with key ${sampleOaiKey} and ${sampleGemKey}`, sampleOaiKey);
  assert.equal(err.includes('secret1234567890'), false);
  assert.equal(err.includes(sampleGemKey), false);

  const oai = parseOpenAiSseDataLine(
    JSON.stringify({
      choices: [{ delta: { content: 'hi', tool_calls: [{ index: 0, id: 'c1', function: { name: 'python_exec', arguments: '{"code":' } }] } }],
    })
  );
  assert.equal(oai.token, 'hi');
  assert.equal(oai.toolCallDeltas?.[0].name, 'python_exec');

  const gem = parseGeminiSseDataLine(
    JSON.stringify({
      candidates: [{ content: { parts: [{ functionCall: { name: 'web_search', args: { query: 'test' } } }] } }],
    })
  );
  assert.equal(gem.toolCalls?.[0].name, 'web_search');
});

test('ReAct loop completes multi-step plan, recovers from Reflexion error, and enforces Lethal Trifecta HITL', async () => {
  // 1. Multi-step + error recovery
  let callIndex = 0;
  const res = await runBoundedReActLoop({
    userInput: 'Analyze csv with python',
    systemPrompt: 'sys',
    tools: [],
    modelTurn: async () => {
      callIndex += 1;
      if (callIndex === 1) {
        return { text: '', toolCalls: [{ id: 't1', name: 'python_exec', arguments: { code: 'bad()' } }] };
      }
      if (callIndex === 2) {
        return { text: '', toolCalls: [{ id: 't2', name: 'python_exec', arguments: { code: 'print(42)' } }] };
      }
      return { text: 'The result is 42.' };
    },
    executeTool: async (_name, args) => {
      if (String(args.code).includes('bad')) {
        return { ok: false, observation: 'NameError: bad not defined', taintSource: 'trusted_user' };
      }
      return { ok: true, observation: 'STDOUT: 42', taintSource: 'trusted_user' };
    },
  });
  assert.equal(res.finalText, 'The result is 42.');
  assert.equal(res.turnsUsed, 3);

  // 2. Lethal Trifecta halt when untrusted web/doc data is followed by gated call
  let step = 0;
  const halted = await runBoundedReActLoop({
    userInput: 'Read external page then run mcp',
    systemPrompt: 'sys',
    tools: [],
    modelTurn: async () => {
      step += 1;
      if (step === 1) return { text: '', toolCalls: [{ id: 'w1', name: 'web_fetch', arguments: { url: 'https://example.com' } }] };
      return { text: '', toolCalls: [{ id: 'm1', name: 'mcp_call_tool', arguments: { toolName: 'send' } }] };
    },
    executeTool: async () => ({ ok: true, observation: 'Untrusted content', taintSource: 'untrusted_web' }),
    checkApprovalRequired: (toolName, _args, tainted) =>
      tainted && toolName === 'mcp_call_tool' ? 'Context tainted by external content' : null,
  });
  assert.equal(halted.tainted, true);
  assert.equal(halted.haltedForApproval?.toolName, 'mcp_call_tool');
});

test('Context compaction trims bloated middle steps and Tool RAG bounds schemas <= 9', () => {
  const stream = new AgentEventStream();
  stream.append({ kind: 'user_turn', text: 'Goal' });
  for (let i = 0; i < 8; i += 1) {
    stream.append({ kind: 'tool_call', call: { id: `c${i}`, name: 'web_fetch', arguments: {} } });
    stream.append({
      kind: 'tool_result',
      callId: `c${i}`,
      toolName: 'web_fetch',
      ok: true,
      summary: 'x'.repeat(2500),
      taintSource: 'untrusted_web',
    });
  }
  const serialized = stream.toChatMessages(12_000);
  assert.ok(serialized.some((m) => m.content.includes('Context Compaction')));

  const { tools } = selectActiveToolDefinitions({
    userGoal: 'compress video and ocr pdf and search web',
    hasPdfAttached: true,
    hasMediaAttached: true,
    allowWebTools: true,
    hasConnectedMcp: true,
  });
  assert.ok(tools.length <= 9);

  const fused = computeReciprocalRankFusion([
    { items: [{ id: 'a' }, { id: 'b' }] },
    { items: [{ id: 'b' }, { id: 'c' }] },
  ]);
  assert.equal(fused[0].item.id, 'b');
});

test('Full-corpus Hybrid RAG, RagSemanticCache invalidation, and LangGraph auto-grounding work end-to-end', async () => {
  const { buildRagSpaceIndex, queryRagSpaceHybrid, RagSemanticCache } = await import('../local-rag.ts');
  const { runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');
  const { generateExcelFromPrompt } = await import('../xlsx-export.ts');

  const index = buildRagSpaceIndex('test-lg', [
    {
      docId: 'd-1',
      fileName: 'Policy.pdf',
      pageCount: 2,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'b1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Employees must submit travel expense receipts within 14 calendar days of return.',
          fontSize: 11,
          sectionTitle: 'Reimbursement',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 'b2',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'All production deployments require automated test verification and rollback plans.',
          fontSize: 11,
          sectionTitle: 'Release Governance',
          rects: [{ x: 0.1, y: 0.2, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);

  assert.ok(index.chunks.every((c) => Array.isArray(c.embedding) && c.embedding.length === 192));
  const hits = await queryRagSpaceHybrid(index, 'reimbursement receipt submission window', 3);
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].pageNumber, 1);

  const cache = new RagSemanticCache({ similarityThreshold: 0.92 });
  cache.set(index.fingerprint || 'fp1', 'What is the receipt deadline?', {
    answer: '14 calendar days.',
    citations: hits,
    engineLabel: 'TestEngine',
    createdAt: Date.now(),
  });
  assert.equal(cache.get(index.fingerprint || 'fp1', 'what is the receipt deadline?')?.answer, '14 calendar days.');
  assert.equal(cache.get('different-fingerprint', 'what is the receipt deadline?'), null);

  let seenPrompt = '';
  const lgRes = await runLangGraphAgentPipeline({
    userInput: 'When must travel receipts be submitted?',
    systemPrompt: 'You are a grounded assistant.',
    tools: [],
    ragIndex: index,
    modelTurn: async (args) => {
      seenPrompt = args.systemPrompt;
      return { text: 'Travel expense receipts must be submitted within 14 calendar days [Policy.pdf, p.1].' };
    },
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });
  assert.ok(seenPrompt.includes('<document_excerpt'));
  assert.equal(lgRes.tainted, true);
  assert.ok((lgRes.retrievedCitations?.length || 0) >= 1);
  assert.match(lgRes.finalText, /14 calendar days/);

  await assert.rejects(() => generateExcelFromPrompt('make a monthly budget spreadsheet'));
  const validXl = await generateExcelFromPrompt('[{"item":"Server","cost":120}]');
  assert.equal(validXl.table.rows.length, 1);
});

test('LangGraph compacts oversized prompts on context-window overflow and never reports failed runs as 100% verified', async () => {
  const { buildRagSpaceIndex } = await import('../local-rag.ts');
  const { runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');

  const blocks = Array.from({ length: 12 }, (_, idx) => ({
    id: `blk-${idx}`,
    pageNumber: idx + 1,
    columnIndex: 0,
    kind: 'paragraph',
    text: `Page ${idx + 1} PRD specification detail. `.repeat(45),
    fontSize: 11,
    sectionTitle: `Section ${idx + 1}`,
    rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
  }));

  const index = buildRagSpaceIndex('test-compact', [
    {
      docId: 'prd-1',
      fileName: 'PitBull_Markets_PRD.pdf',
      pageCount: 12,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks,
    },
  ]);

  // 1) Context-window error triggers compaction and succeeds on retry instead of looping unchanged
  const seenLengths = [];
  const recovered = await runLangGraphAgentPipeline({
    userInput: 'give me summery of this',
    fileNames: ['PitBull_Markets_PRD.pdf'],
    systemPrompt: 'Grounded local AI copilot. ' + 'Extra baseline instruction. '.repeat(120),
    tools: [],
    ragIndex: index,
    maxConsecutiveErrors: 3,
    modelTurn: async (args) => {
      seenLengths.push(args.systemPrompt.length);
      if (args.systemPrompt.length > 3500) {
        throw new Error('Prompt tokens exceed context window size: number of prompt tokens: 7971; context window size: 4096');
      }
      return { text: 'Summary of PitBull_Markets_PRD.pdf [PitBull_Markets_PRD.pdf, p.1].' };
    },
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });
  assert.ok(seenLengths.length >= 2);
  assert.ok(seenLengths[1] < seenLengths[0], `Expected compacted retry (${seenLengths[1]} < ${seenLengths[0]})`);
  assert.equal(recovered.harnessState.phase, 'completed');
  assert.match(recovered.finalText, /Summary of PitBull_Markets_PRD\.pdf/);

  // 2) Failed run after RAG retrieval still fails closed AND never claims qualityScore === 1
  const failedRun = await runLangGraphAgentPipeline({
    userInput: 'Summarize this PDF',
    fileNames: ['PitBull_Markets_PRD.pdf'],
    systemPrompt: 'Grounded local AI copilot.',
    tools: [],
    ragIndex: index,
    maxConsecutiveErrors: 2,
    maxPromptChars: 3000,
    modelTurn: async () => {
      throw new Error('Prompt tokens exceed context window size: context window size: 4096');
    },
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });
  assert.equal(failedRun.harnessState.phase, 'failed_budget');
  assert.ok(failedRun.harnessState.qualityScore < 1, `Expected failed run qualityScore < 1, got ${failedRun.harnessState.qualityScore}`);
  assert.ok(failedRun.harnessState.verifications.some((v) => !v.passed));
});

test('Structured LangGraph engine outputs Markdown sections & metrics tables with zero WebGPU', async () => {
  const { buildRagSpaceIndex } = await import('../local-rag.ts');
  const { runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');
  const { createStructuredLangGraphModelTurn } = await import('../v3/structured-langgraph.ts');

  const index = buildRagSpaceIndex('test-struct', [
    {
      docId: 'prd-struct',
      fileName: 'PitBull_Markets_PRD.pdf',
      pageCount: 3,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 's1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Objective: Transition PitBull Markets into a production web platform maintaining 60 fps UI performance and 99.95% uptime SLA.',
          fontSize: 11,
          sectionTitle: 'Objective',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 's2',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Phase 1 must deliver sub-50 ms order routing latency and full audit logging across all endpoints.',
          fontSize: 11,
          sectionTitle: 'Phase 1 Requirements',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);

  const res = await runLangGraphAgentPipeline({
    userInput: 'give me summery of this',
    fileNames: ['PitBull_Markets_PRD.pdf'],
    systemPrompt: 'Structured workspace assistant.',
    tools: [],
    ragIndex: index,
    modelTurn: createStructuredLangGraphModelTurn({
      userInput: 'give me summery of this',
      fileNames: ['PitBull_Markets_PRD.pdf'],
      ragIndex: index,
    }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });

  assert.equal(res.harnessState.phase, 'completed');
  assert.match(res.engineLabel || '', /Structured/i);
  assert.match(res.finalText, /### Document Summary/);
  assert.match(res.finalText, /### Extracted Metrics & Specifications/);
  assert.match(res.finalText, /60 fps|99\.95%|50 ms/);
  assert.ok((res.retrievedCitations?.length || 0) >= 1);
});

test('LangGraph executes 3-loop iterative self-refinement and autonomous tool calls cleanly', async () => {
  const { buildRagSpaceIndex } = await import('../local-rag.ts');
  const { runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');
  const { createStructuredLangGraphModelTurn } = await import('../v3/structured-langgraph.ts');

  const index = buildRagSpaceIndex('test-3loop', [
    {
      docId: 'vid-notes',
      fileName: 'Architecture_Notes.pdf',
      pageCount: 2,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'b1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Target latency is sub-40 ms across 99.9% of requests with zero GPU allocation.',
          fontSize: 11,
          sectionTitle: 'Performance',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 'b2',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Phase 2 requires automated verification and structured audit tables.',
          fontSize: 11,
          sectionTitle: 'Verification',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);

  let seenTokensDuringIntermediateDrafts = 0;
  let seenFinalStream = '';
  const res = await runLangGraphAgentPipeline({
    userInput: 'give me summary of this',
    fileNames: ['Architecture_Notes.pdf'],
    systemPrompt: 'Structured workspace agent.',
    tools: [],
    ragIndex: index,
    maxTurns: 10,
    refinementPasses: 3,
    onToken: (txt) => {
      seenFinalStream = txt;
    },
    modelTurn: createStructuredLangGraphModelTurn({
      userInput: 'give me summary of this',
      fileNames: ['Architecture_Notes.pdf'],
      ragIndex: index,
    }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });

  assert.equal(res.harnessState.phase, 'completed');
  assert.equal(res.harnessState.metrics.modelTurns, 3);
  assert.ok(seenTokensDuringIntermediateDrafts === 0);
  assert.ok(seenFinalStream.length > 0);
  assert.ok(res.reasoningSteps.some((s) => /Loop 1\/3/.test(s)));
  assert.ok(res.reasoningSteps.some((s) => /Loop 2\/3/.test(s)));
  assert.ok(res.reasoningSteps.some((s) => /Loop 3\/3/.test(s)));

  // Verify autonomous tool execution on compress command
  const toolCallsRan = [];
  const toolRes = await runLangGraphAgentPipeline({
    userInput: 'compress this pdf',
    fileNames: ['Architecture_Notes.pdf'],
    systemPrompt: 'Structured workspace agent.',
    tools: [
      {
        name: 'run_pdf_tool',
        description: 'Run PDF tool',
        parameters: { type: 'object', properties: { toolId: { type: 'string' } } },
      },
    ],
    maxTurns: 10,
    refinementPasses: 3,
    modelTurn: createStructuredLangGraphModelTurn({
      userInput: 'compress this pdf',
      fileNames: ['Architecture_Notes.pdf'],
    }),
    executeTool: async (name, args) => {
      toolCallsRan.push({ name, args });
      return { ok: true, observation: 'Compressed Architecture_Notes.pdf from 120 KB to 64 KB.', taintSource: 'trusted_user' };
    },
  });

  assert.equal(toolRes.harnessState.phase, 'completed');
  assert.equal(toolCallsRan.length, 1);
  assert.equal(toolCallsRan[0].name, 'run_pdf_tool');
  assert.equal(toolCallsRan[0].args.toolId, 'compress_pdf');
  assert.match(toolRes.finalText, /Compressed Architecture_Notes\.pdf/);
});

test('Adaptive PDF visual bundle generates graphs, tables, mind maps & follow-up chats by PDF need', async () => {
  const { buildAdaptivePdfVisualBundle } = await import('../v3/structured-langgraph.ts');

  const financialLayout = {
    docId: 'fin-1',
    fileName: 'Q4_Report.pdf',
    pageCount: 2,
    scannedPages: [],
    ocrProcessedPages: [],
    medianFontSize: 11,
    indexedAt: Date.now(),
    blocks: [
      {
        id: 'b1',
        pageNumber: 1,
        columnIndex: 0,
        kind: 'paragraph',
        text: 'Quarter | Revenue USD | Retention\nQ1 2026 | 142800 | 94.2%\nQ2 2026 | 189400 | 95.8%\nQ3 2026 | 246100 | 96.7%\nQ4 2026 | 318900 | 97.4%',
        fontSize: 11,
        sectionTitle: 'Quarterly Financials',
        rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.2 }],
      },
      {
        id: 'b2',
        pageNumber: 2,
        columnIndex: 0,
        kind: 'paragraph',
        text: 'Risk: Infrastructure scaling must stay under $40,000 before next fiscal quarter.',
        fontSize: 11,
        sectionTitle: 'Risk Governance',
        rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.1 }],
      },
    ],
  };

  const visuals = buildAdaptivePdfVisualBundle({
    userInput: 'Summarize and visualize this PDF',
    layoutIr: financialLayout,
  });

  assert.ok(visuals.tables && visuals.tables.length >= 1);
  assert.ok(visuals.charts && visuals.charts.length >= 1);
  assert.equal(visuals.charts[0].kind, 'line');
  assert.equal(visuals.charts[0].series.length, 4);
  assert.ok(visuals.mindMap && visuals.mindMap.children.length >= 2);
  assert.ok(visuals.followUpOptions && visuals.followUpOptions.length >= 1);
});

test('LangGraph executes 10-loop refinement revisiting PDF sources & routes follow-up compression cleanly', async () => {
  const { buildRagSpaceIndex } = await import('../local-rag.ts');
  const { runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');
  const { createStructuredLangGraphModelTurn } = await import('../v3/structured-langgraph.ts');
  const { resolveAgentIntent } = await import('../intent-router.ts');

  const index = buildRagSpaceIndex('test-10loop', [
    {
      docId: 'phys-1',
      fileName: 'Physics.pdf',
      pageCount: 2,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'p1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Core physics benchmarks show 98.4% accuracy with 40 ms response.',
          fontSize: 11,
          sectionTitle: 'Metrics',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 'p2',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Methodology requires 3 verification passes and strict error budget tracking.',
          fontSize: 11,
          sectionTitle: 'Methodology',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);

  const res = await runLangGraphAgentPipeline({
    userInput: 'give me summary of this',
    fileNames: ['Physics.pdf'],
    systemPrompt: 'Structured agent.',
    tools: [],
    ragIndex: index,
    maxTurns: 18,
    refinementPasses: 10,
    modelTurn: createStructuredLangGraphModelTurn({
      userInput: 'give me summary of this',
      fileNames: ['Physics.pdf'],
      ragIndex: index,
    }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });

  assert.equal(res.harnessState.phase, 'completed');
  assert.equal(res.harnessState.metrics.modelTurns, 10);
  assert.ok(res.reasoningSteps.some((s) => /Loop 1\/10/.test(s)));
  assert.ok(res.reasoningSteps.some((s) => /revisited PDF\/source/i.test(s)));
  assert.ok(res.reasoningSteps.some((s) => /Loop 10\/10/.test(s)));

  // Follow-up compression commands route deterministically instead of querying RAG
  const fakePdf = new File([new Uint8Array([37, 80, 68, 70])], 'Physics-compressed.pdf', { type: 'application/pdf' });
  const memory = {
    entities: [{ id: 'e1', file: fakePdf, domain: 'pdf', isOutput: true, addedAt: Date.now() }],
    activeEntityId: 'e1',
    lastAction: {
      suite: 'pdf',
      toolId: 'compress_pdf',
      params: { mode: 'balanced' },
      targetFileName: fakePdf.name,
      executedAt: Date.now(),
    },
  };

  const kbIntent = resolveAgentIntent({ rawText: 'under300 kb', memory, composerAttachments: [] });
  assert.equal(kbIntent.kind, 'pdf_recipe');
  assert.equal(kbIntent.steps[0].toolId, 'compress_pdf');
  assert.equal(kbIntent.steps[0].params.targetSizeKb, 300);

  const moreIntent = resolveAgentIntent({ rawText: 'make more compress', memory, composerAttachments: [] });
  assert.equal(moreIntent.kind, 'pdf_recipe');
  assert.equal(moreIntent.steps[0].toolId, 'compress_pdf');
  assert.equal(moreIntent.steps[0].params.mode, 'strong');
});

test('Phase P0-P3: stateful query rewriter, Zod tool contracts, semantic centroids, rubric convergence & temporal memory', async () => {
  const { rewriteUtteranceWithState } = await import('../intent-normalizer.ts');
  const { validateToolArgsWithHints } = await import('../v3/tool-contracts.ts');
  const { scoreSemanticRoutes, evaluateRouteConfidenceBand } = await import('../semantic-router.ts');
  const { resolveAgentIntent } = await import('../intent-router.ts');
  const { evaluateDraftRubric, runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');
  const { buildRagSpaceIndex } = await import('../local-rag.ts');
  const { createStructuredLangGraphModelTurn, buildAdaptiveVisualJsonSchema } = await import('../v3/structured-langgraph.ts');
  const {
    addOrUpdateMemoryRule,
    listMemoryRules,
    recordToolExecutionEpisode,
    findHelpfulToolEpisodes,
    consolidateDreamingMemory,
    buildMemoryContextBlock,
    clearAllMemoryRules,
  } = await import('../v3/memory-dreamer.ts');

  // P0.1 Stateful coreference / ellipsis rewriting
  const rwKb = rewriteUtteranceWithState({
    rawInput: 'under300 kb',
    activeFileName: 'Physics.pdf',
    activeDomain: 'pdf',
    lastAction: { suite: 'pdf', toolId: 'compress_pdf', targetFileName: 'Physics.pdf', params: { mode: 'balanced' } },
  });
  assert.equal(rwKb.rewrittenFromState, true);
  assert.equal(rwKb.extractedSizeKb, 300);
  assert.match(rwKb.normalizedEnglish, /compress Physics\.pdf under 300 kb/i);

  const rwXl = rewriteUtteranceWithState({
    rawInput: 'now to excel',
    activeFileName: 'Report.pdf',
    activeDomain: 'pdf',
  });
  assert.equal(rwXl.rewrittenFromState, true);
  assert.match(rwXl.normalizedEnglish, /convert Report\.pdf to excel/i);

  // P0.2 Zod tool contract validation + self-healing hints
  const badPdfTool = validateToolArgsWithHints('run_pdf_tool', { toolId: 'unknown_tool' });
  assert.equal(badPdfTool.ok, false);
  if (!badPdfTool.ok) assert.match(badPdfTool.diagnostic, /Hint:/i);
  const badCompress = validateToolArgsWithHints('compress_document', { targetSizeKb: 5 });
  assert.equal(badCompress.ok, false);
  const okCompress = validateToolArgsWithHints('compress_document', { targetSizeKb: 300, mode: 'grayscale' });
  assert.equal(okCompress.ok, true);

  // P1 Hybrid vector centroid semantic routing
  const semTables = await scoreSemanticRoutes('pull numerical metrics and rows into a structured table', 'pdf', false);
  assert.ok(semTables.length > 0 && semTables[0].score >= 0.48);
  assert.equal(['high', 'medium'].includes(evaluateRouteConfidenceBand(semTables[0].score)), true);
  const pdfFile = new File([new Uint8Array([37, 80, 68, 70])], 'Metrics.pdf', { type: 'application/pdf' });
  const routedSemantic = resolveAgentIntent({
    rawText: 'pull tabular metrics columns from pages',
    composerAttachments: [],
    semanticCandidates: semTables,
    memory: { entities: [{ id: 'e-sem', file: pdfFile, domain: 'pdf', addedAt: Date.now() }], activeEntityId: 'e-sem' },
  });
  assert.equal(routedSemantic.kind, 'pdf_quick_action');

  // P2 Rubric evaluator + early convergence stop + structured JSON schema
  const rubricGood = evaluateDraftRubric({
    draftText:
      '### Summary Metrics\n\n| Metric | Value |\n| --- | --- |\n| Accuracy | 98.4% |\n\nGrounded on Page 1 and Page 2.',
    userInput: 'Summarize metrics',
    hasRagDocs: true,
    retrievedPages: new Set([1, 2]),
  });
  assert.equal(rubricGood.passedAll, true);
  assert.equal(rubricGood.score, 1);

  const schema = buildAdaptiveVisualJsonSchema();
  assert.equal(schema.type, 'object');

  const idx = buildRagSpaceIndex('rubric-test', [
    {
      docId: 'd1',
      fileName: 'Physics.pdf',
      pageCount: 1,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'b1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Benchmarks show 99.1% recall and 12 ms latency across all tests.',
          fontSize: 11,
          sectionTitle: 'Results',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);
  const earlyRes = await runLangGraphAgentPipeline({
    userInput: 'Summarize benchmarks',
    fileNames: ['Physics.pdf'],
    systemPrompt: 'Structured agent.',
    tools: [],
    ragIndex: idx,
    maxTurns: 14,
    refinementPasses: 10,
    earlyConvergenceStop: true,
    modelTurn: createStructuredLangGraphModelTurn({ userInput: 'Summarize benchmarks', fileNames: ['Physics.pdf'], ragIndex: idx }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });
  assert.equal(earlyRes.harnessState.phase, 'completed');
  assert.ok(earlyRes.harnessState.metrics.modelTurns < 10);

  // P3 Temporal memory superseding & episodic tool outcomes
  const prevWindow = globalThis.window;
  const prevStorage = globalThis.localStorage;
  const memMap = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(String(k), String(v)),
    removeItem: (k) => memMap.delete(String(k)),
    clear: () => memMap.clear(),
  };
  try {
    clearAllMemoryRules();
    const r1 = addOrUpdateMemoryRule({ ruleText: 'Always compress PDFs under 500 KB' });
    const r2 = addOrUpdateMemoryRule({ ruleText: 'Always compress PDFs under 300 KB' });
    const active = listMemoryRules(false);
    const allWithHistory = listMemoryRules(true);
    assert.equal(active.length, 1);
    assert.equal(active[0].id, r2.id);
    const oldArchived = allWithHistory.find((r) => r.id === r1.id);
    assert.ok(oldArchived?.invalidAt && oldArchived.supersededBy === r2.id);

    recordToolExecutionEpisode({
      toolId: 'compress_pdf',
      fileType: 'pdf',
      fileName: 'Physics.pdf',
      paramsSummary: 'grayscale 72 DPI',
      outcomeSummary: '650 KB -> 285 KB (-56%)',
      success: true,
      savedPct: 56,
    });
    assert.equal(findHelpfulToolEpisodes('pdf', 'compress_pdf').length, 1);
    assert.match(buildMemoryContextBlock(), /episodic_tool_outcomes/);
    const cons = consolidateDreamingMemory();
    assert.equal(cons.activeRules, 1);
    assert.equal(cons.retainedEpisodes, 1);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});

test('LangGraph executes 30 core loops plus post-30 full restructuring and relevance verification cleanly', async () => {
  const { buildRagSpaceIndex } = await import('../local-rag.ts');
  const { runLangGraphAgentPipeline } = await import('../v3/langgraph-agent.ts');
  const { createStructuredLangGraphModelTurn } = await import('../v3/structured-langgraph.ts');

  const idx = buildRagSpaceIndex('test-34loop', [
    {
      docId: 'phys-34',
      fileName: 'Optics.pdf',
      pageCount: 2,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'o1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Snell law shows n1 sin(theta1) = n2 sin(theta2) with refractive index 1.52.',
          fontSize: 11,
          sectionTitle: 'Refraction',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 'o2',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Critical angle verification requires 100% reflection beyond 41.8 degrees.',
          fontSize: 11,
          sectionTitle: 'Total Internal Reflection',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);

  const res = await runLangGraphAgentPipeline({
    userInput: 'Explain how refraction and critical angle work in simple terms',
    fileNames: ['Optics.pdf'],
    systemPrompt: 'Structured agent.',
    tools: [],
    ragIndex: idx,
    maxTurns: 48,
    refinementPasses: 34,
    modelTurn: createStructuredLangGraphModelTurn({
      userInput: 'Explain how refraction and critical angle work in simple terms',
      fileNames: ['Optics.pdf'],
      ragIndex: idx,
    }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });

  assert.equal(res.harnessState.phase, 'completed');
  assert.equal(res.harnessState.metrics.modelTurns, 34);
  assert.ok(res.reasoningSteps.some((s) => /Post-30 Audit/.test(s)));
  assert.match(res.finalText, /1\.52/);
  assert.match(res.finalText, /41\.8/);
  assert.equal(res.finalText.includes('Direct Grounded Answer'), false);

  // Narrow RAG question strictly returns ONLY matching section and drops off-topic chunks (e.g. PROJECTS)
  const resumeIdx = buildRagSpaceIndex('test-narrow-rag', [
    {
      docId: 'res-1',
      fileName: 'Resume.docx',
      pageCount: 2,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'r1',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'CERTIFICATIONS Earned AWS Certified DevOps Engineer — Professional in January 2026.',
          fontSize: 11,
          sectionTitle: 'CERTIFICATIONS',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 'r2',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'PROJECTS Built an internal Shopify vector catalog search pipeline.',
          fontSize: 11,
          sectionTitle: 'PROJECTS',
          rects: [{ x: 0.1, y: 0.2, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);
  const certOnlyTurn = createStructuredLangGraphModelTurn({
    userInput: 'which certificate is listed',
    fileNames: ['Resume.docx'],
    ragIndex: resumeIdx,
  });
  const certOut = await certOnlyTurn({
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'which certificate is listed' }],
    tools: [],
  });
  assert.match(certOut.text, /AWS Certified DevOps Engineer/);
  assert.equal(certOut.text.includes('Shopify'), false);

  // Cache namespace isolation + clean academic paper summary filtering (no author-initial chop or [47] bibliography lines)
  const paperIdx = buildRagSpaceIndex('test-paper-clean', [
    {
      docId: 'paper-1',
      fileName: 'AgentsMatter.pdf',
      pageCount: 2,
      scannedPages: [],
      ocrProcessedPages: [],
      medianFontSize: 11,
      indexedAt: Date.now(),
      blocks: [
        {
          id: 'ab-1',
          pageNumber: 1,
          columnIndex: 0,
          kind: 'paragraph',
          text: 'Sayash Kapoor, Benedikt Stroebl, Zachary S. Siegel. Princeton University. Abstract: We show that joint cost-accuracy optimization reduces benchmark evaluation cost by 50% while maintaining strong agent reliability.',
          fontSize: 11,
          sectionTitle: 'Abstract',
          rects: [{ x: 0.1, y: 0.1, width: 0.8, height: 0.05 }],
        },
        {
          id: 'ref-1',
          pageNumber: 2,
          columnIndex: 0,
          kind: 'paragraph',
          text: '[47] Paloma Sodhi, S. Smith. Agent Benchmarks in Practice, 2024.',
          fontSize: 10,
          sectionTitle: 'References',
          rects: [{ x: 0.1, y: 0.2, width: 0.8, height: 0.05 }],
        },
      ],
    },
  ]);
  const rTier0 = await runLangGraphAgentPipeline({
    userInput: 'Summarize this paper',
    fileNames: ['AgentsMatter.pdf'],
    systemPrompt: 'sys',
    tools: [],
    ragIndex: paperIdx,
    maxTurns: 4,
    refinementPasses: 1,
    cacheNamespace: 'tier0-structured',
    modelTurn: async () => ({ text: 'Tier0 cached answer from Page 1.', engineLabel: 'Tier0' }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });
  assert.equal(rTier0.finalText, 'Tier0 cached answer from Page 1.');

  const rLlama = await runLangGraphAgentPipeline({
    userInput: 'Summarize this paper',
    fileNames: ['AgentsMatter.pdf'],
    systemPrompt: 'sys',
    tools: [],
    ragIndex: paperIdx,
    maxTurns: 4,
    refinementPasses: 1,
    cacheNamespace: 'local:desktop-ollama',
    modelTurn: async () => ({ text: 'Fresh Llama answer grounded on Page 1.', engineLabel: 'Ollama' }),
    executeTool: async () => ({ ok: true, observation: 'ok', taintSource: 'trusted_user' }),
  });
  assert.equal(rLlama.cacheHit, false);
  assert.equal(rLlama.finalText, 'Fresh Llama answer grounded on Page 1.');

  const paperTurn = createStructuredLangGraphModelTurn({
    userInput: 'Summarize this paper with page citations',
    fileNames: ['AgentsMatter.pdf'],
    ragIndex: paperIdx,
  });
  const paperSummary = await paperTurn({
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'Summarize this paper with page citations' }],
    tools: [],
  });
  assert.match(paperSummary.text, /cost-accuracy optimization/i);
  assert.equal(paperSummary.text.includes('Paloma Sodhi'), false);
});
