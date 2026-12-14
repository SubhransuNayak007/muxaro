export interface SocialToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  panel: 'tweet-card' | 'image' | 'counter' | 'caption' | 'hashtags' | 'threads' | 'sticker' | 'og-meta';
  preset?: {
    width: number;
    height: number;
    label: string;
    safeMarginPct: number;
    circleAvatarGuide?: boolean;
  };
  keywords: string[];
}

export const SOCIAL_TOOL_SPECS: ReadonlyArray<SocialToolSpec> = [
  {
    slug: 'tweet-to-image',
    title: 'Tweet & Social Post to Image Converter',
    description:
      'Convert X, Threads, Substack, and Bluesky posts (or batch up to 6 URLs) into editable, watermark-free 3D cards in PNG, JPG, and WebP.',
    tag: 'Post to Image',
    panel: 'tweet-card',
    keywords: [
      'tweet to image',
      'twitter screenshot generator',
      'threads to image',
      'substack note image',
      'bluesky post image',
      'batch tweet to image',
      'zero watermark tweet card',
    ],
  },
  { slug: 'social-image-maker', title: 'Social Image Maker', description: 'Compose branded post cards and cover art with gradient backdrops and safe zones.', tag: 'Social Art', panel: 'image', preset: { width: 1200, height: 630, label: 'OG / Social Card (1200×630)', safeMarginPct: 8 }, keywords: ['social image maker'] },
  { slug: 'social-image-resizer', title: 'Social Image Resizer', description: 'Fit any photo into X, Instagram, LinkedIn or YouTube dimensions with safe areas.', tag: 'Resize', panel: 'image', preset: { width: 1080, height: 1080, label: 'Instagram Square (1080×1080)', safeMarginPct: 7 }, keywords: ['social image resizer'] },
  { slug: 'instagram-post-image', title: 'Instagram Post Maker (1080×1080)', description: 'Square 1080×1080 feed posts with crisp cropping and headline overlays.', tag: 'IG 1:1', panel: 'image', preset: { width: 1080, height: 1080, label: 'Instagram Post (1080×1080)', safeMarginPct: 7 }, keywords: ['instagram post'] },
  { slug: 'instagram-story-image', title: 'Instagram Story / Reel Cover (1080×1920)', description: 'Vertical 9:16 templates showing top/bottom HUD safe areas.', tag: 'IG 9:16', panel: 'image', preset: { width: 1080, height: 1920, label: 'Instagram Story (1080×1920)', safeMarginPct: 14 }, keywords: ['instagram story'] },
  { slug: 'x-post-image', title: 'X / Twitter Post Image (1600×900)', description: '16:9 timeline images sized to prevent unwanted feed cropping.', tag: 'X 16:9', panel: 'image', preset: { width: 1600, height: 900, label: 'X Post Image (1600×900)', safeMarginPct: 6 }, keywords: ['twitter post image'] },
  { slug: 'x-header-image', title: 'X / Twitter Profile Header (1500×500)', description: 'Banner artwork previewing the lower-left profile avatar overlap zone.', tag: 'X Header', panel: 'image', preset: { width: 1500, height: 500, label: 'X Profile Banner (1500×500)', safeMarginPct: 10, circleAvatarGuide: true }, keywords: ['twitter header'] },
  { slug: 'linkedin-post-image', title: 'LinkedIn Feed Image (1200×627)', description: 'Clean landscape images and article covers sized for LinkedIn.', tag: 'LinkedIn', panel: 'image', preset: { width: 1200, height: 627, label: 'LinkedIn Post (1200×627)', safeMarginPct: 7 }, keywords: ['linkedin post image'] },
  { slug: 'linkedin-banner-image', title: 'LinkedIn Profile Banner (1584×396)', description: 'Wide 4:1 profile headers with bottom-left headshot safe clearance.', tag: 'LI Banner', panel: 'image', preset: { width: 1584, height: 396, label: 'LinkedIn Banner (1584×396)', safeMarginPct: 10, circleAvatarGuide: true }, keywords: ['linkedin banner'] },
  { slug: 'youtube-thumbnail-image', title: 'YouTube Thumbnail Maker (1280×720)', description: 'High-contrast 720p thumbnails with bottom-right timestamp safe corner.', tag: 'YT Thumb', panel: 'image', preset: { width: 1280, height: 720, label: 'YouTube Thumbnail (1280×720)', safeMarginPct: 8 }, keywords: ['youtube thumbnail maker'] },
  { slug: 'youtube-banner-image', title: 'YouTube Channel Art (2560×1440)', description: 'Channel banner showing mobile, tablet, desktop and TV safe crop regions.', tag: 'YT Banner', panel: 'image', preset: { width: 2560, height: 1440, label: 'YouTube Channel Art (2560×1440)', safeMarginPct: 18 }, keywords: ['youtube banner'] },
  { slug: 'og-image-maker', title: 'Open Graph Image (1200×630)', description: 'Generate social share preview cards for blogs and SaaS landing pages.', tag: 'OG 1200×630', panel: 'image', preset: { width: 1200, height: 630, label: 'Open Graph Image (1200×630)', safeMarginPct: 9 }, keywords: ['og image generator'] },
  { slug: 'profile-picture-maker', title: 'Avatar & Profile Picture Maker', description: 'Export circular and square 800×800 avatars with subtle background ring.', tag: 'Avatar', panel: 'image', preset: { width: 800, height: 800, label: 'Avatar (800×800)', safeMarginPct: 10, circleAvatarGuide: true }, keywords: ['profile picture maker'] },
  { slug: 'social-character-counter', title: 'Multi-Platform Character Counter', description: 'Check live character budgets for X, Instagram, LinkedIn, TikTok, YouTube, Meta SEO and SMS.', tag: 'Char Limits', panel: 'counter', keywords: ['social character counter', 'tweet length'] },
  { slug: 'caption-formatter', title: 'Instagram & Social Caption Formatter', description: 'Preserve blank paragraph lines in Instagram captions and clean hashtags.', tag: 'Captions', panel: 'caption', keywords: ['caption formatter', 'instagram line breaks'] },
  { slug: 'line-break-formatter', title: 'Line Break Spacing Preserver', description: 'Insert invisible Braille space characters so social apps keep blank paragraphs.', tag: 'Line Breaks', panel: 'caption', keywords: ['line break formatter'] },
  { slug: 'hashtag-formatter', title: 'CamelCase #Hashtag Formatter', description: 'Turn keywords or phrases into deduplicated, accessible #CamelCase tags.', tag: '#Hashtags', panel: 'hashtags', keywords: ['hashtag formatter', 'camelcase hashtags'] },
  { slug: 'thread-splitter', title: 'Social Thread Splitter (1/N)', description: 'Split long posts at word boundaries into numbered X, Threads, Bluesky or Mastodon threads.', tag: 'Threads', panel: 'threads', keywords: ['thread splitter', 'x thread'] },
  { slug: 'sticker-maker', title: 'Die-Cut Sticker Maker (512×512 PNG)', description: 'Create transparent WhatsApp and Telegram die-cut PNG stickers with custom outline border, photo, and badge.', tag: 'Sticker 512', panel: 'sticker', keywords: ['sticker maker', 'whatsapp sticker', 'telegram sticker', 'die cut sticker'] },
  { slug: 'open-graph-meta-generator', title: 'Open Graph & Twitter Card Meta Builder', description: 'Build validated og:* and twitter:* HTML meta tags with live social link preview card.', tag: 'OG Meta Tags', panel: 'og-meta', keywords: ['open graph generator', 'twitter card meta', 'og meta tags'] },
];

