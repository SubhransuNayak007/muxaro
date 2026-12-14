'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  ArrowUpRight,
  AudioWaveform,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronRight,
  Download,
  FileText,
  Film,
  FolderArchive,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageSquare,
  Minimize2,
  Moon,
  PenTool,
  Pin,
  Plus,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  ALL_STUDIO_TOOLS,
  AUDIO_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
  type PdfToolCategory,
  type StudioToolMeta,
} from '@/lib/tools-catalog';
import { useOpenedArtifact } from '@/lib/opened-artifact';
import {
  getPinnedToolHrefs,
  getRecentToolHrefs,
  recordRecentTool,
  togglePinnedTool,
} from '@/lib/recent-tools';
import {
  captureNativeCameraPhoto,
  fetchRemoteUrlToFile,
  isCapacitorApp,
  resolveGoogleDriveDownloadUrl,
  saveOrShareArtifact,
  triggerHapticTap,
} from '@/lib/native-bridge';
import GoogleDriveModal from '@/components/native/GoogleDriveModal';
import FloatingMobileDock from '@/components/mobile/FloatingMobileDock';
import { useBackOverlay } from '@/lib/native-navigation';
import { applyThemeWithSweep } from '@/lib/theme-sweep';
import { getToolIcon, TOOL_ICON_TONE } from '@/lib/tool-icons';
import {
  CHAT_SESSIONS_HYDRATED_EVENT,
  deleteChatSession,
  deriveChatTitle,
  detectAiRuntimeStatus,
  getActiveChatSessionId,
  hydrateChatSessionsFromIdb,
  loadChatSessions,
  setActiveChatSessionId,
  upsertChatSession,
  type AiRuntimeStatus,
  type ChatSessionRecord,
  type SavedAttachmentRef,
  type StoredChatMessage,
} from '@/lib/ai';
import { matchCopilotActions } from '@/lib/native-copilot';
import {
  deleteWorkspaceOutput,
  listWorkspaceOutputs,
  WORKSPACE_UPDATED_EVENT,
  type LocalWorkspaceOutputItem,
} from '@/lib/pdf/workspace';
import { formatBytes } from '@/lib/formatters';

const MuxaroCopilotPanel = dynamic(() => import('@/components/ai/MuxaroCopilotPanel'), {
  ssr: false,
});

type MobileTab = 'studio' | 'pdf' | 'media' | 'saved';
type StudioSuiteFilter = 'all' | 'video' | 'audio' | 'image' | 'utilities';

const PDF_FILTERS: Array<'All' | PdfToolCategory> = [
  'All',
  'Create',
  'Edit',
  'Optimize',
  'Convert',
  'Secure',
];

const MEDIA_SUITE_FILTERS: Array<{ id: StudioSuiteFilter; label: string }> = [
  { id: 'all', label: 'All Studios' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: 'image', label: 'Images' },
  { id: 'utilities', label: 'Utilities & Batch' },
];

