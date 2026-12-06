import {
  ALL_STUDIO_TOOLS,
  AUDIO_SIGNALS_CATALOG,
  AUDIO_TOOLS_CATALOG,
  CALC_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  DATA_TOOLS_CATALOG,
  DESIGN_TOOLS_CATALOG,
  DEV_TOOLS_CATALOG,
  IMAGE_EXTRA_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_EXTRA_CATALOG,
  PDF_TOOLS_CATALOG,
  SOCIAL_TOOLS_CATALOG,
  TEXT_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
  type StudioToolMeta,
} from '../tools-catalog.ts';

export type ExecutionTier = 'tier0_local' | 'native_ffmpeg' | 'local_slm' | 'byok_cloud';
export type ToolRiskLevel = 'low' | 'moderate' | 'high';
export type ToolSuiteDomain = 'pdf' | 'video' | 'audio' | 'image' | 'utilities' | 'data' | 'dev' | 'design' | 'social' | 'text' | 'calculators';

export interface RegisteredToolSpec {
  id: string;
  href: string;
  suite: ToolSuiteDomain;
  plainTitle: string;
  description: string;
  category: string;
  executionTier: ExecutionTier;
  offlineCapable: boolean;
  riskLevel: ToolRiskLevel;
  requiresConfirmation: boolean;
  acceptedExtensions: string[];
  outputFormat: string;
  keywords: string[];
}

const PDF_EXTS = ['.pdf'];
const MEDIA_EXTS = ['.mp4', '.mkv', '.mov', '.webm', '.avi', '.flv', '.mp3', '.flac', '.wav', '.m4a', '.aac', '.opus'];

const HIGH_RISK_IDS = new Set([
  'redact',
  'delete-pages',
  'remove-blank-pages',
  'protect',
  'sanitize',
  'remove-metadata',
  'metadata-scrubber',
]);
const MODERATE_RISK_IDS = new Set([
  'compress', 'merge', 'split', 'rotate', 'reorder', 'watermark', 'page-numbers', 'edit', 'sign', 'ocr',
  'video-compressor', 'video-trimmer', 'video-merger', 'media-converter', 'audio-extractor',
]);
const LOCAL_FIRST_MEDIA_IDS = new Set(['thumbnail-extractor', 'video-trimmer', 'metadata-scrubber']);
const HYBRID_MEDIA_IDS = new Set(['media-converter', 'audio-extractor', 'subtitle-burner', 'audio-video-merger']);

function toSpec(tool: StudioToolMeta, suite: ToolSuiteDomain): RegisteredToolSpec {
  const id = tool.href.split('/').filter(Boolean).pop() || tool.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const riskLevel: ToolRiskLevel = HIGH_RISK_IDS.has(id)
    ? 'high'
    : MODERATE_RISK_IDS.has(id)
      ? 'moderate'
      : 'low';
  const executionTier: ExecutionTier =
    suite === 'pdf'
      ? 'tier0_local'
      : LOCAL_FIRST_MEDIA_IDS.has(id)
        ? 'tier0_local'
        : 'native_ffmpeg';
  const offlineCapable =
    suite === 'pdf' || LOCAL_FIRST_MEDIA_IDS.has(id) || HYBRID_MEDIA_IDS.has(id);

  return {
    id,
    href: tool.href,
    suite,
    plainTitle: tool.title,
    description: tool.description,
    category: tool.category,
    executionTier,
    offlineCapable,
    riskLevel,
    requiresConfirmation: riskLevel === 'high',
    acceptedExtensions:
      id === 'word-to-pdf'
        ? ['.docx']
        : id === 'powerpoint-to-pdf'
          ? ['.pptx', '.odp']
          : suite === 'image' || id === 'image-to-pdf' || id === 'make-pdf'
            ? ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.bmp', '.svg']
            : suite === 'video' || suite === 'audio'
              ? MEDIA_EXTS
              : PDF_EXTS,
    outputFormat:
      id === 'pdf-to-word'
        ? '.docx'
        : id === 'pdf-to-excel' || id === 'table-extract'
          ? '.xlsx / .csv'
          : id === 'pdf-to-markdown'
            ? '.md'
            : id === 'pdf-to-pptx'
              ? '.pptx'
              : id === 'pdf-to-jpg'
                ? '.jpg / .zip'
                : id === 'thumbnail-extractor'
                  ? '.png / .jpg'
                  : id === 'transcript-extractor' || id === 'speech-studio'
                    ? '.txt / .srt / .vtt'
                    : suite === 'audio' || id === 'audio-extractor' || id === 'audio-normalizer'
                      ? '.mp3 / .wav / .flac'
                      : suite === 'image'
                        ? '.webp / .png / .jpg'
                        : suite === 'utilities'
                          ? '.zip / .json / .svg'
                          : suite === 'video'
                            ? '.mp4 / .mkv'
                            : '.pdf',
    keywords: tool.keywords,
  };
}

export const UNIFIED_52_TOOL_REGISTRY: RegisteredToolSpec[] = [
  ...PDF_TOOLS_CATALOG.map((t) => toSpec(t, 'pdf')),
  ...PDF_EXTRA_CATALOG.map((t) => toSpec(t, 'pdf')),
  ...CREATOR_TOOLS_CATALOG.map((t) => toSpec(t, 'video')),
  ...AUDIO_TOOLS_CATALOG.map((t) => toSpec(t, 'audio')),
  ...AUDIO_SIGNALS_CATALOG.map((t) => toSpec(t, t.domain === 'video' ? 'video' : 'audio')),
  ...IMAGE_TOOLS_CATALOG.map((t) => toSpec(t, 'image')),
  ...IMAGE_EXTRA_CATALOG.map((t) => toSpec(t, 'image')),
  ...UTILITIES_TOOLS_CATALOG.map((t) => toSpec(t, 'utilities')),
  ...DATA_TOOLS_CATALOG.map((t) => toSpec(t, 'data')),
  ...DEV_TOOLS_CATALOG.map((t) => toSpec(t, 'dev')),
  ...DESIGN_TOOLS_CATALOG.map((t) => toSpec(t, 'design')),
  ...SOCIAL_TOOLS_CATALOG.map((t) => toSpec(t, 'social')),
  ...TEXT_TOOLS_CATALOG.map((t) => toSpec(t, 'text')),
  ...CALC_TOOLS_CATALOG.map((t) => toSpec(t, 'calculators')),
];

export function findToolInRegistry(queryOrHref: string): RegisteredToolSpec | undefined {
  const q = queryOrHref.trim().toLowerCase();
  if (!q) return undefined;
  return (
    UNIFIED_52_TOOL_REGISTRY.find((t) => t.href.toLowerCase() === q || t.id === q) ||
    UNIFIED_52_TOOL_REGISTRY.find(
      (t) => t.plainTitle.toLowerCase().includes(q) || t.keywords.some((k) => k.toLowerCase() === q)
    )
  );
}

export function getRegistryCount(): number {
  return ALL_STUDIO_TOOLS.length;
}
