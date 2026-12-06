import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canonicalCallSignature,
  deriveInitialPlanChecklist,
  evaluateToolPostcondition,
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
