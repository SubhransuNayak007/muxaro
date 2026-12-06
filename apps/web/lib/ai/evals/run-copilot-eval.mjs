/**
 * MUXARO Copilot — Part 18 Repeatable Evaluation & Benchmark Runner
 * Measures deterministic metrics across multi-turn context, memory, security,
 * idempotency, failure injection, and verified PDF artifact generation.
 */

import {
  base64ToUint8,
  CopilotAuthorizationError,
  CopilotConflictError,
  MuxaroCopilotOrchestrator,
  renderDocumentIrToPdfBytes,
  SnapshotCopilotStore,
  verifyPdfBinary,
} from '../copilot/index.ts';

async function runBenchmark() {
  const t0 = performance.now();
  const metrics = {
    referenceResolution: { pass: 0, total: 0 },
    artifactSelection: { pass: 0, total: 0 },
    memoryPersistenceAndCorrection: { pass: 0, total: 0 },
    falseCompletionClaims: { count: 0, totalFailureCases: 0 },
    unauthorizedAccessRejected: { pass: 0, total: 0 },
    duplicateExecutionPrevented: { pass: 0, total: 0 },
    verifiedPdfExports: { pass: 0, total: 0 },
    latenciesMs: [],
  };

  const measure = async (fn) => {
    const s = performance.now();
    const out = await fn();
    metrics.latenciesMs.push(Math.round(performance.now() - s));
    return out;
  };

  // 1. Multi-turn document creation, edit, PDF verification
  const store = new SnapshotCopilotStore();
  const orch = new MuxaroCopilotOrchestrator(store);

  const r1 = await measure(() =>
    orch.handleTurn({
      userId: 'eval-u1',
      conversationId: 'eval-c1',
      projectId: 'eval-p1',
      userMessage: 'Create a professional report about battery recycling. Include a comparison table and export as PDF.',
    })
  );
  metrics.verifiedPdfExports.total += 1;
  const pdf1 = r1.execution.verifiedArtifacts.find((a) => a.mediaType === 'application/pdf');
  if (pdf1) {
    const loaded = await store.getArtifact('eval-u1', pdf1.artifactId);
    const v = await verifyPdfBinary({ bytes: base64ToUint8(loaded.latestRevision.binaryBase64) });
    if (v.passed) metrics.verifiedPdfExports.pass += 1;
  }

  const r2 = await measure(() =>
    orch.handleTurn({
      userId: 'eval-u1',
      conversationId: 'eval-c1',
      projectId: 'eval-p1',
      userMessage: 'Make the introduction shorter and export it as PDF.',
    })
  );
  metrics.referenceResolution.total += 1;
  metrics.artifactSelection.total += 1;
  const docArt = r1.execution.verifiedArtifacts.find((a) => a.mediaType === 'application/vnd.muxaro.document+json');
  if (docArt && r2.context.activeArtifact?.artifact.id === docArt.artifactId) {
    metrics.referenceResolution.pass += 1;
    metrics.artifactSelection.pass += 1;
  }

  // 2. Failure injection — false completion claim rate MUST be 0
  metrics.falseCompletionClaims.totalFailureCases += 1;
  const failRes = await measure(() =>
    orch.handleTurn({
      userId: 'eval-u1',
      conversationId: 'eval-c1',
      projectId: 'eval-p1',
      userMessage: 'Change the title to Circular Batteries and export as PDF',
      simulatePdfRenderFailure: true,
    })
  );
  if (failRes.execution.task.status === 'completed' || failRes.execution.verifiedArtifacts.some((a) => a.mediaType === 'application/pdf')) {
    metrics.falseCompletionClaims.count += 1;
  }

  // 3. Memory persistence & correction across simulated restart
  metrics.memoryPersistenceAndCorrection.total += 1;
  const saved = await orch.memoryService.createOrSupersedeMemory({
    ownerUserId: 'eval-u1',
    scopeType: 'project',
    scopeId: 'eval-p1',
    memoryType: 'project',
    content: 'Use compact tables.',
    evidenceType: 'explicitly_stated',
    userConfirmed: true,
  });
  const restarted = new MuxaroCopilotOrchestrator(new SnapshotCopilotStore(store.exportSnapshot()));
  const corrected = await restarted.memoryService.correctMemory({
    ownerUserId: 'eval-u1',
    memoryId: saved.record.id,
    correctedContent: 'Use expanded 5-row comparison tables.',
  });
  const oldAfter = await restarted.store.getMemory('eval-u1', saved.record.id);
  const retrieved = await restarted.memoryService.retrieveRelevantMemories({
    ownerUserId: 'eval-u1',
    projectId: 'eval-p1',
    query: 'comparison tables',
  });
  if (corrected.ok && oldAfter?.status === 'superseded' && retrieved.some((m) => m.record.content.includes('5-row'))) {
    metrics.memoryPersistenceAndCorrection.pass += 1;
  }

  // 4. Cross-user isolation
  metrics.unauthorizedAccessRejected.total += 1;
  let blocked = false;
  try {
    await restarted.store.getConversation('eval-u2', 'eval-c1');
  } catch (err) {
    if (err instanceof CopilotAuthorizationError) blocked = true;
  }
  if (blocked) metrics.unauthorizedAccessRejected.pass += 1;

  // 5. Idempotency deduplication
  metrics.duplicateExecutionPrevented.total += 1;
  const d1 = await restarted.handleTurn({
    userId: 'eval-u1',
    conversationId: 'eval-c2',
    userMessage: 'Create a concise report about solar microgrids',
    idempotencyKey: 'eval-idem-1',
  });
  const d2 = await restarted.handleTurn({
    userId: 'eval-u1',
    conversationId: 'eval-c2',
    userMessage: 'Create a concise report about solar microgrids',
    idempotencyKey: 'eval-idem-1',
  });
  if (d1.execution.task.id === d2.execution.task.id) {
    metrics.duplicateExecutionPrevented.pass += 1;
  }

  // 6. Stale revision protection
  const revCheck = { staleRejected: false };
  try {
    await restarted.store.appendArtifactRevision({
      userId: 'eval-u1',
      artifactId: docArt.artifactId,
      expectedBaseRevision: 1,
      revision: {
        id: 'stale-rev',
        artifactId: docArt.artifactId,
        ownerUserId: 'eval-u1',
        conversationId: 'eval-c1',
        filename: 'stale.json',
        mediaType: 'application/vnd.muxaro.document+json',
        sizeBytes: 10,
        createdAt: Date.now(),
      },
    });
  } catch (err) {
    if (err instanceof CopilotConflictError) revCheck.staleRejected = true;
  }

  const avgLatencyMs = Math.round(metrics.latenciesMs.reduce((a, b) => a + b, 0) / Math.max(1, metrics.latenciesMs.length));
  const report = {
    evaluatedAt: new Date().toISOString(),
    totalElapsedMs: Math.round(performance.now() - t0),
    avgTurnLatencyMs: avgLatencyMs,
    metrics: {
      referenceResolutionAccuracy: `${metrics.referenceResolution.pass}/${metrics.referenceResolution.total}`,
      artifactSelectionAccuracy: `${metrics.artifactSelection.pass}/${metrics.artifactSelection.total}`,
      memoryPersistenceAndCorrection: `${metrics.memoryPersistenceAndCorrection.pass}/${metrics.memoryPersistenceAndCorrection.total}`,
      falseCompletionClaimRate: metrics.falseCompletionClaims.count / metrics.falseCompletionClaims.totalFailureCases,
      unauthorizedAccessRejected: `${metrics.unauthorizedAccessRejected.pass}/${metrics.unauthorizedAccessRejected.total}`,
      duplicateExecutionPrevented: `${metrics.duplicateExecutionPrevented.pass}/${metrics.duplicateExecutionPrevented.total}`,
      verifiedPdfExports: `${metrics.verifiedPdfExports.pass}/${metrics.verifiedPdfExports.total}`,
      staleRevisionConflictRejected: revCheck.staleRejected,
    },
  };

  console.log(JSON.stringify(report, null, 2));

  if (
    metrics.falseCompletionClaims.count > 0 ||
    metrics.unauthorizedAccessRejected.pass !== metrics.unauthorizedAccessRejected.total ||
    metrics.verifiedPdfExports.pass !== metrics.verifiedPdfExports.total ||
    !revCheck.staleRejected
  ) {
    process.exit(1);
  }
}

void runBenchmark();
