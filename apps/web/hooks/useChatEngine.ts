'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SnapshotCopilotStore } from '@/lib/ai/copilot/persistence-store';
import type { MuxaroCopilotOrchestrator } from '@/lib/ai/copilot/copilot-orchestrator';
import { buildAudioOverviewScript, buildMindMapFromLayout, extractActionItemsAndRisks } from '@/lib/ai/synthesis';
import { buildMemoryContextBlock, extractExplicitPreferencesFromTurn, recordToolExecutionEpisode } from '@/lib/ai/v3/memory-dreamer';
import { buildRagSpaceIndex, buildRagSpaceIndexAsync, extractRequestedPageNumbers, isBroadDocumentRequest, mergeUniqueCitations } from '@/lib/ai/local-rag';
import {
  buildDocumentOverviewSnippet,
  countLayoutWords,
  isOfficeOrTextFile,
} from '@/lib/ai/document-ingestion';
import { loadChatDraft, saveChatDraft } from '@/lib/ai/chat-history';
import { isHistoricalRecallQuestion } from '@/lib/ai/copilot/context-compiler';
import {
  syncArtifactToServer,
  syncConversationToServer,
  syncMemoryToServer,
  syncMessageToServer,
  syncTaskToServer,
} from '@/lib/ai/copilot/api-sync';
import {
  executeUnifiedModelTurn,
  getSavedAiMode,
  runGroundedRagAnswer,
  setSavedAiMode,
} from '@/lib/ai/model-router';
import { generateDynamicFileSuggestions } from '@/lib/ai/suggestions';
import { inferWorkspaceDomain, type LastExecutedAction, type WorkspaceEntity } from '@/lib/ai/workspace-memory';
import { invokePinnedMcpTool } from '@/lib/ai/v3/mcp-client';
import { loadAiV3Settings, saveAiV3Settings, type AiRuntimePreference } from '@/lib/ai/v3/settings-store';
import { rewriteUtteranceWithState } from '@/lib/ai/intent-normalizer';
import { rateTrace, saveTraceRecord } from '@/lib/ai/v3/trace-store';
import { resolveAgentIntent } from '@/lib/ai/intent-router';
import { sanitizeDocumentTextForPrompt } from '@/lib/ai/prompt-guard';
import { scoreSemanticRoutes } from '@/lib/ai/semantic-router';
import { saveVerifiedSkill, searchRelevantSkills } from '@/lib/ai/v3/skill-library';
import { selectActiveToolDefinitions } from '@/lib/ai/v3/tool-dispatcher';
import { getLocalWorkspaceActorId } from '@/lib/ai/workspace-identity';
import type { OfflineMultiPhasePlan } from '@/lib/ai/multiphase-planner';
import type { HarnessTelemetrySummary } from '@/lib/ai/v3/agent-harness';
import type {
  AgentRecipeStep,
  AiEngineMode,
  AttachedMediaMeta,
  CitationRef,
  ClarificationOption,
  DocumentLayoutIR,
  ExtractedTable,
  MindMapNode,
  PiiFinding,
  RagSpaceIndex,
  SavedAttachmentRef,
  SmartSuggestionChip,
  StoredChatMessage,
  ThoughtTraceStep,
} from '@/lib/ai/types';
import { classifyMediaSourceUrl, type ClassifiedMediaSource } from '@/lib/media/source-resolver';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import { getNativeDesktopFilePath, isCapacitorApp, isDesktopApp, saveOrShareArtifact } from '@/lib/native-bridge';
import { api, extractDisplayError } from '@/lib/api-client';
import { formatBytes } from '@/lib/formatters';
import { useDeviceMediaCapabilities } from './useDeviceMediaCapabilities';
import { useVoiceSession } from './useVoiceSession';
import type { ExecutionStepItem } from '@/components/ds';
import type {
  AttachedComposerItem,
  ChatCardMessage,
  PrivacyProfile,
  QuickToolActionId,
} from '@/components/chat-v2/types';

const DEV_PII_CATEGORIES = new Set(['JWT Token', 'API Key / Secret', 'IPv4 Address', 'IPv6 Address', 'MAC Address']);

function hydrateStoredMessages(stored?: StoredChatMessage[]): ChatCardMessage[] {
  return (stored || []).map((m) => ({
    id: m.id,
    role: m.role,
    text: m.text,
    sublabel: m.sublabel,
    status: m.status === 'streaming' ? 'interrupted' : m.status,
    attachments: m.attachments,
    trace: m.trace as ThoughtTraceStep[] | undefined,
    traceId: m.traceId,
    traceRating: m.traceRating,
    harnessSummary: (m as unknown as { harnessSummary?: HarnessTelemetrySummary }).harnessSummary,
    clarificationOptions: m.clarificationOptions as ClarificationOption[] | undefined,
    handshakeAction: m.handshakeAction as ChatCardMessage['handshakeAction'],
    haltedApproval: m.haltedApproval,
    piiHits: m.piiHits as PiiFinding[] | undefined,
    tables: m.tables as ExtractedTable[] | undefined,
    charts: (m as unknown as { charts?: ChatCardMessage['charts'] }).charts,
    mindMap: m.mindMap as MindMapNode | undefined,
    audioScript: m.audioScript,
    recipeSteps: m.recipeSteps as AgentRecipeStep[] | undefined,
    recipeFileName: m.recipeFileName,
    plotDataUrls: m.plotDataUrls,
    citations: m.citations as CitationRef[] | undefined,
    webSources: m.webSources?.map((w) => ({
      id: w.id,
      url: w.url,
      domain: w.domain,
      title: w.title || w.domain,
    })),
    classifiedSource: m.classifiedSource as ClassifiedMediaSource | undefined,
    createdAt: m.createdAt,
  }));
}

function serializeMessagesForStore(messages: ChatCardMessage[]): StoredChatMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: m.text,
    sublabel: m.sublabel,
    status: m.status,
    attachments: m.attachments,
    trace: m.trace?.map((t) => ({ label: t.label, status: t.status })),
    traceId: m.traceId,
    traceRating: m.traceRating,
    clarificationOptions: m.clarificationOptions?.map((c) => ({
      id: c.id,
      label: c.label,
      promptText: c.promptText,
      entityId: c.entityId,
    })),
    handshakeAction: m.handshakeAction
      ? {
          label: m.handshakeAction.label,
          promptText: m.handshakeAction.promptText,
          steps: m.handshakeAction.steps?.map((st) => ({ ...st })),
        }
      : undefined,
    haltedApproval: m.haltedApproval ? { ...m.haltedApproval } : undefined,
    piiHits: m.piiHits?.map((p) => ({ ...p })),
    tables: m.tables?.map((t) => ({ ...t })),
    charts: m.charts?.map((c) => ({ ...c, series: c.series.map((s) => ({ ...s })) })),
    mindMap: m.mindMap ? { ...m.mindMap } : undefined,
    audioScript: m.audioScript,
    recipeSteps: m.recipeSteps?.map((st) => ({ ...st })),
    recipeFileName: m.recipeFileName,
    plotDataUrls: m.plotDataUrls?.slice(0, 4),
    citations: m.citations?.map((c) => ({ ...c })),
    webSources: m.webSources?.map((w) => ({ ...w })),
    classifiedSource: m.classifiedSource
      ? {
          normalizedUrl: m.classifiedSource.normalizedUrl,
          kind: m.classifiedSource.kind,
          platformLabel: m.classifiedSource.platformLabel,
          host: m.classifiedSource.host,
          directDownloadableOnClient: m.classifiedSource.directDownloadableOnClient,
          requiresNativeOrWorker: m.classifiedSource.requiresNativeOrWorker,
          blockedReason: m.classifiedSource.blockedReason,
          alternatives: m.classifiedSource.alternatives.map((a) => ({ id: a.id, label: a.label })),
        }
      : undefined,
    createdAt: m.createdAt || Date.now(),
  }));
}

function buildPersistSig(sid: string | undefined, list: ChatCardMessage[], composerCount: number): string {
  const row = list
    .map(
      (m) =>
        `${m.id}:${m.status || ''}:${m.text.length}:${m.attachments?.length || 0}:${m.trace?.length || 0}:${
          m.tables?.length || 0
        }:${m.mindMap?.id || ''}:${m.piiHits?.length || 0}:${
          m.recipeSteps?.map((s) => `${s.id}=${s.status || ''}`).join(',') || ''
        }:${m.haltedApproval ? '1' : '0'}:${m.traceRating || ''}:${m.plotDataUrls?.length || 0}`
    )
    .join('|');
  return `${sid || 'default'}::${row}::${composerCount}`;
}

export interface UseChatEngineOptions {
  open?: boolean;
  activeFile?: File | null;
  compactMobile?: boolean;
  sessionId?: string;
  initialMessages?: StoredChatMessage[];
  initialPrompt?: string;
  resetSignal?: number;
  onMessagesChange?: (messages: StoredChatMessage[], activeFiles: SavedAttachmentRef[]) => void;
  onAttachFile?: (file: File, pendingAction: QuickToolActionId | null) => void;
  onFileMutated?: (file: File, summary: string) => void;
  onBusyStateChange?: (state: { busy: boolean; label: string }) => void;
}