const PDF_QUICK_ACTIONS = [
  { href: '/tools/pdf/make-pdf', title: 'Scan PDF', note: 'Camera to PDF', icon: Camera, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' },
  { href: '/tools/pdf/redact', title: 'Smart Redact', note: 'Burn PII safely', icon: Shield, tone: 'muxaro-adobe-chip border-error/25' },
  { href: '/tools/pdf/compress', title: 'Compress', note: 'Shrink cleanly', icon: Minimize2, tone: 'bg-brand/10 text-brand border-brand/20' },
  { href: '/tools/pdf/sign', title: 'Sign & Fill', note: 'Add signature', icon: PenTool, tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' },
] as const;

const FEATURED_CREATIVE_WORKSTATIONS = [
  {
    href: '/tools/audio-editor',
    title: 'Audio Workstation',
    subtitle: 'Waveform trim, 10-band EQ, stems',
    icon: AudioWaveform,
    tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    href: '/tools/image',
    title: 'Image Studio',
    subtitle: 'Compress, cutout, EXIF, WebP',
    icon: ImageIcon,
    tone: 'text-brand bg-brand/10 border-brand/20',
  },
  {
    href: '/tools/video-editor',
    title: 'Video Timeline',
    subtitle: 'Cut, jump silence, captions',
    icon: Film,
    tone: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  {
    href: '/tools/workflows',
    title: 'Workflows & Batch',
    subtitle: 'Multi-step DAG pipelines',
    icon: GitBranch,
    tone: 'text-brand bg-brand/10 border-brand/20',
  },
] as const;

export default function MobileStudioShell() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { artifact, setArtifactFromBlob, setArtifactFromFile, clearArtifact } = useOpenedArtifact();

  const [tab, setTab] = useState<MobileTab>('studio');
  const [pdfFilter, setPdfFilter] = useState<'All' | PdfToolCategory>('All');
  const [mediaSuiteFilter, setMediaSuiteFilter] = useState<StudioSuiteFilter>('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  useBackOverlay(searchOpen, 'mobile-search-drawer', () => setSearchOpen(false));
  const [isDark, setIsDark] = useState(true);
  const [lightweightGpu, setLightweightGpu] = useState(false);
  const [recentHrefs, setRecentHrefs] = useState<string[]>([]);
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);
  const [recentDocs, setRecentDocs] = useState<LocalWorkspaceOutputItem[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isNativeMobile, setIsNativeMobile] = useState(false);
  const [aiRuntime, setAiRuntime] = useState<AiRuntimeStatus | null>(null);
  const [aiBusyState, setAiBusyState] = useState<{ busy: boolean; label: string }>({
    busy: false,
    label: '',
  });
  const [driveOpen, setDriveOpen] = useState(false);
  const [quickLink, setQuickLink] = useState('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [chatSessions, setChatSessions] = useState<ChatSessionRecord[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('chat-mobile-main');
  const [chatResetCounter, setChatResetCounter] = useState(0);
  const tabScrollRef = useRef<Partial<Record<MobileTab, number>>>({});

  const selectTab = (nextTab: MobileTab) => {
    if (typeof window !== 'undefined') {
      tabScrollRef.current[tab] = window.scrollY;
      const targetScroll = nextTab === 'studio' ? 0 : tabScrollRef.current[nextTab] ?? 0;
      setTab(nextTab);
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetScroll, behavior: 'auto' });
      });
      return;
    }
    setTab(nextTab);
  };

  const refreshWorkspaceFiles = () => {
    void listWorkspaceOutputs()
      .then((items) => setRecentDocs(items.slice(0, 20)))
      .catch(() => {});
  };

  useEffect(() => {
    setRecentHrefs(getRecentToolHrefs());
    setPinnedHrefs(getPinnedToolHrefs());
    setIsNativeMobile(isCapacitorApp());
    const loadedChats = loadChatSessions();
    setChatSessions(loadedChats);
    const savedActiveId = getActiveChatSessionId('mobile');
    if (savedActiveId && loadedChats.some((s) => s.id === savedActiveId)) {
      setActiveChatId(savedActiveId);
    } else if (loadedChats[0]?.id) {
      setActiveChatId(loadedChats[0].id);
      setActiveChatSessionId('mobile', loadedChats[0].id);
    }
    void hydrateChatSessionsFromIdb().then((merged) => {
      if (merged.length > 0) {
        setChatSessions(merged);
        setActiveChatId((cur) => {
          if (merged.some((s) => s.id === cur)) return cur;
          const next = merged[0].id;
          setActiveChatSessionId('mobile', next);
          return next;
        });
      }
    });
    const onChatHydrated = (ev: Event) => {
      const detail = (ev as CustomEvent<ChatSessionRecord[]>).detail;
      if (Array.isArray(detail)) setChatSessions(detail);
    };
    window.addEventListener(CHAT_SESSIONS_HYDRATED_EVENT, onChatHydrated);
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab');
      if (t === 'studio' || t === 'pdf' || t === 'media' || t === 'saved') {
        setTab(t);
      }
    } catch {}
    refreshWorkspaceFiles();
    const onWorkspaceUpdate = () => refreshWorkspaceFiles();
    window.addEventListener(WORKSPACE_UPDATED_EVENT, onWorkspaceUpdate);
    const onSetTab = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: MobileTab }>).detail?.tab;
      if (next === 'studio' || next === 'pdf' || next === 'media' || next === 'saved') {
        setTab(next);
      }
    };
    window.addEventListener('muxaro-mobile-set-tab', onSetTab);
    const refreshAiRuntime = () => {
      void detectAiRuntimeStatus().then(setAiRuntime).catch(() => {});
    };
    refreshAiRuntime();
    window.addEventListener('muxaro:ai-settings-changed', refreshAiRuntime);
    try {
      setIsDark(document.documentElement.classList.contains('dark'));
      setLightweightGpu(document.documentElement.getAttribute('data-lightweight') === 'true');
    } catch {}
    return () => {
      window.removeEventListener(WORKSPACE_UPDATED_EVENT, onWorkspaceUpdate);
      window.removeEventListener(CHAT_SESSIONS_HYDRATED_EVENT, onChatHydrated);
      window.removeEventListener('muxaro-mobile-set-tab', onSetTab);
      window.removeEventListener('muxaro:ai-settings-changed', refreshAiRuntime);
    };
  }, []);

  const activeSessionRecord = useMemo(
    () => chatSessions.find((s) => s.id === activeChatId),
    [chatSessions, activeChatId]
  );

  const selectMobileChat = useCallback((id: string) => {
    setActiveChatId(id);
    setActiveChatSessionId('mobile', id);
  }, []);

  const handleNewMobileChat = useCallback(() => {
    void triggerHapticTap();
    const freshId = `chat-mobile-${Date.now()}`;
    setActiveChatId(freshId);
    setActiveChatSessionId('mobile', freshId);
    setChatResetCounter((c) => c + 1);
  }, []);

  const handleDeleteMobileChat = useCallback(
    (id: string) => {
      void triggerHapticTap();
      const { updated } = deleteChatSession(id);
      setChatSessions(updated);
      if (activeChatId === id) {
        const nextId = updated[0]?.id || `chat-mobile-${Date.now()}`;
        setActiveChatId(nextId);
        setActiveChatSessionId('mobile', nextId);
        if (!updated[0]) setChatResetCounter((c) => c + 1);
      }
    },
    [activeChatId]
  );

  const handleChatMessagesChange = useCallback(
    (msgs: StoredChatMessage[], activeRefs: SavedAttachmentRef[]) => {
      if (msgs.length === 0 && activeRefs.length === 0) return;
      const existing = loadChatSessions().find((s) => s.id === activeChatId);
      const firstUser = msgs.find((m) => m.role === 'user')?.text || '';
      const title =
        existing?.title && existing.title !== 'New conversation'
          ? existing.title
          : deriveChatTitle(firstUser, activeRefs);
      const unchanged =
        Boolean(existing) &&
        JSON.stringify(existing!.messages) === JSON.stringify(msgs) &&
        JSON.stringify(existing!.activeFiles || []) === JSON.stringify(activeRefs);
      if (unchanged) return;
      const record: ChatSessionRecord = {
        id: activeChatId,
        title,
        pinned: Boolean(existing?.pinned),
        createdAt: existing?.createdAt || Date.now(),
        updatedAt: Date.now(),
        activeFiles: activeRefs,
        messages: msgs,
      };
      setChatSessions(upsertChatSession(record));
    },
    [activeChatId]
  );

  const handleSendFileToChat = (doc: LocalWorkspaceOutputItem) => {
    if (!doc.blob) return;
    void triggerHapticTap();
    const mappedDomain =
      doc.domain === 'video'
        ? 'video'
        : doc.domain === 'audio'
          ? 'audio'
          : doc.domain === 'image'
            ? 'image'
            : 'pdf';
    setArtifactFromBlob(doc.blob, doc.fileName, mappedDomain, '/m');
    selectTab('studio');
    setStatusNotice(`Attached ${doc.fileName} to Chat`);
    setTimeout(() => setStatusNotice(null), 2400);
  };

  const toggleTheme = (event?: React.MouseEvent<HTMLElement>) => {
    void triggerHapticTap();
    const nextDark = !(document.documentElement.classList.contains('dark') || document.documentElement.getAttribute('data-theme') === 'dark');
    applyThemeWithSweep(nextDark, event?.currentTarget, setIsDark);
  };

  const toggleLightweight = () => {
    void triggerHapticTap();
    const next = !lightweightGpu;
    setLightweightGpu(next);
    try {
      if (next) {
        document.documentElement.setAttribute('data-lightweight', 'true');
        localStorage.setItem('muxaro-lightweight', 'true');
      } else {
        document.documentElement.removeAttribute('data-lightweight');
        localStorage.setItem('muxaro-lightweight', 'false');
      }
    } catch {}
  };

  const openTool = (href: string) => {
    void triggerHapticTap();
    setRecentHrefs(recordRecentTool(href));
    router.push(href);
  };

  const handleTogglePin = (href: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void triggerHapticTap();
    setPinnedHrefs(togglePinnedTool(href));
  };

  const routeLocalFile = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isPdf = ext === 'pdf' || file.type === 'application/pdf';
    const isDocx = ext === 'docx';
    const isSlides = ext === 'pptx' || ext === 'odp';
    const isImage = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'bmp', 'svg'].includes(ext) || file.type.startsWith('image/');
    const isAudio = ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus'].includes(ext) || file.type.startsWith('audio/');

    const domain = isPdf || isDocx || isSlides ? 'pdf' : isImage ? 'image' : isAudio ? 'audio' : 'video';
    setArtifactFromFile(file, domain, '/m');

    if (isPdf) openTool('/tools/pdf/view?handoff=1');
    else if (isDocx) openTool('/tools/pdf/word-to-pdf?handoff=1');
    else if (isSlides) openTool('/tools/pdf/powerpoint-to-pdf?handoff=1');
    else if (isImage) openTool('/tools/image?handoff=1');
    else if (isAudio) openTool('/tools/audio-editor?handoff=1');
    else openTool('/tools/video-editor?handoff=1');
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void triggerHapticTap();
    routeLocalFile(file);
  };

  const handleQuickCameraCapture = async () => {
    void triggerHapticTap();
    const photo = await captureNativeCameraPhoto();
    if (photo) {
      setArtifactFromFile(photo, 'image', '/m');
      openTool('/tools/pdf/make-pdf?handoff=1');
      return;
    }
    openTool('/tools/pdf/make-pdf');
  };

  const handleQuickLinkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickLink.trim();
    if (!raw) return;
    void triggerHapticTap();
    setLinkError(null);
    setLinkLoading(true);
    try {
      const driveInfo = resolveGoogleDriveDownloadUrl(raw);
      if (driveInfo.isDrive || /\.(pdf|mp4|mkv|webm|mp3|wav|flac|jpg|jpeg|png|webp)(\?|$)/i.test(raw)) {
        const file = await fetchRemoteUrlToFile(raw);
        setQuickLink('');
        routeLocalFile(file);
      } else {
        setLinkError('Paste a Google Drive link or direct file URL to import locally.');
      }
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setLinkLoading(false);
    }
  };

  const handleSaveCurrentArtifact = async () => {
    if (!artifact?.file) return;
    void triggerHapticTap();
    const res = await saveOrShareArtifact(artifact.file, artifact.file.name, artifact.file.name);
    setStatusNotice(res.ok ? `Saved ${artifact.file.name}` : 'Save cancelled');
    setTimeout(() => setStatusNotice(null), 2600);
  };

  const filteredPdfTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PDF_TOOLS_CATALOG.filter((item) => {
      if (pdfFilter !== 'All' && item.category !== pdfFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q))
      );
    });
  }, [pdfFilter, query]);

  const pdfGroupedShowcase = useMemo(() => {
    if (pdfFilter !== 'All' || query.trim()) return null;
    const sections: Array<{ title: string; items: StudioToolMeta[] }> = [
      { title: 'Create & Convert', items: PDF_TOOLS_CATALOG.filter((t) => t.category === 'Create' || t.category === 'Convert') },
      { title: 'Edit & Organize', items: PDF_TOOLS_CATALOG.filter((t) => t.category === 'Edit') },
      { title: 'Optimize & Compare', items: PDF_TOOLS_CATALOG.filter((t) => t.category === 'Optimize') },
      { title: 'Security, Redact & Sign', items: PDF_TOOLS_CATALOG.filter((t) => t.category === 'Secure') },
    ];
    return sections.filter((s) => s.items.length > 0);
  }, [pdfFilter, query]);

  const studioToolsCombined = useMemo(() => {
    const rawList =
      mediaSuiteFilter === 'video'
        ? CREATOR_TOOLS_CATALOG
        : mediaSuiteFilter === 'audio'
          ? [...AUDIO_TOOLS_CATALOG, ...CREATOR_TOOLS_CATALOG.filter((t) => Boolean(t.audioCapable))]
          : mediaSuiteFilter === 'image'
            ? IMAGE_TOOLS_CATALOG
            : mediaSuiteFilter === 'utilities'
              ? UTILITIES_TOOLS_CATALOG
              : [
                  ...AUDIO_TOOLS_CATALOG,
                  ...IMAGE_TOOLS_CATALOG,
                  ...CREATOR_TOOLS_CATALOG,
                  ...UTILITIES_TOOLS_CATALOG,
                ];
    if (!isNativeMobile) return rawList;
    return rawList.filter((t) => t.tierBadge !== 'Cloud FFmpeg' || t.audioCapable);
  }, [mediaSuiteFilter, isNativeMobile]);

  const filteredMediaTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return studioToolsCombined;
    return studioToolsCombined.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q))
    );
  }, [studioToolsCombined, query]);

  const copilotResults = useMemo(() => matchCopilotActions(query), [query]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return ALL_STUDIO_TOOLS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q))
    ).slice(0, 14);
  }, [query]);

  const recentTools = useMemo(
    () =>
      recentHrefs
        .map((href) => ALL_STUDIO_TOOLS.find((t) => t.href === href))
        .filter((x): x is (typeof ALL_STUDIO_TOOLS)[number] => Boolean(x)),
    [recentHrefs]
  );

  const pinnedTools = useMemo(
    () =>
      pinnedHrefs
        .map((href) => ALL_STUDIO_TOOLS.find((t) => t.href === href))
        .filter((x): x is (typeof ALL_STUDIO_TOOLS)[number] => Boolean(x)),
    [pinnedHrefs]
  );

  const runtimeConnected = Boolean(
    aiRuntime?.ollamaAvailable ||
      aiRuntime?.lmStudioAvailable ||
      aiRuntime?.llamaServerAvailable ||
      aiRuntime?.lanMeshReachable ||
      aiRuntime?.webgpuSupported ||
      aiRuntime?.byokConfigured
  );

  const runtimeLabel = aiBusyState.busy
    ? aiBusyState.label || 'Running AI task'
    : aiRuntime?.ollamaAvailable
      ? `Ollama ${aiRuntime.ollamaModels[0] || 'Ready'}`
      : aiRuntime?.lmStudioAvailable
        ? 'LM Studio Ready'
        : aiRuntime?.lanMeshReachable
          ? 'PC AI Mesh Ready'
          : aiRuntime?.webgpuSupported
            ? 'WebGPU Ready'
            : aiRuntime?.byokConfigured
              ? `${(aiRuntime.byokProvider || 'Cloud').toUpperCase()} Ready`
              : 'Local Studio Ready';

  const renderSaaSToolCard = (tool: StudioToolMeta) => {
    const isPinned = pinnedHrefs.includes(tool.href);
    const Icon = getToolIcon(tool.href);
    const tone = TOOL_ICON_TONE[tool.accentKind];

    return (
      <div
        key={tool.href}
        className="muxaro-spring-tap rounded-2xl bg-surface border border-line hover:border-line-hover p-3 flex flex-col justify-between gap-2.5 min-w-0"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => openTool(tool.href)}
            aria-label={`Open ${tool.title}`}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${tone}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => handleTogglePin(tool.href, e)}
            aria-label={isPinned ? `Unpin ${tool.title}` : `Pin ${tool.title}`}
            className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
              isPinned ? 'text-brand bg-brand/12' : 'text-content-tertiary hover:text-content hover:bg-surface-elevated'
            }`}
          >
            <Pin className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => openTool(tool.href)}
          className="text-left block w-full min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
        >
          <span className="block text-[13px] font-semibold text-content leading-tight line-clamp-1">
            {tool.title}
          </span>
          <span className="block text-[11px] text-content-secondary mt-1 leading-snug line-clamp-2">
            {tool.description}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openTool(tool.href)}
          className="flex items-center justify-between gap-1.5 pt-2 border-t border-line-subtle text-[11px] text-content-secondary hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded min-w-0"
        >
          <span className="font-medium truncate min-w-0">{tool.tag}</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div
      className="min-h-[100dvh] bg-base text-content flex flex-col relative pb-28 overflow-x-clip"
      style={{ paddingTop: 'env(safe-area-inset-top, 6px)' }}
    >
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFilePick}
        className="hidden"
        aria-label="Open file from device"
      />

      <GoogleDriveModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        onImported={(file) => routeLocalFile(file)}
      />

      {/* Sticky Top Instrument Shell w/ Gemini Top-Edge Prompt Illumination */}
      <header className="sticky top-0 z-30 px-3 sm:px-4 pt-2 pb-2">
        <div
          className={`muxaro-liquid-glass relative overflow-hidden rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 max-w-xl mx-auto ${
            aiBusyState.busy ? 'border-brand/45 muxaro-gemini-top-glow' : ''
          }`}
        >
          {aiBusyState.busy && (
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2.5px] overflow-hidden">
              <div className="h-full w-full muxaro-gemini-beam-bar" />
            </div>
          )}

          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                aiBusyState.busy
                  ? 'bg-brand text-brand-fg border-brand'
                  : 'bg-brand/12 border-brand/25 text-brand'
              }`}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-content leading-none">
                MUXARO
              </div>
              <div
                className={`text-[11px] flex items-center gap-1 mt-1 font-medium ${
                  aiBusyState.busy
                    ? 'text-brand'
                    : runtimeConnected
                      ? 'text-success'
                      : 'text-content-secondary'
                }`}
              >
                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[175px]">{runtimeLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleQuickCameraCapture()}
              aria-label="Scan document with camera"
              title="Scan document"
              className="muxaro-spring-tap w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                void triggerHapticTap();
                setSearchOpen((prev) => !prev);
              }}
              aria-label="Search tools"
              className="muxaro-spring-tap w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="muxaro-spring-tap w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              href="/settings"
              aria-label="Engine and privacy settings"
              className="muxaro-spring-tap w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-content-secondary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Unified Search & Filter Drawer */}
        {(searchOpen || tab === 'pdf' || tab === 'media') && (
          <div className="muxaro-dropdown-enter mt-2 max-w-xl mx-auto rounded-2xl border border-line bg-surface p-2 space-y-2 shadow-sm">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-elevated border border-line">
              <Search className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  tab === 'pdf'
                    ? `Filter ${PDF_TOOLS_CATALOG.length} PDF tools…`
                    : tab === 'media'
                      ? `Filter ${studioToolsCombined.length} creative tools…`
                      : `Search all ${ALL_STUDIO_TOOLS.length} tools…`
                }
                autoFocus={searchOpen && tab !== 'pdf' && tab !== 'media'}
                className="w-full bg-transparent text-sm text-content placeholder:text-content-tertiary focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs text-content-secondary px-2 py-1 rounded-lg bg-surface border border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  Clear
                </button>
              )}
            </div>

            {searchOpen && tab !== 'pdf' && tab !== 'media' && query.trim().length > 0 && (
              <div className="max-h-60 overflow-y-auto space-y-1">
                {copilotResults.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      if (act.kind === 'drive') {
                        setSearchOpen(false);
                        setDriveOpen(true);
                      } else if (act.href) {
                        openTool(act.href);
                      }
                    }}
                    className="muxaro-spring-tap w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-brand/10 border border-brand/25 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-brand">{act.label}</div>
                      <div className="text-[11px] text-content-secondary truncate">{act.subtitle}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-brand shrink-0" />
                  </button>
                ))}
                {searchResults.length === 0 && copilotResults.length === 0 ? (
                  <div className="text-xs text-content-secondary px-2 py-3 text-center">
                    No matching tools found.
                  </div>
                ) : (
                  searchResults.map((tool) => (
                    <button
                      key={tool.href}
                      type="button"
                      onClick={() => openTool(tool.href)}
                      className="muxaro-spring-tap w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-surface-elevated/60 hover:bg-surface-elevated border border-line text-left"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-content truncate">{tool.title}</div>
                        <div className="text-[11px] text-content-secondary truncate">{tool.tag}</div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-content-tertiary shrink-0" />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Ergonomic Content Stage (All 4 tabs preserved in DOM for instant switch + chat retention) */}
      <main className="flex-1 px-3 sm:px-4 pt-1 max-w-xl w-full mx-auto space-y-4">
        {statusNotice && (
          <div className="muxaro-dropdown-enter rounded-xl px-3.5 py-2 bg-success-bg border border-success/30 text-xs font-medium text-success">
            {statusNotice}
          </div>
        )}

        {/* TAB 1: GEMINI-STYLE AI CHAT WORKSPACE */}
        <div
          className={
            tab === 'studio'
              ? 'muxaro-sheet-enter flex flex-col gap-2 min-h-[calc(100dvh-11.25rem)]'
              : 'hidden'
          }
          aria-hidden={tab !== 'studio'}
        >
          <button
            type="button"
            onClick={() => void handleQuickCameraCapture()}
            className="muxaro-spring-tap w-full min-h-[54px] rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3.5 py-2.5 flex items-center gap-3 text-left hover:border-emerald-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span className="w-9 h-9 rounded-xl border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-center shrink-0 text-emerald-700 dark:text-emerald-300">
              <Camera className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-content">Scan to PDF</span>
              <span className="block text-[11px] text-content-secondary">Capture pages, straighten, enhance, and add OCR</span>
            </span>
            <ChevronRight className="w-4 h-4 text-content-tertiary shrink-0" aria-hidden="true" />
          </button>

          {/* Compact Single-Row Chat Session Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={handleNewMobileChat}
              className="muxaro-spring-tap shrink-0 inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-xl border border-brand/35 bg-brand/10 text-xs font-semibold text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New chat</span>
            </button>
            {chatSessions.slice(0, 10).map((sess) => {
              const isCur = sess.id === activeChatId;
              return (
                <div
                  key={sess.id}
                  className={`shrink-0 inline-flex items-center rounded-xl border text-xs max-w-[170px] min-h-[36px] ${
                    isCur
                      ? 'bg-surface border-brand text-content font-semibold'
                      : 'bg-surface-elevated border-line text-content-secondary'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHapticTap();
                      selectMobileChat(sess.id);
                    }}
                    className="px-2.5 py-1.5 truncate text-left"
                    title={sess.title}
                  >
                    {sess.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMobileChat(sess.id)}
                    aria-label={`Delete ${sess.title}`}
                    className="pr-2 pl-0.5 py-1.5 text-content-tertiary hover:text-error shrink-0"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          <MuxaroCopilotPanel
            variant="embedded"
            compactMobile
            sessionId={activeChatId}
            initialMessages={activeSessionRecord?.messages}
            onMessagesChange={handleChatMessagesChange}
            onBusyStateChange={setAiBusyState}
            resetSignal={chatResetCounter}
            onOpenCamera={() => void handleQuickCameraCapture()}
            onOpenDrive={() => {
              void triggerHapticTap();
              setDriveOpen(true);
            }}
          />
        </div>

        {/* TAB 2: ADOBE-INSPIRED DOCUMENT & PDF SHOWCASE */}
        <div
          className={tab === 'pdf' ? 'muxaro-sheet-enter space-y-4' : 'hidden'}
          aria-hidden={tab !== 'pdf'}
        >
          {/* Active Document Banner or Quick Import Hero */}
          {artifact && artifact.domain === 'pdf' ? (
            <div className="rounded-2xl border border-brand/30 bg-surface p-4 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl muxaro-adobe-chip border border-error/25 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-content truncate">{artifact.file.name}</div>
                    <div className="text-[11px] text-content-secondary tabular-nums">
                      Active PDF ({formatBytes(artifact.file.size)})
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openTool('/tools/pdf/view?handoff=1')}
                  className="px-3 py-1.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold shrink-0"
                >
                  Open Reader
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => openTool('/tools/pdf/redact?handoff=1')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated font-medium text-content"
                >
                  Smart Redact
                </button>
                <button
                  type="button"
                  onClick={() => openTool('/tools/pdf/compress?handoff=1')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated font-medium text-content"
                >
                  Compress
                </button>
                <button
                  type="button"
                  onClick={() => openTool('/tools/pdf/protect?handoff=1')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-line bg-surface-elevated font-medium text-content"
                >
                  Protect
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-content">Document Workspace</div>
                  <p className="text-xs text-content-secondary">
                    Edit, redact, sign, convert to Office formats, or run OCR completely offline.
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-lg text-[11px] font-medium muxaro-adobe-chip shrink-0">
                  {PDF_TOOLS_CATALOG.length} tools
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <UploadCloud className="w-4 h-4" aria-hidden="true" />
                  <span>Open PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickCameraCapture()}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-semibold text-content inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Camera className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                  <span>Scan Page</span>
                </button>
              </div>
            </div>
          )}

          {/* 4-Tile Quick Document Actions */}
          <div className="grid grid-cols-2 min-[400px]:grid-cols-4 gap-2">
            {PDF_QUICK_ACTIONS.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.href}
                  type="button"
                  onClick={() => openTool(act.href)}
                  className="muxaro-spring-tap min-h-[72px] p-3 rounded-2xl bg-surface border border-line hover:border-line-hover text-left flex flex-col justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className={`w-8 h-8 rounded-xl border flex items-center justify-center ${act.tone}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-xs font-semibold text-content">{act.title}</span>
                    <span className="block text-[10px] text-content-secondary">{act.note}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Segmented Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {PDF_FILTERS.map((cat) => {
              const active = pdfFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    void triggerHapticTap();
                    setPdfFilter(cat);
                  }}
                  className={`muxaro-spring-tap shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    active
                      ? 'bg-brand text-brand-fg border-brand'
                      : 'bg-surface border-line text-content-secondary hover:text-content'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Grouped SaaS Tool Directory OR Filtered Results */}
          {pdfGroupedShowcase ? (
            <div className="space-y-5">
              {pdfGroupedShowcase.map((group) => (
                <section key={group.title} className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-xs font-semibold text-content-secondary">{group.title}</h2>
                    <span className="text-[11px] font-mono text-content-tertiary">{group.items.length}</span>
                  </div>
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                    {group.items.map((tool) => renderSaaSToolCard(tool))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
              {filteredPdfTools.map((tool) => renderSaaSToolCard(tool))}
            </div>
          )}
        </div>

        {/* TAB 3: CREATIVE & UTILITY STUDIO SHOWCASE */}
        <div
          className={tab === 'media' ? 'muxaro-sheet-enter space-y-4' : 'hidden'}
          aria-hidden={tab !== 'media'}
        >
          {/* Featured Flagship Multi-Suite Workstations */}
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
            {FEATURED_CREATIVE_WORKSTATIONS.map((ws) => {
              const Icon = ws.icon;
              return (
                <button
                  key={ws.href}
                  type="button"
                  onClick={() => openTool(ws.href)}
                  className="muxaro-spring-tap rounded-2xl bg-surface border border-line hover:border-brand/40 p-3.5 text-left flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${ws.tone}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-content">{ws.title}</span>
                    <span className="block text-[11px] text-content-secondary mt-0.5 leading-snug">
                      {ws.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Direct Cloud / Google Drive Link Import Bar */}
          <form
            onSubmit={handleQuickLinkImport}
            className="rounded-2xl border border-line bg-surface p-2.5 flex items-center gap-2"
          >
            <input
              type="url"
              value={quickLink}
              onChange={(e) => setQuickLink(e.target.value)}
              placeholder="Paste Google Drive or direct file link…"
              aria-label="Import remote file URL"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-surface-elevated border border-line text-xs text-content placeholder:text-content-tertiary focus:outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={linkLoading || !quickLink.trim()}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-brand text-brand-fg text-xs font-semibold disabled:opacity-45 shrink-0"
            >
              {linkLoading ? 'Importing…' : 'Open Link'}
            </button>
          </form>
          {linkError && (
            <div role="alert" className="px-3 py-2 rounded-xl border border-error/30 bg-error-bg text-error text-xs">
              {linkError}
            </div>
          )}

          {/* Suite Sub-Filters (Video / Audio / Images / Utilities & Batch) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {MEDIA_SUITE_FILTERS.map((suiteOpt) => {
              const active = mediaSuiteFilter === suiteOpt.id;
              return (
                <button
                  key={suiteOpt.id}
                  type="button"
                  onClick={() => {
                    void triggerHapticTap();
                    setMediaSuiteFilter(suiteOpt.id);
                  }}
                  className={`muxaro-spring-tap shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    active
                      ? 'bg-brand text-brand-fg border-brand'
                      : 'bg-surface border-line text-content-secondary hover:text-content'
                  }`}
                >
                  {suiteOpt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
            {filteredMediaTools.map((tool) => renderSaaSToolCard(tool))}
          </div>
        </div>

        {/* TAB 4: UNIFIED FILES, PROJECTS & PREFERENCES */}
        <div
          className={tab === 'saved' ? 'muxaro-sheet-enter space-y-4' : 'hidden'}
          aria-hidden={tab !== 'saved'}
        >
          {artifact ? (
            <div className="rounded-2xl bg-surface border border-brand/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-brand">Active Workspace File</span>
                <button
                  type="button"
                  onClick={clearArtifact}
                  className="text-xs text-content-secondary hover:text-content px-2 py-1 rounded-lg"
                >
                  Clear
                </button>
              </div>
              <div>
                <div className="text-sm font-semibold text-content truncate">{artifact.file.name}</div>
                <div className="text-xs text-content-secondary tabular-nums">
                  {formatBytes(artifact.file.size)} ({artifact.domain.toUpperCase()})
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void triggerHapticTap();
                    selectTab('studio');
                  }}
                  className="muxaro-spring-tap min-h-[40px] px-3.5 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ask AI in Chat</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveCurrentArtifact}
                  className="muxaro-spring-tap min-h-[40px] px-3 py-2 rounded-xl bg-surface-elevated border border-line text-xs font-medium"
                >
                  Save or Share
                </button>
                {artifact.domain === 'pdf' && (
                  <button
                    type="button"
                    onClick={() => openTool('/tools/pdf/compress?handoff=1')}
                    className="muxaro-spring-tap min-h-[40px] px-3 py-2 rounded-xl bg-surface-elevated border border-line text-xs font-medium"
                  >
                    Compress PDF
                  </button>
                )}
                {artifact.domain === 'image' && (
                  <button
                    type="button"
                    onClick={() => openTool('/tools/image/compress?handoff=1')}
                    className="muxaro-spring-tap min-h-[40px] px-3 py-2 rounded-xl bg-surface-elevated border border-line text-xs font-medium"
                  >
                    Optimize Image
                  </button>
                )}
                {artifact.domain === 'audio' && (
                  <button
                    type="button"
                    onClick={() => openTool('/tools/audio-editor?handoff=1')}
                    className="muxaro-spring-tap min-h-[40px] px-3 py-2 rounded-xl bg-surface-elevated border border-line text-xs font-medium"
                  >
                    Open Audio DAW
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-surface border border-line p-4 text-center space-y-2.5">
              <div className="text-xs font-semibold text-content">No active file queued</div>
              <p className="text-[11px] text-content-secondary">
                Open any PDF, photo, audio track, or clip to process locally and chain directly between tools.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-brand text-brand-fg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Select File</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTool('/tools/batch-centre')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-line bg-surface-elevated text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <FolderArchive className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                  <span>Batch Queue</span>
                </button>
              </div>
            </div>
          )}

          {recentDocs.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-xs font-semibold text-content-secondary">
                  Saved Outputs ({recentDocs.length})
                </h2>
                <button
                  type="button"
                  onClick={() => openTool('/tools/pdf/recent')}
                  className="text-xs font-medium text-brand inline-flex items-center gap-0.5"
                >
                  <span>History</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-2">
                {recentDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-2xl bg-surface border border-line px-3.5 py-3 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!doc.blob) return;
                        const mappedDom =
                          doc.domain === 'video'
                            ? 'video'
                            : doc.domain === 'audio'
                              ? 'audio'
                              : doc.domain === 'image'
                                ? 'image'
                                : 'pdf';
                        setArtifactFromBlob(doc.blob, doc.fileName, mappedDom, '/m');
                        openTool(doc.domain === 'pdf' ? '/tools/pdf/view?handoff=1' : `${doc.toolHref}?handoff=1`);
                      }}
                      className="min-w-0 text-left flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                    >
                      <div className="text-xs font-semibold text-content truncate">{doc.fileName}</div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-secondary mt-0.5 tabular-nums">
                        <span className="truncate max-w-[140px]">{doc.toolName}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-elevated border border-line">
                          {formatBytes(doc.sizeBytes)}
                        </span>
                        <span>
                          {new Date(doc.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {doc.blob && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSendFileToChat(doc)}
                            aria-label={`Send ${doc.fileName} to Chat`}
                            className="w-9 h-9 rounded-xl bg-brand/12 border border-brand/25 text-brand flex items-center justify-center"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void saveOrShareArtifact(doc.blob!, doc.fileName, doc.fileName)}
                            aria-label={`Save ${doc.fileName}`}
                            className="w-9 h-9 rounded-xl bg-surface-elevated border border-line text-content-secondary flex items-center justify-center"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteWorkspaceOutput(doc.id)}
                        aria-label={`Delete ${doc.fileName}`}
                        className="w-9 h-9 rounded-xl bg-surface-elevated border border-line text-content-tertiary hover:text-error flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {pinnedTools.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold text-content-secondary px-0.5">Pinned Shortcuts</h2>
              <div className="grid grid-cols-2 gap-2">
                {pinnedTools.map((tool) => (
                  <button
                    key={tool.href}
                    type="button"
                    onClick={() => openTool(tool.href)}
                    className="muxaro-spring-tap min-h-[52px] rounded-2xl bg-surface border border-line p-3 text-left"
                  >
                    <div className="text-xs font-semibold text-content truncate">{tool.title}</div>
                    <div className="text-[11px] text-content-secondary truncate">{tool.tag}</div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {recentTools.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold text-content-secondary px-0.5">Recently Used</h2>
              <div className="space-y-1.5">
                {recentTools.slice(0, 6).map((tool) => (
                  <button
                    key={tool.href}
                    type="button"
                    onClick={() => openTool(tool.href)}
                    className="muxaro-spring-tap w-full min-h-[44px] rounded-xl bg-surface border border-line px-3.5 py-2 flex items-center justify-between text-left"
                  >
                    <span className="text-xs font-medium text-content truncate">{tool.title}</span>
                    <ChevronRight className="w-4 h-4 text-content-tertiary shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-content">
              <Sliders className="w-4 h-4 text-brand" aria-hidden="true" />
              <span>Workspace Preferences</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-content">Eco GPU Mode</div>
                <div className="text-[11px] text-content-secondary">
                  Disable blur and glow animations on older hardware
                </div>
              </div>
              <button
                type="button"
                onClick={toggleLightweight}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
                  lightweightGpu
                    ? 'bg-brand text-brand-fg border-brand'
                    : 'bg-surface-elevated border-line text-content-secondary'
                }`}
              >
                {lightweightGpu ? 'On' : 'Off'}
              </button>
            </div>
            <div className="pt-2 border-t border-line flex items-center justify-between text-xs">
              <Link href="/tools/workflows" className="font-semibold text-brand inline-flex items-center gap-1">
                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Workflow Pipelines</span>
              </Link>
              {!isNativeMobile && (
                <Link href="/app" className="font-semibold text-content-secondary hover:text-brand inline-flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Desktop View</span>
                </Link>
              )}
            </div>
          </section>
        </div>
      </main>

      <FloatingMobileDock activeTab={tab} onSelectTab={selectTab} />
    </div>
  );
}
