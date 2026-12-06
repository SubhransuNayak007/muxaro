'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  FileText,
  FolderOpen,
  Layers,
  MessageSquare,
} from 'lucide-react';
import { setGlassTempo } from '@/components/liquid-glass';
import { sweepFrom, sweepPage } from '@/components/liquid-glass/glass-sweep';
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast';
import { applyThemeDom } from '@/lib/theme-sweep';
import ChatWorkspace from '@/components/chat-v2/ChatWorkspace';
import ChatHistoryDrawer from '@/components/chat-v2/ChatHistoryDrawer';
import PdfWorkspaceShell from '@/components/pdf-v2/PdfWorkspaceShell';
import GoogleDriveModal from '@/components/native/GoogleDriveModal';
import { useDeviceMediaCapabilities } from '@/hooks/useDeviceMediaCapabilities';
import { useActiveDocument } from '@/hooks/useActiveDocument';
import {
  CHAT_SESSIONS_HYDRATED_EVENT,
  deleteChatSession,
  deriveChatTitle,
  hydrateChatSessionsFromIdb,
  loadChatSessions,
  setActiveChatSessionId,
  upsertChatSession,
  type ChatSessionRecord,
  type SavedAttachmentRef,
  type StoredChatMessage,
} from '@/lib/ai';
import { inferWorkspaceDomain } from '@/lib/ai/workspace-memory';
import { imagesToPdf } from '@/lib/pdf/pdf-document';
import {
  captureDesktopScreenFile,
  captureNativeCameraPhoto,
  isCapacitorApp,
  isDesktopApp,
  triggerHapticTap,
} from '@/lib/native-bridge';
import { setSavedMobileTab, type MobileAppTab } from '@/lib/native-navigation';
import StudioAppFrame, { type StudioDestination } from './StudioAppFrame';
import StudioCommandLauncher from './StudioCommandLauncher';
import StudioSuiteBrowser from './StudioSuiteBrowser';
import VaultView from './VaultView';
import './studio-apps.css';

export type UnifiedStudioTab = 'chat' | 'pdf' | 'studio' | 'vault';

function mapLegacyTabToUnified(tab: string | null | undefined): UnifiedStudioTab {
  if (tab === 'pdf') return 'pdf';
  if (tab === 'media' || tab === 'studio-tools') return 'studio';
  if (tab === 'saved' || tab === 'vault') return 'vault';
  return 'chat';
}

function mapUnifiedToLegacy(tab: UnifiedStudioTab): MobileAppTab {
  if (tab === 'pdf') return 'pdf';
  if (tab === 'studio') return 'media';
  if (tab === 'vault') return 'saved';
  return 'studio';
}

function syncNativeSystemAppearance(dark: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const desktopBridge = window.muxaroDesktop as
      | (typeof window.muxaroDesktop & { setWindowTheme?: (t: 'light' | 'dark') => Promise<boolean> })
      | undefined;
    if (desktopBridge?.setWindowTheme) {
      void desktopBridge.setWindowTheme(dark ? 'dark' : 'light');
    }
  } catch {
    // Ignore non-desktop runtimes
  }
  try {
    const statusBar = window.Capacitor?.Plugins?.StatusBar;
    if (statusBar) {
      void statusBar.setStyle?.({ style: dark ? 'DARK' : 'LIGHT' });
      void statusBar.setBackgroundColor?.({ color: dark ? '#07080B' : '#F6F1E7' });
    }
  } catch {
    // Ignore non-capacitor runtimes
  }
}