export const SOCIAL_TOOL_SPEC_MAP: Record<string, SocialToolSpec> = Object.fromEntries(
  SOCIAL_TOOL_SPECS.map((s) => [s.slug, s])
);

export const PLATFORM_LIMITS: ReadonlyArray<{ platform: string; limit: number }> = [
  { platform: 'X (Free post)', limit: 280 },
  { platform: 'Bluesky', limit: 300 },
  { platform: 'Mastodon', limit: 500 },
  { platform: 'SMS Single', limit: 160 },
  { platform: 'SEO Meta Description', limit: 160 },
  { platform: 'YouTube Title', limit: 100 },
  { platform: 'Instagram Caption', limit: 2200 },
  { platform: 'TikTok Description', limit: 2200 },
  { platform: 'LinkedIn Post', limit: 3000 },
  { platform: 'YouTube Description', limit: 5000 },
];

export function evaluateSocialCharacterBudgets(text: string): {
  chars: number;
  words: number;
  statuses: { platform: string; limit: number; remaining: number; withinLimit: boolean }[];
} {
  const chars = Array.from(text).length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return {
    chars,
    words,
    statuses: PLATFORM_LIMITS.map((p) => ({
      platform: p.platform,
      limit: p.limit,
      remaining: p.limit - chars,
      withinLimit: chars <= p.limit,
    })),
  };
}

export function formatInstagramCaption(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      const trimmed = line.trimEnd();
      return trimmed.length === 0 ? '\u2800' : trimmed;
    })
    .join('\n');
}

export function formatCamelCaseHashtags(rawWords: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const lines = rawWords
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/^#+/, ''))
    .filter(Boolean);

  for (const phrase of lines) {
    const tokens = phrase.split(/\s+/).filter(Boolean);
    const camel = tokens
      .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
      .join('')
      .replace(/[^a-zA-Z0-9_]/g, '');
    if (!camel) continue;
    const tag = `#${camel}`;
    if (!seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      out.push(tag);
    }
  }
  return out;
}

export function splitIntoSocialThread(rawText: string, maxChars = 280): string[] {
  const words = rawText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const reserveSuffix = 8; // room for " (12/12)"
  const cap = Math.max(40, maxChars - reserveSuffix);

  const chunks: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= cap) {
      current += ` ${w}`;
    } else {
      chunks.push(current);
      current = w;
    }
  }
  if (current) chunks.push(current);
  if (chunks.length === 1) return chunks;
  return chunks.map((chunk, i) => `${chunk} (${i + 1}/${chunks.length})`);
}
