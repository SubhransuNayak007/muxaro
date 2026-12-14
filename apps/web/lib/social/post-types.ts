export type SocialPostPlatform = 'x' | 'threads' | 'substack' | 'bluesky' | 'mastodon' | 'web';

export type SocialVerifiedKind = 'none' | 'blue' | 'gold' | 'gray';

export type SocialCardTheme = 'light' | 'dim' | 'dark' | 'paper';

export type SocialAspectPresetId =
  | 'auto'
  | 'ig-square'
  | 'ig-portrait'
  | 'ig-story'
  | 'linkedin-post'
  | 'x-landscape'
  | 'og-card';

export interface SocialPostMetrics {
  replies: number;
  reposts: number;
  likes: number;
  bookmarks: number;
  views: number;
}

export interface QuotedSocialPost {
  authorName: string;
  authorHandle: string;
  verified: SocialVerifiedKind;
  body: string;
}

export interface SocialPostData {
  id: string;
  platform: SocialPostPlatform;
  sourceUrl?: string;
  authorName: string;
  authorHandle: string;
  verified: SocialVerifiedKind;
  avatarUrl?: string;
  subtitle?: string;
  replyingTo?: string;
  body: string;
  quotedPost?: QuotedSocialPost;
  timestamp: string;
  mediaUrl?: string;
  metrics: SocialPostMetrics;
  fetchSource?: 'syndication' | 'fxtwitter' | 'bsky-api' | 'substack-api' | 'opengraph' | 'manual';
  fetchWarning?: string;
}

export interface SocialAspectPreset {
  id: SocialAspectPresetId;
  label: string;
  platformLabel: string;
  width: number;
  height: number; // 0 means auto-fit vertically to post content
}

export interface SocialBackdropPreset {
  id: string;
  label: string;
  from: string;
  via?: string;
  to: string;
  accent?: string;
}

export interface SocialCardStyleConfig {
  theme: SocialCardTheme;
  aspect: SocialAspectPresetId;
  backdropId: string;
  customFrom: string;
  customTo: string;
  photoUrl?: string;
  photoOpacity: number;
  paddingPx: number;
  cardRadiusPx: number;
  cardOpacity: number;
  cardScale: number;
  tiltXDeg: number;
  tiltYDeg: number;
  shadowDepth: 'none' | 'soft' | 'floating';
  showPlatformIcon: boolean;
  showTimestamp: boolean;
  showMetrics: boolean;
  showVerified: boolean;
  showMedia: boolean;
  customFooter: string;
}

export const SOCIAL_ASPECT_PRESETS: ReadonlyArray<SocialAspectPreset> = [
  { id: 'auto', label: 'Auto Card Fit (1200w)', platformLabel: 'Universal', width: 1200, height: 0 },
  { id: 'ig-square', label: 'Instagram Square (1:1)', platformLabel: 'Instagram 1080×1080', width: 1080, height: 1080 },
  { id: 'ig-portrait', label: 'Instagram Feed (4:5)', platformLabel: 'Instagram 1080×1350', width: 1080, height: 1350 },
  { id: 'ig-story', label: 'Instagram Story / Reel (9:16)', platformLabel: 'Story 1080×1920', width: 1080, height: 1920 },
  { id: 'linkedin-post', label: 'LinkedIn Share (1200×627)', platformLabel: 'LinkedIn', width: 1200, height: 627 },
  { id: 'x-landscape', label: 'X / Twitter Card (16:9)', platformLabel: 'X 1600×900', width: 1600, height: 900 },
  { id: 'og-card', label: 'Open Graph / Substack (1200×630)', platformLabel: 'Blog OG', width: 1200, height: 630 },
];

export const SOCIAL_BACKDROP_PRESETS: ReadonlyArray<SocialBackdropPreset> = [
  { id: 'warm-linen', label: 'Warm Linen', from: '#f4ece1', via: '#ead9c3', to: '#dfccb3', accent: '#c95c2e' },
  { id: 'amber-dusk', label: 'Amber Dusk', from: '#ff8a4c', via: '#d9534f', to: '#1e1b24', accent: '#ffd3b6' },
  { id: 'nordic-slate', label: 'Nordic Slate', from: '#1e293b', via: '#334155', to: '#0f172a', accent: '#38bdf8' },
  { id: 'obsidian-mesh', label: 'Obsidian Silk', from: '#16171d', via: '#111217', to: '#09090c', accent: '#e4e4e7' },
  { id: 'emerald-aura', label: 'Forest Mint', from: '#064e3b', via: '#047857', to: '#022c22', accent: '#6ee7b7' },
  { id: 'paper-minimal', label: 'Clean Ivory', from: '#faf9f5', via: '#f5f2eb', to: '#ece7dc', accent: '#b45309' },
  { id: 'cobalt-studio', label: 'Cobalt Studio', from: '#1d4ed8', via: '#0369a1', to: '#0f172a', accent: '#7dd3fc' },
  { id: 'terracotta-clay', label: 'Terracotta', from: '#9a3412', via: '#c2410c', to: '#431407', accent: '#fed7aa' },
  { id: 'transparent', label: 'Transparent (PNG)', from: 'transparent', to: 'transparent' },
];

export const DEFAULT_STYLE_CONFIG: SocialCardStyleConfig = {
  theme: 'light',
  aspect: 'auto',
  backdropId: 'warm-linen',
  customFrom: '#1d4ed8',
  customTo: '#0f172a',
  photoOpacity: 0.9,
  paddingPx: 72,
  cardRadiusPx: 22,
  cardOpacity: 0.98,
  cardScale: 0.94,
  tiltXDeg: 0,
  tiltYDeg: 0,
  shadowDepth: 'floating',
  showPlatformIcon: true,
  showTimestamp: true,
  showMetrics: true,
  showVerified: true,
  showMedia: true,
  customFooter: '',
};

export function createDefaultPostData(overrides: Partial<SocialPostData> = {}): SocialPostData {
  return {
    id: overrides.id || `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    platform: overrides.platform || 'x',
    sourceUrl: overrides.sourceUrl || '',
    authorName: overrides.authorName ?? 'MUXARO Studio',
    authorHandle: overrides.authorHandle ?? '@muxaro',
    verified: overrides.verified ?? 'blue',
    avatarUrl: overrides.avatarUrl,
    subtitle: overrides.subtitle || '',
    replyingTo: overrides.replyingTo || '',
    body:
      overrides.body ??
      'Stop screenshotting browser tabs and fighting watermarks.\n\nPaste any X, Threads, Substack, or Bluesky link (or batch up to 6 posts), edit copy live, add 3D perspective + custom backgrounds, and export crisp Retina PNG, JPG, or WebP in one click.',
    quotedPost: overrides.quotedPost,
    timestamp: overrides.timestamp ?? '10:42 PM · Dec 7, 2026',
    mediaUrl: overrides.mediaUrl,
    metrics: {
      replies: overrides.metrics?.replies ?? 42,
      reposts: overrides.metrics?.reposts ?? 318,
      likes: overrides.metrics?.likes ?? 2840,
      bookmarks: overrides.metrics?.bookmarks ?? 694,
      views: overrides.metrics?.views ?? 148200,
    },
    fetchSource: overrides.fetchSource || 'manual',
    fetchWarning: overrides.fetchWarning,
  };
}

export function formatCompactMetric(n: number): string {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(num));
}
