import type { DocumentLayoutIR } from './types';

export interface SmartSuggestionChip {
  id: string;
  label: string;
  description?: string;
  kind: 'tool-action' | 'prompt' | 'route' | 'ocr' | 'pick-file';
  actionId?: 'summarize' | 'hide-info' | 'tables' | 'mindmap' | 'audio';
  promptText?: string;
  href?: string;
}

export interface AttachedMediaMeta {
  width?: number;
  height?: number;
  isHdr?: boolean;
  durationSec?: number;
}

export function generateDynamicFileSuggestions(params: {
  file: File | null;
  isPdf: boolean;
  layout?: DocumentLayoutIR | null;
  mediaMeta?: AttachedMediaMeta | null;
  isEncryptedPdf?: boolean;
  pastedUrl?: string;
}): SmartSuggestionChip[] {
  const { file, isPdf, layout, mediaMeta, isEncryptedPdf, pastedUrl } = params;

  if (pastedUrl && /^https?:\/\//i.test(pastedUrl)) {
    return [
      {
        id: 'url-best',
        label: 'Download Highest Quality',
        description: 'Inspect stream manifests and save locally',
        kind: 'prompt',
        promptText: pastedUrl,
      },
      {
        id: 'url-audio',
        label: 'Extract Audio Track',
        description: 'Save clean MP3 or AAC from stream',
        kind: 'route',
        href: `/tools/audio-extractor?url=${encodeURIComponent(pastedUrl)}`,
      },
      {
        id: 'url-trim',
        label: 'Download & Trim Clip',
        description: 'Cut exact timestamps in FFmpeg',
        kind: 'route',
        href: `/tools/video-trimmer?url=${encodeURIComponent(pastedUrl)}`,
      },
      {
        id: 'url-sum',
        label: 'Extract Transcript & Notes',
        description: 'Pull captions and summarize key points',
        kind: 'route',
        href: `/tools/transcript-extractor?url=${encodeURIComponent(pastedUrl)}`,
      },
    ];
  }

  if (!file) {
    return [
      {
        id: 's-xl-pdf',
        label: 'Extract PDF to Excel',
        description: 'Turn PDF tables into an editable spreadsheet offline',
        kind: 'prompt',
        promptText: 'convert PDF to Excel',
      },
      {
        id: 's-zod',
        label: 'Generate TypeScript Types',
        description: 'Convert JSON payloads to clean Zod schemas offline',
        kind: 'prompt',
        promptText: '/zod {"id": 1, "workspace": "muxaro", "active": true}',
      },
      {
        id: 's-py',
        label: 'Run Python Analytics',
        description: 'Analyze numbers and plot charts offline on your device',
        kind: 'prompt',
        promptText: '```python\nimport statistics\ndata = [12, 18, 25, 31, 44]\nprint("Mean:", statistics.mean(data))\n```',
      },
      {
        id: 's-sec',
        label: 'Scan Keys & Secrets',
        description: 'Detect and hide API keys or tokens privately',
        kind: 'prompt',
        promptText: '/secrets AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      },
    ];
  }

  if (isPdf) {
    if (isEncryptedPdf) {
      return [
        {
          id: 'p-unlock',
          label: 'Unlock Password PDF',
          description: 'Remove open restrictions locally on your device',
          kind: 'route',
          href: '/tools/pdf/unlock?handoff=1',
        },
        {
          id: 'p-view',
          label: 'Open in Reader',
          description: 'Inspect pages and outline privately',
          kind: 'route',
          href: '/tools/pdf/view?handoff=1',
        },
      ];
    }

    if (layout && layout.scannedPages.length > 0) {
      return [
        {
          id: 'p-ocr',
          label: 'Make Searchable (OCR)',
          description: `Run Tesseract OCR on ${layout.scannedPages.length} scanned page(s)`,
          kind: 'ocr',
        },
        {
          id: 'p-compress',
          label: 'Compress PDF Size',
          description: 'Optimize embedded images without losing clarity',
          kind: 'prompt',
          promptText: 'compress balanced',
        },
        {
          id: 'p-hide',
          label: 'Detect & Redact PII',
          description: 'Scan emails, phones, and IDs for permanent blackout',
          kind: 'tool-action',
          actionId: 'hide-info',
        },
        {
          id: 'p-sum',
          label: 'Summarize Document',
          description: 'Generate page-cited executive bullets',
          kind: 'tool-action',
          actionId: 'summarize',
        },
      ];
    }

    if (file.size > 5 * 1024 * 1024) {
      return [
        {
          id: 'p-big-cmp',
          label: 'Compress Large PDF',
          description: 'Shrink PDF footprint cleanly in browser',
          kind: 'prompt',
          promptText: 'compress balanced',
        },
        {
          id: 'p-hide',
          label: 'Detect & Redact PII',
          description: 'Black out sensitive fields permanently',
          kind: 'tool-action',
          actionId: 'hide-info',
        },
        {
          id: 'p-tbl',
          label: 'Extract Tables to Excel',
          description: 'Export detected financial & data tables',
          kind: 'tool-action',
          actionId: 'tables',
        },
        {
          id: 'p-sum',
          label: 'Summarize Document',
          description: 'Generate page-cited key takeaways',
          kind: 'tool-action',
          actionId: 'summarize',
        },
      ];
    }

    return [
      {
        id: 'p-sum',
        label: 'Summarize with Citations',
        description: 'Key bullets grounded to exact page numbers',
        kind: 'tool-action',
        actionId: 'summarize',
      },
      {
        id: 'p-tbl',
        label: 'Extract Tables to Excel',
        description: 'Export structured grid to .xlsx or .csv',
        kind: 'tool-action',
        actionId: 'tables',
      },
      {
        id: 'p-hide',
        label: 'Detect & Redact PII',
        description: 'Find & black out sensitive personal data',
        kind: 'tool-action',
        actionId: 'hide-info',
      },
      {
        id: 'p-audio',
        label: 'Generate Audio Briefing',
        description: 'Create an offline spoken summary',
        kind: 'tool-action',
        actionId: 'audio',
      },
    ];
  }

  // Word / Markdown / Plain Text Documents (.docx, .doc, .txt, .md, .rtf, .pptx)
  if (/\.(docx?|odt|rtf|txt|md|pptx?)$/i.test(file.name)) {
    const isWord = /\.(docx?|odt|rtf)$/i.test(file.name);
    return [
      {
        id: 'd-to-pdf',
        label: isWord ? 'Convert Word to PDF' : 'Convert Document to PDF',
        description: 'Generate downloadable PDF right here in chat',
        kind: 'prompt',
        promptText: 'convert to pdf',
      },
      {
        id: 'd-cmp',
        label: 'Compress Document',
        description: 'Optimize package or convert to compressed PDF',
        kind: 'prompt',
        promptText: 'compress',
      },
      {
        id: 'd-sum',
        label: 'Summarize & Critique',
        description: 'Extract structure, strengths, and key facts',
        kind: 'prompt',
        promptText: `Summarize and critique ${file.name} with concrete improvements.`,
      },
      {
        id: 'd-sec',
        label: 'Scan for Secrets & PII',
        description: '/secrets · Check tokens, emails, or credentials',
        kind: 'prompt',
        promptText: '/secrets inspect attached document for sensitive keys or tokens',
      },
    ];
  }

  // Spreadsheets & Structured Data (.csv, .tsv, .xlsx, .json)
  if (/\.(csv|tsv|xlsx?|json)$/i.test(file.name)) {
    const isJson = /\.json$/i.test(file.name);
    return [
      isJson
        ? {
            id: 'data-zod',
            label: 'Generate Zod Schema',
            description: '/zod · Infer TypeScript + runtime validation',
            kind: 'prompt',
            promptText: '/zod',
          }
        : {
            id: 'data-sql',
            label: 'Open in CSV SQL Studio',
            description: 'Query, filter, and pivot rows visually',
            kind: 'route',
            href: '/tools/data/csv-studio?handoff=1',
          },
      {
        id: 'data-py',
        label: 'Analyze in Python',
        description: 'Summarize distributions, totals, and outliers',
        kind: 'prompt',
        promptText: `Analyze ${file.name} structure, row counts, and key metrics.`,
      },
      {
        id: 'data-sec',
        label: 'Scan Payload for Secrets',
        description: '/secrets · Audit keys, JWTs, or private fields',
        kind: 'prompt',
        promptText: '/secrets',
      },
      {
        id: 'data-pdf',
        label: 'Export Table Report PDF',
        description: 'Turn structured rows into formatted PDF',
        kind: 'route',
        href: '/tools/pdf/excel-to-pdf?handoff=1',
      },
    ];
  }

  // Images (.png, .jpg, .webp, .svg, .avif, .gif)
  if (/\.(png|jpe?g|webp|svg|avif|gif)$/i.test(file.name) || file.type.startsWith('image/')) {
    return [
      {
        id: 'i-cmp',
        label: 'Compress Image Footprint',
        description: 'Shrink file weight while keeping crisp detail',
        kind: 'route',
        href: '/tools/image/compress?handoff=1',
      },
      {
        id: 'i-bg',
        label: 'Remove Background',
        description: 'Run on-device subject cutout & transparent PNG',
        kind: 'route',
        href: '/tools/image/background-remove?handoff=1',
      },
      {
        id: 'i-conv',
        label: 'Convert Format (WebP / PNG)',
        description: 'Transcode dimensions and color profile locally',
        kind: 'route',
        href: '/tools/image/convert?handoff=1',
      },
      {
        id: 'i-pdf',
        label: 'Place Image into PDF',
        description: 'Package scan or figure into an A4 PDF',
        kind: 'route',
        href: '/tools/pdf/make-pdf?handoff=1',
      },
    ];
  }

  // Audio
  const isAudio = /\.(mp3|wav|flac|aac|m4a|opus|ogg)$/i.test(file.name) || file.type.startsWith('audio/');
  if (isAudio) {
    return [
      {
        id: 'a-norm',
        label: 'Normalize Loudness (-14 LUFS)',
        description: 'Balance peaks and loudness for streaming',
        kind: 'route',
        href: '/tools/audio-normalizer?handoff=1',
      },
      {
        id: 'a-trim',
        label: 'Trim Audio Waveform',
        description: 'Cut intro/outro cleanly without re-encoding',
        kind: 'route',
        href: '/tools/video-trimmer?handoff=1',
      },
      {
        id: 'a-conv',
        label: 'Convert Audio Format',
        description: 'Export MP3, WAV, FLAC, or AAC locally',
        kind: 'route',
        href: '/tools/media-converter?handoff=1',
      },
      {
        id: 'a-daw',
        label: 'Open in Audio DAW',
        description: 'Inspect 10-band EQ and vocal stem separation',
        kind: 'route',
        href: '/tools/audio-editor?handoff=1',
      },
    ];
  }

  const w = mediaMeta?.width || 0;
  if (w >= 3840) {
    const resTag = w >= 11520 ? '12K' : w >= 7680 ? '8K' : '4K';
    return [
      {
        id: 'v-trim',
        label: `Lossless ${resTag} Trim`,
        description: 'Zero-reencode keyframe cut via FFmpeg',
        kind: 'route',
        href: '/tools/video-trimmer?handoff=1',
      },
      {
        id: 'v-wa',
        label: 'Compress to 16 MB Cap',
        description: '2-pass target bitrate tuned for WhatsApp',
        kind: 'route',
        href: '/tools/video-compressor?mb=16&handoff=1',
      },
      {
        id: 'v-conv',
        label: 'Downscale / Transcode',
        description: 'Convert MKV, MOV, WebM, or MP4 locally',
        kind: 'route',
        href: '/tools/media-converter?handoff=1',
      },
      {
        id: 'v-aud',
        label: 'Extract Lossless Audio',
        description: 'Demux clean soundtrack from video container',
        kind: 'route',
        href: '/tools/audio-extractor?handoff=1',
      },
    ];
  }

  return [
    {
      id: 'v-wa',
      label: 'Compress Video (10 / 16 MB)',
      description: 'Hit exact Discord or WhatsApp upload limits',
      kind: 'route',
      href: '/tools/video-compressor?mb=16&handoff=1',
    },
    {
      id: 'v-trim',
      label: 'Lossless Video Trim',
      description: 'Cut segments without re-encoding pixels',
      kind: 'route',
      href: '/tools/video-trimmer?handoff=1',
    },
    {
      id: 'v-aud',
      label: 'Extract MP3 Audio',
      description: 'Separate soundtrack inside browser FFmpeg',
      kind: 'route',
      href: '/tools/audio-extractor?handoff=1',
    },
    {
      id: 'v-scrub',
      label: 'Scrub File Metadata',
      description: 'Strip EXIF, GPS, and encoder tags privately',
      kind: 'route',
      href: '/tools/metadata-scrubber?handoff=1',
    },
  ];
}

export function getPostTaskFollowUps(isPdfOutput: boolean, fileName?: string): SmartSuggestionChip[] {
  if (fileName && /\.(xlsx?|csv)$/i.test(fileName)) {
    return [
      { id: 'next-xl-pdf', label: 'Convert Excel to PDF', kind: 'route', href: '/tools/pdf/excel-to-pdf' },
      { id: 'next-csv-grid', label: 'Open CSV SQL Studio', kind: 'route', href: '/tools/data/csv-studio' },
    ];
  }
  if (isPdfOutput) {
    return [
      { id: 'next-view', label: 'Open in PDF Reader', kind: 'route', href: '/tools/pdf/view?handoff=1' },
      { id: 'next-cmp', label: 'Compress Output PDF', kind: 'route', href: '/tools/pdf/compress?handoff=1' },
    ];
  }
  return [];
}
