import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canonicalCallSignature,
  deriveInitialPlanChecklist,
  evaluateFinalResponseQuality,
  hasVerifiedFileOperationEvidence,
  evaluateToolPostcondition,
  requiresVerifiedFileOperation,
  synthesizeReflexionLesson,
} from '../v3/agent-harness.ts';
import { runBoundedReActLoop } from '../v3/agent-loop.ts';
import { selectActiveToolDefinitions } from '../v3/tool-dispatcher.ts';

test('Agent Harness derives multi-step plans cleanly for compound tasks', () => {
  const plan = deriveInitialPlanChecklist(
    'Extract tables from report.pdf then generate chart with python',
    ['report.pdf']
  );
  assert.ok(plan.length >= 4);
  assert.ok(plan[0].label.includes('report.pdf'));
  assert.equal(plan[plan.length - 1].id, 'p-verify');
});

test('Agent Harness blocks duplicate stagnating tool calls and triggers verbal Reflexion', async () => {
  let turns = 0;
  let execCalls = 0;
  const res = await runBoundedReActLoop({
    userInput: 'Run python check',
    systemPrompt: 'sys',
    tools: [],
    maxTurns: 4,
    modelTurn: async () => {
      turns += 1;
      if (turns <= 2) {
        return { text: '', toolCalls: [{ id: `c${turns}`, name: 'python_exec', arguments: { code: 'x=1' } }] };
      }
      return { text: 'Adjusted cleanly after stagnation guard.' };
    },
    executeTool: async () => {
      execCalls += 1;
      return { ok: true, observation: 'STDOUT: ok', taintSource: 'trusted_user' };
    },
  });

  assert.equal(execCalls, 1);
  assert.equal(res.harnessState.stagnationBlockedCount, 1);
  assert.ok(res.harnessState.reflexionLessons.some((l) => l.includes('Stagnation Guard')));
  assert.equal(res.harnessState.phase, 'completed');
  assert.equal(res.harnessState.metrics?.modelTurns, 3);
  assert.equal(res.harnessState.metrics?.toolCalls, 2);
  assert.ok(res.harnessState.metrics?.elapsedMs >= 0);
});

test('Agent Harness evaluates postconditions and exposes run_utility_tool when dev keywords match', () => {
  const check = evaluateToolPostcondition('run_pdf_tool', {
    ok: true,
    observation: 'Compressed (Output: out.pdf, size: 0 bytes)',
  });
  assert.equal(check.passed, false);

  const lesson = synthesizeReflexionLesson({
    toolName: 'run_pdf_tool',
    observation: 'No PDF file is attached',
  });
  assert.ok(lesson.includes('Reflexion'));

  const { tools } = selectActiveToolDefinitions({
    userGoal: 'scan secrets and generate zod schema from json',
    hasPdfAttached: false,
    hasMediaAttached: false,
    allowWebTools: false,
    hasConnectedMcp: false,
  });
  assert.ok(tools.some((t) => t.name === 'run_utility_tool'));
  assert.equal(
    canonicalCallSignature('t', { b: 2, a: 1 }),
    canonicalCallSignature('t', { a: 1, b: 2 })
  );
});

test('Agent Harness fails closed after repeated model failures without claiming completion', async () => {
  const res = await runBoundedReActLoop({
    userInput: 'Create a verified output',
    systemPrompt: 'sys',
    tools: [],
    maxTurns: 4,
    maxConsecutiveErrors: 2,
    modelTurn: async () => {
      throw new Error('simulated provider failure');
    },
    executeTool: async () => ({ ok: true, observation: 'unused', taintSource: 'trusted_user' }),
  });

  assert.equal(res.harnessState.phase, 'failed_budget');
  assert.match(res.finalText, /No unverified result was returned/);
  assert.equal(res.harnessState.metrics?.modelTurns, 2);
});

test('Agent Harness does not mark file work complete without a verified operation result', () => {
  const userInput = 'Compress this PDF and save the smaller copy';
  const fileNames = ['report.pdf'];
  const events = [
    { id: 'e1', ts: 1, kind: 'user_turn', text: userInput, fileNames },
    { id: 'e2', ts: 2, kind: 'tool_result', callId: 'c1', toolName: 'discover_studio_tools', ok: true, summary: 'Found PDF tools', taintSource: 'trusted_user' },
  ];
  const verifications = [{ checkName: 'discover_studio_tools', passed: true, detail: 'Found route', score: 1 }];

  assert.equal(requiresVerifiedFileOperation(userInput, fileNames), true);
  assert.equal(hasVerifiedFileOperationEvidence({ userInput, events, verifications }), false);
  const quality = evaluateFinalResponseQuality({
    userInput,
    fileNames,
    finalText: 'Done, I compressed the PDF successfully.',
    events,
    verifications,
  });
  assert.equal(quality.passed, false);
  assert.ok(quality.issues.some((issue) => issue.includes('no tool returned a successful result')));
});

test('Agent Harness accepts a successful PDF operation with a passing postcondition', () => {
  const userInput = 'Compress this PDF';
  const events = [
    { id: 'e1', ts: 1, kind: 'tool_result', callId: 'c1', toolName: 'run_pdf_tool', ok: true, summary: 'Output: small.pdf (120 bytes)', taintSource: 'untrusted_doc' },
  ];
  const verifications = [{ checkName: 'run_pdf_tool', passed: true, detail: 'Verified output bytes', score: 1 }];
  assert.equal(hasVerifiedFileOperationEvidence({ userInput, events, verifications }), true);
});

test('Studio route shortlister puts exact creator tool matches first', () => {
  const { matchedCatalogHints } = selectActiveToolDefinitions({
    userGoal: 'make a YouTube thumbnail image',
    hasPdfAttached: false,
    hasMediaAttached: false,
    allowWebTools: false,
    hasConnectedMcp: false,
  });
  assert.ok(matchedCatalogHints.length > 0);
  assert.match(matchedCatalogHints[0].href, /thumbnail/i);
});

test('Agent loop keeps a file task incomplete when the model never calls a tool', async () => {
  const res = await runBoundedReActLoop({
    userInput: 'Compress this PDF and save the smaller copy',
    fileNames: ['report.pdf'],
    systemPrompt: 'sys',
    tools: [],
    maxTurns: 3,
    modelTurn: async () => ({ text: 'Done, I compressed the PDF and saved the smaller copy.' }),
    executeTool: async () => ({ ok: true, observation: 'unused', taintSource: 'trusted_user' }),
  });

  assert.equal(res.harnessState.phase, 'failed_budget');
  assert.equal(res.harnessState.qualityScore, 0);
  assert.ok(res.finalText.startsWith("I couldn't complete this file operation"));
  assert.equal(res.harnessState.planItems.some((item) => item.done), false);
});