export default function StudioWorkspaceApp({
  initialSurface = 'mobile',
}: {
  initialSurface?: 'mobile' | 'desktop';
}) {
  const router = useRouter();
  const { engineLabel } = useDeviceMediaCapabilities();
  const { artifact, setArtifactFromFile, vaultItems } = useActiveDocument();

  const [activeTab, setActiveTab] = useState<UnifiedStudioTab>('chat');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [isDark, setIsDark] = useState(false);
  const [lightweightGpu, setLightweightGpu] = useState(false);
  const [glassTempoMode, setGlassTempoMode] = useState<'quick' | 'default'>('quick');
  const [isNativeDesktop, setIsNativeDesktop] = useState(false);
  const [mountAppToaster, setMountAppToaster] = useState(false);
  const [hasCustomTitleBar, setHasCustomTitleBar] = useState(false);
  const [desktopDiag, setDesktopDiag] = useState<{
    hasFfmpeg: boolean;
    hasYtdlp: boolean;
    cpus: number;
  } | null>(null);

  const [aiBusyState, setAiBusyState] = useState<{ busy: boolean; label: string }>({
    busy: false,
    label: '',
  });

  const [sessions, setSessions] = useState<ChatSessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `mob-${Date.now()}`);
  const [resetSignal, setResetSignal] = useState(0);

  const selectTab = useCallback((next: UnifiedStudioTab) => {
    setActiveTab(next);
    setSavedMobileTab(mapUnifiedToLegacy(next));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setGlassTempo('quick');

    const desktopNow = isDesktopApp();
    const capacitorNow = isCapacitorApp();
    const nativeAttr = document.documentElement.getAttribute('data-native-app');
    setIsNativeDesktop(desktopNow);
    setMountAppToaster(desktopNow || capacitorNow || nativeAttr === 'apk' || nativeAttr === 'exe');
    const desktopBridge = window.muxaroDesktop as
      | (typeof window.muxaroDesktop & { hasCustomTitleBar?: boolean })
      | undefined;
    setHasCustomTitleBar(Boolean(desktopNow && desktopBridge?.hasCustomTitleBar));

    if (desktopNow && window.muxaroDesktop?.getDiagnostics) {
      void window.muxaroDesktop
        .getDiagnostics()
        .then((info) =>
          setDesktopDiag({
            hasFfmpeg: info.hasFfmpeg,
            hasYtdlp: info.hasYtdlp,
            cpus: info.cpus,
          })
        )
        .catch(() => {});
    }

    const savedTheme = localStorage.getItem('muxaro_theme') || localStorage.getItem('theme');
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const dark = savedTheme ? savedTheme === 'dark' : prefersDark;
    setIsDark(dark);
    applyThemeDom(dark);
    syncNativeSystemAppearance(dark);

    const eco = localStorage.getItem('muxaro_lightweight_gpu') === '1';
    setLightweightGpu(eco);
    document.documentElement.setAttribute('data-lightweight', eco ? 'true' : 'false');

    const sp = new URLSearchParams(window.location.search);
    const paramTab = sp.get('tab');
    const explicitSession = sp.get('session');
    if (paramTab) setActiveTab(mapLegacyTabToUnified(paramTab));

    const loaded = loadChatSessions();
    setSessions(loaded);
    if (explicitSession && loaded.some((s) => s.id === explicitSession)) {
      setActiveSessionId(explicitSession);
    }

    void hydrateChatSessionsFromIdb().then((merged) => {
      if (merged.length > 0) setSessions(merged);
    });

    const onHydrated = (ev: Event) => {
      const list = (ev as CustomEvent<ChatSessionRecord[]>).detail;
      if (Array.isArray(list)) setSessions(list);
    };
    const onSetTab = (ev: Event) => {
      const nextRaw = (ev as CustomEvent<{ tab?: string }>).detail?.tab;
      if (nextRaw) selectTab(mapLegacyTabToUnified(nextRaw));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        selectTab('chat');
      } else if ((e.metaKey || e.ctrlKey) && e.key === '2') {
        e.preventDefault();
        selectTab('pdf');
      } else if ((e.metaKey || e.ctrlKey) && e.key === '3') {
        e.preventDefault();
        selectTab('studio');
      } else if ((e.metaKey || e.ctrlKey) && e.key === '4') {
        e.preventDefault();
        selectTab('vault');
      }
    };

    window.addEventListener(CHAT_SESSIONS_HYDRATED_EVENT, onHydrated);
    window.addEventListener('muxaro-mobile-set-tab', onSetTab);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener(CHAT_SESSIONS_HYDRATED_EVENT, onHydrated);
      window.removeEventListener('muxaro-mobile-set-tab', onSetTab);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [initialSurface, selectTab]);

  useEffect(() => {
    setActiveChatSessionId(initialSurface === 'desktop' ? 'desktop' : 'mobile', activeSessionId);
  }, [activeSessionId, initialSurface]);

  const toggleTheme = (event?: React.MouseEvent<HTMLElement>) => {
    void triggerHapticTap();
    const nextDark = !isDark;
    localStorage.setItem('muxaro_theme', nextDark ? 'dark' : 'light');
    syncNativeSystemAppearance(nextDark);

    if (!lightweightGpu && event?.currentTarget) {
      try {
        const played = sweepPage({
          ...sweepFrom(event.currentTarget, 'center'),
          under: null,
          work: Promise.resolve(),
          change: () => {
            flushSync(() => {
              applyThemeDom(nextDark);
              setIsDark(nextDark);
            });
          },
        });
        if (played) return;
      } catch {
        // Fall through to instant switch
      }
    }

    applyThemeDom(nextDark);
    setIsDark(nextDark);
  };

  const toggleLightweight = () => {
    void triggerHapticTap();
    const next = !lightweightGpu;
    setLightweightGpu(next);
    document.documentElement.setAttribute('data-lightweight', next ? 'true' : 'false');
    localStorage.setItem('muxaro_lightweight_gpu', next ? '1' : '0');
    toast(next ? 'Eco GPU mode enabled' : 'Full Liquid Glass optics enabled');
  };

  const toggleGlassTempo = () => {
    void triggerHapticTap();
    const next = glassTempoMode === 'quick' ? 'default' : 'quick';
    setGlassTempoMode(next);
    setGlassTempo(next);
    toast(next === 'quick' ? 'Snappy motion tempo' : 'Fluid liquid tempo');
  };

  const handleQuickCameraScan = async () => {
    void triggerHapticTap();
    if (!isCapacitorApp()) {
      router.push('/tools/pdf/make-pdf');
      return;
    }
    try {
      const photo = await captureNativeCameraPhoto();
      if (!photo) {
        router.push('/tools/pdf/make-pdf');
        return;
      }
      const res = await imagesToPdf([{ file: photo }], {
        pageSize: 'a4',
        marginPt: 12,
        fitMode: 'contain',
        orientation: 'auto',
      });
      const pdfFile = new File([res.blob], res.fileName, { type: 'application/pdf' });
      setArtifactFromFile(pdfFile, 'pdf', '/tools/pdf/make-pdf');
      selectTab('pdf');
      toast.success(`Scanned ${pdfFile.name}`, {
        description: 'Ready in PDF Studio',
      });
    } catch {
      router.push('/tools/pdf/make-pdf');
    }
  };

  const handleCaptureDesktopScreen = async () => {
    void triggerHapticTap();
    try {
      const shot = await captureDesktopScreenFile();
      if (!shot) {
        toast.warning('Screen capture unavailable');
        return;
      }
      setArtifactFromFile(shot, 'image', '/app');
      selectTab('chat');
      toast.success('Captured desktop screen', {
        description: 'Attached to AI Copilot workspace',
      });
    } catch {
      toast.error('Could not capture screen');
    }
  };

  const handleOpenDownloads = () => {
    void window.muxaroDesktop?.openDownloadsFolder?.();
  };

  const handleNewChat = () => {
    void triggerHapticTap();
    const freshId = `mob-${Date.now()}`;
    setActiveSessionId(freshId);
    setResetSignal((n) => n + 1);
  };

  const handleMessagesChange = useCallback(
    (messages: StoredChatMessage[], activeFiles: SavedAttachmentRef[]) => {
      if (messages.length === 0 && activeFiles.length === 0) return;
      const existing = loadChatSessions().find((s) => s.id === activeSessionId);
      const firstUserText = messages.find((m) => m.role === 'user' && m.text.trim())?.text || '';
      const resolvedFiles = activeFiles.length ? activeFiles : existing?.activeFiles || [];
      const title =
        existing?.title && existing.title !== 'New conversation'
          ? existing.title
          : deriveChatTitle(firstUserText, resolvedFiles);
      const updated = upsertChatSession({
        id: activeSessionId,
        title,
        pinned: existing?.pinned ?? false,
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
        messages,
        activeFiles: resolvedFiles,
      });
      setSessions(updated);
    },
    [activeSessionId]
  );

  const handleDeleteSession = (id: string) => {
    const { updated } = deleteChatSession(id);
    setSessions(updated);
    if (id === activeSessionId) {
      if (updated[0]) setActiveSessionId(updated[0].id);
      else handleNewChat();
    }
  };

  const currentSession = sessions.find((s) => s.id === activeSessionId);

  const destinations: ReadonlyArray<StudioDestination<UnifiedStudioTab>> = [
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'pdf', label: 'PDF', icon: FileText },
    { id: 'studio', label: 'Studio', icon: Layers },
    { id: 'vault', label: 'Vault', icon: FolderOpen, badgeCount: vaultItems.length || undefined },
  ];

  const navigateWithOptionalHandoff = (href: string) => {
    const clean = href.includes('?') ? href : href.endsWith('/') ? href : `${href}/`;
    router.push(artifact ? `${clean}?handoff=1` : clean);
  };

  return (
    <>
      <StudioAppFrame
        surface={initialSurface}
        destinations={destinations}
        activeDestination={activeTab}
        onSelectDestination={selectTab}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onQuickCameraScan={() => void handleQuickCameraScan()}
        onCaptureScreen={isNativeDesktop ? () => void handleCaptureDesktopScreen() : undefined}
        onOpenDownloads={isNativeDesktop ? handleOpenDownloads : undefined}
        onNavigateHref={navigateWithOptionalHandoff}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        lightweightGpu={lightweightGpu}
        onToggleLightweight={toggleLightweight}
        glassTempoMode={glassTempoMode}
        onToggleGlassTempo={toggleGlassTempo}
        engineLabel={engineLabel}
        isNativeDesktop={isNativeDesktop}
        hasCustomTitleBar={hasCustomTitleBar}
        desktopDiag={desktopDiag}
        busyState={aiBusyState}
      >
        {/* Active Tab Viewport (Keeps Chat alive while switching tabs cleanly) */}
        <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden">
          <div
            className={activeTab === 'chat' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}
            aria-hidden={activeTab !== 'chat'}
          >
            <ChatWorkspace
              variant="embedded"
              compactMobile
              nativeAppSurface
              sessionId={activeSessionId}
              initialMessages={currentSession?.messages}
              onMessagesChange={handleMessagesChange}
              onBusyStateChange={setAiBusyState}
              onOpenHistoryDrawer={() => setHistoryOpen(true)}
              onNewSession={handleNewChat}
              onOpenCamera={() => void handleQuickCameraScan()}
              onOpenDrive={() => setDriveOpen(true)}
              onCaptureScreen={isNativeDesktop ? () => void handleCaptureDesktopScreen() : undefined}
              resetSignal={resetSignal}
            />
          </div>

          {activeTab === 'pdf' && (
            <div key="stage-pdf" className="app-stage-enter flex-1 min-h-0 flex flex-col">
              <PdfWorkspaceShell
                initialView="hub"
                onScanCamera={() => void handleQuickCameraScan()}
                onOpenDrive={() => setDriveOpen(true)}
                onOpenAiWithFile={(f) => {
                  if (f) setArtifactFromFile(f, 'pdf', '/tools/pdf/view');
                  selectTab('chat');
                }}
              />
            </div>
          )}

          {activeTab === 'studio' && (
            <div key="stage-studio" className="app-stage-enter flex-1 min-h-0 flex flex-col">
              <StudioSuiteBrowser
                onOpenCommandPalette={() => setPaletteOpen(true)}
                onOpenDrive={() => setDriveOpen(true)}
                onQuickCameraScan={() => void handleQuickCameraScan()}
                onCaptureScreen={isNativeDesktop ? () => void handleCaptureDesktopScreen() : undefined}
              />
            </div>
          )}

          {activeTab === 'vault' && (
            <div key="stage-vault" className="app-stage-enter flex-1 min-h-0 flex flex-col">
              <VaultView
                onOpenChatWithActive={() => selectTab('chat')}
                onOpenPdfWorkspace={() => selectTab('pdf')}
                onPickLocalFile={(f) => {
                  const domain = inferWorkspaceDomain(f);
                  setArtifactFromFile(f, domain, initialSurface === 'desktop' ? '/app' : '/m');
                  toast.success(`Loaded ${f.name}`);
                  if (domain === 'pdf') selectTab('pdf');
                  else selectTab('chat');
                }}
                onScanCamera={() => void handleQuickCameraScan()}
                onOpenDrive={() => setDriveOpen(true)}
                lightweightGpu={lightweightGpu}
                onToggleLightweight={toggleLightweight}
              />
            </div>
          )}
        </div>
      </StudioAppFrame>

      <StudioCommandLauncher
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigateWithOptionalHandoff}
      />

      <ChatHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={setActiveSessionId}
        onNewSession={handleNewChat}
        onDeleteSession={handleDeleteSession}
      />

      <GoogleDriveModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        onImported={(f) => {
          const domain = inferWorkspaceDomain(f);
          setArtifactFromFile(f, domain, initialSurface === 'desktop' ? '/app' : '/m');
          setDriveOpen(false);
          toast.success(`Imported ${f.name}`);
          if (domain === 'pdf') selectTab('pdf');
          else selectTab('chat');
        }}
      />

      {mountAppToaster && <GlassToaster side="top" align="end" />}
    </>
  );
}
