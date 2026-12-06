export type WorkflowMediaType =
  | 'pdf'
  | 'image'
  | 'audio'
  | 'video'
  | 'markdown'
  | 'xlsx'
  | 'zip';

export interface WorkflowNodeSpec {
  id: string;
  title: string;
  description: string;
  inputTypes: WorkflowMediaType[];
  outputType: WorkflowMediaType;
}

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
  expectedOutputType: WorkflowMediaType | null;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  inputType: WorkflowMediaType;
  stepNodeIds: string[];
}

export const WORKFLOW_NODE_CATALOG: WorkflowNodeSpec[] = [
  {
    id: 'img_resize_1600',
    title: 'Resize Image (Max 1600px)',
    description: 'Downscales oversized photos cleanly preserving aspect ratio.',
    inputTypes: ['image'],
    outputType: 'image',
  },
  {
    id: 'img_strip_exif_webp',
    title: 'Strip EXIF & Convert to WebP',
    description: 'Removes camera GPS metadata and encodes high-efficiency WebP.',
    inputTypes: ['image'],
    outputType: 'image',
  },
  {
    id: 'img_to_pdf',
    title: 'Images to Single PDF',
    description: 'Combines processed images cleanly into one A4 PDF.',
    inputTypes: ['image'],
    outputType: 'pdf',
  },
  {
    id: 'pdf_compress_qpdf',
    title: 'Compress PDF (Balanced)',
    description: 'Optimizes streams via QPDF + compressed PDF pipeline.',
    inputTypes: ['pdf'],
    outputType: 'pdf',
  },
  {
    id: 'pdf_to_pdfa',
    title: 'Convert to PDF/A-2b Archive',
    description: 'Adds XMP ISO archival metadata and standard document compliance tags.',
    inputTypes: ['pdf'],
    outputType: 'pdf',
  },
  {
    id: 'pdf_to_markdown',
    title: 'Extract PDF to Markdown',
    description: 'Converts PDF layout headings, text, and paragraphs into .md.',
    inputTypes: ['pdf'],
    outputType: 'markdown',
  },
  {
    id: 'pdf_extract_excel',
    title: 'Extract PDF Tables to Excel (.xlsx)',
    description: 'Detects aligned columns and writes multi-sheet OOXML .xlsx.',
    inputTypes: ['pdf'],
    outputType: 'xlsx',
  },
  {
    id: 'vid_extract_audio',
    title: 'Extract Audio from Video (.wav)',
    description: 'Extracts audio stream to clean lossless PCM WAV.',
    inputTypes: ['video'],
    outputType: 'audio',
  },
  {
    id: 'vid_compress_mp4',
    title: 'Compress Video (.mp4)',
    description: 'Re-encodes video cleanly to balanced compact H.264 MP4.',
    inputTypes: ['video'],
    outputType: 'video',
  },
  {
    id: 'aud_denoise_normalize',
    title: 'Voice De-Noise & Normalize (-1 dB)',
    description: 'Applies 85 Hz rumble filter, 60 Hz notch, compressor, and peak normalize.',
    inputTypes: ['audio'],
    outputType: 'audio',
  },
  {
    id: 'aud_export_mp3',
    title: 'Encode Audio Master (.mp3)',
    description: 'Transcodes audio buffer cleanly to 192 kbps MP3.',
    inputTypes: ['audio'],
    outputType: 'audio',
  },
  {
    id: 'bundle_zip',
    title: 'Bundle Outputs as ZIP',
    description: 'Packages one or many workflow artifacts into a single .zip archive.',
    inputTypes: ['pdf', 'image', 'audio', 'video', 'markdown', 'xlsx'],
    outputType: 'zip',
  },
];

export const BUILTIN_WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'tpl-podcast-clean',
    name: 'Video / Audio -> Voice Clean -> Master MP3',
    description: 'Extracts audio from video (or takes audio directly), removes rumble/hum, normalizes peaks to -1 dB, and exports broadcast MP3.',
    inputType: 'video',
    stepNodeIds: ['vid_extract_audio', 'aud_denoise_normalize', 'aud_export_mp3'],
  },
  {
    id: 'tpl-audio-master-zip',
    name: 'Podcast Voice Clean & Package ZIP',
    description: 'Runs spoken-voice DSP cleanup, encodes 192 kbps MP3, and bundles into a shareable ZIP.',
    inputType: 'audio',
    stepNodeIds: ['aud_denoise_normalize', 'aud_export_mp3', 'bundle_zip'],
  },
  {
    id: 'tpl-web-image-pack',
    name: 'Web Image Optimizer + EXIF Strip + ZIP',
    description: 'Resizes images to <=1600px, strips EXIF/GPS telemetry, converts to WebP, and packages as ZIP.',
    inputType: 'image',
    stepNodeIds: ['img_resize_1600', 'img_strip_exif_webp', 'bundle_zip'],
  },
  {
    id: 'tpl-pdf-archive-md',
    name: 'PDF Compress + Export Markdown',
    description: 'Shrinks the PDF via QPDF compression and extracts structured Markdown notes.',
    inputType: 'pdf',
    stepNodeIds: ['pdf_compress_qpdf', 'pdf_to_markdown'],
  },
];

export function validateWorkflowChain(
  initialInput: WorkflowMediaType,
  stepNodeIds: string[]
): WorkflowValidationResult {
  const nodeMap = new Map(WORKFLOW_NODE_CATALOG.map((n) => [n.id, n]));
  const errors: string[] = [];

  if (stepNodeIds.length === 0) {
    return { valid: false, errors: ['Add at least 1 processing step.'], expectedOutputType: null };
  }

  let currentType: WorkflowMediaType = initialInput;
  for (let i = 0; i < stepNodeIds.length; i += 1) {
    const spec = nodeMap.get(stepNodeIds[i]);
    if (!spec) {
      errors.push(`Step ${i + 1}: unknown node id "${stepNodeIds[i]}".`);
      continue;
    }
    if (!spec.inputTypes.includes(currentType)) {
      errors.push(
        `Step ${i + 1} (${spec.title}) expects [${spec.inputTypes.join(' | ')}], but step ${i === 0 ? 'input' : i} outputs "${currentType}".`
      );
    }
    currentType = spec.outputType;
  }

  return {
    valid: errors.length === 0,
    errors,
    expectedOutputType: currentType,
  };
}
