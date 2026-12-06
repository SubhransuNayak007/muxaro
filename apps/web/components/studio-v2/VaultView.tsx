'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AudioWaveform,
  Camera,
  Cloud,
  FileText,
  Film,
  FolderOpen,
  GitBranch,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Send,
  Share2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { BottomSheet } from '@/components/ds';
import {
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassCard,
  GlassSlideToConfirm,
  GlassTabs,
} from '@/components/liquid-glass';
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger,
} from '@/components/liquid-glass/glass-accordion';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { toast } from '@/components/liquid-glass/glass-toast';
import { useActiveDocument, thumbKeyForFile } from '@/hooks/useActiveDocument';
import { formatBytes } from '@/lib/formatters';
import { saveOrShareArtifact, triggerHapticTap } from '@/lib/native-bridge';
import type { LocalWorkspaceOutputItem } from '@/lib/pdf';

export interface VaultViewProps {
  onOpenChatWithActive: () => void;
  onOpenPdfWorkspace: () => void;
  onPickLocalFile: (file: File) => void;
  onScanCamera: () => void;
  onOpenDrive: () => void;
  lightweightGpu: boolean;
  onToggleLightweight: () => void;
}

type DomainFilter = 'all' | 'pdf' | 'video' | 'audio' | 'image';

const VAULT_DOMAIN_OPTIONS: Array<{ value: DomainFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pdf', label: 'PDF' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'image', label: 'Image' },
];

function domainIcon(domain: string) {
  if (domain === 'pdf') return FileText;
  if (domain === 'video') return Film;
  if (domain === 'audio') return AudioWaveform;
  if (domain === 'image') return ImageIcon;
  return FolderOpen;
}

