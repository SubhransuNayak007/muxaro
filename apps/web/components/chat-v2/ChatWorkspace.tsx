'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useChatEngine } from '@/hooks/useChatEngine';
import type { CitationRef } from '@/lib/ai/types';
import ChatHeaderBar from './ChatHeaderBar';
import ChatMessageStream from './ChatMessageStream';
import ComposerDock from './ComposerDock';
import type { ChatWorkspaceProps } from './types';

const VoiceOrbOverlay = dynamic(() => import('@/components/ai/VoiceOrbOverlay'), { ssr: false });
const EngineSettingsSheet = dynamic(() => import('./EngineSettingsSheet'), { ssr: false });
const CitationBottomSheet = dynamic(() => import('./CitationBottomSheet'), { ssr: false });

export default function ChatWorkspace({
  variant,
  open = true,
  onClose,
  activeFile,
  compactMobile = false,
  sessionId,
  initialMessages,
  initialPrompt,
  onMessagesChange,
  onAttachFile,
  onOpenCamera,
  onOpenDrive,
  onCaptureScreen,
  onJumpToCitation,
  onFileMutated,
  onBusyStateChange,
  onOpenHistoryDrawer,
  onNewSession,
  inspectorOpen,
  onToggleInspector,
  desktopRailOpen,
  onToggleDesktopRail,
  nativeAppSurface = false,
  resetSignal = 0,
}: ChatWorkspaceProps) {
  const [engineSheetOpen, setEngineSheetOpen] = useState(false);
  const [activeCitation, setActiveCitation] = useState<CitationRef | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const engine = useChatEngine({
    open,
    activeFile,
    compactMobile,
    sessionId,
    initialMessages,
    initialPrompt,
    resetSignal,
    onMessagesChange,
    onAttachFile,
    onFileMutated,
    onBusyStateChange,
  });

  if (!open) return null;

  const shellClass =
    variant === 'sheet'
      ? 'fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end justify-center'
      : variant === 'split'
        ? 'h-full flex flex-col bg-main border border-black/[0.08] dark:border-white/[0.1] rounded-2xl overflow-hidden'
        : 'flex-1 min-h-0 flex flex-col w-full bg-base';

  const innerClass =
    variant === 'sheet'
      ? 'w-full max-w-xl max-h-[88dvh] rounded-t-2xl border-t border-black/[0.08] dark:border-white/[0.1] bg-main flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)]'
      : 'flex-1 min-h-0 flex flex-col relative';

  const dockComposerAtBottom = !(variant === 'embedded' && engine.messages.length === 0);

  const composerElement = (
    <ComposerDock
      prompt={engine.prompt}
      onChangePrompt={engine.setPrompt}
      composerFiles={engine.composerFiles}
      onToggleFileActive={engine.toggleComposerChipActive}
      onRemoveFile={engine.removeComposerChip}
      onPickFileClick={() => engine.filePickerRef.current?.click()}
      onOpenCamera={onOpenCamera}
      onOpenDrive={onOpenDrive}
      onCaptureScreen={onCaptureScreen}
      isDesktop={engine.platform === 'exe'}
      nativeAppSurface={nativeAppSurface}
      deepResearchMode={engine.deepResearchMode}
      onToggleResearch={() => engine.setDeepResearchMode((v) => !v)}
      deepVerifyMode={engine.deepVerifyMode}
      onToggleDeepVerify={() => engine.setDeepVerifyMode(!engine.deepVerifyMode)}
      busy={engine.busy}
      listening={engine.voice.listening}
      onSend={() => void engine.handleSend()}
      onStop={engine.stopGeneration}
      onToggleMic={(live, orb) => void engine.voice.toggleMic(live, orb)}
      onRunQuickAction={(qa) => void engine.runToolAction(qa)}
    />
  );

  return (
    <div
      className={shellClass}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          void engine.handlePickedFiles(e.dataTransfer.files);
        }
      }}
    >
      <div className={innerClass}>
        <input
          ref={engine.filePickerRef}
          type="file"
          multiple
          className="sr-only"
          accept=".pdf,image/*,video/*,audio/*,.docx,.pptx,.xlsx,.csv,.json,.txt"
          onChange={(e) => {
            if (e.target.files?.length) void engine.handlePickedFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Kibo Architectural Drop Reticle */}
        {dragOver && (
          <div className="pointer-events-none absolute inset-3 z-40 rounded-2xl border border-dashed border-brand/70 bg-base/80 backdrop-blur-md flex items-center justify-center">
            <div className="relative px-7 py-5 rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#131620] shadow-xl text-center space-y-1.5">
              <span className="absolute top-2 left-2 w-2.5 h-2.5 border-t-2 border-l-2 border-brand" aria-hidden="true" />
              <span className="absolute top-2 right-2 w-2.5 h-2.5 border-t-2 border-r-2 border-brand" aria-hidden="true" />
              <span className="absolute bottom-2 left-2 w-2.5 h-2.5 border-b-2 border-l-2 border-brand" aria-hidden="true" />
              <span className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b-2 border-r-2 border-brand" aria-hidden="true" />
              <div className="text-sm font-semibold text-content">Drop artifact into workspace</div>
              <div className="text-[11px] font-mono text-content-secondary">
                PDF · CSV · JSON · MP4 · MP3 · PNG (stays 100% local)
              </div>
            </div>
          </div>
        )}

        <ChatHeaderBar
          variant={variant}
          nativeAppSurface={nativeAppSurface}
          profile={engine.profile}
          runtime={engine.runtime}
          busy={engine.busy || engine.indexing}
          harnessState={engine.liveHarness}
          inspectorOpen={inspectorOpen}
          onToggleInspector={onToggleInspector}
          desktopRailOpen={desktopRailOpen}
          onToggleDesktopRail={onToggleDesktopRail}
          onOpenEngineSheet={() => setEngineSheetOpen(true)}
          onOpenHistory={onOpenHistoryDrawer}
          onNewChat={onNewSession}
          onClose={onClose}
        />

        <ChatMessageStream
          variant={variant}
          compactMobile={compactMobile}
          messages={engine.messages}
          setMessages={engine.setMessages}
          targetFile={engine.targetFile}
          isPdfTarget={engine.isPdfTarget}
          scannedCount={engine.scannedCount}
          busy={engine.busy}
          indexing={engine.indexing}
          busyLabel={engine.busyLabel}
          indexNotice={engine.indexNotice}
          liveSteps={engine.liveSteps}
          harnessState={engine.liveHarness}
          smartChips={engine.smartChips}
          runtime={engine.runtime}
          emptyComposerSlot={!dockComposerAtBottom ? composerElement : undefined}
          onStopGeneration={engine.stopGeneration}
          onIndexOcr={() => engine.targetFile && void engine.indexDocument(engine.targetFile, true)}
          onDetachFile={engine.detachWorkingFile}
          onPickFiles={() => engine.filePickerRef.current?.click()}
          onLoadSample={(kind) => void engine.loadSampleWorkspace(kind)}
          onOpenDrive={onOpenDrive}
          onOpenSettings={() => setEngineSheetOpen(true)}
          onOpenCitation={setActiveCitation}
          onJumpToCitation={onJumpToCitation}
          onSendPrompt={(text) => void engine.handleSend(text)}
          onRunChip={engine.runSuggestionChip}
          onRunRecipe={(msgId, steps) => void engine.handleRunMessageRecipe(msgId, steps)}
          onExecutePlan={(msgId, plan, planPrompt) => void engine.executeMultiPhasePlan(msgId, plan, planPrompt)}
          onConfirmPii={(msgId, hits) => void engine.handleConfirmPiiBurn(msgId, hits)}
          onResolveApproval={(msgId, app, ok) => void engine.handleResolveHaltedApproval(msgId, app, ok)}
          onRateTrace={engine.rateMessageTrace}
          onAppendInlineJob={(title, job) =>
            engine.setMessages((prev) => [
              ...prev,
              {
                id: `m-${Date.now()}-job`,
                role: 'assistant',
                text: `Processing "${title}" cleanly:`,
                inlineJob: job,
                createdAt: Date.now(),
              },
            ])
          }
        />

        {dockComposerAtBottom && composerElement}

        <EngineSettingsSheet
          open={engineSheetOpen}
          onClose={() => setEngineSheetOpen(false)}
          profile={engine.profile}
          onChangeProfile={engine.toggleProfile}
          runtime={engine.runtime}
        />

        <CitationBottomSheet
          citation={activeCitation}
          onClose={() => setActiveCitation(null)}
          onJumpToCitation={onJumpToCitation}
        />

        <VoiceOrbOverlay
          open={engine.voice.orbOpen}
          listening={engine.voice.listening}
          speaking={engine.voice.speaking}
          thinking={engine.busy || engine.indexing}
          muted={engine.voice.muted}
          voiceLevel={engine.voice.voiceLevel}
          voiceStage={engine.voice.voiceStage}
          liveTranscript={engine.prompt}
          lastReplyText={[...engine.messages].reverse().find((m) => m.role === 'assistant')?.text || ''}
          activeFileName={engine.targetFile?.name}
          errorText={engine.voice.voiceError}
          capabilities={engine.voice.capabilities}
          onToggleListening={() => void engine.voice.toggleMic(true, true)}
          onToggleMuted={() => engine.voice.setMuted((m) => !m)}
          onInterruptAndSpeak={() => {
            engine.voice.interruptSpeech();
            engine.voice.setSpeaking(false);
            void engine.voice.toggleMic(true, true);
          }}
          onSwitchToKeyboard={() => engine.voice.closeOrb()}
          onOpenVoiceSettings={() => {
            engine.voice.closeOrb();
            setEngineSheetOpen(true);
          }}
          onClose={engine.voice.closeOrb}
        />
      </div>
    </div>
  );
}
