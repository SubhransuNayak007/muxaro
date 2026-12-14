import type { MetadataRoute } from 'next';
import { ALL_DOCS } from '@/content';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';
import { IMAGE_STUDIO_PRESET_ALIASES } from '@/lib/image/image-effects-extra';
import { ALTERNATIVE_SLUGS } from '@/lib/seo-alternatives';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-static';

const STATIC_CORE_PATHS: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
}> = [
  { path: '/', changeFrequency: 'daily', priority: 1.0 },
  { path: '/all-tools', changeFrequency: 'weekly', priority: 0.95 },
  { path: '/tools', changeFrequency: 'weekly', priority: 0.95 },
  { path: '/alternatives', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/ai', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/agents', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/downloads', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/pdf', changeFrequency: 'weekly', priority: 0.95 },
  { path: '/tools/image', changeFrequency: 'weekly', priority: 0.95 },
  { path: '/tools/utilities', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/tools/workflows', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/batch-centre', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/speech-studio', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/screen-recorder', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/gif-to-video', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/video-editor', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/tools/video-crop-resize', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/video-speed-reverse', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/video-silence-remover', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/tools/convert', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/docs', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/terms', changeFrequency: 'monthly', priority: 0.3 },
  { path: '/privacy', changeFrequency: 'monthly', priority: 0.3 },
  { path: '/dmca', changeFrequency: 'monthly', priority: 0.3 },
];

const CONVERT_SLUGS = [
  'youtube-to-mp3',
  'mkv-to-mp4',
  'webm-to-mp4',
  'youtube-to-flac',
  'youtube-to-wav',
  'mov-to-mp4',
  'vp9-to-h264',
  'av1-to-mp4',
  'ts-to-mp4',
  'm4a-to-mp3',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const buildDate = new Date();
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

  const pushPath = (
    rawPath: string,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
    priority: number,
    lastModified: Date = buildDate
  ) => {
    const clean = (rawPath || '').split('?')[0].split('#')[0].trim();
    if (!clean || !clean.startsWith('/')) return;
    if (seen.has(clean)) return;
    seen.add(clean);
    entries.push({
      url: clean === '/' ? `${siteUrl}/` : `${siteUrl}${clean}`,
      lastModified,
      changeFrequency,
      priority,
    });
  };

  for (const item of STATIC_CORE_PATHS) {
    pushPath(item.path, item.changeFrequency, item.priority);
  }

  for (const tool of ALL_STUDIO_TOOLS) {
    // Only canonical paths without query strings enter XML sitemap
    if (tool.href.includes('?')) continue;
    const priority =
      tool.domain === 'pdf' || tool.domain === 'video' || tool.domain === 'image' ? 0.85 : 0.8;
    pushPath(tool.href, 'weekly', priority);
  }

  for (const preset of IMAGE_STUDIO_PRESET_ALIASES) {
    pushPath(`/tools/image/${preset.slug}`, 'weekly', 0.8);
  }

  for (const slug of CONVERT_SLUGS) {
    pushPath(`/convert/${slug}`, 'weekly', 0.9);
  }

  for (const slug of ALTERNATIVE_SLUGS) {
    pushPath(`/alternatives/${slug}`, 'weekly', 0.85);
  }

  for (const doc of ALL_DOCS) {
    const docDate = doc.lastUpdated ? new Date(`${doc.lastUpdated}T00:00:00.000Z`) : buildDate;
    pushPath(`/docs/${doc.slug}`, 'monthly', 0.75, docDate);
  }

  return entries;
}