export default function VaultView({
  onOpenChatWithActive,
  onOpenPdfWorkspace,
  onPickLocalFile,
  onScanCamera,
  onOpenDrive,
  lightweightGpu,
  onToggleLightweight,
}: VaultViewProps) {
  const router = useRouter();
  const pickFileRef = useRef<HTMLInputElement>(null);
  const {
    artifact,
    clearArtifact,
    vaultItems,
    thumbs,
    openVaultItemAsArtifact,
    removeVaultItem,
  } = useActiveDocument();

  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [sendTargetItem, setSendTargetItem] = useState<LocalWorkspaceOutputItem | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const filteredVault = useMemo(
    () =>
      domainFilter === 'all'
        ? vaultItems
        : vaultItems.filter((item) => item.domain === domainFilter),
    [vaultItems, domainFilter]
  );

  const totalStoredBytes = useMemo(
    () => vaultItems.reduce((sum, it) => sum + (it.sizeBytes || 0), 0),
    [vaultItems]
  );

  const sendTargetsForDomain = (domain: string) => {
    if (domain === 'pdf') {
      return [
        { label: 'Read in PDF Studio', action: () => { onOpenPdfWorkspace(); } },
        { label: 'Ask AI about Document', action: () => { onOpenChatWithActive(); } },
        { label: 'Compress PDF', href: '/tools/pdf/compress?handoff=1' },
        { label: 'Smart Redact PII', href: '/tools/pdf/redact?handoff=1' },
        { label: 'Sign & Annotate', href: '/tools/pdf/sign?handoff=1' },
      ];
    }
    if (domain === 'video') {
      return [
        { label: 'Edit in Video Timeline', href: '/tools/video-editor?handoff=1' },
        { label: 'Compress for 10/16 MB', href: '/tools/video-compressor?handoff=1' },
        { label: 'Burn Subtitles', href: '/tools/subtitle-burner?handoff=1' },
        { label: 'Extract MP3 Audio', href: '/tools/audio-extractor?handoff=1' },
      ];
    }
    if (domain === 'audio') {
      return [
        { label: 'Open Waveform DAW', href: '/tools/audio-editor?handoff=1' },
        { label: 'Split Vocals & Stems', href: '/tools/audio/stem-splitter?handoff=1' },
        { label: 'Normalize -14 LUFS', href: '/tools/audio-normalizer?handoff=1' },
      ];
    }
    if (domain === 'image') {
      return [
        { label: 'Open Image Studio', href: '/tools/image/compress?handoff=1' },
        { label: 'Remove Background', href: '/tools/image/background-remove?handoff=1' },
        { label: 'Convert to PDF', href: '/tools/pdf/image-to-pdf?handoff=1' },
      ];
    }
    return [
      { label: 'Open Workflow Pipelines', href: '/tools/workflows' },
      { label: 'Ask AI in Chat', action: () => { onOpenChatWithActive(); } },
    ];
  };

  const handleClearVault = async () => {
    void triggerHapticTap();
    for (const item of vaultItems) {
      await removeVaultItem(item.id);
    }
    toast.success('Local vault cleared');
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4">
      <div className="max-w-3xl mx-auto space-y-6 pb-8">
        {/* Active Session File Glass Card OR Optical Import Drop Deck */}
        {artifact ? (
          <section className="muxaro-glass-stage rounded-[28px] p-2 sm:p-3 border border-line/70">
            <GlassCard className="w-full p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-brand">Active Workspace File</span>
                  <GlassBadge className="bg-brand text-white text-[10px]">Ready</GlassBadge>
                </div>
                <GlassButton
                  size="sm"
                  material="clear"
                  onClick={() => {
                    clearArtifact();
                    toast('Detached active file');
                  }}
                >
                  Detach
                </GlassButton>
              </div>

              <div>
                <div className="text-sm sm:text-base font-semibold text-content truncate">
                  {artifact.file.name}
                </div>
                <div className="text-xs font-mono text-content-secondary tabular-nums mt-0.5">
                  {formatBytes(artifact.file.size)} · {artifact.domain.toUpperCase()}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GlassButton
                  size="md"
                  material="tinted"
                  onClick={onOpenChatWithActive}
                  icon={<MessageSquare aria-hidden="true" />}
                  iconPosition="start"
                  className="bg-brand text-white"
                >
                  <span>Ask AI</span>
                </GlassButton>

                {artifact.domain === 'pdf' && (
                  <GlassButton
                    size="md"
                    material="clear"
                    onClick={onOpenPdfWorkspace}
                  >
                    Open PDF Reader
                  </GlassButton>
                )}

                {artifact.domain === 'video' && (
                  <GlassButton
                    size="md"
                    material="clear"
                    onClick={() => router.push('/tools/video-editor?handoff=1')}
                  >
                    Open Video Studio
                  </GlassButton>
                )}

                <GlassButton
                  size="md"
                  material="clear"
                  onClick={() =>
                    void saveOrShareArtifact(artifact.file, artifact.file.name, artifact.file.name)
                  }
                  icon={<Share2 aria-hidden="true" />}
                  iconPosition="start"
                >
                  <span>Save / Share</span>
                </GlassButton>
              </div>
            </GlassCard>
          </section>
        ) : (
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) onPickLocalFile(f);
            }}
            className={`ios-dropzone rounded-[26px] p-4 sm:p-5 space-y-3.5 ${
              dragActive ? 'ios-dropzone-active' : ''
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-display font-semibold text-content">
                  Project Vault &amp; Quick Import
                </h1>
                <GlassBadge className="bg-brand text-white text-[10px]">Local</GlassBadge>
              </div>
              <p className="text-xs text-content-secondary">
                Drop or pick any file once and route it seamlessly across Chat, PDF Studio, Video Timeline, and Batch Workflows.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={pickFileRef}
                type="file"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPickLocalFile(f);
                  e.target.value = '';
                }}
              />
              <GlassButton
                size="md"
                material="tinted"
                onClick={() => pickFileRef.current?.click()}
                icon={<UploadCloud aria-hidden="true" />}
                iconPosition="start"
                className="bg-brand text-white"
              >
                <span>Pick File</span>
              </GlassButton>

              <GlassButton
                size="md"
                material="clear"
                onClick={onScanCamera}
                icon={<Camera className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                iconPosition="start"
              >
                <span>Scan Paper</span>
              </GlassButton>

              <GlassButton
                size="md"
                material="clear"
                onClick={onOpenDrive}
                icon={<Cloud className="text-brand" aria-hidden="true" />}
                iconPosition="start"
              >
                <span>Cloud Link</span>
              </GlassButton>

              <GlassButton
                size="md"
                material="clear"
                onClick={() => router.push('/tools/workflows')}
                icon={<GitBranch className="text-brand" aria-hidden="true" />}
                iconPosition="start"
              >
                <span>Workflows</span>
              </GlassButton>
            </div>
          </section>
        )}

        {/* Saved Outputs Vault (IndexedDB Library) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-content">
                Local Output Vault ({vaultItems.length})
              </h2>
              <div className="text-[11px] font-mono text-content-secondary tabular-nums">
                {formatBytes(totalStoredBytes)} stored offline in IndexedDB
              </div>
            </div>
            <GlassButton
              size="sm"
              material="clear"
              onClick={() => router.push('/tools/batch-centre')}
              icon={<Layers className="text-brand" aria-hidden="true" />}
              iconPosition="start"
            >
              <span>Batch Centre</span>
            </GlassButton>
          </div>

          <GlassTabs<DomainFilter>
            aria-label="Filter vault files by domain"
            size="sm"
            value={domainFilter}
            onValueChange={(next) => {
              void triggerHapticTap();
              setDomainFilter(next);
            }}
            options={VAULT_DOMAIN_OPTIONS}
            className="bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.10] max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            highlightClassName="bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/[0.12]"
          />

          {filteredVault.length === 0 ? (
            <div className="app-card-tactile rounded-2xl p-6 text-center text-xs text-content-secondary">
              No saved outputs match this filter yet. Results generated across Chat, PDF, Video, Audio, or Image tools appear here automatically.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredVault.map((item) => {
                const Icon = domainIcon(item.domain);
                const thumb =
                  item.domain === 'pdf'
                    ? thumbs[thumbKeyForFile(item.fileName, item.sizeBytes, item.contentHash)]
                    : undefined;
                return (
                  <div
                    key={item.id}
                    className="app-card-tactile rounded-2xl p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-11 rounded-xl border border-line bg-surface-elevated overflow-hidden flex items-center justify-center shrink-0">
                        {thumb ? (
                          <img src={thumb} alt={item.fileName} className="w-full h-full object-cover object-top" />
                        ) : (
                          <Icon className="w-4 h-4 text-brand" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-content truncate">{item.fileName}</div>
                        <div className="text-[11px] text-content-secondary truncate">
                          {item.toolName} · {formatBytes(item.sizeBytes)}
                        </div>
                      </div>
                    </div>

                    <GlassButtonGroup
                      size="sm"
                      material="clear"
                      aria-label={`Actions for ${item.fileName}`}
                      className="shrink-0"
                    >
                      <GlassButtonGroupItem
                        onClick={() => setSendTargetItem(item)}
                        aria-label={`Route ${item.fileName} to another studio`}
                      >
                        <Send className="text-brand" aria-hidden="true" />
                        <span>Use</span>
                      </GlassButtonGroupItem>

                      {item.blob && (
                        <>
                          <GlassButtonGroupSeparator />
                          <GlassButtonGroupItem
                            onClick={() => void saveOrShareArtifact(item.blob!, item.fileName, item.fileName)}
                            aria-label={`Save or share ${item.fileName}`}
                          >
                            <Share2 aria-hidden="true" />
                          </GlassButtonGroupItem>
                        </>
                      )}

                      <GlassButtonGroupSeparator />
                      <GlassButtonGroupItem
                        onClick={() => {
                          void removeVaultItem(item.id).then(() => {
                            toast(`Removed ${item.fileName}`);
                          });
                        }}
                        aria-label={`Remove ${item.fileName} from vault`}
                        className="text-content-tertiary hover:text-error"
                      >
                        <Trash2 aria-hidden="true" />
                      </GlassButtonGroupItem>
                    </GlassButtonGroup>
                  </div>
                );
              })}

              {vaultItems.length > 0 && (
                <div className="pt-2">
                  <GlassSlideToConfirm
                    size="sm"
                    pendingLabel="Clearing"
                    successLabel="Cleared"
                    resetAfter={1800}
                    fillClassName="bg-red-600 text-white"
                    onConfirm={handleClearVault}
                  >
                    Slide to clear all local vault outputs
                  </GlassSlideToConfirm>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Device Performance Preference + On-Device Capabilities Accordion */}
        <section className="space-y-3">
          <div className="app-card-tactile rounded-2xl p-4">
            <Switch
              size="md"
              checked={lightweightGpu}
              onChange={() => onToggleLightweight()}
              label="Eco GPU Mode"
              description="Reduce translucent shader cost and ambient optical layers on lower-power batteries"
              labelSide="left"
            />
          </div>

          <div className="muxaro-glass-stage rounded-[24px] p-2 border border-line/60">
            <GlassAccordion variant="tiles" defaultValue={['local-privacy']}>
              <GlassAccordionItem value="local-privacy">
                <GlassAccordionTrigger>Zero-Upload On-Device Execution</GlassAccordionTrigger>
                <GlassAccordionContent>
                  PDF editing, OCR, audio DAW mastering, and video timeline rendering execute directly on your device with no mandatory cloud upload.
                </GlassAccordionContent>
              </GlassAccordionItem>
              <GlassAccordionItem value="native-acceleration">
                <GlassAccordionTrigger>Desktop Native &amp; Mobile Hardware Bridge</GlassAccordionTrigger>
                <GlassAccordionContent>
                  Desktop connects to bundled FFmpeg and yt-dlp binaries plus screen capture; Android connects directly to camera scanning and native system sharing.
                </GlassAccordionContent>
              </GlassAccordionItem>
            </GlassAccordion>
          </div>
        </section>
      </div>

      {/* Send-To Action Sheet for Chaining */}
      <BottomSheet
        open={Boolean(sendTargetItem)}
        onClose={() => setSendTargetItem(null)}
        overlayId="v2-vault-send-sheet"
        title={sendTargetItem?.fileName || 'Send File'}
        subtitle="Route this output straight into any studio tool"
      >
        {sendTargetItem && (
          <div className="space-y-2">
            {sendTargetsForDomain(sendTargetItem.domain).map((dest) => (
              <button
                key={dest.label}
                type="button"
                onClick={() => {
                  openVaultItemAsArtifact(sendTargetItem);
                  setSendTargetItem(null);
                  if ('action' in dest && dest.action) dest.action();
                  else if ('href' in dest && dest.href) router.push(dest.href);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-surface-elevated border border-line hover:border-brand text-left text-xs font-semibold text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {dest.label}
              </button>
            ))}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