export function useChatEngine({
  open = true,
  activeFile,
  compactMobile = false,
  sessionId,
  initialMessages,
  initialPrompt,
  resetSignal = 0,
  onMessagesChange,
  onAttachFile,
  onFileMutated,
  onBusyStateChange,
}: UseChatEngineOptions) {
  const router = useRouter();
  const { platform, runtime, refreshRuntime } = useDeviceMediaCapabilities();
  const { artifact, sessionFiles, setArtifactFromFile, clearArtifact } = useOpenedArtifact();

  const filePickerRef = useRef<HTMLInputElement>(null);
  const pendingActionRef = useRef<QuickToolActionId | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const hydratedSessionRef = useRef<string | undefined>(sessionId);
  const lastPersistedSigRef = useRef<string>('');
  const initialPromptFiredRef = useRef<boolean>(false);
  const copilotStorePromiseRef = useRef<Promise<SnapshotCopilotStore> | null>(null);
  const copilotOrchRef = useRef<MuxaroCopilotOrchestrator | null>(null);

  const getCopilotOrchestrator = useCallback(async () => {
    if (copilotOrchRef.current) return copilotOrchRef.current;
    if (!copilotStorePromiseRef.current) {
      copilotStorePromiseRef.current = import('@/lib/ai/copilot/persistence-store').then((m) =>
        m.createBrowserIndexedDbCopilotStore()
      );
    }
    const [store, { MuxaroCopilotOrchestrator }] = await Promise.all([
      copilotStorePromiseRef.current,
      import('@/lib/ai/copilot/copilot-orchestrator'),
    ]);
    const orch = new MuxaroCopilotOrchestrator(store);
    copilotOrchRef.current = orch;
    return orch;
  }, []);

  const [composerFiles, setComposerFiles] = useState<AttachedComposerItem[]>([]);
  const [threadWorkingFile, setThreadWorkingFile] = useState<File | null>(null);
  const [messages, setMessages] = useState<ChatCardMessage[]>(() => hydrateStoredMessages(initialMessages));
  const [committedSessionId, setCommittedSessionId] = useState<string | undefined>(sessionId);
  const [prompt, setPrompt] = useState('');
  const [deepResearchMode, setDeepResearchMode] = useState(false);
  const [deepVerifyMode, setDeepVerifyMode] = useState(false);
  const [liveHarness, setLiveHarness] = useState<HarnessTelemetrySummary | null>(null);

  const [profile, setProfile] = useState<PrivacyProfile>('private');
  const [advancedMode, setAdvancedMode] = useState<AiEngineMode>('tier0-offline');
  const [runtimePref, setRuntimePref] = useState<AiRuntimePreference>('auto');

  const [layouts, setLayouts] = useState<DocumentLayoutIR[]>([]);
  const [ragIndex, setRagIndex] = useState<RagSpaceIndex | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [indexNotice, setIndexNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [liveSteps, setLiveSteps] = useState<ExecutionStepItem[]>([]);
  const [mediaMeta, setMediaMeta] = useState<AttachedMediaMeta | null>(null);
  const [workspaceEntities, setWorkspaceEntities] = useState<WorkspaceEntity[]>([]);
  const [lastExecutedAction, setLastExecutedAction] = useState<LastExecutedAction | null>(null);

  const targetFile =
    activeFile !== undefined
      ? activeFile
      : composerFiles.find((c) => c.active)?.file ?? threadWorkingFile ?? artifact?.file ?? null;

  const isPdfTarget = Boolean(
    targetFile && (targetFile.type === 'application/pdf' || /\.pdf$/i.test(targetFile.name))
  );

  // Sync saved AI mode & react to settings updates
  useEffect(() => {
    const syncSettings = async () => {
      const s3 = loadAiV3Settings();
      const mode = getSavedAiMode();
      let safePref: AiRuntimePreference = s3.runtimePreference;
      // Only allow webgpu-local if a downloaded SLM model is actually cached locally; otherwise keep LangGraph 0-VRAM
      if (safePref === 'webgpu-local') {
        const { listCachedWebGpuModels } = await import('@/lib/ai/v3/webgpu-runtime');
        const cached = await listCachedWebGpuModels().catch(() => []);
        if (!cached.length) {
          safePref = 'tier0-offline';
          saveAiV3Settings({ runtimePreference: safePref });
        }
      }
      setRuntimePref(safePref);
      setDeepVerifyMode(s3.reasoningEffort === 'deep');
      setAdvancedMode(safePref === 'tier0-offline' && mode === 'local-slm' ? 'tier0-offline' : mode);
      setProfile(mode === 'byok-cloud' || safePref === 'byok-cloud' ? 'cloud' : 'private');
      void refreshRuntime();
    };
    const handleSync = () => {
      void syncSettings();
    };
    handleSync();
    window.addEventListener('muxaro:ai-settings-changed', handleSync);
    return () => window.removeEventListener('muxaro:ai-settings-changed', handleSync);
  }, [refreshRuntime]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() && !initialPromptFiredRef.current) {
      initialPromptFiredRef.current = true;
      setPrompt(initialPrompt);
    }
  }, [initialPrompt]);

  // Session switch hydration without overwriting newer state
  useEffect(() => {
    if (sessionId === undefined) return;
    const isSwitch = hydratedSessionRef.current !== sessionId;
    const hydrated = hydrateStoredMessages(initialMessages);
    if (!isSwitch) {
      if (messages.length === 0 && hydrated.length > 0) {
        lastPersistedSigRef.current = buildPersistSig(sessionId, hydrated, composerFiles.length);
        setMessages(hydrated);
        const restoredDraft = loadChatDraft(sessionId);
        if (restoredDraft) setPrompt((p) => p || restoredDraft);
      }
      setCommittedSessionId(sessionId);
      return;
    }
    hydratedSessionRef.current = sessionId;
    lastPersistedSigRef.current = buildPersistSig(sessionId, hydrated, 0);
    setMessages(hydrated);
    setComposerFiles([]);
    setThreadWorkingFile(null);
    setLayouts([]);
    setRagIndex(null);
    setWorkspaceEntities([]);
    setLastExecutedAction(null);
    setPrompt(loadChatDraft(sessionId));
    setCommittedSessionId(sessionId);
  }, [sessionId, initialMessages, messages.length, composerFiles.length]);

  useEffect(() => {
    if (resetSignal > 0) {
      lastPersistedSigRef.current = '';
      setMessages([]);
      setComposerFiles([]);
      setThreadWorkingFile(null);
      setLayouts([]);
      setRagIndex(null);
      setWorkspaceEntities([]);
      setLastExecutedAction(null);
      setPrompt('');
      saveChatDraft(sessionId, '');
    }
  }, [resetSignal, sessionId]);

  useEffect(() => {
    if (!onMessagesChange || committedSessionId !== sessionId) return;
    const sig = buildPersistSig(sessionId, messages, composerFiles.length);
    if (sig === lastPersistedSigRef.current) return;
    lastPersistedSigRef.current = sig;
    const serializable = serializeMessagesForStore(messages);
    const activeRefs: SavedAttachmentRef[] = composerFiles.map((c) => ({
      id: c.id,
      name: c.file.name,
      sizeBytes: c.file.size,
      isPdf: c.isPdf,
      localPath: c.localPath,
    }));
    onMessagesChange(serializable, activeRefs);
  }, [messages, composerFiles, sessionId, committedSessionId, onMessagesChange]);

  // Gemini Live Execution Step Progression ("doing this -> doing this -> result")
  useEffect(() => {
    const running = busy || indexing;
    const rawLabel = (busyLabel || indexNotice || (running ? 'Analyzing request…' : '')).trim();
    onBusyStateChange?.({ busy: running, label: rawLabel });

    if (!running) {
      setLiveSteps([]);
      return;
    }
    if (!rawLabel) return;

    setLiveSteps((prev) => {
      const normalizedKey = (text: string) => {
        if (/^WebGPU\s+\d+%:/i.test(text)) return 'webgpu-init';
        if (/^Reasoning\s*\(step\s*\d+\/\d+\)/i.test(text)) return 'reasoning-step';
        return text.replace(/\(\d+%\)$/, '').trim();
      };
      const cleanKey = normalizedKey(rawLabel);
      const existingIdx = prev.findIndex((s) => normalizedKey(s.label) === cleanKey);
      if (existingIdx >= 0) {
        const updated = prev.map((s, idx) =>
          idx === existingIdx
            ? { ...s, label: rawLabel, status: 'active' as const }
            : { ...s, status: 'done' as const }
        );
        return updated;
      }
      const completed = prev.map((s) => ({ ...s, status: 'done' as const }));
      return [
        ...completed.slice(-3),
        { id: `step_${Date.now()}_${completed.length}`, label: rawLabel, status: 'active' },
      ];
    });
  }, [busy, indexing, busyLabel, indexNotice, onBusyStateChange]);

  // Desktop video metadata probe
  useEffect(() => {
    if (!targetFile || isPdfTarget || platform !== 'exe') {
      setMediaMeta(null);
      return;
    }
    const nativePath = getNativeDesktopFilePath(targetFile);
    if (!nativePath) return;
    fetch('/api/v1/native/probe-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localInputPath: nativePath }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.ok && res.data) {
          setMediaMeta({
            width: res.data.width,
            height: res.data.height,
            isHdr: res.data.isHdr,
            durationSec: res.data.durationSec,
          });
        }
      })
      .catch(() => {});
  }, [targetFile?.name, targetFile?.size, isPdfTarget, platform]);

  const appendMessage = useCallback((msg: Omit<ChatCardMessage, 'id'>): string => {
    const id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [...prev, { ...msg, id, createdAt: Date.now() }]);
    return id;
  }, []);

  const registerWorkspaceEntity = useCallback((file: File, isOutput = false, scannedPagesCount = 0) => {
    const domain = inferWorkspaceDomain(file);
    const id = `${file.name}-${file.size}-${isOutput ? 'out' : 'in'}`;
    setWorkspaceEntities((prev) => {
      const existing = prev.find((e) => e.id === id);
      if (existing) {
        return prev.map((e) =>
          e.id === id
            ? { ...e, pdfMeta: scannedPagesCount > 0 ? { pageCount: 0, scannedPagesCount } : e.pdfMeta }
            : e
        );
      }
      const next: WorkspaceEntity = {
        id,
        file,
        domain,
        attachedAt: Date.now(),
        isOutput,
        localPath: isDesktopApp() ? getNativeDesktopFilePath(file) || undefined : undefined,
        ...(scannedPagesCount > 0 ? { pdfMeta: { pageCount: 0, scannedPagesCount } } : {}),
      };
      return [...prev.slice(-11), next];
    });
  }, []);

  const layoutsRef = useRef<DocumentLayoutIR[]>(layouts);
  layoutsRef.current = layouts;
  const eagerIndexedKeyRef = useRef<string>('');

  const indexDocument = useCallback(
    async (
      file: File,
      autoOcr = false,
      opts?: { targetPages?: number[]; maxEagerPages?: number }
    ): Promise<{ ir: DocumentLayoutIR; index: RagSpaceIndex }> => {
      setIndexing(true);
      setIndexNotice(
        opts?.targetPages?.length
          ? `Reading page${opts.targetPages.length === 1 ? '' : 's'} ${opts.targetPages.join(', ')} of ${file.name}…`
          : `Reading ${file.name}…`
      );
      try {
        const existingPrimary = layoutsRef.current.find((l) => l.fileName === file.name) || null;
        let effectiveTargetPages = opts?.targetPages;
        if (effectiveTargetPages?.length && existingPrimary) {
          const parsedPagesSet = new Set(existingPrimary.blocks.map((b) => b.pageNumber));
          const missing = effectiveTargetPages.filter((p) => p <= existingPrimary.pageCount && !parsedPagesSet.has(p));
          if (missing.length === 0 && ragIndex) {
            return { ir: existingPrimary, index: ragIndex };
          }
          effectiveTargetPages = missing.length > 0 ? missing : undefined;
        }

        const parseSingle = async (f: File, enableOcr: boolean, primaryOpts?: { targetPages?: number[]; maxEagerPages?: number }): Promise<DocumentLayoutIR> => {
          const dom = inferWorkspaceDomain(f);
          if (dom === 'pdf') {
            const { extractDocumentLayoutIR } = await import('@/lib/ai/layout-ir');
            return await extractDocumentLayoutIR(f, {
              autoOcrScanned: enableOcr,
              maxOcrPages: 15,
              targetPages: primaryOpts?.targetPages,
              maxEagerPages: primaryOpts?.maxEagerPages,
              onProgress: (_p, st) => setIndexNotice(st),
            });
          }
          const { extractOfficeOrTextDocumentIR } = await import('@/lib/ai/document-ingestion');
          return await extractOfficeOrTextDocumentIR(f);
        };

        // Only index documents belonging to THIS chat thread (never leak files from previous unrelated chats)
        const threadDocCandidates = [
          ...composerFiles.map((c) => c.file),
          ...workspaceEntities.filter((e) => !e.isOutput).map((e) => e.file),
        ].filter(
          (f) =>
            (inferWorkspaceDomain(f) === 'pdf' || inferWorkspaceDomain(f) === 'document' || isOfficeOrTextFile(f)) &&
            !(f.name === file.name && f.size === file.size)
        );
        const parsedPrimaryRaw = await parseSingle(file, autoOcr, {
          targetPages: effectiveTargetPages,
          maxEagerPages: opts?.maxEagerPages,
        });

        let primaryIr: DocumentLayoutIR = parsedPrimaryRaw;
        if (effectiveTargetPages?.length && existingPrimary) {
          const seenBlockIds = new Set(existingPrimary.blocks.map((b) => b.id));
          const mergedBlocks = [
            ...existingPrimary.blocks,
            ...parsedPrimaryRaw.blocks.filter((b) => !seenBlockIds.has(b.id)),
          ].sort((a, b) => a.pageNumber - b.pageNumber || a.columnIndex - b.columnIndex);
          primaryIr = {
            ...existingPrimary,
            blocks: mergedBlocks,
            scannedPages: Array.from(new Set([...existingPrimary.scannedPages, ...parsedPrimaryRaw.scannedPages])),
            ocrProcessedPages: Array.from(new Set([...existingPrimary.ocrProcessedPages, ...parsedPrimaryRaw.ocrProcessedPages])),
            indexedAt: Date.now(),
          };
        }

        const parsed: DocumentLayoutIR[] = [primaryIr];
        if (!effectiveTargetPages?.length) {
          for (const extra of threadDocCandidates.slice(0, 4)) {
            const extraIr = await parseSingle(extra, false, { maxEagerPages: 10 });
            parsed.push(extraIr);
          }
        }
        const idx = await buildRagSpaceIndexAsync(`thread-${sessionId || 'active'}`, parsed).catch(() =>
          buildRagSpaceIndex(`thread-${sessionId || 'active'}`, parsed)
        );
        setLayouts(parsed);
        setRagIndex(idx);
        return { ir: primaryIr, index: idx };
      } finally {
        setIndexing(false);
        setIndexNotice('');
      }
    },
    [composerFiles, workspaceEntities, sessionId, ragIndex]
  );

  useEffect(() => {
    const canIndexTarget = Boolean(targetFile && (isPdfTarget || isOfficeOrTextFile(targetFile)));
    if (!open || !targetFile || !canIndexTarget) {
      if (!canIndexTarget) {
        eagerIndexedKeyRef.current = '';
        setLayouts([]);
        setRagIndex(null);
      }
      return;
    }
    const eagerKey = `${sessionId || 'anon'}:${targetFile.name}:${targetFile.size}`;
    if (eagerIndexedKeyRef.current === eagerKey) return;
    eagerIndexedKeyRef.current = eagerKey;
    // Cap eager parsing to 12 front/sampled pages so 200+ page PDFs open instantly without blocking
    void indexDocument(targetFile, false, { maxEagerPages: 12 }).catch(() => {});
  }, [open, targetFile, isPdfTarget, sessionId, indexDocument]);

  const effectiveMode: AiEngineMode = useMemo(() => {
    if (profile === 'cloud' || runtimePref === 'byok-cloud') return 'byok-cloud';
    if (runtimePref === 'tier0-offline') return 'tier0-offline';
    if (runtimePref === 'lan-mesh' || advancedMode === 'lan-mesh' || Boolean(runtime?.lanMeshReachable)) {
      return 'lan-mesh';
    }
    if (
      runtimePref === 'desktop-ollama' ||
      runtimePref === 'webgpu-local' ||
      advancedMode === 'local-slm' ||
      runtime?.ollamaAvailable ||
      runtime?.lmStudioAvailable ||
      runtime?.llamaServerAvailable ||
      Boolean(runtime?.activeLocalModel)
    ) {
      return 'local-slm';
    }
    if (runtimePref === 'auto' && runtime?.byokConfigured) {
      return 'byok-cloud';
    }
    return 'tier0-offline';
  }, [profile, advancedMode, runtime, runtimePref]);

  const toggleProfile = (next: PrivacyProfile) => {
    setProfile(next);
    const cur = loadAiV3Settings();
    const nextPref: AiRuntimePreference =
      next === 'cloud'
        ? 'byok-cloud'
        : cur.runtimePreference === 'desktop-ollama' ||
            cur.runtimePreference === 'lan-mesh' ||
            cur.runtimePreference === 'webgpu-local' ||
            cur.runtimePreference === 'tier0-offline'
          ? cur.runtimePreference
          : 'tier0-offline';
    const nextEngine: AiEngineMode =
      next === 'cloud'
        ? 'byok-cloud'
        : nextPref === 'desktop-ollama' || nextPref === 'webgpu-local'
          ? 'local-slm'
          : nextPref === 'lan-mesh'
            ? 'lan-mesh'
            : 'tier0-offline';
    setAdvancedMode(nextEngine);
    setRuntimePref(nextPref);
    setSavedAiMode(nextEngine);
    if (cur.runtimePreference !== nextPref) {
      saveAiV3Settings({ ...cur, runtimePreference: nextPref });
    }
  };

  const runDirectMediaJobInline = async (
    file: File,
    userText: string,
    opts: {
      tool: string;
      targetFormat: string;
      targetSizeMb?: number;
      startTime?: string;
      endTime?: string;
      aspectRatio?: string;
      summary: string;
    }
  ) => {
    const localInputPath = isDesktopApp() ? getNativeDesktopFilePath(file) : '';
    if (!localInputPath) {
      appendMessage({
        role: 'assistant',
        text: `Opening the ${opts.tool} workspace with ${file.name} ready…`,
      });
      setArtifactFromFile(file, 'video', '/app');
      const routeMap: Record<string, string> = {
        compress: '/tools/video-compressor?handoff=1',
        trim: '/tools/video-trimmer?handoff=1',
        extract_audio: '/tools/audio-extractor?handoff=1',
        aspect: '/tools/aspect-ratio-pad?handoff=1',
        normalizer: '/tools/audio-normalizer?handoff=1',
        scrub: '/tools/metadata-scrubber?handoff=1',
      };
      router.push(routeMap[opts.tool] || '/tools/media-converter?handoff=1');
      return;
    }

    appendMessage({ role: 'user', text: userText });
    setBusy(true);
    setBusyLabel(opts.summary);
    try {
      const job = await api.createJob({
        title: file.name,
        localInputPath,
        tool: opts.tool,
        targetFormat: opts.targetFormat,
        ...(opts.targetSizeMb ? { targetSizeMb: opts.targetSizeMb } : {}),
        ...(opts.startTime ? { startTime: opts.startTime } : {}),
        ...(opts.endTime ? { endTime: opts.endTime } : {}),
        ...(opts.aspectRatio ? { aspectRatio: opts.aspectRatio } : {}),
      });
      appendMessage({
        role: 'assistant',
        text: `${opts.summary} running locally:`,
        inlineJob: job,
      });
    } catch (err) {
      appendMessage({
        role: 'assistant',
        text: extractDisplayError(err, 'Could not start local media job.'),
      });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const voiceRef = useRef<ReturnType<typeof useVoiceSession> | null>(null);
  const sendRef = useRef<(overrideText?: string, opts?: { fromVoice?: boolean }) => Promise<void>>(async () => {});

  const voice = useVoiceSession({
    onDraftChange: (txt) => setPrompt(txt),
    onTranscriptCommit: (transcript, liveTalk) => {
      setPrompt(transcript);
      if (liveTalk || transcript.trim().length > 0) {
        void sendRef.current(transcript, { fromVoice: true });
      }
    },
  });
  voiceRef.current = voice;

  const speakBackIfVoice = useCallback(
    (reply: string, forceFromVoice = false) => {
      if ((forceFromVoice || voice.liveTalkMode || voice.orbOpen) && !voice.muted && reply.trim()) {
        if (voice.listening) voice.stopListening();
        voice.speakConfirmation(reply);
      }
    },
    [voice]
  );

  const runExcelExportFromPdf = async (
    pdfFile: File,
    needsOcrFirst: boolean,
    trace?: ThoughtTraceStep[]
  ) => {
    setBusy(true);
    setBusyLabel(needsOcrFirst ? 'Running OCR before Excel export…' : 'Extracting tables into Excel…');
    try {
      const { ir } = await indexDocument(pdfFile, needsOcrFirst);
      const readyPdf = pdfFile;
      const [{ extractTablesFromPdf }, { buildXlsxWorkbookFromTables }] = await Promise.all([
        import('@/lib/ai/table-extractor'),
        import('@/lib/ai/xlsx-export'),
      ]);
      let tables = await extractTablesFromPdf(readyPdf);
      if (tables.length === 0) {
        const textRows = ir.blocks
          .filter((b) => b.text.trim().length > 0)
          .slice(0, 120)
          .map((b) => [String(b.pageNumber), b.sectionTitle || 'Document', b.text.trim()]);
        if (textRows.length > 0) {
          tables = [
            {
              id: 'pdf-content-sheet',
              pageNumber: 1,
              title: `${pdfFile.name.replace(/\.pdf$/i, '')} Extract`,
              headers: ['Page', 'Section', 'Content'],
              rows: textRows,
              confidence: 0.78,
              bounds: { x: 0, y: 0, width: 1, height: 1 },
            },
          ];
        }
      }
      if (tables.length === 0) {
        appendMessage({
          role: 'assistant',
          text: `No readable tables or structured text were found inside **${pdfFile.name}**. Try running Searchable OCR or open [PDF to Excel](/tools/pdf/pdf-to-excel).`,
          clarificationOptions: [
            { id: 'open-pdf-xl-empty', label: 'Open PDF to Excel Tool', promptText: '', href: '/tools/pdf/pdf-to-excel' },
          ],
          trace,
        });
        return;
      }

      setBusyLabel('Building downloadable .xlsx workbook…');
      const xlsxFile = await buildXlsxWorkbookFromTables(tables, `${pdfFile.name.replace(/\.pdf$/i, '')}-excel`);
      setThreadWorkingFile(xlsxFile);
      registerWorkspaceEntity(xlsxFile, true);
      setArtifactFromFile(xlsxFile, 'pdf', '/ai');
      appendMessage({
        role: 'assistant',
        text: `Converted **${pdfFile.name}** into **${xlsxFile.name}** (${formatBytes(xlsxFile.size)}) with ${tables.length} sheet(s). Download the Excel workbook or CSV preview below.`,
        tables,
        recipeResultFile: xlsxFile,
        trace,
      });
    } catch (err) {
      appendMessage({
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Unable to convert PDF to Excel.',
      });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const runConvertFileToPdf = async (file: File, trace?: ThoughtTraceStep[]) => {
    setBusy(true);
    setBusyLabel(`Converting ${file.name} to PDF…`);
    try {
      const lower = file.name.toLowerCase();
      if (/\.docx?$/.test(lower)) {
        const { docxToPdfRich } = await import('@/lib/pdf/office-convert');
        const res = await docxToPdfRich(file, (pct) => setBusyLabel(`Converting Word to PDF (${pct}%)…`));
        const outPdf = new File([res.blob], res.fileName, { type: 'application/pdf' });
        setThreadWorkingFile(outPdf);
        registerWorkspaceEntity(outPdf, true);
        setArtifactFromFile(outPdf, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: `Converted **${file.name}** to **${outPdf.name}** (${formatBytes(outPdf.size)}).`,
          recipeResultFile: outPdf,
          trace,
        });
        return;
      }
      if (/\.pptx?$/.test(lower)) {
        const { pptxToPdf } = await import('@/lib/pdf/office-convert');
        const res = await pptxToPdf(file, (pct) => setBusyLabel(`Converting slides to PDF (${pct}%)…`));
        const outPdf = new File([res.blob], res.fileName, { type: 'application/pdf' });
        setThreadWorkingFile(outPdf);
        registerWorkspaceEntity(outPdf, true);
        setArtifactFromFile(outPdf, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: `Converted **${file.name}** to **${outPdf.name}** (${formatBytes(outPdf.size)}).`,
          recipeResultFile: outPdf,
          trace,
        });
        return;
      }
      if (/\.(txt|md|markdown|csv|html?|htm)$/.test(lower)) {
        const content = await file.text();
        const cleanedText = /\.html?$/.test(lower) ? content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : content;
        const { generatePdfFromChatPrompt } = await import('@/lib/ai/doc-generator');
        const docRes = await generatePdfFromChatPrompt(`${file.name}\n\n${cleanedText.slice(0, 6000)}`);
        setThreadWorkingFile(docRes.file);
        registerWorkspaceEntity(docRes.file, true);
        setArtifactFromFile(docRes.file, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: `Converted **${file.name}** into **${docRes.file.name}** (${formatBytes(docRes.file.size)}).`,
          recipeResultFile: docRes.file,
          trace,
        });
        return;
      }
      if (file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp|heic)$/.test(lower)) {
        const { imagesToPdf } = await import('@/lib/pdf/pdf-document');
        const pdfRes = await imagesToPdf([{ file }], { pageSize: 'a4', marginPt: 14, fitMode: 'contain', orientation: 'auto' });
        const outPdf = new File([pdfRes.blob], pdfRes.fileName, { type: 'application/pdf' });
        setThreadWorkingFile(outPdf);
        registerWorkspaceEntity(outPdf, true);
        setArtifactFromFile(outPdf, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: `Converted image **${file.name}** to **${outPdf.name}** (${formatBytes(outPdf.size)}).`,
          recipeResultFile: outPdf,
          trace,
        });
        return;
      }
      appendMessage({
        role: 'assistant',
        text: `Select the converter matching **${file.name}**, or attach a Word (.docx), PowerPoint (.pptx), text, or image file.`,
        clarificationOptions: [
          { id: 'c-w2p', label: 'Word to PDF', promptText: '', href: '/tools/pdf/word-to-pdf' },
          { id: 'c-e2p', label: 'Excel to PDF', promptText: '', href: '/tools/pdf/excel-to-pdf' },
          { id: 'c-i2p', label: 'Images to PDF', promptText: '', href: '/tools/pdf/image-to-pdf' },
        ],
        trace,
      });
    } catch (err) {
      appendMessage({
        role: 'assistant',
        text: err instanceof Error ? err.message : `Unable to convert ${file.name} to PDF.`,
      });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const runCompressDocument = async (
    file: File,
    targetPdfOutput: boolean,
    trace?: ThoughtTraceStep[]
  ) => {
    setBusy(true);
    setBusyLabel(
      targetPdfOutput
        ? `Converting ${file.name} to compressed PDF…`
        : `Compressing ${file.name}…`
    );
    try {
      const lower = file.name.toLowerCase();
      if (targetPdfOutput && /\.docx?$/.test(lower)) {
        const [{ docxToPdfRich }, { compressPdfSmart }] = await Promise.all([
          import('@/lib/pdf/office-convert'),
          import('@/lib/pdf/pdf-document'),
        ]);
        const res = await docxToPdfRich(file, (pct) => setBusyLabel(`Converting Word to PDF (${pct}%)…`));
        const rawPdf = new File([res.blob], res.fileName, { type: 'application/pdf' });
        setBusyLabel('Optimizing PDF size…');
        const comp = await compressPdfSmart(rawPdf, {
          mode: 'balanced',
          quality: 0.72,
          targetDpi: 144,
          allowLarger: false,
        });
        const outPdf = new File([comp.blob], comp.fileName, { type: 'application/pdf' });
        setThreadWorkingFile(outPdf);
        registerWorkspaceEntity(outPdf, true);
        setArtifactFromFile(outPdf, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: `Converted and compressed **${file.name}** into **${outPdf.name}** (${formatBytes(
            file.size
          )} → ${formatBytes(outPdf.size)}).`,
          recipeResultFile: outPdf,
          trace,
        });
        return;
      }

      const { compressNonPdfDocument } = await import('@/lib/ai/document-ingestion');
      const comp = await compressNonPdfDocument(file);
      if (!comp.alreadyOptimal) {
        setThreadWorkingFile(comp.compressedFile);
        registerWorkspaceEntity(comp.compressedFile, true);
        setArtifactFromFile(comp.compressedFile, inferWorkspaceDomain(comp.compressedFile), '/ai');
        appendMessage({
          role: 'assistant',
          text: `Compressed **${file.name}** into **${comp.compressedFile.name}** (${formatBytes(
            comp.originalBytes
          )} → ${formatBytes(comp.compressedBytes)}, **-${comp.savedPct}%**).`,
          recipeResultFile: comp.compressedFile,
          trace,
        });
        return;
      }

      appendMessage({
        role: 'assistant',
        text: `**${file.name}** (${formatBytes(
          file.size
        )}) is already DEFLATE-compressed and has no shrinkable unoptimized media (**0% lossless reduction** inside \`.${
          file.name.split('.').pop()?.toLowerCase() || 'docx'
        }\`). Would you like me to convert and compress it as a PDF, or summarize/review its text instead?`,
        clarificationOptions: [
          { id: 'doc-cmp-pdf', label: 'Convert & Compress as PDF', promptText: 'compress to pdf' },
          { id: 'doc-conv-pdf', label: 'Convert to PDF', promptText: 'convert to pdf' },
          { id: 'doc-sum', label: 'Summarize & Review', promptText: `Summarize and review ${file.name}` },
        ],
        trace,
      });
    } catch (err) {
      appendMessage({
        role: 'assistant',
        status: 'failed',
        text: err instanceof Error ? err.message : `Unable to compress ${file.name}.`,
        trace,
      });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const executeMultiPhasePlan = async (
    msgId: string | undefined,
    plan: OfflineMultiPhasePlan,
    planPrompt?: string,
    explicitFile?: File
  ) => {
    const workingDoc = explicitFile || targetFile;
    if (msgId) {
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, handshakeAction: undefined } : m)));
    }
    setBusy(true);
    setBusyLabel(`Starting ${plan.title}…`);
    try {
      let currentFile = workingDoc;
      const isPdfFile = (f?: File | null): f is File =>
        Boolean(f && (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf'));
      for (const step of plan.steps) {
        setBusyLabel(`${step.phaseLabel}: ${step.title}…`);
        if (step.action === 'pdf_recipe' && step.recipeSteps?.length && isPdfFile(currentFile) && currentFile) {
          const { executeAgentRecipe } = await import('@/lib/ai/agent-executor');
          const out = await executeAgentRecipe(currentFile, step.recipeSteps, (_u, pct, st) =>
            setBusyLabel(`${step.phaseLabel}: ${st} (${pct}%)`)
          );
          if (out.outputFile) currentFile = out.outputFile;
        } else if (step.action === 'pdf_to_excel') {
          if (isPdfFile(currentFile) && currentFile) {
            await runExcelExportFromPdf(currentFile, false);
          } else {
            appendMessage({
              role: 'assistant',
              text: 'Attach a PDF file or open the PDF to Excel converter to finish this phase.',
              clarificationOptions: [
                { id: 'plan-pick-pdf', label: 'Attach PDF Now', promptText: '__pick_file__:pdf-to-excel' },
                { id: 'plan-open-xl', label: 'Open PDF to Excel Tool', promptText: '', href: '/tools/pdf/pdf-to-excel' },
              ],
            });
          }
          return;
        } else if (step.action === 'docx_to_pdf' && currentFile) {
          await runConvertFileToPdf(currentFile);
          return;
        } else if (step.action === 'pptx_to_pdf' && currentFile) {
          await runConvertFileToPdf(currentFile);
          return;
        } else if (step.action === 'images_to_pdf' && currentFile) {
          await runConvertFileToPdf(currentFile);
          return;
        } else if (step.action === 'open_tool' && step.href) {
          appendMessage({
            role: 'assistant',
            text: `Ready for **${step.title}**. Launch the local workspace below:`,
            clarificationOptions: [{ id: 'plan-href', label: `Open ${step.title}`, promptText: '', href: step.href }],
          });
          return;
        }
      }

      const lastAction = plan.steps[plan.steps.length - 1]?.action;
      if (lastAction === 'excel_generate') {
        const { generateExcelFromPrompt } = await import('@/lib/ai/xlsx-export');
        const res = await generateExcelFromPrompt(planPrompt || plan.title);
        setThreadWorkingFile(res.file);
        registerWorkspaceEntity(res.file, true);
        setArtifactFromFile(res.file, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: res.summary,
          tables: [res.table],
          recipeResultFile: res.file,
        });
        return;
      }

      if (lastAction === 'pdf_generate') {
        const { generatePdfFromChatPrompt } = await import('@/lib/ai/doc-generator');
        const docRes = await generatePdfFromChatPrompt(planPrompt || plan.title);
        setThreadWorkingFile(docRes.file);
        registerWorkspaceEntity(docRes.file, true);
        setArtifactFromFile(docRes.file, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: docRes.summary,
          recipeResultFile: docRes.file,
        });
        return;
      }

      if (currentFile) {
        setThreadWorkingFile(currentFile);
        registerWorkspaceEntity(currentFile, true);
        appendMessage({
          role: 'assistant',
          text: `Completed **${plan.title}** — **${currentFile.name}** (${formatBytes(currentFile.size)}) is ready.`,
          recipeResultFile: currentFile,
        });
      }
    } catch (err) {
      appendMessage({
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Unable to finish planned workflow.',
      });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const runToolAction = async (actionId: QuickToolActionId, explicitFile?: File) => {
    const fileToUse = explicitFile || targetFile;
    if (!fileToUse) {
      pendingActionRef.current = actionId;
      filePickerRef.current?.click();
      return;
    }

    const domainNow = inferWorkspaceDomain(fileToUse);
    if (actionId === 'pdf-to-excel') {
      if (domainNow !== 'pdf') {
        appendMessage({
          role: 'assistant',
          text: `**${fileToUse.name}** is not a PDF. Attach a PDF document or open [PDF to Excel](/tools/pdf/pdf-to-excel).`,
          clarificationOptions: [
            { id: 'retry-pick-pdf', label: 'Attach PDF Now', promptText: '__pick_file__:pdf-to-excel' },
            { id: 'open-tool-xl', label: 'Open PDF to Excel Tool', promptText: '', href: '/tools/pdf/pdf-to-excel' },
          ],
        });
        return;
      }
      await runExcelExportFromPdf(fileToUse, false);
      return;
    }

    if (actionId === 'convert-to-pdf') {
      await runConvertFileToPdf(fileToUse);
      return;
    }

    const isPdf = fileToUse.type === 'application/pdf' || /\.pdf$/i.test(fileToUse.name);
    const isOfficeDoc = !isPdf && (domainNow === 'document' || isOfficeOrTextFile(fileToUse));
    if (!isPdf && !isOfficeDoc) {
      if (domainNow === 'video' || domainNow === 'audio') {
        if (actionId === 'summarize') {
          await runDirectMediaJobInline(fileToUse, `Extract audio & inspect ${fileToUse.name}`, {
            tool: 'extract_audio',
            targetFormat: 'mp3',
            summary: 'Extracting MP3 audio track',
          });
          return;
        }
        await runDirectMediaJobInline(fileToUse, `Process ${fileToUse.name}`, {
          tool: 'scrub',
          targetFormat: 'mp4',
          summary: 'Scrubbing personal metadata',
        });
        return;
      }
      appendMessage({
        role: 'assistant',
        text: `**${fileToUse.name}** is an ${domainNow} file, not a PDF. Convert it to PDF or attach a document file.`,
        clarificationOptions: [
          { id: 'conv-attached-pdf', label: 'Convert Attached File to PDF', promptText: 'convert to pdf' },
          { id: 'pick-pdf-instead', label: 'Attach PDF File', promptText: '__pick_file__:tables' },
        ],
      });
      return;
    }

    setBusy(true);
    try {
      const ready =
        explicitFile || !layouts[0] || layouts[0].fileName !== fileToUse.name || !ragIndex
          ? { file: fileToUse, ...(await indexDocument(fileToUse, false)) }
          : { file: fileToUse, ir: layouts[0], index: ragIndex };

      if (actionId === 'hide-info') {
        setBusyLabel('Scanning for personal info…');
        if (!isPdf) {
          const joinedText = ready.ir.blocks.map((b) => b.text).join('\n');
          const { executeUnifiedToolCall } = await import('@/lib/ai/v3/unified-executor');
          const secRes = await executeUnifiedToolCall(
            'run_utility_tool',
            { action: 'scan_secrets', inputText: joinedText },
            { workspaceFiles: [ready.file], ragIndex: ready.index }
          );
          const emails = Array.from(new Set(joinedText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || []));
          const phones = Array.from(new Set(joinedText.match(/(?:\+?\d[\d\s\-()]{7,16}\d)/g) || []));
          appendMessage({ role: 'user', text: `Scan personal info & secrets in ${ready.file.name}` });
          appendMessage({
            role: 'assistant',
            text:
              emails.length || phones.length
                ? `Found in **${ready.file.name}**:\n${
                    emails.length ? `- Emails: ${emails.slice(0, 6).join(', ')}\n` : ''
                  }${phones.length ? `- Phone/ID numbers: ${phones.slice(0, 6).join(', ')}\n` : ''}\n${secRes.observation}`
                : `${secRes.observation}\n\nNo personal email addresses or phone numbers matched inside **${ready.file.name}**.`,
          });
          return;
        }
        const { scanPdfForPii } = await import('@/lib/ai/pii-detector');
        const allHits = await scanPdfForPii(ready.file);
        const filtered = allHits.filter((h) => !DEV_PII_CATEGORIES.has(h.category));
        appendMessage({ role: 'user', text: `Find & hide personal info in ${ready.file.name}` });
        appendMessage(
          filtered.length
            ? {
                role: 'assistant',
                text: `Found ${filtered.length} personal item(s). Review below and tap Black Out Permanently to remove them.`,
                piiHits: filtered,
              }
            : {
                role: 'assistant',
                text: 'No phone numbers, payment cards, Aadhaar/PAN, IBANs, SSNs, or emails were found.',
              }
        );
        return;
      }

      if (actionId === 'tables') {
        setBusyLabel('Extracting structured tables…');
        const gridTables = isPdf ? await (await import('@/lib/ai/table-extractor')).extractTablesFromPdf(ready.file) : [];
        let tables = gridTables;
        let usingSectionFallback = false;
        if (tables.length === 0 && ready.ir.blocks.length > 0) {
          const fallbackRows = ready.ir.blocks
            .filter((b) => b.text.trim().length > 0)
            .slice(0, 80)
            .map((b) => [
              String(b.pageNumber),
              b.sectionTitle || 'Overview',
              b.kind,
              b.text.replace(/\s+/g, ' ').trim().slice(0, 220),
            ]);
          if (fallbackRows.length > 0) {
            usingSectionFallback = true;
            tables = [
              {
                id: 'tbl-structure-1',
                pageNumber: 1,
                title: `${ready.file.name} — Structured Document Rows`,
                headers: ['Page', 'Section', 'Type', 'Content'],
                rows: fallbackRows,
                confidence: 0.85,
                bounds: { x: 0, y: 0, width: 1, height: 1 },
              },
            ];
          }
        }
        appendMessage({ role: 'user', text: `Extract tables from ${ready.file.name}` });
        appendMessage(
          tables.length
            ? {
                role: 'assistant',
                text: usingSectionFallback
                  ? `No aligned grid columns appeared, so I structured **${tables[0].rows.length}** document section row(s) cleanly. Save as CSV or JSON below.`
                  : `Extracted ${tables.length} structured table(s). Save as CSV or JSON below.`,
                tables,
              }
            : {
                role: 'assistant',
                text: `No selectable tables or text layers were found in **${ready.file.name}** (this PDF may be scanned images). Run Searchable OCR first or open PDF to Excel:`,
                clarificationOptions: [
                  { id: 'tbl-ocr', label: 'Run Searchable OCR', promptText: 'ocr this pdf' },
                  { id: 'tbl-xl', label: 'Open PDF to Excel Tool', promptText: '', href: '/tools/pdf/pdf-to-excel' },
                ],
              }
        );
        return;
      }

      if (actionId === 'mindmap') {
        setBusyLabel('Building topic outline…');
        const mm = buildMindMapFromLayout(ready.ir);
        appendMessage({ role: 'user', text: `Create Mind Map for ${ready.file.name}` });
        appendMessage({
          role: 'assistant',
          text: `Topic map for ${ready.file.name}. Tap any branch to jump straight to that page.`,
          mindMap: mm,
        });
        return;
      }

      if (actionId === 'audio') {
        setBusyLabel('Creating voice summary…');
        const script = buildAudioOverviewScript(ready.ir);
        appendMessage({ role: 'user', text: `Create Audio Summary for ${ready.file.name}` });
        if (runtime?.platform === 'android-apk' && window.Capacitor?.Plugins?.MuxaroAi?.speakText) {
          await window.Capacitor.Plugins.MuxaroAi.speakText({ text: script, rate: 1.04 }).catch(() => {});
          appendMessage({ role: 'assistant', text: 'Playing offline voice briefing on your phone.', audioScript: script });
        } else if (platform === 'exe' && window.muxaroDesktop?.localPort) {
          const resp = await fetch(`http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: script }),
          });
          const url = resp.ok ? URL.createObjectURL(await resp.blob()) : undefined;
          appendMessage({
            role: 'assistant',
            text: url ? 'Your offline MP3 voice briefing is ready.' : 'Here is your reading script:',
            audioUrl: url,
            audioScript: script,
          });
        } else {
          appendMessage({ role: 'assistant', text: 'Here is your briefing script:', audioScript: script });
        }
        return;
      }

      const isQuickLocalSlm = effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh';
      setBusyLabel(
        isQuickLocalSlm
          ? 'Running local SLM synthesis & visual analytics…'
          : 'Running LangGraph 34-loop synthesis & visual analytics…'
      );
      appendMessage({ role: 'user', text: `Summarize ${ready.file.name}` });
      const streamId = appendMessage({
        role: 'assistant',
        status: 'streaming',
        text: '…',
        sublabel: 'LangGraph Structured AI (0 MB VRAM)',
        trace: [{ label: `Indexed ${ready.ir.pageCount} page(s) of ${ready.file.name}`, status: 'running' }],
      });

      const quickCitations: CitationRef[] = [];
      const [
        { runBoundedReActLoop },
        { executeUnifiedToolCall },
        { createStructuredLangGraphModelTurn, buildAdaptivePdfVisualBundle },
        extractedTbls,
      ] = await Promise.all([
        import('@/lib/ai/v3/agent-loop'),
        import('@/lib/ai/v3/unified-executor'),
        import('@/lib/ai/v3/structured-langgraph'),
        ready.file.type === 'application/pdf' || /\.pdf$/i.test(ready.file.name)
          ? import('@/lib/ai/table-extractor')
              .then((m) => m.extractTablesFromPdf(ready.file, 15))
              .catch(() => [])
          : Promise.resolve([]),
      ]);

      const structuredTurn = createStructuredLangGraphModelTurn({
        userInput: `Summarize the key points, findings, metrics, and structure of ${ready.file.name}`,
        fileNames: [ready.file.name],
        ragIndex: ready.index,
        layouts: [ready.ir],
        webSources: [],
      });

      const settingsNow = loadAiV3Settings();
      const { tools: quickTools } = selectActiveToolDefinitions({
        userGoal: `Summarize ${ready.file.name}`,
        hasPdfAttached: isPdf,
        hasDocumentAttached: !isPdf,
        hasMediaAttached: false,
        allowWebTools: effectiveMode === 'byok-cloud' || profile === 'cloud',
        hasConnectedMcp: settingsNow.mcpServers.some((s) => s.enabled),
      });

      const runLoopQuick = async (
        turnFn: NonNullable<Parameters<typeof runBoundedReActLoop>[0]>['modelTurn'],
        cacheNs?: string,
        overridePasses?: number
      ) =>
        await runBoundedReActLoop({
          userInput: `Summarize the key points, findings, metrics, and structure of ${ready.file.name}`,
          fileNames: [ready.file.name],
          sessionId,
          systemPrompt: 'Summarize the attached document accurately using verified citations and structured Markdown.',
          tools: quickTools,
          priorMessages: [],
          ragIndex: ready.index,
          maxRuntimeMs: 90_000,
          modelTimeoutMs: 30_000,
          maxPromptChars: 42_000,
          maxTurns: overridePasses ? 48 : isQuickLocalSlm ? 10 : 48,
          refinementPasses: overridePasses ?? (isQuickLocalSlm ? 1 : 34),
          ...(cacheNs ? { cacheNamespace: cacheNs } : {}),
          checkApprovalRequired: () => null,
          onCitations: (cits) => mergeUniqueCitations(quickCitations, cits),
          onToken: (partial) => setMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, text: partial } : m))),
          onStepTrace: (lbl) => setBusyLabel(lbl),
          onHarnessUpdate: (snap) => setLiveHarness(snap),
          modelTurn: turnFn,
          executeTool: async (toolName, toolArgs) => {
            const out = await executeUnifiedToolCall(toolName, toolArgs, {
              workspaceFiles: [ready.file],
              ragIndex: ready.index,
              onCitations: (cits) => mergeUniqueCitations(quickCitations, cits),
            });
            return { ok: out.ok, observation: out.observation, taintSource: out.taintSource };
          },
        });

      const quickCacheNs =
        effectiveMode === 'byok-cloud'
          ? `api:${settingsNow.provider}:${settingsNow.model}`
          : effectiveMode === 'local-slm'
            ? `local:${settingsNow.runtimePreference}:${runtime?.activeLocalModel || ''}`
            : 'tier0-structured';
      let loopRes = await runLoopQuick(
        effectiveMode === 'tier0-offline'
          ? structuredTurn
          : async (turnArgs) =>
              await executeUnifiedModelTurn({
                mode: effectiveMode,
                modelName:
                  effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh'
                    ? runtime?.activeLocalModel || undefined
                    : settingsNow.model,
                systemPrompt: turnArgs.systemPrompt,
                messages: turnArgs.messages,
                tools: turnArgs.tools,
                maskPii: effectiveMode === 'byok-cloud',
                onToken: turnArgs.onToken,
              }),
        quickCacheNs
      );
      if (effectiveMode === 'local-slm' && loopRes.harnessState.phase === 'failed_budget') {
        loopRes = await runLoopQuick(structuredTurn, undefined, 34);
      }

      const visuals = buildAdaptivePdfVisualBundle({
        userInput: `Summarize ${ready.file.name}`,
        layoutIr: ready.ir,
        extractedTables: extractedTbls,
      });
      const finalSummaryText =
        loopRes.finalText ||
        (await runGroundedRagAnswer({
          index: ready.index,
          question: 'Summarize the key points, findings, and important details in this document',
          mode: 'tier0-offline',
        })).answer;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamId
            ? {
                ...m,
                status: 'completed',
                text: finalSummaryText,
                sublabel:
                  effectiveMode === 'tier0-offline'
                    ? 'LangGraph Structured AI (0 MB VRAM)'
                    : 'MUXARO Agent · LangGraph Verified',
                citations: quickCitations.length ? quickCitations : undefined,
                tables: visuals.tables,
                charts: visuals.charts,
                mindMap: visuals.mindMap,
                clarificationOptions: visuals.followUpOptions,
                harnessSummary: loopRes.harnessState,
                trace: [
                  { label: `Indexed ${ready.ir.pageCount} page(s) of ${ready.file.name}`, status: 'done' },
                  ...loopRes.reasoningSteps.map((rs) => ({ label: rs, status: 'done' as const })),
                  { label: 'Synthesized structured summary & adaptive visuals', status: 'done' },
                ],
              }
            : m
        )
      );
      speakBackIfVoice(finalSummaryText);
    } catch (err) {
      appendMessage({
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Something went wrong running that step.',
      });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handlePickedFiles = async (fileList: FileList | File[]) => {
    const picked = Array.from(fileList);
    if (!picked.length) return;
    const newItems: AttachedComposerItem[] = picked.map((f) => ({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      file: f,
      active: true,
      isPdf: f.type === 'application/pdf' || /\.pdf$/i.test(f.name),
      localPath: isDesktopApp() ? getNativeDesktopFilePath(f) || undefined : undefined,
    }));
    setComposerFiles((prev) => [...prev, ...newItems]);
    for (const item of newItems) registerWorkspaceEntity(item.file, false);
    const primary = newItems[0];
    setThreadWorkingFile(primary.file);
    const domain = inferWorkspaceDomain(primary.file);
    setArtifactFromFile(primary.file, domain, '/app');
    onAttachFile?.(primary.file, pendingActionRef.current);

    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending === 'pdf-to-excel') {
      await runToolAction('pdf-to-excel', primary.file);
    } else if (pending === 'convert-to-pdf') {
      await runConvertFileToPdf(primary.file);
    } else if (pending) {
      await runToolAction(pending, primary.file);
    }
  };

  const loadSampleWorkspace = async (kind: 'pdf' | 'csv' | 'json') => {
    try {
      let sampleFile: File;
      let starterPrompt = '';
      if (kind === 'pdf') {
        const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
        const pdfDoc = await PDFDocument.create();
        const page = pdfDoc.addPage([612, 792]);
        const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
        page.drawText('MUXARO Quarterly SaaS Metrics Report (Sample)', {
          x: 48,
          y: 728,
          size: 16,
          font: bold,
          color: rgb(0.08, 0.1, 0.16),
        });
        const rows = [
          ['Quarter', 'Revenue USD', 'Active Workspaces', 'Retention'],
          ['Q1 2026', '142,800', '3,410', '94.2%'],
          ['Q2 2026', '189,400', '4,820', '95.8%'],
          ['Q3 2026', '246,100', '6,190', '96.7%'],
          ['Q4 2026', '318,900', '8,045', '97.4%'],
        ];
        rows.forEach((cols, rIdx) => {
          const yPos = 670 - rIdx * 28;
          cols.forEach((cell, cIdx) => {
            page.drawText(cell, {
              x: 48 + cIdx * 130,
              y: yPos,
              size: rIdx === 0 ? 11 : 10,
              font: rIdx === 0 ? bold : regular,
              color: rgb(0.15, 0.18, 0.25),
            });
          });
        });
        const bytes = await pdfDoc.save();
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        sampleFile = new File([copy], 'muxaro-sample-report.pdf', { type: 'application/pdf' });
        starterPrompt = 'Extract tables to Excel or summarize key growth metrics';
      } else if (kind === 'csv') {
        const csvContent = [
          'month,plan,users,revenue_usd,churn_pct',
          '2026-09,local-free,4200,0,1.8',
          '2026-09,studio-pro,890,17800,1.1',
          '2026-10,studio-pro,1240,24800,0.9',
          '2026-11,studio-pro,1680,33600,0.7',
        ].join('\n');
        sampleFile = new File([csvContent], 'muxaro-sample-revenue.csv', { type: 'text/csv' });
        starterPrompt = 'Analyze revenue growth and generate a matplotlib chart with python';
      } else {
        const jsonContent = JSON.stringify(
          {
            workspaceId: 'ws_demo_01',
            region: 'local-browser',
            toolsCount: 575,
            limits: { maxUploadMb: 2048, offlineWasm: true },
            tags: ['pdf', 'video', 'copilot'],
          },
          null,
          2
        );
        sampleFile = new File([jsonContent], 'muxaro-sample-config.json', { type: 'application/json' });
        starterPrompt = 'Generate a Zod TypeScript schema and inspect this JSON structure';
      }
      await handlePickedFiles([sampleFile]);
      setPrompt(starterPrompt);
    } catch (err) {
      appendMessage({
        role: 'assistant',
        status: 'failed',
        text: `Failed to initialize sample file: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleRunMessageRecipe = async (msgId: string, steps: AgentRecipeStep[]) => {
    if (!targetFile) return;
    setBusy(true);
    setBusyLabel('Preparing steps…');
    try {
      const { executeAgentRecipe } = await import('@/lib/ai/agent-executor');
      const out = await executeAgentRecipe(targetFile, steps, (updated, pct, st) => {
        setBusyLabel(`${st} (${pct}%)`);
        setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, recipeSteps: updated } : m)));
      });
      if (out.extraTextExport) {
        const blob = new Blob([out.extraTextExport.content], { type: out.extraTextExport.mimeType });
        await saveOrShareArtifact(blob, out.extraTextExport.fileName, out.extraTextExport.fileName);
      }
      if (out.outputFile) {
        setThreadWorkingFile(out.outputFile);
        setArtifactFromFile(out.outputFile, 'pdf', '/app');
        onFileMutated?.(out.outputFile, out.summary);
        appendMessage({
          role: 'assistant',
          text: `All done! **${out.outputFile.name}** (${formatBytes(out.outputFile.size)}) is ready to view or save.`,
          recipeResultFile: out.outputFile,
        });
      }
    } catch (err) {
      appendMessage({ role: 'assistant', text: err instanceof Error ? err.message : 'Could not complete steps.' });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleConfirmPiiBurn = async (msgId: string, hits: PiiFinding[]) => {
    if (!targetFile) return;
    setBusy(true);
    setBusyLabel('Permanently blacking out selected items…');
    try {
      const { applyDestructivePiiRedaction } = await import('@/lib/ai/pii-detector');
      const res = await applyDestructivePiiRedaction(targetFile, hits);
      const cleanFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
      setThreadWorkingFile(cleanFile);
      setArtifactFromFile(cleanFile, 'pdf', '/app');
      onFileMutated?.(cleanFile, res.summary || 'Personal info permanently removed');
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, piiHits: undefined } : m)));
      appendMessage({
        role: 'assistant',
        text: `Done! Created clean file **${cleanFile.name}** (${formatBytes(cleanFile.size)}).`,
        recipeResultFile: cleanFile,
      });
    } catch (err) {
      appendMessage({ role: 'assistant', text: err instanceof Error ? err.message : 'Unable to black out file.' });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleResolveHaltedApproval = async (
    msgId: string,
    approval: NonNullable<ChatCardMessage['haltedApproval']>,
    approve: boolean
  ) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              haltedApproval: undefined,
              status: approve ? m.status : 'completed',
              sublabel: approve ? `Approved ${approval.toolName}` : 'Cancelled by user',
            }
          : m
      )
    );
    if (!approve) {
      appendMessage({ role: 'assistant', status: 'completed', text: `Cancelled running **${approval.toolName}**.` });
      return;
    }
    setBusy(true);
    setBusyLabel(`Running ${approval.toolName}…`);
    const v3SettingsNow = loadAiV3Settings();
    const collectedPlots: string[] = [];
    const collectedCitations: CitationRef[] = [];
    const collectedWebSources: Array<{ id: string; title: string; url: string; domain: string }> = [];
    let outputFile: File | undefined;
    try {
      const pool = Array.from(
        new Set([...composerFiles.map((c) => c.file), ...workspaceEntities.map((e) => e.file), ...(targetFile ? [targetFile] : [])])
      );
      const { executeUnifiedToolCall } = await import('@/lib/ai/v3/unified-executor');
      const out = await executeUnifiedToolCall(approval.toolName, approval.args, {
        workspaceFiles: pool,
        ragIndex,
        saveMemoryFn: async (rule) => {
          extractExplicitPreferencesFromTurn(`Remember that I prefer ${rule}`, sessionId);
        },
        mcpCallFn: async (serverId, remoteTool, toolArgs) => {
          const srv = v3SettingsNow.mcpServers.find((s) => s.id === serverId || s.name === serverId);
          if (!srv) throw new Error(`MCP server "${serverId}" is not configured in Settings.`);
          return await invokePinnedMcpTool({
            serverUrl: srv.url,
            toolName: remoteTool,
            args: toolArgs,
            expectedSha256: srv.pinnedToolHashes?.[remoteTool],
          });
        },
        onArtifactFile: (f) => {
          outputFile = f;
          setThreadWorkingFile(f);
          registerWorkspaceEntity(f, true);
        },
        onCitations: (cits) => mergeUniqueCitations(collectedCitations, cits),
        onWebSource: (src) => collectedWebSources.push(src),
        onPlotImage: (img) => collectedPlots.push(img),
      });
      appendMessage({
        role: 'assistant',
        status: out.ok ? 'completed' : 'failed',
        text: out.ok ? out.observation : `Tool **${approval.toolName}** failed:\n\n${out.observation}`,
        sublabel: out.ok ? `${approval.toolName} completed` : `${approval.toolName} failed`,
        citations: collectedCitations.length ? collectedCitations : undefined,
        webSources: collectedWebSources.length ? collectedWebSources : undefined,
        plotDataUrls: collectedPlots.length ? collectedPlots : undefined,
        recipeResultFile: outputFile,
      });
    } catch (err) {
      appendMessage({ role: 'assistant', status: 'failed', text: err instanceof Error ? err.message : `Failed to run ${approval.toolName}.` });
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleSend = async (overrideText?: string, sendOpts?: { fromVoice?: boolean }) => {
    const raw = (overrideText ?? prompt).trim();
    if (raw.startsWith('__pick_file__:')) {
      const tag = raw.slice('__pick_file__:'.length);
      pendingActionRef.current =
        tag === 'pdf-to-excel' || tag === 'convert-to-pdf' || tag === 'tables' ? tag : 'summarize';
      filePickerRef.current?.click();
      return;
    }
    const fromVoice = Boolean(sendOpts?.fromVoice);
    const activeAttachments = composerFiles.filter((c) => c.active);
    if ((!raw && activeAttachments.length === 0) || busy) return;

    const sentAttachments: SavedAttachmentRef[] = activeAttachments.map((c) => ({
      id: c.id,
      name: c.file.name,
      sizeBytes: c.file.size,
      isPdf: c.isPdf,
      localPath: c.localPath,
    }));

    const workingFileNow = activeAttachments[0]?.file ?? threadWorkingFile ?? targetFile;
    if (activeAttachments[0]?.file) {
      setThreadWorkingFile(activeAttachments[0].file);
      registerWorkspaceEntity(activeAttachments[0].file, false);
    }

    setPrompt('');
    saveChatDraft(sessionId, '');
    if (activeAttachments.length > 0) setComposerFiles([]);

    const normalized = rewriteUtteranceWithState({
      rawInput: raw,
      activeFileName: workingFileNow?.name,
      activeDomain: workingFileNow ? inferWorkspaceDomain(workingFileNow) : undefined,
      lastAction: lastExecutedAction || undefined,
    });
    const currentEntities: WorkspaceEntity[] = [...workspaceEntities];
    if (workingFileNow && !currentEntities.some((e) => e.file.name === workingFileNow.name && e.file.size === workingFileNow.size)) {
      currentEntities.push({
        id: `${workingFileNow.name}-${workingFileNow.size}-ctx`,
        file: workingFileNow,
        domain: inferWorkspaceDomain(workingFileNow),
        attachedAt: Date.now(),
        localPath: isDesktopApp() ? getNativeDesktopFilePath(workingFileNow) || undefined : undefined,
        mediaMeta: mediaMeta || undefined,
        pdfMeta: layouts[0] ? { pageCount: layouts[0].pageCount, scannedPagesCount: layouts[0].scannedPages.length } : undefined,
      });
    }

    const activeEntity = currentEntities.find((e) => e.file === workingFileNow);
    const suiteFilter =
      activeEntity?.domain === 'pdf'
        ? 'pdf'
        : activeEntity?.domain === 'video' || activeEntity?.domain === 'audio'
          ? 'video'
          : undefined;
    const semanticCandidates = await scoreSemanticRoutes(normalized.normalizedEnglish, suiteFilter, false).catch(() => []);

    const intent = resolveAgentIntent({
      rawText: raw,
      normalized,
      composerAttachments: activeAttachments.map((c) => c.file),
      fromVoice,
      semanticCandidates,
      preferGenerativeAi: effectiveMode !== 'tier0-offline',
      memory: {
        entities: currentEntities,
        activeEntityId: activeEntity?.id,
        lastOutputEntityId: currentEntities.filter((e) => e.isOutput).slice(-1)[0]?.id,
        lastAction: lastExecutedAction || undefined,
      },
    });

    // 1. Pasted URL stream probe
    if (intent.kind === 'url_probe') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      const source = classifyMediaSourceUrl(intent.url);
      if (source.kind === 'invalid_or_restricted' || source.kind === 'webpage' || (platform === 'web' && source.requiresNativeOrWorker)) {
        const msg = source.blockedReason || `${source.platformLabel} links require the native desktop or Android studio runtime.`;
        appendMessage({ role: 'assistant', text: msg, classifiedSource: source, trace: intent.trace });
        speakBackIfVoice(msg, fromVoice);
        return;
      }
      setBusy(true);
      setBusyLabel('Checking available streams…');
      try {
        const m = await api.probeUrl(intent.url);
        appendMessage({ role: 'assistant', text: `Found **${m.title}**. Choose format or download best quality:`, inlineManifest: m, trace: intent.trace });
        speakBackIfVoice(`Found ${m.title}.`, fromVoice);
      } catch (err) {
        appendMessage({ role: 'assistant', text: extractDisplayError(err, source.blockedReason || 'Could not inspect link.'), classifiedSource: source, trace: intent.trace });
      } finally {
        setBusy(false);
        setBusyLabel('');
      }
      return;
    }

    // 2. Small talk & handshakes (including typed "allow", "yes", "start" for multi-phase plans!)
    if (intent.kind === 'small_talk') {
      if (intent.mode === 'affirmation') {
        const pending = [...messages].reverse().find((m) => m.handshakeAction);
        if (pending?.handshakeAction) {
          appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
          setMessages((prev) => prev.map((m) => (m.id === pending.id ? { ...m, handshakeAction: undefined } : m)));
          if (pending.handshakeAction.multiPhasePlan) {
            await executeMultiPhasePlan(
              pending.id,
              pending.handshakeAction.multiPhasePlan,
              pending.handshakeAction.planPrompt,
              workingFileNow
            );
          } else if (pending.handshakeAction.steps?.length) {
            await handleRunMessageRecipe(pending.id, pending.handshakeAction.steps);
          } else {
            await handleSend(pending.handshakeAction.promptText, { fromVoice: false });
          }
          return;
        }
      }
      if (intent.mode === 'negation') {
        const pending = [...messages].reverse().find((m) => m.handshakeAction);
        if (pending) setMessages((prev) => prev.map((m) => (m.id === pending.id ? { ...m, handshakeAction: undefined } : m)));
        appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
        appendMessage({ role: 'assistant', text: 'Cancelled. Nothing was modified.' });
        return;
      }
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      const workingDomain = workingFileNow ? inferWorkspaceDomain(workingFileNow) : null;
      const reply =
        intent.mode === 'capabilities'
          ? 'Ready privately on-device for **PDFs & Word/Office Documents** (summarize, Q&A, review, compress, convert to PDF, extract tables), **Video & Audio** (trim, 10/16 MB compress, 9:16 Reels, captions, Whisper transcript), and **Python data analysis**.'
          : workingFileNow
            ? workingDomain === 'video' || workingDomain === 'audio'
              ? `Ready with **${workingFileNow.name}**. Ask to trim, compress (e.g. 16 MB), crop 9:16, or extract MP3 audio.`
              : workingDomain === 'document'
                ? `Ready with **${workingFileNow.name}**. Ask questions about its contents, summarize or review it, compress it, or convert it to PDF.`
                : workingDomain === 'image'
                  ? `Ready with **${workingFileNow.name}**. Ask to convert to Searchable PDF, compress, or inspect text.`
                  : `Ready with **${workingFileNow.name}**. Ask anything or pick an action like summarize, redact PII, compress, or extract tables.`
            : 'Drop a PDF, Word/Office doc, image, video, or audio file — or paste a link below to start.';
      appendMessage({ role: 'assistant', text: reply, trace: intent.trace });
      speakBackIfVoice(reply, fromVoice);
      return;
    }

    // 3. Ambiguous intent clarification
    if (intent.kind === 'clarification') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      appendMessage({ role: 'assistant', text: intent.promptQuestion, clarificationOptions: intent.options, trace: intent.trace });
      return;
    }

    // 3b. Multi-Phase Offline Plan -> Show phases clearly & ask for "Allow"
    if (intent.kind === 'multi_phase_plan') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      const phaseLines = intent.plan.steps
        .map((s) => `- **${s.phaseLabel}: ${s.title}** — ${s.detail}`)
        .join('\n');
      appendMessage({
        role: 'assistant',
        text: `**${intent.plan.title}**\n\n${intent.plan.summary}\n\n${phaseLines}\n\nReady when you are — click **Allow & Start** or reply **allow**.`,
        handshakeAction: {
          label: 'Allow & Start',
          promptText: 'allow',
          multiPhasePlan: intent.plan,
          planPrompt: intent.prompt,
        },
        trace: intent.trace,
      });
      return;
    }

    // 3c. Excel Creation / PDF -> Excel Conversion (100% Offline, zero AI key required)
    if (intent.kind === 'make_excel') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      if (intent.mode === 'from_pdf') {
        if (!intent.targetFile) {
          appendMessage({
            role: 'assistant',
            text: 'Attach a PDF file to convert it into a downloadable Excel (.xlsx) workbook locally, open the dedicated PDF to Excel converter, or create a blank/template Excel sheet right here.',
            clarificationOptions: [
              { id: 'xl-attach-pdf', label: 'Attach PDF Now', promptText: '__pick_file__:pdf-to-excel' },
              { id: 'xl-open-tool', label: 'Open PDF to Excel Tool', promptText: '', href: '/tools/pdf/pdf-to-excel' },
              { id: 'xl-sample', label: 'Make Monthly Budget Excel', promptText: 'make an excel spreadsheet for monthly budget' },
            ],
            trace: intent.trace,
          });
          return;
        }
        await runExcelExportFromPdf(intent.targetFile, intent.needsOcrFirst, intent.trace);
        return;
      }

      setBusy(true);
      setBusyLabel('Building Excel (.xlsx) workbook locally…');
      try {
        const { generateExcelFromPrompt } = await import('@/lib/ai/xlsx-export');
        const res = await generateExcelFromPrompt(intent.prompt);
        setThreadWorkingFile(res.file);
        registerWorkspaceEntity(res.file, true);
        setArtifactFromFile(res.file, 'pdf', '/ai');
        appendMessage({
          role: 'assistant',
          text: res.summary,
          tables: [res.table],
          recipeResultFile: res.file,
          trace: intent.trace,
        });
      } catch (err) {
        appendMessage({
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to generate Excel workbook.',
        });
      } finally {
        setBusy(false);
        setBusyLabel('');
      }
      return;
    }

    // 3d. Document / Image / Sheet -> PDF Conversion (strictly isolated from Video/Audio!)
    if (intent.kind === 'convert_to_pdf') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      if (intent.targetFile && intent.sourceType !== 'unknown') {
        await runConvertFileToPdf(intent.targetFile, intent.trace);
        return;
      }
      appendMessage({
        role: 'assistant',
        text: 'What would you like to convert to PDF? Attach a Word (.docx), PowerPoint (.pptx), text/HTML, or image file below, or jump straight to a PDF converter tool.',
        clarificationOptions: [
          { id: 'c2p-attach', label: 'Attach File to Convert', promptText: '__pick_file__:convert-to-pdf' },
          { id: 'c2p-word', label: 'Word to PDF', promptText: '', href: '/tools/pdf/word-to-pdf' },
          { id: 'c2p-img', label: 'Images to PDF', promptText: '', href: '/tools/pdf/image-to-pdf' },
          { id: 'c2p-xls', label: 'Excel to PDF', promptText: '', href: '/tools/pdf/excel-to-pdf' },
          { id: 'c2p-html', label: 'HTML to PDF', promptText: '', href: '/tools/pdf/html-to-pdf' },
        ],
        trace: intent.trace,
      });
      return;
    }

    // 3e. Explicit Studio Tool Launcher
    if (intent.kind === 'tool_launch') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      appendMessage({
        role: 'assistant',
        text: `**${intent.tool.title}** — ${intent.tool.description}`,
        clarificationOptions: [
          { id: 'tl-open', label: `Open ${intent.tool.title}`, promptText: '', href: intent.tool.href },
          { id: 'tl-attach', label: 'Attach File Here', promptText: '__pick_file__:auto' },
        ],
        trace: intent.trace,
      });
      return;
    }

    // 4. Create or Revise Document IR / History Recall / Scoped Memory via Canonical Copilot Harness
    const isDocumentMutationRequest =
      /\b(add|include|insert|make|expand|enlarge|shorten|trim|change|rename|update|export)\b[\s\S]{0,60}\b(table|comparison\s+table|intro|introduction|conclusion|title|tone|casual|formal|pdf|report|document)\b/i.test(
        raw
      );
    const isExplicitMemoryCommand =
      /\b(remember\s+(?:this|that)|save\s+(?:this\s+)?(?:preference|rule)|for\s+future\s+projects)\b/i.test(raw);
    const isRecallCmd = isHistoricalRecallQuestion(raw);

    if (
      intent.kind === 'create_document' ||
      isDocumentMutationRequest ||
      isRecallCmd ||
      isExplicitMemoryCommand
    ) {
      const orch = await getCopilotOrchestrator();
      const convId = sessionId || 'default-copilot-session';
          const userId = getLocalWorkspaceActorId();
      const v3Now = loadAiV3Settings();
      const hasExistingDocIr = (await orch.store.listConversationArtifacts(userId, convId).catch(() => [])).some(
        (a) => a.artifact.kind === 'document_ir'
      );

      if (
        intent.kind === 'create_document' ||
        isRecallCmd ||
        isExplicitMemoryCommand ||
        hasExistingDocIr
      ) {
        appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
        setBusy(true);
        setBusyLabel('Running context compiler & verified document harness…');
        try {
          const conv = await orch.ensureConversation({
            userId,
            conversationId: convId,
            memoryEnabled: v3Now.dreamingEnabled,
          });
          // Backfill prior local chat messages into canonical store if store is empty for this session
          const existingMsgs = await orch.store.listMessages(userId, convId);
          if (existingMsgs.length === 0 && messages.length > 0) {
            for (const prevMsg of messages.slice(-40)) {
              if (!prevMsg.text || prevMsg.text === '…') continue;
              await orch.store.appendMessage({
                id: prevMsg.id,
                conversationId: convId,
                userId,
                role: prevMsg.role,
                content: prevMsg.text,
                contentParts: [{ type: 'text', text: prevMsg.text }],
                createdAt: prevMsg.createdAt ?? Date.now(),
                attachmentIds: [],
                artifactIds: [],
                messageStatus: 'completed',
                redactionStatus: 'none',
                metadata: {},
              });
            }
          }

          const abortCtrl = new AbortController();
          chatAbortRef.current = abortCtrl;
          const liveModelTurn =
            effectiveMode !== 'tier0-offline'
              ? async (turnArgs: any) =>
                  await executeUnifiedModelTurn({
                    mode: effectiveMode,
                    modelName:
                      effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh'
                        ? runtime?.activeLocalModel || undefined
                        : v3Now.model,
                    systemPrompt: turnArgs.systemPrompt,
                    messages: turnArgs.messages,
                    tools: turnArgs.tools,
                    maskPii: effectiveMode === 'byok-cloud',
                    onToken: turnArgs.onToken,
                    signal: turnArgs.signal,
                  })
              : undefined;

          const turnRes = await orch.handleTurn({
            userId,
            conversationId: conv.id,
            userMessage: raw,
            memoryEnabled: v3Now.dreamingEnabled,
            modelTurn: liveModelTurn,
            signal: abortCtrl.signal,
            onActivity: (evt) => setBusyLabel(evt.message),
          });

          try {
            localStorage.setItem('muxaro_last_context_diag_v1', JSON.stringify(turnRes.context.diagnostics));
          } catch {}

          // Best-effort server replication when backend API is active
          void syncConversationToServer(conv);
          void syncMessageToServer(turnRes.userMessageRecord);
          void syncMessageToServer(turnRes.assistantMessageRecord);
          void syncTaskToServer(turnRes.execution.task);
          for (const m of turnRes.context.memories) void syncMemoryToServer(m);

          let renderedPdfFile: File | undefined;
          for (const artRef of turnRes.execution.verifiedArtifacts) {
            const loaded = await orch.store.getArtifact(userId, artRef.artifactId);
            if (loaded) {
              void syncArtifactToServer(loaded.artifact, loaded.latestRevision);
              if (loaded.latestRevision.mediaType === 'application/pdf' && loaded.latestRevision.binaryBase64) {
                const { base64ToUint8 } = await import('@/lib/ai/copilot/tool-contracts');
                const bytes = base64ToUint8(loaded.latestRevision.binaryBase64);
                const copy = new Uint8Array(bytes.byteLength);
                copy.set(bytes);
                renderedPdfFile = new File([copy], loaded.latestRevision.filename, {
                  type: 'application/pdf',
                });
              }
            }
          }

          if (renderedPdfFile) {
            setThreadWorkingFile(renderedPdfFile);
            registerWorkspaceEntity(renderedPdfFile, true);
            setArtifactFromFile(renderedPdfFile, 'pdf', '/ai');
          }

          appendMessage({
            role: 'assistant',
            status: turnRes.execution.task.status === 'failed' ? 'failed' : 'completed',
            text: turnRes.assistantMessageRecord.content,
            sublabel: `${turnRes.engineLabel || 'Canonical Copilot Harness'} · ${turnRes.execution.task.status}`,
            recipeResultFile: renderedPdfFile,
            trace: [
              ...intent.trace,
              ...turnRes.execution.steps.map((st) => ({
                label: `${st.toolId}: ${st.status}${st.verificationPassed ? ' (verified)' : ''}`,
                status: 'done' as const,
              })),
            ],
          });
        } catch (err) {
          // Fallback to legacy invoice/quote PDF generator only for explicit offline invoice prompts
          if (intent.kind === 'create_document' && /\b(invoice|quote|receipt)\b/i.test(raw)) {
            const { generatePdfFromChatPrompt } = await import('@/lib/ai/doc-generator');
            const docRes = await generatePdfFromChatPrompt(raw);
            setThreadWorkingFile(docRes.file);
            registerWorkspaceEntity(docRes.file, true);
            setArtifactFromFile(docRes.file, 'pdf', '/app');
            appendMessage({ role: 'assistant', text: docRes.summary, recipeResultFile: docRes.file, trace: intent.trace });
          } else {
            appendMessage({
              role: 'assistant',
              status: 'failed',
              text: err instanceof Error ? err.message : 'Copilot task execution failed.',
            });
          }
        } finally {
          chatAbortRef.current = null;
          setBusy(false);
          setBusyLabel('');
        }
        return;
      }
    }

    // 5. Images -> PDF
    if (intent.kind === 'images_to_pdf') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      setBusy(true);
      setBusyLabel(`Processing ${intent.files.length} image(s)…`);
      try {
        const [{ ingestImageBatch }, { imagesToPdf }] = await Promise.all([
          import('@/lib/pdf/image-pipeline'),
          import('@/lib/pdf/pdf-document'),
        ]);
        const records = await ingestImageBatch(intent.files, 0, undefined, compactMobile ? 2 : 3);
        const valid = records.filter((r) => r.state === 'ready');
        if (!valid.length) {
          appendMessage({ role: 'assistant', text: 'None of the attached images could be decoded cleanly.' });
          return;
        }
        setBusyLabel(`Combining ${valid.length} image(s) into PDF…`);
        const pdfRes = await imagesToPdf(
          valid.map((v) => ({ file: v.normalizedFile || v.originalFile })),
          { pageSize: 'a4', marginPt: 14, fitMode: 'contain', orientation: 'auto' }
        );
        const outPdf = new File([pdfRes.blob], pdfRes.fileName, { type: 'application/pdf' });
        if (intent.withOcrAndSummary) {
          setBusyLabel('Running Searchable OCR…');
          const { ir, index } = await indexDocument(outPdf, true);
          const ans = await runGroundedRagAnswer({
            index,
            question: /\bsummar|chapter|key|study\b/i.test(raw) ? 'Summarize key takeaways' : raw,
            mode: effectiveMode,
            modelName: runtime?.activeLocalModel,
          });
          setThreadWorkingFile(outPdf);
          registerWorkspaceEntity(outPdf, true, ir.scannedPages.length);
          setArtifactFromFile(outPdf, 'pdf', '/app');
          appendMessage({
            role: 'assistant',
            text: `Created Searchable PDF **${outPdf.name}** (${ir.pageCount} pages).\n\n${ans.answer}`,
            citations: ans.citations,
            recipeResultFile: outPdf,
            trace: intent.trace,
          });
          return;
        }
        setThreadWorkingFile(outPdf);
        registerWorkspaceEntity(outPdf, true);
        setArtifactFromFile(outPdf, 'pdf', '/app');
        appendMessage({ role: 'assistant', text: `Created **${outPdf.name}** (${formatBytes(outPdf.size)}).`, recipeResultFile: outPdf, trace: intent.trace });
      } catch (err) {
        appendMessage({ role: 'assistant', text: err instanceof Error ? err.message : 'Image to PDF failed.' });
      } finally {
        setBusy(false);
        setBusyLabel('');
      }
      return;
    }

    // 6. Media pipelines
    if (intent.kind === 'media_pipeline') {
      if (intent.requiresHandshake && intent.handshakePrompt) {
        appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
        appendMessage({ role: 'assistant', text: intent.handshakePrompt, handshakeAction: { label: 'Yes, Proceed', promptText: raw }, trace: intent.trace });
        return;
      }
      const primaryStep = intent.steps[0];
      if (intent.steps.some((s) => s.tool === 'transcribe_to_notes_pdf') && platform === 'exe' && window.muxaroDesktop?.localPort) {
        appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
        const localInputPath = getNativeDesktopFilePath(intent.targetFile);
        if (!localInputPath) {
          appendMessage({ role: 'assistant', text: 'Attach the local media file from your computer to transcribe privately.' });
          return;
        }
        setBusy(true);
        setBusyLabel('Extracting audio track & transcribing locally…');
        try {
          const audioJob = await api.createJob({ title: intent.targetFile.name, localInputPath, tool: 'extract_audio', targetFormat: 'wav' });
          let finalJob = audioJob;
          for (let k = 0; k < 60 && finalJob.status !== 'READY' && finalJob.status !== 'FAILED'; k += 1) {
            await new Promise((r) => setTimeout(r, 900));
            finalJob = await api.getJob(audioJob.id);
          }
          if (finalJob.status !== 'READY' || !finalJob.downloadUrl) throw new Error(finalJob.errorMessage || 'Audio extraction failed.');
          const u8 = new Uint8Array(await (await fetch(finalJob.downloadUrl)).arrayBuffer());
          let binary = '';
          for (let i = 0; i < u8.length; i += 0x8000) binary += String.fromCharCode(...u8.subarray(i, i + 0x8000));
          const sttResp = await fetch(`http://127.0.0.1:${window.muxaroDesktop.localPort}/api/v1/ai/stt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: btoa(binary), language: 'auto' }),
          });
          const sttJson = await sttResp.json().catch(() => null);
          if (!sttResp.ok || !sttJson?.ok) throw new Error(sttJson?.error || 'Install Offline Speech Pack in Settings first.');
          const { generateStructuredNotesPdf } = await import('@/lib/ai/doc-generator');
          const pdfOut = await generateStructuredNotesPdf(
            `${intent.targetFile.name.replace(/\.[^.]+$/, '')} Notes`,
            sttJson.text || '(No speech detected)',
            `Transcribed locally offline (${sttJson.engine || 'whisper.cpp'})`
          );
          setThreadWorkingFile(pdfOut.file);
          registerWorkspaceEntity(pdfOut.file, true);
          setArtifactFromFile(pdfOut.file, 'pdf', '/app');
          appendMessage({ role: 'assistant', text: pdfOut.summary, recipeResultFile: pdfOut.file, trace: intent.trace });
        } catch (err) {
          appendMessage({ role: 'assistant', text: err instanceof Error ? err.message : 'Unable to transcribe media notes.' });
        } finally {
          setBusy(false);
          setBusyLabel('');
        }
        return;
      }
      if (primaryStep) {
        setLastExecutedAction({
          suite: 'video',
          toolId: primaryStep.tool,
          params: { ...(primaryStep.targetSizeMb ? { targetSizeMb: primaryStep.targetSizeMb } : {}), ...(primaryStep.aspectRatio ? { aspectRatio: primaryStep.aspectRatio } : {}) },
          targetFileName: intent.targetFile.name,
          executedAt: Date.now(),
        });
        await runDirectMediaJobInline(intent.targetFile, raw, {
          tool: primaryStep.tool,
          targetFormat: primaryStep.targetFormat,
          targetSizeMb: primaryStep.targetSizeMb,
          startTime: primaryStep.startTime,
          endTime: primaryStep.endTime,
          aspectRatio: primaryStep.aspectRatio,
          summary: primaryStep.summary,
        });
        return;
      }
    }

    // 7. Quick PDF actions & multi-PDF merge/recipes
    // Route 'summarize' queries through the full 3-loop LangGraph agent so they emit
    // Loop 1/3 -> 2/3 -> 3/3 reasoning steps, Show thinking traces, and adaptive graphs/tables/mindmaps.
    if (intent.kind === 'pdf_quick_action' && intent.action !== 'summarize') {
      if (intent.action === 'action-items' && intent.targetFile) {
        appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
        setBusy(true);
        setBusyLabel('Extracting deadlines & obligations…');
        try {
          const ready =
            layouts[0] && layouts[0].fileName === intent.targetFile.name && ragIndex
              ? { file: intent.targetFile, ir: layouts[0], index: ragIndex }
              : { file: intent.targetFile, ...(await indexDocument(intent.targetFile, intent.needsOcrFirst)) };
          const items = extractActionItemsAndRisks(ready.ir);
          const citations: CitationRef[] = items.slice(0, 5).map((it, i) => ({
            id: `ar-${i}`,
            docId: ready.ir.docId,
            fileName: ready.ir.fileName,
            pageNumber: it.pageNumber,
            sectionTitle: it.sectionTitle,
            snippet: it.text,
            score: 1,
            rects: [],
          }));
          appendMessage({
            role: 'assistant',
            text: items.length ? items.slice(0, 8).map((it, idx) => `${idx + 1}. [p.${it.pageNumber}] ${it.text}`).join('\n') : 'No explicit deadlines matched.',
            sublabel: 'Processed privately on-device',
            citations,
            trace: intent.trace,
          });
        } finally {
          setBusy(false);
          setBusyLabel('');
        }
        return;
      }
      await runToolAction(intent.action as QuickToolActionId, intent.targetFile);
      return;
    }

    if (intent.kind === 'pdf_merge_recipe') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      setBusy(true);
      setBusyLabel(`Merging ${intent.files.length} PDFs…`);
      try {
        const { mergePdfs } = await import('@/lib/pdf/pdf-document');
        const mergedRes = await mergePdfs(intent.files.map((f) => ({ file: f })));
        let currentPdf = new File([mergedRes.blob], mergedRes.fileName, { type: 'application/pdf' });
        if (intent.followSteps.length > 0 && !intent.followSteps.some((s) => s.requiresInput)) {
          const { executeAgentRecipe } = await import('@/lib/ai/agent-executor');
          const out = await executeAgentRecipe(currentPdf, intent.followSteps, (_u, pct, st) => setBusyLabel(`${st} (${pct}%)`));
          if (out.outputFile) currentPdf = out.outputFile;
        }
        setThreadWorkingFile(currentPdf);
        registerWorkspaceEntity(currentPdf, true);
        setArtifactFromFile(currentPdf, 'pdf', '/app');
        appendMessage({ role: 'assistant', text: `Merged cleanly into **${currentPdf.name}** (${formatBytes(currentPdf.size)}).`, recipeResultFile: currentPdf, trace: intent.trace });
      } catch (err) {
        appendMessage({ role: 'assistant', text: err instanceof Error ? err.message : 'Merge failed.' });
      } finally {
        setBusy(false);
        setBusyLabel('');
      }
      return;
    }

    if (intent.kind === 'document_compress') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      await runCompressDocument(intent.targetFile, intent.targetPdfOutput, intent.trace);
      return;
    }

    if (intent.kind === 'pdf_recipe') {
      appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
      if (intent.targetFile && inferWorkspaceDomain(intent.targetFile) === 'document') {
        await runCompressDocument(intent.targetFile, /\bpdf\b/i.test(raw), intent.trace);
        return;
      }
      if (!intent.targetFile || inferWorkspaceDomain(intent.targetFile) !== 'pdf') {
        appendMessage({
          role: 'assistant',
          text: 'Attach a PDF file for PDF workflows, or drop any Word (.docx), PowerPoint, image, video, or audio file.',
          clarificationOptions: [
            { id: 'pick-pdf-rec', label: 'Attach PDF File', promptText: '__pick_file__:auto' },
            { id: 'pick-any-rec', label: 'Attach Any File', promptText: '__pick_file__:convert-to-pdf' },
          ],
          trace: intent.trace,
        });
        return;
      }
      setLastExecutedAction({
        suite: 'pdf',
        toolId: intent.steps[0]?.toolId || 'compress_pdf',
        params: intent.steps[0]?.params || {},
        targetFileName: intent.targetFile.name,
        executedAt: Date.now(),
      });

      const needsUserInteraction = Boolean(
        intent.requiresHandshake || intent.steps.some((s) => s.requiresInput)
      );
      if (needsUserInteraction) {
        appendMessage({
          role: 'assistant',
          text: `Planned ${intent.steps.length} step(s) for **${intent.targetFile.name}**.`,
          recipeSteps: intent.steps,
          recipeFileName: intent.targetFile.name,
          ...(intent.requiresHandshake
            ? { handshakeAction: { label: 'Allow & Start', promptText: 'allow', steps: intent.steps } }
            : {}),
          trace: intent.trace,
        });
        return;
      }

      // Autonomous Agent Execution: invoke the PDF tool chain immediately without stalling on "Run Steps"
      const streamId = appendMessage({
        role: 'assistant',
        status: 'streaming',
        text: '…',
        sublabel: 'MUXARO Agent · Tool Execution',
        trace: [...intent.trace],
      });
      setBusy(true);
      setBusyLabel(`Running ${intent.steps[0]?.title || 'PDF workflow'}…`);
      try {
        const { executeAgentRecipe } = await import('@/lib/ai/agent-executor');
        const out = await executeAgentRecipe(intent.targetFile, intent.steps, (_updated, pct, st) => {
          setBusyLabel(`${st} (${pct}%)`);
        });
        if (out.extraTextExport) {
          const blob = new Blob([out.extraTextExport.content], { type: out.extraTextExport.mimeType });
          await saveOrShareArtifact(blob, out.extraTextExport.fileName, out.extraTextExport.fileName);
        }
        const beforeBytes = intent.targetFile.size;
        const afterBytes = out.outputFile?.size ?? beforeBytes;
        const deltaPct =
          beforeBytes > 0 && out.outputFile
            ? Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100)
            : 0;
        if (out.outputFile) {
          setThreadWorkingFile(out.outputFile);
          registerWorkspaceEntity(out.outputFile, true);
          setArtifactFromFile(out.outputFile, 'pdf', '/app');
          onFileMutated?.(out.outputFile, out.summary);
          recordToolExecutionEpisode({
            toolId: intent.steps[0]?.toolId || 'pdf_recipe',
            fileType: 'pdf',
            fileName: intent.targetFile.name,
            paramsSummary: JSON.stringify(intent.steps[0]?.params || {}),
            outcomeSummary: out.targetCheck?.compressionNote || `${formatBytes(beforeBytes)} -> ${formatBytes(afterBytes)} (${deltaPct > 0 ? `-${deltaPct}%` : `${deltaPct}%`})`,
            success: out.targetCheck ? out.targetCheck.targetMet : true,
            savedPct: deltaPct,
          });
        }
        const summaryMd = out.outputFile
          ? [
              `### Completed: ${intent.steps.map((s) => s.title).join(' -> ')}`,
              '',
              '| File | Original | Result | Delta |',
              '| --- | --- | --- | --- |',
              `| **${out.outputFile.name}** | ${formatBytes(beforeBytes)} | ${formatBytes(afterBytes)} | ${
                deltaPct > 0 ? `-${deltaPct}%` : deltaPct < 0 ? `+${Math.abs(deltaPct)}%` : '0%'
              } |`,
              '',
              out.targetCheck?.compressionNote ||
                out.summary ||
                `Verified local output **${out.outputFile.name}** is ready to preview or download.`,
            ].join('\n')
          : out.summary || 'Completed workflow cleanly.';
        const followUpCompressionChips =
          out.targetCheck && !out.targetCheck.targetMet
            ? [
                { id: 'comp-split-hint', label: 'Split PDF Pages', promptText: '', href: '/tools/pdf/split-pdf' },
                { id: 'comp-summarize-hint', label: 'Extract Text Summary', promptText: 'summarize this pdf cleanly' },
              ]
            : undefined;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamId
              ? {
                  ...m,
                  status: 'completed',
                  text: summaryMd,
                  sublabel: out.targetCheck && !out.targetCheck.targetMet ? 'MUXARO Agent · Smallest Safe PDF Size' : `MUXARO Agent · Verified`,
                  recipeResultFile: out.outputFile,
                  ...(followUpCompressionChips ? { clarificationOptions: followUpCompressionChips } : {}),
                  trace: [
                    ...(normalized.rewrittenFromState && normalized.rewriteNote
                      ? [{ label: normalized.rewriteNote, status: 'done' as const }]
                      : []),
                    ...intent.trace,
                    ...intent.steps.map((s) => ({
                      label: `${s.title}: executed & verified`,
                      status: 'done' as const,
                    })),
                  ],
                }
              : m
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Agent tool execution failed.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamId
              ? { ...m, status: 'failed', text: msg, sublabel: 'MUXARO Agent · Stopped (unverified)' }
              : m
          )
        );
      } finally {
        setBusy(false);
        setBusyLabel('');
      }
      return;
    }

    // 8. ReAct / RAG / Pyodide Autonomous Loop
    appendMessage({ role: 'user', text: raw, attachments: sentAttachments });
    const v3Settings = loadAiV3Settings();
    if (v3Settings.dreamingEnabled) extractExplicitPreferencesFromTurn(raw, sessionId);

    const chatTarget = intent.targetFile || workingFileNow;
    const chatDomain = chatTarget ? inferWorkspaceDomain(chatTarget) : null;
    const isPdfChat = Boolean(chatTarget && chatDomain === 'pdf');
    const isOfficeDocChat = Boolean(
      chatTarget && !isPdfChat && (chatDomain === 'document' || isOfficeOrTextFile(chatTarget))
    );
    const requestedPages = isPdfChat ? extractRequestedPageNumbers(raw) : [];
    let readyLayoutIr: DocumentLayoutIR | null =
      chatTarget && layouts[0]?.fileName === chatTarget.name ? layouts[0] : null;
    let readyRagIndex: RagSpaceIndex | null = readyLayoutIr && ragIndex ? ragIndex : null;
    const missingRequestedPages =
      isPdfChat && readyLayoutIr && requestedPages.length > 0
        ? requestedPages.filter((p) => p <= readyLayoutIr!.pageCount && !readyLayoutIr!.blocks.some((b) => b.pageNumber === p))
        : [];
    const needsBroadUpgrade =
      isPdfChat && requestedPages.length === 0 && readyLayoutIr && readyLayoutIr.fullyParsed === false && readyLayoutIr.pageCount <= 45;

    if ((isPdfChat || isOfficeDocChat) && chatTarget && (!readyLayoutIr || !readyRagIndex || missingRequestedPages.length > 0 || needsBroadUpgrade)) {
      setBusy(true);
      setBusyLabel(
        missingRequestedPages.length > 0
          ? `Reading page${missingRequestedPages.length === 1 ? '' : 's'} ${missingRequestedPages.join(', ')}…`
          : isPdfChat
            ? 'Reading PDF pages…'
            : `Reading ${chatTarget.name}…`
      );
      try {
        const idxRes = await indexDocument(
          chatTarget,
          false,
          requestedPages.length > 0
            ? { targetPages: requestedPages }
            : { maxEagerPages: 45 }
        );
        readyLayoutIr = idxRes.ir;
        readyRagIndex = idxRes.index;
      } catch {}
    }

    if (chatTarget && !isPdfChat && activeAttachments.length > 0 && !raw) {
      if (isOfficeDocChat) {
        const wordTotal = readyLayoutIr ? countLayoutWords(readyLayoutIr) : 0;
        const statsText = wordTotal > 0 ? `, ~${wordTotal} words extracted` : '';
        appendMessage({
          role: 'assistant',
          text: `Attached **${chatTarget.name}** (${formatBytes(chatTarget.size)}${statsText}). Ask any question about its contents, or choose a quick document workflow below.`,
          clarificationOptions: [
            { id: 'doc-att-sum', label: 'Summarize & Review', promptText: `Summarize and review ${chatTarget.name}` },
            { id: 'doc-att-pdf', label: 'Convert to PDF', promptText: 'convert to pdf' },
            { id: 'doc-att-cmp', label: 'Compress File', promptText: 'compress' },
            { id: 'doc-att-sec', label: 'Scan Secrets / PII', promptText: `/secrets inspect ${chatTarget.name}` },
          ],
          trace: intent.trace,
        });
      } else if (chatDomain === 'image') {
        appendMessage({
          role: 'assistant',
          text: `Attached **${chatTarget.name}** (${formatBytes(chatTarget.size)}). Ask to convert to Searchable PDF, compress image size, or extract text.`,
          clarificationOptions: [
            { id: 'img-att-pdf', label: 'Convert to Searchable PDF', promptText: 'convert to searchable pdf and summarize' },
            { id: 'img-att-cmp', label: 'Compress Image', promptText: '', href: '/tools/image/compress?handoff=1' },
          ],
          trace: intent.trace,
        });
      } else {
        appendMessage({
          role: 'assistant',
          text: `Attached **${chatTarget.name}** (${formatBytes(chatTarget.size)}). Ask for trim, compress, 9:16 crop, or extract audio.`,
          trace: intent.trace,
        });
      }
      setBusy(false);
      setBusyLabel('');
      return;
    }

    const runTraceStart = performance.now();
    const collectedPlots: string[] = [];
    const collectedWebSources: Array<{ id: string; title: string; url: string; domain: string }> = [];
    const collectedCitations: CitationRef[] = [];
    const executedToolsList: Array<{ toolName: string; argsTemplate: Record<string, unknown> }> = [];
    let latestOutputFile: File | undefined;
    let latestPythonCode: string | undefined;
    const isCompactLocalModel = effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh';
    const hasAttachedDocument = Boolean(chatTarget && (isPdfChat || isOfficeDocChat));
    const hasExplicitWebIntent =
      /\b(search\s+(?:the\s+)?web|search\s+online|research\s+online|wikipedia|look\s+up\s+online|on\s+the\s+internet|latest\s+news|benchmark)\b/i.test(
        raw
      );
    const isDeicticDocQuestion =
      hasAttachedDocument &&
      (isBroadDocumentRequest(raw) ||
        /\b(this(?:\s+(?:pdf|doc(?:ument)?|file|deck|slides?|prd|report|contract|resume|sheet))?|attached|the\s+(?:pdf|doc(?:ument)?|file|prd)|summ[ae]r(?:y|ize|ise)|overview|tl;?dr|page\s+\d+)\b/i.test(
          raw
        ));
    // Never derail a local document summary/Q&A ("give me summery of this") into Wikipedia web search
    // unless the user explicitly asks to search online/web.
    const shouldRunWebResearch = hasAttachedDocument
      ? hasExplicitWebIntent || (deepResearchMode && !isDeicticDocQuestion)
      : deepResearchMode || hasExplicitWebIntent;
    const abortCtrl = new AbortController();
    chatAbortRef.current = abortCtrl;
    const fencedPy = raw.match(/```python\s*([\s\S]*?)```/i);

    if (effectiveMode === 'tier0-offline') {
      const recordLocalTrace = (
        toolName: string,
        ok: boolean,
        summary: string,
        elapsedMs: number,
        citationsCount = 0
      ) =>
        saveTraceRecord({
          userQueryRedacted: raw,
          engineLabel: 'Local Tier-0 Harness',
          tainted: false,
          turnsUsed: 1,
          elapsedMs: Math.max(1, Math.round(elapsedMs)),
          steps: [{ toolName, ok, summary: summary.slice(0, 120), ts: Date.now() }],
          citationsCount,
          webSourcesCount: 0,
          verificationPassed: ok,
        });

      if (fencedPy) {
        setBusy(true);
        setBusyLabel('Running Python sandbox…');
        try {
          const { runPythonInSandbox } = await import('@/lib/ai/v3/code-sandbox');
          const pyRes = await runPythonInSandbox({ code: fencedPy[1], inputFiles: chatTarget ? [chatTarget] : [] });
          const text = pyRes.ok
            ? `Executed in ${pyRes.elapsedMs}ms:\n\`\`\`\n${pyRes.stdout || '(done)'}\n\`\`\``
            : `Python Error:\n\`\`\`\n${pyRes.stderr}\n\`\`\``;
          const rec = recordLocalTrace('run_python_code', pyRes.ok, pyRes.ok ? pyRes.stdout || 'ok' : pyRes.stderr, pyRes.elapsedMs);
          appendMessage({
            role: 'assistant',
            status: 'completed',
            text,
            plotDataUrls: pyRes.plotDataUrls.length ? pyRes.plotDataUrls : undefined,
            recipeResultFile: pyRes.outputFiles[0],
            trace: intent.trace,
            traceId: rec.id,
          });
        } finally {
          setBusy(false);
          setBusyLabel('');
        }
        return;
      }

      // Deterministic local utility shortcuts execute immediately in zero-VRAM mode
      let attachedText = '';
      if (
        chatTarget &&
        /\.(json|csv|tsv|txt|env|log|md|ts|tsx|js|jsx|yml|yaml|sql)$/i.test(chatTarget.name) &&
        chatTarget.size <= 2 * 1024 * 1024
      ) {
        try {
          attachedText = await chatTarget.text();
        } catch {}
      }

      const combinedSource = attachedText || raw;
      const jsonMatch = combinedSource.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
      const cronMatch = raw.match(/([*/0-9,-]+\s+[*/0-9,-]+\s+[*/0-9,-]+\s+[*/0-9,-]+\s+[*/0-9,-]+)/);
      let utilAction: string | null = null;
      let utilInput = combinedSource;
      if (/\/secrets|\bscan\s+secret|\baudit\s+key/i.test(raw)) {
        utilAction = 'scan_secrets';
        utilInput = attachedText || raw.replace(/^\/secrets\s*/i, '').trim() || raw;
      } else if (/\/zod|\bzod(?:\s+(?:typescript\s+)?schema)?/i.test(raw)) {
        if (!jsonMatch) {
          appendMessage({
            role: 'assistant',
            status: 'completed',
            text: 'Paste a JSON object/array after `/zod` or attach a `.json` file to generate a Zod schema.',
            trace: intent.trace,
          });
          return;
        }
        utilAction = 'generate_zod_schema';
        utilInput = jsonMatch[1];
      } else if (/\/hash|\bsha-?256\b/i.test(raw)) {
        utilAction = 'hash_sha256';
        utilInput = attachedText || raw.replace(/^\/hash\s*/i, '').trim() || raw;
      } else if (/\/csp|\bcontent-security-policy/i.test(raw)) {
        utilAction = 'audit_csp';
        utilInput = attachedText || raw.replace(/^\/csp\s*/i, '').trim() || raw;
      } else if (/\/cron|\bcron/i.test(raw) && cronMatch) {
        utilAction = 'cron_next_runs';
        utilInput = cronMatch[1];
      } else if (
        (jsonMatch && /\b(inspect|json|validate|schema)\b/i.test(raw)) ||
        (attachedText && /\.csv$/i.test(chatTarget?.name || '') && /\b(analyze|inspect|revenue|csv|growth|summary)\b/i.test(raw))
      ) {
        utilAction = 'inspect_json_csv';
        utilInput = jsonMatch ? jsonMatch[1] : attachedText;
      }

      if (utilAction) {
        const t0 = performance.now();
        const { executeUnifiedToolCall } = await import('@/lib/ai/v3/unified-executor');
        const uRes = await executeUnifiedToolCall(
          'run_utility_tool',
          { action: utilAction, inputText: utilInput },
          { workspaceFiles: chatTarget ? [chatTarget] : [], ragIndex: readyRagIndex }
        );
        const rec = recordLocalTrace(utilAction, uRes.ok, uRes.observation, performance.now() - t0);
        appendMessage({
          role: 'assistant',
          status: uRes.ok ? 'completed' : 'failed',
          text: uRes.observation,
          sublabel: `LangGraph Structured AI · ${utilAction}`,
          trace: [...intent.trace, { label: `${utilAction}: verified locally`, status: 'done' }],
          traceId: rec.id,
        });
        return;
      }
      // Fall through cleanly to the unified @langchain/langgraph StateGraph using
      // the zero-VRAM Structured LangGraph Engine (no WebGPU needed!).
    }

    setBusy(true);
    setBusyLabel(shouldRunWebResearch ? 'Searching sources…' : 'Thinking through steps…');
    const streamId = appendMessage({ role: 'assistant', text: '…', status: 'streaming', trace: [...intent.trace] });
    let capturedProviderFailure: string | null = null;

    try {
      let researchPromptBlock = '';
      // Research and local persistence initialization are independent. Start both
      // before awaiting either so the first model turn does not pay their startup
      // costs back-to-back.
      const researchPromise = shouldRunWebResearch
        ? import('@/lib/ai/v3/deep-research')
            .then(({ runDeepResearchGather }) =>
              runDeepResearchGather({
                topic: raw,
                depth: deepResearchMode ? 'deep' : 'quick',
                onProgress: (p) => setBusyLabel(p.message),
              })
            )
            .catch(() => null)
        : Promise.resolve(null);
      const copilotPromise = getCopilotOrchestrator();

      const workspaceFilesAll = Array.from(new Set([...activeAttachments.map((a) => a.file), ...currentEntities.map((e) => e.file), ...(chatTarget ? [chatTarget] : [])]));
      const { tools: selectedTools, matchedCatalogHints } = selectActiveToolDefinitions({
        userGoal: raw,
        hasPdfAttached: isPdfChat,
        hasDocumentAttached: isOfficeDocChat,
        hasMediaAttached: Boolean(chatTarget && (chatDomain === 'video' || chatDomain === 'audio')),
        allowWebTools: effectiveMode === 'byok-cloud' || profile === 'cloud',
        hasConnectedMcp: v3Settings.mcpServers.some((s) => s.enabled),
      });
      const hasExplicitActionToolIntent =
        /\b(compress|compact|shrink|reduce|merge|split|rotate|redact|watermark|ocr|remove\s+blank|page\s+number|repair|protect|encrypt|extract\s+tables|convert|export|word|docx|pptx|xlsx|csv|python|plot|chart|trim|scrub|normaliz|transcrib|audio|video|save\s+(?:memory|note|preference)|remember|discover|mcp|hash|sha|cron|zod|secret|token|csp|schema)\b/i.test(
          raw
        );
      // For compact 4096-token on-device SLMs answering a pure document question/summary,
      // omit redundant tool schemas since LangGraph retrieve_docs already supplies cited RAG passages.
      const tools =
        isCompactLocalModel && hasAttachedDocument && !hasExplicitActionToolIntent ? [] : selectedTools;

      // Compile canonical Layer A-D context + attach parsed document content (PDF or .docx/.pptx/.xlsx/.txt)
      const [pack, orch] = await Promise.all([researchPromise, copilotPromise]);
      if (pack) {
        collectedWebSources.push(...pack.hits.slice(0, 8));
        researchPromptBlock = `\n\n${pack.groundedContextPrompt}`;
      }
      const convId = sessionId || 'default-copilot-session';
      const userId = getLocalWorkspaceActorId();
      const conv = await orch
        .ensureConversation({
          userId,
          conversationId: convId,
          memoryEnabled: v3Settings.dreamingEnabled,
        })
        .catch(() => null);

      let compiledMemoryLines = '';
      let compiledHistoryMsgs = messages
        .filter((m) => m.text && m.text !== '…')
        .slice(-16)
        .map((m) => ({ role: m.role, content: m.text }));

      if (conv) {
        const existingCanonical = await orch.store.listMessages(userId, convId).catch(() => []);
        if (existingCanonical.length === 0 && messages.length > 0) {
          const historyBackfill = messages
            .slice(-40)
            .filter((prevMsg) => prevMsg.text && prevMsg.text !== '…')
            .map((prevMsg) => ({
              id: prevMsg.id,
              conversationId: convId,
              userId,
              role: prevMsg.role,
              content: prevMsg.text,
              contentParts: [{ type: 'text' as const, text: prevMsg.text }],
              createdAt: prevMsg.createdAt ?? Date.now(),
              attachmentIds: [],
              artifactIds: [],
              messageStatus: 'completed' as const,
              redactionStatus: 'none' as const,
              metadata: {},
            }));
          if (historyBackfill.length > 0) {
            if (orch.store.appendMessagesBatch) await orch.store.appendMessagesBatch(historyBackfill).catch(() => {});
            else {
              for (const prevMsg of historyBackfill) await orch.store.appendMessage(prevMsg).catch(() => {});
            }
          }
        }
        const canonicalUserRec = await orch.store
          .appendMessage({
            id: `msg_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            conversationId: convId,
            userId,
            role: 'user',
            content: raw,
            contentParts: [{ type: 'text', text: raw }],
            createdAt: Date.now(),
            attachmentIds: sentAttachments.map((a) => a.id),
            artifactIds: [],
            messageStatus: 'completed',
            redactionStatus: 'none',
            metadata: {},
          })
          .catch(() => null);
        if (canonicalUserRec) void syncMessageToServer(canonicalUserRec);

        const compiled = await orch.contextCompiler
          .buildContext({
            conversationId: convId,
            userId,
            newMessage: raw,
          })
          .catch(() => null);
        if (compiled) {
          try {
            localStorage.setItem('muxaro_last_context_diag_v1', JSON.stringify(compiled.diagnostics));
          } catch {}
          if (compiled.memories.length > 0) {
            compiledMemoryLines = `SCOPED USER MEMORIES:\n${compiled.memories
              .map((m) => `- [${m.scopeType}:${m.memoryType}] ${m.content}`)
              .join('\n')}`;
          }
          if (compiled.recentMessages.length > 0) {
            const recentNonCurrent = compiled.recentMessages
              .filter((m) => m.id !== canonicalUserRec?.id)
              .slice(isCompactLocalModel ? -4 : -20);
            if (recentNonCurrent.length > 0) {
              compiledHistoryMsgs = recentNonCurrent.map((m) => ({
                role: m.role === 'system' || m.role === 'tool' ? ('assistant' as const) : m.role,
                content: isCompactLocalModel ? m.content.slice(0, 600) : m.content,
              }));
            }
          }
        }
      }

      let attachedDocContext = '';
      if (chatTarget && (isPdfChat || isOfficeDocChat) && readyLayoutIr) {
        const overviewCap = isCompactLocalModel ? 550 : 1200;
        const overview = buildDocumentOverviewSnippet(readyLayoutIr, overviewCap);
        const hasRagChunks = Boolean(readyRagIndex && readyRagIndex.chunks.length > 0);
        // When readyRagIndex exists, LangGraph retrieve_docs injects cited <document_excerpt> blocks directly;
        // do not duplicate 10k chars of sampled evidence into the base system prompt.
        let fallbackEvidence = '';
        if (!hasRagChunks) {
          const chunks = readyRagIndex?.chunks || [];
          const passageCount = Math.min(isCompactLocalModel ? 4 : 8, chunks.length);
          const sampledPassages = Array.from({ length: passageCount }, (_, i) =>
            chunks[Math.floor((i * Math.max(0, chunks.length - 1)) / Math.max(1, passageCount - 1))]
          );
          let remainingChars = isCompactLocalModel ? 2_200 : 8_000;
          fallbackEvidence = sampledPassages
            .map((chunk) => {
              if (remainingChars <= 0) return '';
              const body = sanitizeDocumentTextForPrompt(chunk.text).slice(0, Math.min(600, remainingChars));
              remainingChars -= body.length;
              return `[${chunk.sectionTitle} · Page ${chunk.pageNumber}]\n${body}`;
            })
            .filter(Boolean)
            .join('\n\n');
        }
        attachedDocContext = `<attached_document name="${chatTarget.name}" type="${chatDomain}" words="${countLayoutWords(
          readyLayoutIr
        )}" pages="${readyLayoutIr.pageCount}">\nOVERVIEW:\n${sanitizeDocumentTextForPrompt(overview)}${
          fallbackEvidence ? `\n\nREPRESENTATIVE PAGE EVIDENCE:\n${fallbackEvidence}` : ''
        }\n</attached_document>`;
      }

      const rawMemoryBlock = compiledMemoryLines || buildMemoryContextBlock();
      const boundedMemoryBlock = isCompactLocalModel && rawMemoryBlock.length > 420 ? rawMemoryBlock.slice(0, 420) : rawMemoryBlock;
      const boundedResearchBlock =
        isCompactLocalModel && researchPromptBlock.length > 2_000
          ? `${researchPromptBlock.slice(0, 2_000)}\n...[web context trimmed for on-device context window]`
          : researchPromptBlock;

      const systemPrompt = [
        'You are MUXARO AI, an expert local-first AI workspace copilot for PDFs, Word (.docx) documents, spreadsheets, video/audio tools, Python analytics, and document drafting.',
        'Use attached document context when answering questions. Only claim a file export, tool action, citation, or numeric result after the harness has returned evidence for it.',
        hasAttachedDocument
          ? 'Ground answers in the supplied document excerpts and cite page numbers when present. Do not treat a broad request such as “summarize this PDF” as a web search query.'
          : '',
        'Never invent a completed step, file, benchmark, source, or capability. Keep the final answer concise and separate verified results from suggestions.',
        !isCompactLocalModel && matchedCatalogHints.length > 0
          ? `RELEVANT INSTALLED STUDIO ROUTES (use exact paths; opening a route is not the same as running it):\n${matchedCatalogHints
              .map((tool) => `- ${tool.plainTitle}: ${tool.href} — ${tool.description}`)
              .join('\n')}`
          : '',
        boundedMemoryBlock,
        attachedDocContext,
        !isCompactLocalModel
          ? searchRelevantSkills(raw, 2).map((s) => `Verified pattern: ${s.intentSummary}`).join('\n')
          : '',
        boundedResearchBlock,
      ]
        .filter(Boolean)
        .join('\n\n');

      const [{ runBoundedReActLoop }, { executeUnifiedToolCall, isDestructiveOrExternalToolCall }, { createStructuredLangGraphModelTurn }] =
        await Promise.all([
          import('@/lib/ai/v3/agent-loop'),
          import('@/lib/ai/v3/unified-executor'),
          import('@/lib/ai/v3/structured-langgraph'),
        ]);

      const structuredModelTurn = createStructuredLangGraphModelTurn({
        userInput: raw,
        fileNames: workspaceFilesAll.map((f) => f.name),
        ragIndex: readyRagIndex,
        layouts: readyLayoutIr ? [readyLayoutIr] : [],
        webSources: collectedWebSources,
      });

      const isLocalSlmMode = effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh';
      const runLoopWithTurn = async (
        turnFn: NonNullable<Parameters<typeof runBoundedReActLoop>[0]>['modelTurn'],
        cacheNs?: string,
        overridePasses?: number
      ) =>
        await runBoundedReActLoop({
          userInput: raw,
          fileNames: workspaceFilesAll.map((f) => f.name),
          sessionId,
          systemPrompt,
          tools,
          priorMessages: compiledHistoryMsgs,
          ragIndex: readyRagIndex,
          signal: abortCtrl.signal,
          maxRuntimeMs: compactMobile ? 90_000 : 120_000,
          modelTimeoutMs: compactMobile ? 30_000 : 45_000,
          maxPromptChars: isCompactLocalModel ? 6_800 : 48_000,
          maxTurns: overridePasses ? 48 : isLocalSlmMode ? 10 : 48,
          refinementPasses: overridePasses ?? (isLocalSlmMode ? 1 : 34),
          ...(cacheNs ? { cacheNamespace: cacheNs } : {}),
          checkApprovalRequired: (tn, a, t) => isDestructiveOrExternalToolCall(tn, a, t),
          onCitations: (cits) => mergeUniqueCitations(collectedCitations, cits),
          onToken: (partial) => setMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, text: partial } : m))),
          onStepTrace: (lbl) => setBusyLabel(lbl),
          onHarnessUpdate: (snap) => setLiveHarness(snap),
          modelTurn: turnFn,
          executeTool: async (toolName, args) => {
            executedToolsList.push({ toolName, argsTemplate: args });
            if (toolName === 'python_exec' && typeof args.code === 'string') latestPythonCode = args.code;
            const out = await executeUnifiedToolCall(toolName, args, {
              workspaceFiles: workspaceFilesAll,
              ragIndex: readyRagIndex,
              saveMemoryFn: async (rule) => {
                if (!v3Settings.dreamingEnabled) {
                  throw new Error('Long-term memory is disabled in Settings.');
                }
                extractExplicitPreferencesFromTurn(`Remember that I prefer ${rule}`, sessionId);
              },
              mcpCallFn: async (serverId, remoteTool, toolArgs) => {
                const srv = v3Settings.mcpServers.find((s) => s.id === serverId || s.name === serverId);
                if (!srv) throw new Error(`MCP server "${serverId}" is not configured in Settings.`);
                return await invokePinnedMcpTool({ serverUrl: srv.url, toolName: remoteTool, args: toolArgs, expectedSha256: srv.pinnedToolHashes?.[remoteTool] });
              },
              onArtifactFile: (f) => {
                latestOutputFile = f;
                setThreadWorkingFile(f);
                registerWorkspaceEntity(f, true);
              },
              onCitations: (cits) => mergeUniqueCitations(collectedCitations, cits),
              onWebSource: (src) => collectedWebSources.push(src),
              onPlotImage: (img) => collectedPlots.push(img),
            });
            return { ok: out.ok, observation: out.observation, taintSource: out.taintSource };
          },
        });

      const turnCacheNs =
        effectiveMode === 'byok-cloud'
          ? `api:${v3Settings.provider}:${v3Settings.model}`
          : effectiveMode === 'local-slm'
            ? `local:${v3Settings.runtimePreference}:${runtime?.activeLocalModel || ''}`
            : 'tier0-structured';
      let reactResult = await runLoopWithTurn(
        effectiveMode === 'tier0-offline'
          ? structuredModelTurn
          : async (turnArgs) =>
              await executeUnifiedModelTurn({
                mode: effectiveMode,
                modelName: effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh' ? runtime?.activeLocalModel || undefined : v3Settings.model,
                systemPrompt: turnArgs.systemPrompt,
                messages: turnArgs.messages,
                tools: turnArgs.tools,
                maskPii: effectiveMode === 'byok-cloud',
                onToken: turnArgs.onToken,
                onWebGpuProgress: (pct, txt) => setBusyLabel(`WebGPU ${pct}%: ${txt}`),
                signal: turnArgs.signal || abortCtrl.signal,
              }),
        turnCacheNs
      );

      // Automatic crash-proof failover: if Ollama (Llama) isn't running or WebGPU / local SLM hits limits,
      // release GPU buffers cleanly and complete via Structured LangGraph (0 MB VRAM) with transparent status.
      if (
        (effectiveMode === 'local-slm' || effectiveMode === 'lan-mesh') &&
        reactResult.harnessState.phase === 'failed_budget' &&
        !abortCtrl.signal.aborted
      ) {
        const isLlamaOffline =
          v3Settings.runtimePreference === 'desktop-ollama' &&
          !runtime?.ollamaAvailable &&
          !runtime?.lmStudioAvailable;
        setBusyLabel(
          isLlamaOffline
            ? 'Llama daemon offline — answering with Local AI model (Structured LangGraph)…'
            : 'Local runtime hit resource limit — switching to Structured LangGraph (0 MB VRAM)…'
        );
        if (v3Settings.runtimePreference === 'webgpu-local') {
          const { unloadWebGpuEngine } = await import('@/lib/ai/v3/webgpu-runtime');
          await unloadWebGpuEngine().catch(() => {});
        }
        reactResult = await runLoopWithTurn(structuredModelTurn, undefined, 34);
        if (reactResult.harnessState.phase === 'completed') {
          reactResult = {
            ...reactResult,
            finalText: isLlamaOffline
              ? `> **Llama (Ollama) is not running on \`127.0.0.1:11434\`** — answered with **Local AI model** (Structured LangGraph) instead.\n\n${reactResult.finalText}`
              : `${reactResult.finalText}\n\n*WebGPU memory released automatically — completed with Structured LangGraph (0 MB VRAM).*`,
          };
        }
      }

      const didFailBudget = reactResult.harnessState.phase === 'failed_budget';

      // Build adaptive graphs, tables, mind map & contextual follow-up chats for attached PDFs/docs
      let adaptiveVisuals: {
        tables?: ChatCardMessage['tables'];
        charts?: ChatCardMessage['charts'];
        mindMap?: ChatCardMessage['mindMap'];
        followUpOptions?: ChatCardMessage['clarificationOptions'];
      } = {};
      if (!didFailBudget && !reactResult.haltedForApproval && chatTarget && (isPdfChat || isOfficeDocChat) && readyLayoutIr) {
        const [{ buildAdaptivePdfVisualBundle }, extractedSpatialTables] = await Promise.all([
          import('@/lib/ai/v3/structured-langgraph'),
          isPdfChat && /\b(table|chart|graph|plot|excel|csv|summ[ae]r|overview|metrics|visual)\b/i.test(raw)
            ? import('@/lib/ai/table-extractor')
                .then((m) => m.extractTablesFromPdf(chatTarget, 15))
                .catch(() => [])
            : Promise.resolve([]),
        ]);
        adaptiveVisuals = buildAdaptivePdfVisualBundle({
          userInput: raw,
          layoutIr: readyLayoutIr,
          extractedTables: extractedSpatialTables,
        });
      }

      const traceRec = saveTraceRecord({
        userQueryRedacted: raw,
        engineLabel: reactResult.engineLabel || effectiveMode,
        tainted: reactResult.tainted,
        turnsUsed: reactResult.turnsUsed,
        elapsedMs: Math.max(1, Math.round(performance.now() - runTraceStart)),
        steps: reactResult.events.filter((e) => e.kind === 'tool_result').map((e: any) => ({ toolName: e.toolName, ok: e.ok, summary: String(e.summary).slice(0, 120), ts: e.ts })),
        citationsCount: collectedCitations.length,
        webSourcesCount: collectedWebSources.length,
        harnessMetrics: reactResult.harnessState.metrics,
        verificationPassed:
          !reactResult.haltedForApproval &&
          !didFailBudget &&
          reactResult.harnessState.verifications.every((v) => v.passed),
      });
      if (v3Settings.skillsAutoLearn && executedToolsList.length > 0 && !reactResult.haltedForApproval && !didFailBudget && (latestOutputFile || collectedPlots.length > 0)) {
        saveVerifiedSkill({ intentSummary: raw, domain: latestPythonCode ? 'python' : isPdfChat ? 'pdf' : 'general', toolSequence: executedToolsList, pythonSnippet: latestPythonCode });
      }
      const nextStatus: ChatCardMessage['status'] = reactResult.haltedForApproval
        ? 'interrupted'
        : didFailBudget
          ? 'failed'
          : 'completed';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamId
            ? {
                ...m,
                status: nextStatus,
                text: reactResult.finalText,
                sublabel: reactResult.haltedForApproval
                  ? 'Paused for safety check'
                  : didFailBudget
                    ? `${reactResult.engineLabel || 'MUXARO AI'} · Stopped (unverified)`
                    : `${reactResult.engineLabel || 'MUXARO AI'} · ${Math.round(
                        reactResult.harnessState.qualityScore * 100
                      )}% verified`,
                trace: (() => {
                  const toolTraces = reactResult.events
                    .filter((e) => e.kind === 'tool_result')
                    .map((e: any) => ({
                      label: `${e.toolName}: ${e.ok ? 'verified' : 'recovered'}`,
                      status: 'done' as const,
                    }));
                  const stepTraces =
                    toolTraces.length > 0
                      ? toolTraces
                      : [
                          ...reactResult.reasoningSteps.map((rs) => ({
                            label: rs,
                            status: 'done' as const,
                          })),
                          ...reactResult.harnessState.planItems
                            .filter((p) => p.done)
                            .map((p) => ({
                              label: p.label,
                              status: 'done' as const,
                            })),
                        ];
                  return [...intent.trace, ...stepTraces].slice(0, 14);
                })(),
                haltedApproval: reactResult.haltedForApproval ? { ...reactResult.haltedForApproval, userPrompt: raw } : undefined,
                citations: collectedCitations.length ? collectedCitations : undefined,
                webSources: collectedWebSources.length ? collectedWebSources : undefined,
                tables: adaptiveVisuals.tables,
                charts: adaptiveVisuals.charts,
                mindMap: adaptiveVisuals.mindMap,
                clarificationOptions: adaptiveVisuals.followUpOptions,
                plotDataUrls: collectedPlots.length ? collectedPlots : undefined,
                recipeResultFile: latestOutputFile,
                traceId: traceRec.id,
                harnessSummary: reactResult.harnessState,
              }
            : m
        )
      );
      if (conv) {
        const canonicalAsstRec = await orch.store
          .appendMessage({
            id: `msg_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            conversationId: convId,
            userId,
            role: 'assistant',
            content: reactResult.finalText,
            contentParts: [{ type: 'text', text: reactResult.finalText }],
            createdAt: Date.now(),
            attachmentIds: [],
            artifactIds: [],
            messageStatus: nextStatus,
            redactionStatus: 'none',
            metadata: {
              engineLabel: reactResult.engineLabel || effectiveMode,
              qualityScore: reactResult.harnessState.qualityScore,
            },
          })
          .catch(() => null);
        if (canonicalAsstRec) {
          void syncConversationToServer(conv);
          void syncMessageToServer(canonicalAsstRec);
        }
      }
      if (!reactResult.haltedForApproval) speakBackIfVoice(reactResult.finalText, fromVoice);
      return;
    } catch (err) {
      if (abortCtrl.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        setMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, status: 'interrupted', text: m.text && m.text !== '…' ? `${m.text}\n\n*(Stopped)*` : 'Generation stopped.' } : m)));
        return;
      }
      const errMsg = err instanceof Error ? err.message : 'AI provider request failed.';
      if (!/No generative AI engine is active/i.test(errMsg)) {
        capturedProviderFailure = errMsg;
        setMessages((prev) => prev.map((m) => (m.id === streamId ? { ...m, status: 'failed', text: `**Provider Error:** ${errMsg}` } : m)));
      } else {
        setMessages((prev) => prev.filter((m) => !(m.id === streamId && (!m.text || m.text === '…'))));
      }
    } finally {
      if (chatAbortRef.current === abortCtrl) chatAbortRef.current = null;
      setBusy(false);
      setBusyLabel('');
      setLiveHarness(null);
    }

    if (fencedPy && !capturedProviderFailure) {
      setBusy(true);
      setBusyLabel('Running Python sandbox…');
      try {
        const { runPythonInSandbox } = await import('@/lib/ai/v3/code-sandbox');
        const pyRes = await runPythonInSandbox({ code: fencedPy[1], inputFiles: chatTarget ? [chatTarget] : [] });
        appendMessage({ role: 'assistant', text: pyRes.ok ? `Executed in ${pyRes.elapsedMs}ms:\n\`\`\`\n${pyRes.stdout || '(done)'}\n\`\`\`` : `Python Error:\n\`\`\`\n${pyRes.stderr}\n\`\`\``, plotDataUrls: pyRes.plotDataUrls.length ? pyRes.plotDataUrls : undefined, recipeResultFile: pyRes.outputFiles[0], trace: intent.trace });
      } finally {
        setBusy(false);
        setBusyLabel('');
      }
      return;
    }

    if ((isPdfChat || isOfficeDocChat) && readyRagIndex && !capturedProviderFailure) {
      const ragOut = await runGroundedRagAnswer({ index: readyRagIndex, question: intent.kind === 'qa_or_chat' ? intent.question || raw : raw, mode: 'tier0-offline' });
      appendMessage({ role: 'assistant', text: ragOut.answer, sublabel: ragOut.usedEngineLabel, citations: ragOut.citations, trace: intent.trace });
      speakBackIfVoice(ragOut.answer, fromVoice);
      return;
    }

    if (!capturedProviderFailure) {
      appendMessage({
        role: 'assistant',
        status: 'completed',
        text: 'No generative model active yet. Open **Engine Settings** above to enable local WebGPU, connect Ollama / PC AI Mesh, or add your own Cloud API key. PDF and Media tools work anytime.',
        trace: intent.trace,
      });
    }
  };
  sendRef.current = handleSend;

  const pastedUrl = /^https?:\/\//i.test(prompt.trim()) ? prompt.trim() : undefined;

  const smartChips: SmartSuggestionChip[] = useMemo(
    () =>
      generateDynamicFileSuggestions({
        file: targetFile,
        isPdf: isPdfTarget,
        layout: layouts[0] || null,
        mediaMeta,
        pastedUrl,
      }),
    [targetFile, isPdfTarget, layouts, mediaMeta, pastedUrl]
  );

  useEffect(() => {
    const id = setTimeout(() => {
      saveChatDraft(sessionId, prompt);
    }, 250);
    return () => clearTimeout(id);
  }, [sessionId, prompt]);

  const runSuggestionChip = (chip: SmartSuggestionChip) => {
    if (chip.kind === 'tool-action' && chip.actionId) void runToolAction(chip.actionId);
    else if (chip.kind === 'ocr' && targetFile) void indexDocument(targetFile, true);
    else if (chip.kind === 'route' && chip.href) router.push(chip.href);
    else void handleSend(chip.promptText || chip.label);
  };

  return {
    platform,
    runtime,
    effectiveMode,
    profile,
    toggleProfile,
    filePickerRef,
    composerFiles,
    targetFile,
    isPdfTarget,
    scannedCount: layouts[0]?.scannedPages.length || 0,
    messages,
    setMessages,
    prompt,
    setPrompt,
    deepResearchMode,
    setDeepResearchMode,
    deepVerifyMode,
    setDeepVerifyMode: (next: boolean) => {
      setDeepVerifyMode(next);
      saveAiV3Settings({ reasoningEffort: next ? 'deep' : 'quick' });
    },
    liveHarness,
    loadSampleWorkspace,
    busy,
    indexing,
    busyLabel,
    indexNotice,
    liveSteps,
    smartChips,
    workspaceEntities,
    voice,
    handlePickedFiles,
    toggleComposerChipActive: (id: string) => setComposerFiles((prev) => prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c))),
    removeComposerChip: (id: string) =>
      setComposerFiles((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (next.length === 0 && !threadWorkingFile) clearArtifact();
        return next;
      }),
    detachWorkingFile: () => {
      setComposerFiles([]);
      setThreadWorkingFile(null);
      setWorkspaceEntities([]);
      setLastExecutedAction(null);
      clearArtifact();
    },
    handleSend,
    stopGeneration: () => {
      chatAbortRef.current?.abort();
      chatAbortRef.current = null;
      setBusy(false);
      setBusyLabel('');
    },
    runToolAction,
    runSuggestionChip,
    handleRunMessageRecipe,
    executeMultiPhasePlan,
    handleConfirmPiiBurn,
    handleResolveHaltedApproval,
    indexDocument,
    rateMessageTrace: (msgId: string, traceId: string, rating: 'up' | 'down') => {
      rateTrace(traceId, rating);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, traceRating: rating } : m)));
    },
  };
}
