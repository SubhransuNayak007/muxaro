import { PDF_TOOLS_CATALOG } from './tools-catalog.ts';
import type { OpenedArtifact } from './opened-artifact.tsx';
import { detectFileSignature } from './utilities/utility-engine.ts';

export type SmartDropDomain =
  | 'pdf'
  | 'audio'
  | 'image'
  | 'video'
  | 'text'
  | 'data'
  | 'archive';

export interface SmartDropRoute {
  href: string;
  label: string;
  note: string;
}

export interface SmartDropClassification {
  file: File;
  domain: SmartDropDomain;
  artifactDomain: OpenedArtifact['domain'];
  detectedLabel: string;
  browseHref: string;
  browseLabel: string;
  routes: SmartDropRoute[];
}

function classifyByExtensionOrContent(
  name: string,
  mime: string,
  sampleText: string,
  magicLabel: string
): Omit<SmartDropClassification, 'file'> | null {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const trimmedText = sampleText.trim();

  if (ext === 'pdf' || mime === 'application/pdf' || magicLabel.startsWith('PDF Document')) {
    return {
      domain: 'pdf',
      artifactDomain: 'pdf',
      detectedLabel: 'PDF Document',
      browseHref: '/tools/pdf',
      browseLabel: `Browse all ${PDF_TOOLS_CATALOG.length} PDF tools`,
      routes: [
        { href: '/tools/pdf/compress?handoff=1', label: 'Compress PDF', note: 'Make the file smaller while keeping text sharp' },
        { href: '/tools/pdf/view?handoff=1', label: 'Read & Annotate', note: 'View pages, highlight, and add notes' },
        { href: '/tools/pdf/edit?handoff=1', label: 'Edit PDF', note: 'Edit text, cover lines, and adjust pages' },
        { href: '/tools/pdf/sign?handoff=1', label: 'Sign PDF', note: 'Draw, type, or place your signature' },
        { href: '/tools/pdf/redact?handoff=1', label: 'Hide Private Info', note: 'Permanently black out sensitive text' },
        { href: '/tools/pdf/ocr?handoff=1', label: 'Make Text Searchable', note: 'Extract or search text from scanned pages' },
        { href: '/tools/ats-checker', label: 'Resume Check', note: 'Check how cleanly your resume reads' },
      ],
    };
  }

  if (ext === 'docx') {
    return {
      domain: 'pdf',
      artifactDomain: 'document',
      detectedLabel: 'Word Document (.docx)',
      browseHref: '/tools/pdf',
      browseLabel: 'Browse PDF Studio',
      routes: [
        { href: '/tools/pdf/word-to-pdf?handoff=1', label: 'Word to PDF', note: 'Convert DOCX locally in browser' },
        { href: '/tools/ats-checker', label: 'ATS Resume Audit', note: 'Audit DOCX resume & JD match locally' },
      ],
    };
  }

  if (ext === 'pptx') {
    return {
      domain: 'pdf',
      artifactDomain: 'document',
      detectedLabel: 'Presentation (.pptx)',
      browseHref: '/tools/pdf',
      browseLabel: 'Browse PDF Studio',
      routes: [
        { href: '/tools/pdf/powerpoint-to-pdf?handoff=1', label: 'PowerPoint to PDF', note: 'Native aspect ratio slide export' },
      ],
    };
  }

  if (['xlsx', 'xls'].includes(ext)) {
    return {
      domain: 'pdf',
      artifactDomain: 'document',
      detectedLabel: 'Spreadsheet (.xlsx)',
      browseHref: '/tools/pdf/excel-to-pdf',
      browseLabel: 'Convert to PDF',
      routes: [
        { href: '/tools/pdf/excel-to-pdf?handoff=1', label: 'Excel to PDF', note: 'Format sheets into clean A4 tables' },
      ],
    };
  }

  if (ext === 'svg' || mime === 'image/svg+xml' || /^<svg[\s>]/i.test(trimmedText)) {
    return {
      domain: 'image',
      artifactDomain: 'image',
      detectedLabel: 'SVG Vector Graphic',
      browseHref: '/tools/image/image-to-svg',
      browseLabel: 'Open SVG & Image Studio',
      routes: [
        { href: '/tools/image/image-to-svg?handoff=1', label: 'SVG Optimizer', note: 'Clean markup and shrink SVG size' },
        { href: '/tools/image/convert?handoff=1', label: 'Convert Format', note: 'Export WebP, PNG, JPEG, or AVIF' },
      ],
    };
  }

  if (
    ['jpg', 'jpeg', 'png', 'webp', 'avif', 'bmp', 'gif'].includes(ext) ||
    mime.startsWith('image/') ||
    magicLabel.includes('Image')
  ) {
    return {
      domain: 'image',
      artifactDomain: 'image',
      detectedLabel: `${ext ? ext.toUpperCase() : 'Raster'} Image`,
      browseHref: '/tools/image',
      browseLabel: 'Open Image Studio',
      routes: [
        { href: '/tools/image/background-remove?handoff=1', label: 'Remove Background', note: 'Cut out your subject onto a clean or transparent backdrop' },
        { href: '/tools/image/compress?handoff=1', label: 'Compress Image', note: 'Make the image smaller for web or email' },
        { href: '/tools/image/resize?handoff=1', label: 'Resize & Crop', note: 'Set exact dimensions or social sizes' },
        { href: '/tools/image/exif?handoff=1', label: 'Remove Location & Camera Info', note: 'Clean private photo details before sharing' },
        { href: '/tools/pdf/image-to-pdf?handoff=1', label: 'Image to PDF', note: 'Save image as an A4 or Letter PDF' },
        { href: '/tools/utilities/productivity-suite?handoff=1', label: 'Scan QR Code', note: 'Read a QR code inside the image' },
      ],
    };
  }

  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg', 'opus'].includes(ext) ||
    magicLabel.includes('Audio')
  ) {
    return {
      domain: 'audio',
      artifactDomain: 'audio',
      detectedLabel: `${ext ? ext.toUpperCase() : 'Audio'} Recording`,
      browseHref: '/tools?section=audio',
      browseLabel: 'Open Audio Studio',
      routes: [
        { href: '/tools/audio/voice-denoise?handoff=1', label: 'Clean Voice Audio', note: 'Remove background hum and room noise' },
        { href: '/tools/audio-editor?handoff=1', label: 'Audio Editor', note: 'Trim, adjust sound, and export clean audio' },
        { href: '/tools/speech-studio?handoff=1', label: 'Audio to Text', note: 'Turn speech into transcripts and subtitles' },
        { href: '/tools/audio/stem-splitter?handoff=1', label: 'Separate Vocals & Music', note: 'Split voice from background instruments' },
        { href: '/tools/audio/podcast-master?handoff=1', label: 'Podcast Cleanup', note: 'Balance volume and add episode details' },
        { href: '/tools/media-converter?handoff=1', label: 'Convert Audio', note: 'Save as MP3, WAV, FLAC, or AAC' },
      ],
    };
  }

  if (
    mime.startsWith('video/') ||
    ['mp4', 'mkv', 'webm', 'mov', 'avi', 'flv', 'm4v'].includes(ext) ||
    magicLabel.includes('MP4') ||
    magicLabel.includes('WebM')
  ) {
    return {
      domain: 'video',
      artifactDomain: 'video',
      detectedLabel: `${ext ? ext.toUpperCase() : 'Video'} Media`,
      browseHref: '/tools?section=video',
      browseLabel: 'Browse Video Studio',
      routes: [
        { href: '/tools/video-compressor?handoff=1', label: 'Shrink Video (10 / 16 MB)', note: 'Fit Discord, WhatsApp, or email limits' },
        { href: '/tools/video-trimmer?handoff=1', label: 'Trim or Split Video', note: 'Cut out the part you want or split into short clips' },
        { href: '/tools/video-editor?handoff=1', label: 'Video Editor', note: 'Combine clips and add titles' },
        { href: '/tools/video-silence-remover?handoff=1', label: 'Remove Silent Pauses', note: 'Automatically cut quiet gaps' },
        { href: '/tools/video-crop-resize?handoff=1', label: 'Crop, Rotate & Resize', note: 'Rotate or resize to 1080p' },
        { href: '/tools/audio-extractor?handoff=1', label: 'Save Audio from Video', note: 'Extract MP3 or WAV sound' },
      ],
    };
  }

  if (ext === 'zip' || ext === 'gz' || magicLabel.startsWith('ZIP') || magicLabel.startsWith('GZIP')) {
    return {
      domain: 'archive',
      artifactDomain: 'document',
      detectedLabel: 'Compressed Archive',
      browseHref: '/tools/utilities/archive-suite',
      browseLabel: 'Open Safe Archive Inspector',
      routes: [
        { href: '/tools/utilities/archive-suite?handoff=1', label: 'Safe ZIP Extractor', note: 'Path-traversal & bomb guarded' },
        { href: '/tools/utilities/archive-suite?handoff=1', label: 'SHA-256 Checksum', note: 'Verify integrity & file signature' },
      ],
    };
  }

  const looksJson =
    ext === 'json' ||
    mime === 'application/json' ||
    ((trimmedText.startsWith('{') || trimmedText.startsWith('[')) && trimmedText.length > 2);
  const looksCsv = ext === 'csv' || ext === 'tsv' || mime === 'text/csv';
  const looksStructured =
    looksJson ||
    looksCsv ||
    ['yaml', 'yml', 'sql', 'xml', 'jwt'].includes(ext);

  if (looksStructured) {
    return {
      domain: 'data',
      artifactDomain: 'document',
      detectedLabel: looksJson ? 'JSON Data' : looksCsv ? 'CSV / Tabular Data' : `${ext.toUpperCase()} Structured Data`,
      browseHref: looksJson ? '/tools/data/json-studio' : looksCsv ? '/tools/data/csv-studio' : '/tools/utilities/dev-suite',
      browseLabel: looksJson ? 'Open JSON Studio' : looksCsv ? 'Open CSV Analytics Studio' : 'Open Developer & Data Suite',
      routes: [
        ...(looksJson
          ? [{ href: '/tools/data/json-studio?handoff=1', label: 'JSON Studio (Tree, Schema & YAML)', note: 'Format, query JSONPath, diff, and export CSV/TS' }]
          : []),
        ...(looksCsv
          ? [{ href: '/tools/data/csv-studio?handoff=1', label: 'CSV Studio & Charts', note: 'Profile columns, dedupe, and chart tabular data' }]
          : []),
        { href: '/tools/utilities/dev-suite?handoff=1', label: 'JSON / CSV / SQL Suite', note: 'Format, minify, convert, & regex test' },
        ...(looksCsv
          ? [{ href: '/tools/pdf/excel-to-pdf?handoff=1', label: 'CSV to PDF Table', note: 'Render landscape A4 table cleanly' }]
          : []),
        { href: '/tools/utilities/archive-suite?handoff=1', label: 'Inspect Hashes & Type', note: 'Compute SHA-256 / SHA-512 locally' },
      ],
    };
  }

  if (
    ['txt', 'md', 'markdown', 'log', 'html', 'htm', 'css', 'ts', 'tsx', 'js', 'py'].includes(ext) ||
    mime.startsWith('text/')
  ) {
    const isHtmlOrMd = ['md', 'markdown', 'html', 'htm', 'txt'].includes(ext);
    return {
      domain: 'text',
      artifactDomain: 'document',
      detectedLabel: `${ext ? ext.toUpperCase() : 'Text'} Document`,
      browseHref: isHtmlOrMd ? '/tools/text/markdown-editor' : '/tools/utilities/text-suite',
      browseLabel: isHtmlOrMd ? 'Open Markdown & Text Studio' : 'Open Text & Diff Studio',
      routes: [
        ...(isHtmlOrMd
          ? [{ href: '/tools/text/markdown-editor?handoff=1', label: 'Markdown Editor & Preview', note: 'Sanitized preview, TOC, & HTML export' }]
          : []),
        { href: '/tools/utilities/text-suite?handoff=1', label: 'Word Count, Case & Diff', note: 'Stats, clean duplicates, extract URLs' },
        ...(isHtmlOrMd
          ? [{ href: '/tools/pdf/html-to-pdf?handoff=1', label: 'HTML / Markdown to PDF', note: 'Render paginated A4 PDF locally' }]
          : []),
        { href: '/tools/utilities/dev-suite?handoff=1', label: 'Regex & Encode Suite', note: 'Base64, URL encode, and regex matches' },
      ],
    };
  }

  return null;
}

