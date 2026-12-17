'use client';

import type { ClassifiedMediaSource } from '@/lib/media/source-resolver';
import type { MediaManifest, ProcessingJob } from '@/lib/types';
import type {
  AgentRecipeStep,
  AttachedMediaMeta,
  ChatMessageStatus,
  CitationRef,
  ClarificationOption,
  ExtractedTable,
  GeneratedChartSpec,
  HarnessTelemetrySummary,
  MindMapNode,
  OfflineMultiPhasePlan,
  PiiFinding,
  SavedAttachmentRef,
  StoredChatMessage,
  ThoughtTraceStep,
} from '@/lib/ai/types';

export type QuickToolActionId = 'summarize' | 'hide-info' | 'tables' | 'mindmap' | 'audio' | 'pdf-to-excel' | 'convert-to-pdf';
export type PrivacyProfile = 'private' | 'cloud';

export interface AttachedComposerItem {
  id: string;
  file: File;
  active: boolean;
  isPdf: boolean;
  localPath?: string;
}

export interface WebSourceRef {
  id: string;
  title: string;
  url: string;
  domain: string;
}

export interface ChatCardMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sublabel?: string;
  status?: ChatMessageStatus;
  attachments?: SavedAttachmentRef[];
  trace?: ThoughtTraceStep[];
  traceId?: string;
  traceRating?: 'up' | 'down' | null;
  harnessSummary?: HarnessTelemetrySummary;
  clarificationOptions?: ClarificationOption[];
  handshakeAction?: {
    label: string;
    promptText: string;
    steps?: AgentRecipeStep[];
    multiPhasePlan?: OfflineMultiPhasePlan;
    planPrompt?: string;
  };
  haltedApproval?: {
    toolName: string;
    args: Record<string, unknown>;
    reason: string;
    userPrompt: string;
  };
  piiHits?: PiiFinding[];
  tables?: ExtractedTable[];
  charts?: GeneratedChartSpec[];
  mindMap?: MindMapNode;
  audioUrl?: string;
  audioScript?: string;
  recipeSteps?: AgentRecipeStep[];
  recipeFileName?: string;
  recipeResultFile?: File;
  plotDataUrls?: string[];
  citations?: CitationRef[];
  webSources?: WebSourceRef[];
  inlineManifest?: MediaManifest;
  inlineJob?: ProcessingJob;
  classifiedSource?: ClassifiedMediaSource;
  createdAt?: number;
}

export interface ChatWorkspaceProps {
  variant: 'embedded' | 'split' | 'sheet';
  open?: boolean;
  onClose?: () => void;
  activeFile?: File | null;
  compactMobile?: boolean;
  sessionId?: string;
  initialMessages?: StoredChatMessage[];
  initialPrompt?: string;
  onMessagesChange?: (messages: StoredChatMessage[], activeFiles: SavedAttachmentRef[]) => void;
  onAttachFile?: (file: File, pendingAction: QuickToolActionId | null) => void;
  onOpenCamera?: () => void;
  onOpenDrive?: () => void;
  onCaptureScreen?: () => void;
  onJumpToCitation?: (pageNumber: number, rects: CitationRef['rects']) => void;
  onFileMutated?: (file: File, summary: string) => void;
  onBusyStateChange?: (state: { busy: boolean; label: string }) => void;
  onOpenHistoryDrawer?: () => void;
  onNewSession?: () => void;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  desktopRailOpen?: boolean;
  onToggleDesktopRail?: () => void;
  nativeAppSurface?: boolean;
  resetSignal?: number;
  externalBottomSlot?: React.ReactNode;
}

export type ChatEngineMediaMeta = AttachedMediaMeta;
