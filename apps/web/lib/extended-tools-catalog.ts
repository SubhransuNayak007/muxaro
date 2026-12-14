import { DATA_TOOL_SPECS } from './data/data-engine.ts';
import { DEV_TOOL_SPECS } from './dev/dev-catalog.ts';
import { DESIGN_TOOL_SPECS } from './design/design-catalog.ts';
import { SOCIAL_TOOL_SPECS } from './social/social-tools.ts';
import { TEXT_TOOL_SPECS } from './text/markdown-tools.ts';
import { CALC_TOOL_SPECS } from './calculators/calc-engines.ts';
import { SIGNAL_TOOL_SPECS } from './audio/signal-synth.ts';
import { EXTRA_IMAGE_TOOL_SPECS, IMAGE_STUDIO_PRESET_ALIASES } from './image/image-effects-extra.ts';
import { PDF_EXTRA_TOOL_SPECS } from './pdf/pdf-ext-catalog.ts';
import { BARCODE_QR_TOOL_SPECS } from './utilities/barcode-qr.ts';

export type ExtendedCatalogDomain =
  | 'video'
  | 'pdf'
  | 'audio'
  | 'image'
  | 'utilities'
  | 'data'
  | 'dev'
  | 'design'
  | 'social'
  | 'text'
  | 'calculators';

export interface ExtendedCatalogEntry {
  href: string;
  title: string;
  description: string;
  tag: string;
  domain: ExtendedCatalogDomain;
  modeBadge: 'Hybrid Local + Cloud' | 'Cloud 60m Auto-Delete' | 'Browser Local Zero Upload';
  tierBadge: 'Local Instant' | 'Hybrid' | 'Cloud FFmpeg';
  accentKind: 'indigo' | 'emerald' | 'amber' | 'violet';
  category: string;
  keywords: string[];
  audioCapable?: boolean;
}

function makeLocal(
  href: string,
  title: string,
  description: string,
  tag: string,
  domain: ExtendedCatalogDomain,
  accentKind: ExtendedCatalogEntry['accentKind'],
  category: string,
  keywords: string[],
  audioCapable?: boolean
): ExtendedCatalogEntry {
  return {
    href,
    title,
    description,
    tag,
    domain,
    modeBadge: 'Browser Local Zero Upload',
    tierBadge: 'Local Instant',
    accentKind,
    category,
    keywords: keywords.length >= 2 ? keywords : [title.toLowerCase(), tag.toLowerCase()],
    ...(audioCapable ? { audioCapable: true } : {}),
  };
}

export const DATA_TOOLS_CATALOG: ExtendedCatalogEntry[] = DATA_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/data/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    'data',
    'emerald',
    s.workspace === 'csv' ? 'CSV Analytics' : s.workspace === 'json' ? 'JSON & YAML' : 'Stats & Mock',
    [...s.keywords, 'data', 'csv', 'json']
  )
);

export const DEV_TOOLS_CATALOG: ExtendedCatalogEntry[] = DEV_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/dev/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    'dev',
    'indigo',
    s.panel === 'crypto' || s.panel === 'jwt' || s.panel === 'totp' || s.panel === 'keygen'
      ? 'Crypto & Keys'
      : s.panel === 'network' || s.panel === 'chmod' || s.panel === 'hexviewer' || s.panel === 'file-inspector' || s.panel === 'hw-ext'
        ? 'Network & Bytes'
        : 'HTTP & Code',
    [...s.keywords, 'developer', 'security']
  )
);

export const DESIGN_TOOLS_CATALOG: ExtendedCatalogEntry[] = DESIGN_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/design/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    'design',
    'violet',
    s.panel === 'screenshot' || s.panel === 'stitch' || s.panel === 'code-image'
      ? 'Mockups & Capture'
      : s.panel === 'favicon' || s.panel === 'sprite' || s.panel === 'svg'
        ? 'Icons & SVG'
        : 'Colors & CSS',
    [...s.keywords, 'design', 'css']
  )
);

export const SOCIAL_TOOLS_CATALOG: ExtendedCatalogEntry[] = SOCIAL_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/social/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    'social',
    'amber',
    s.panel === 'image' || s.panel === 'sticker' || s.panel === 'tweet-card'
      ? 'Banners & Thumbnails'
      : 'Captions & Threads',
    [...s.keywords, 'social']
  )
);