/**
 * Pure synchronous classifier for quick routing when File object bytes are not yet read.
 */
export function classifyFileSync(file: File): SmartDropClassification | null {
  const res = classifyByExtensionOrContent(file.name, file.type, '', '');
  return res ? { ...res, file } : null;
}

/**
 * Universal Drop classifier that sniffs both magic bytes and UTF-8 text header
 * locally in memory before selecting workflows.
 */
export async function inspectAndClassifyFile(file: File): Promise<SmartDropClassification | null> {
  const sync = classifyFileSync(file);
  if (sync) return sync;

  try {
    const slice = file.slice(0, 2048);
    const buf = await slice.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const magicLabel = detectFileSignature(u8);
    let sampleText = '';
    try {
      sampleText = new TextDecoder('utf-8', { fatal: false }).decode(u8);
    } catch {}
    const deep = classifyByExtensionOrContent(file.name, file.type, sampleText, magicLabel);
    if (deep) {
      return { ...deep, file };
    }
    return {
      file,
      domain: 'archive',
      artifactDomain: 'document',
      detectedLabel: magicLabel,
      browseHref: '/tools/utilities/archive-suite',
      browseLabel: 'Inspect File Binary & Checksums',
      routes: [
        { href: '/tools/utilities/archive-suite?handoff=1', label: 'Inspect Hash & Signature', note: magicLabel },
        { href: '/tools/utilities/archive-suite?handoff=1', label: 'Pack into Safe ZIP', note: 'Create compressed local archive' },
      ],
    };
  } catch {
    return null;
  }
}
