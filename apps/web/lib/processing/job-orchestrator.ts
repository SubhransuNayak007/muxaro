import JSZip from 'jszip';
import type { WorkspaceAssetDomain } from '@/lib/workspace/project-store';

export type JobLifecycleState =
  | 'created'
  | 'validating'
  | 'queued'
  | 'preparing'
  | 'running'
  | 'finalising'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface BatchJobItem {
  id: string;
  file: File;
  domain: WorkspaceAssetDomain;
  presetId: string;
  state: JobLifecycleState;
  progressPct: number;
  error?: string;
  outputFile?: File;
  outputUrl?: string;
  elapsedMs?: number;
}

export interface BatchPresetSpec {
  id: string;
  label: string;
  domain: WorkspaceAssetDomain;
  acceptExts: string[];
  description: string;
  run: (file: File, onProgress: (pct: number) => void, signal: AbortSignal) => Promise<File>;
}

export function detectFileDomain(file: File): WorkspaceAssetDomain {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf' || file.type === 'application/pdf') return 'pdf';
  if (
    ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'bmp'].includes(ext) ||
    file.type.startsWith('image/')
  ) {
    return 'image';
  }
  if (
    ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus'].includes(ext) ||
    file.type.startsWith('audio/')
  ) {
    return 'audio';
  }
  if (
    ['mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext) ||
    file.type.startsWith('video/')
  ) {
    return 'video';
  }
  return 'utility';
}

export async function packageBatchOutputsAsZip(
  completedItems: BatchJobItem[],
  zipName = 'muxaro-batch-outputs.zip'
): Promise<File> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of completedItems) {
    if (!item.outputFile) continue;
    let name = item.outputFile.name;
    const count = usedNames.get(name) || 0;
    if (count > 0) {
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      name = `${stem}-${count + 1}${ext}`;
    }
    usedNames.set(item.outputFile.name, count + 1);
    zip.file(name, await item.outputFile.arrayBuffer());
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  return new File([blob], zipName, { type: 'application/zip' });
}

export async function runBatchOrchestration(
  items: BatchJobItem[],
  presets: BatchPresetSpec[],
  options: {
    concurrency?: number;
    signal: AbortSignal;
    onUpdate: (updatedItem: BatchJobItem) => void;
  }
): Promise<void> {
  const presetMap = new Map(presets.map((p) => [p.id, p]));
  const concurrency = Math.max(1, Math.min(3, options.concurrency ?? 2));
  const queue = items.filter((it) => it.state === 'queued' || it.state === 'created');
  let cursor = 0;

  const worker = async () => {
    while (cursor < queue.length) {
      if (options.signal.aborted) break;
      const item = queue[cursor];
      cursor += 1;
      const t0 = performance.now();

      const update = (patch: Partial<BatchJobItem>) => {
        Object.assign(item, patch);
        options.onUpdate({ ...item });
      };

      const preset = presetMap.get(item.presetId);
      if (!preset) {
        update({ state: 'failed', error: `Unknown batch preset "${item.presetId}".` });
        continue;
      }

      update({ state: 'validating', progressPct: 5, error: undefined });
      const ext = `.${item.file.name.split('.').pop()?.toLowerCase() || ''}`;
      if (preset.acceptExts.length && !preset.acceptExts.includes(ext)) {
        update({
          state: 'failed',
          error: `Unsupported extension ${ext || '(none)'} for ${preset.label}.`,
        });
        continue;
      }

      try {
        update({ state: 'preparing', progressPct: 12 });
        update({ state: 'running', progressPct: 20 });
        const outFile = await preset.run(
          item.file,
          (pct) => update({ state: 'running', progressPct: Math.min(95, Math.max(20, Math.round(pct))) }),
          options.signal
        );
        update({ state: 'finalising', progressPct: 98 });
        const outputUrl = URL.createObjectURL(outFile);
        update({
          state: 'completed',
          progressPct: 100,
          outputFile: outFile,
          outputUrl,
          elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
        });
      } catch (err) {
        if (options.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          update({ state: 'cancelled', error: 'Cancelled by user.' });
        } else {
          update({
            state: 'failed',
            error: err instanceof Error ? err.message : 'Batch item execution failed.',
          });
        }
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
}
