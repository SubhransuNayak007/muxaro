import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

import {
  buildDocumentOverviewSnippet,
  compressNonPdfDocument,
  countLayoutWords,
  extractOfficeOrTextDocumentIR,
  isOfficeOrTextFile,
} from '../document-ingestion.ts';
import { buildRagSpaceIndex, queryRagSpace } from '../local-rag.ts';
import { selectActiveToolDefinitions } from '../v3/tool-dispatcher.ts';
import { extractInlineToolCall } from '../v3/webgpu-runtime.ts';

async function buildSampleResumeDocx(compression = 'STORE') {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p>
          <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
          <w:r><w:t>Subhransu Nayak</w:t></w:r>
        </w:p>
        <w:p>
          <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
          <w:r><w:t>Experience</w:t></w:r>
        </w:p>
        <w:p>
          <w:pPr><w:numPr/></w:pPr>
          <w:r><w:t>Principal AI Infrastructure Engineer at MUXARO &amp; Zero-Upload Systems labs.</w:t></w:r>
        </w:p>
        <w:tbl>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Core Stack</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>TypeScript, WebGPU, Rust, Fastify, PostgreSQL</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
      </w:body>
    </w:document>`
  );
  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression,
    ...(compression === 'DEFLATE' ? { compressionOptions: { level: 9 } } : {}),
  });
  return new File([bytes], 'Subhransu_Nayak_Resume.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

test('extracts .docx headings, lists, XML entities, and tables into DocumentLayoutIR and RAG index', async () => {
  const docx = await buildSampleResumeDocx('STORE');
  assert.equal(isOfficeOrTextFile(docx), true);

  const ir = await extractOfficeOrTextDocumentIR(docx);
  assert.ok(ir.blocks.length >= 4);
  assert.ok(ir.blocks.some((b) => b.kind === 'heading' && b.text.includes('Subhransu Nayak')));
  assert.ok(ir.blocks.some((b) => b.text.includes('MUXARO & Zero-Upload Systems')));
  assert.ok(ir.blocks.some((b) => b.kind === 'table' && b.text.includes('Core Stack | TypeScript, WebGPU')));
  assert.ok(countLayoutWords(ir) >= 15);

  const overview = buildDocumentOverviewSnippet(ir, 800);
  assert.match(overview, /Subhransu Nayak/);

  const rag = buildRagSpaceIndex('main', [ir]);
  const hits = queryRagSpace(rag, 'WebGPU PostgreSQL skills', 3);
  assert.ok(hits.length >= 1);
  assert.match(hits[0].snippet, /WebGPU/i);
});

test('compressNonPdfDocument reduces uncompressed OOXML/JSON honestly without bloating already-optimal files', async () => {
  const storeDocx = await buildSampleResumeDocx('STORE');
  const res = await compressNonPdfDocument(storeDocx);
  assert.equal(res.alreadyOptimal, false);
  assert.ok(res.compressedBytes < res.originalBytes);
  assert.match(res.compressedFile.name, /-compressed\.docx$/i);

  const optimalDocx = await buildSampleResumeDocx('DEFLATE');
  const optRes = await compressNonPdfDocument(optimalDocx);
  assert.equal(optRes.alreadyOptimal, true);
  assert.equal(optRes.compressedBytes, optRes.originalBytes);

  const verboseJson = new File([JSON.stringify({ ok: true, items: Array.from({ length: 20 }, (_, i) => ({ id: i })) }, null, 4)], 'payload.json', {
    type: 'application/json',
  });
  const jsonRes = await compressNonPdfDocument(verboseJson);
  assert.equal(jsonRes.alreadyOptimal, false);
  assert.equal(jsonRes.strategy, 'json-minify');
  assert.ok(jsonRes.compressedBytes < jsonRes.originalBytes);
});

test('tool dispatcher gives document tools (not media tools) for .docx and WebGPU tool parser handles tag/fenced calls', () => {
  const { tools } = selectActiveToolDefinitions({
    userGoal: 'compress this resume or convert it to pdf',
    hasPdfAttached: false,
    hasDocumentAttached: true,
    hasMediaAttached: false,
    allowWebTools: false,
    hasConnectedMcp: false,
  });
  const names = tools.map((t) => t.name);
  assert.ok(names.includes('query_workspace_docs'));
  assert.ok(names.includes('convert_document_to_pdf'));
  assert.ok(names.includes('compress_document'));
  assert.equal(names.includes('run_media_tool'), false);

  const parsedTag = extractInlineToolCall(
    'Running check.\n<tool_call>{"name":"convert_document_to_pdf","arguments":{"compressPdfAfter":true}}</tool_call>'
  );
  assert.equal(parsedTag.toolCalls?.length, 1);
  assert.equal(parsedTag.toolCalls?.[0]?.name, 'convert_document_to_pdf');
  assert.equal(parsedTag.toolCalls?.[0]?.arguments?.compressPdfAfter, true);

  const parsedFence = extractInlineToolCall(
    '```json\n{"name":"compress_document","arguments":{"convertToPdfFirst":false}}\n```'
  );
  assert.equal(parsedFence.toolCalls?.length, 1);
  assert.equal(parsedFence.toolCalls?.[0]?.name, 'compress_document');
});