export const TEXT_TOOLS_CATALOG: ExtendedCatalogEntry[] = TEXT_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/text/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    'text',
    'emerald',
    s.panel === 'markdown' ? 'Markdown' : s.panel === 'fancy' ? 'Unicode Styles' : 'Text & Files',
    [...s.keywords, 'text', 'markdown']
  )
);

export const CALC_TOOLS_CATALOG: ExtendedCatalogEntry[] = CALC_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/calculators/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    'calculators',
    'amber',
    s.group === 'finance'
      ? 'Finance & Business'
      : s.group === 'marketing'
        ? 'Marketing KPIs'
        : s.group === 'scientific'
          ? 'Math & Scientific'
          : 'Time, Health & Random',
    [...s.keywords, 'calculator']
  )
);

export const AUDIO_SIGNALS_CATALOG: ExtendedCatalogEntry[] = SIGNAL_TOOL_SPECS.map((s) =>
  makeLocal(
    `/tools/audio/signals/${s.slug}`,
    s.title,
    s.description,
    s.tag,
    s.mode === 'video-sheet' ? 'video' : 'audio',
    'emerald',
    'Restoration & Master',
    [s.title.toLowerCase(), s.tag.toLowerCase(), 'wav', 'audio'],
    s.mode !== 'video-sheet'
  )
);

export const IMAGE_EXTRA_CATALOG: ExtendedCatalogEntry[] = [
  ...EXTRA_IMAGE_TOOL_SPECS.map((m) =>
    makeLocal(
      `/tools/image/effects/${m.slug}`,
      m.title,
      m.description,
      m.tag,
      'image',
      'violet',
      'Transform',
      [m.title.toLowerCase(), m.slug, 'image']
    )
  ),
  ...IMAGE_STUDIO_PRESET_ALIASES.map((a) =>
    makeLocal(
      `/tools/image/${a.slug}`,
      a.title,
      a.description,
      a.tag,
      'image',
      'violet',
      a.targetTool === 'compress' || a.targetTool === 'convert' || a.targetTool === 'batch' ? 'Optimize' : 'Transform',
      [a.title.toLowerCase(), a.slug, 'image']
    )
  ),
];

export const PDF_EXTRA_CATALOG: ExtendedCatalogEntry[] = PDF_EXTRA_TOOL_SPECS.map((p) =>
  makeLocal(
    `/tools/pdf/extra/${p.slug}`,
    p.title,
    p.description,
    p.tag,
    'pdf',
    'indigo',
    p.mode === 'business' ? 'Create' : 'Edit',
    [p.title.toLowerCase(), p.slug, 'pdf']
  )
);

export const UTILITY_EXTRA_CATALOG: ExtendedCatalogEntry[] = [
  ...BARCODE_QR_TOOL_SPECS.map((u) =>
    makeLocal(
      `/tools/utilities/extras/${u.slug}`,
      u.title,
      u.description,
      u.tag,
      'utilities',
      'emerald',
      'Barcodes & QR',
      [...u.keywords, 'barcode', 'qr', 'utility']
    )
  ),
  makeLocal(
    '/tools/resume-builder',
    'ATS Resume Builder & Exporter',
    'Build single-column ATS resumes locally with live JD keyword tailoring and vector PDF/DOCX/YAML export.',
    'Resume Studio',
    'utilities',
    'indigo',
    'Career & Documents',
    ['resume builder', 'cv maker', 'ats resume', 'pdf resume', 'docx resume', 'json resume']
  ),
  makeLocal(
    '/tools/ats-checker',
    'Multi-ATS Resume Checker',
    'Audit PDF/DOCX resumes locally across Workday, Greenhouse, Lever, Taleo, iCIMS, and SuccessFactors.',
    'ATS Audit',
    'utilities',
    'emerald',
    'Career & Documents',
    ['ats checker', 'resume scanner', 'job match', 'workday', 'greenhouse', 'resume score']
  ),
  makeLocal(
    '/tools/one-link',
    'One-Link Bio & Linktree Builder',
    'Build a zero-tracking Linktree micro-site from your resume with vCard download, QR code, and standalone HTML export.',
    'One-Link Bio',
    'utilities',
    'indigo',
    'Career & Documents',
    ['linktree', 'one link', 'bio link', 'vcard', 'qr profile', 'portfolio page']
  ),
];
