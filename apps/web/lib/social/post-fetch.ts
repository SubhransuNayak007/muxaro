import { validateMediaUrl } from '../security-validator.ts';
import { assertSafePublicUrl } from '../ai/server/ssrf-guard.ts';
import {
  createDefaultPostData,
  type SocialPostData,
  type SocialPostPlatform,
  type SocialVerifiedKind,
} from './post-types.ts';

const FETCH_TIMEOUT_MS = 6500;
const MAX_HTML_BYTES = 1_500_000;
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

export function detectSocialPostPlatform(rawUrl: string): SocialPostPlatform {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (host.includes('twitter.com') || host.includes('x.com') || host.includes('fxtwitter.com') || host.includes('vxtwitter.com')) {
      return 'x';
    }
    if (host.includes('threads.net') || host.includes('threads.com')) return 'threads';
    if (host.includes('substack.com')) return 'substack';
    if (host.includes('bsky.app')) return 'bluesky';
    if (host.includes('mastodon.') || host.includes('fosstodon.') || host.includes('hachyderm.')) return 'mastodon';
  } catch {}
  return 'web';
}

export function extractTweetId(rawUrl: string): string | null {
  const m = rawUrl.match(/(?:status|statuses)\/(\d{1,25})/i);
  return m?.[1] || null;
}

export function parseBlueskyPostPath(rawUrl: string): { actor: string; rkey: string } | null {
  try {
    const u = new URL(rawUrl);
    if (!u.hostname.toLowerCase().includes('bsky.app')) return null;
    const m = u.pathname.match(/^\/profile\/([^/]+)\/post\/([^/?#]+)/i);
    if (!m) return null;
    return { actor: decodeURIComponent(m[1]), rkey: decodeURIComponent(m[2]) };
  } catch {
    return null;
  }
}

export function toCorsSafeMediaProxyUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return undefined;
  return `/api/v1/media/download?url=${encodeURIComponent(rawUrl)}&filename=social-asset.jpg`;
}

export function formatPostTimestamp(isoOrDateStr?: string | number): string {
  if (!isoOrDateStr) return '10:42 PM · Dec 7, 2026';
  const d = new Date(isoOrDateStr);
  if (Number.isNaN(d.getTime())) {
    return String(isoOrDateStr).slice(0, 48);
  }
  const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${timeStr} · ${dateStr}`;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function cleanTweetBodyText(rawText: string, hasMedia: boolean): string {
  let txt = decodeHtmlEntities(String(rawText || '').trim());
  if (hasMedia) {
    txt = txt.replace(/\s*https:\/\/t\.co\/[A-Za-z0-9]+$/i, '').trim();
  }
  return txt;
}

function mapTwitterVerified(user: any): SocialVerifiedKind {
  if (!user) return 'none';
  const vType = String(user.verified_type || user.verification?.type || '').toLowerCase();
  if (vType === 'business' || vType === 'gold') return 'gold';
  if (vType === 'government' || vType === 'gray') return 'gray';
  if (user.is_blue_verified || user.verified || user.verification?.verified) return 'blue';
  return 'none';
}

export function parseSyndicationTweetPayload(data: any, sourceUrl: string): SocialPostData | null {
  if (!data || !data.text) return null;
  const mediaUrlRaw =
    data.mediaDetails?.[0]?.media_url_https ||
    data.video?.poster ||
    data.photos?.[0]?.url ||
    undefined;
  const body = cleanTweetBodyText(String(data.text), Boolean(mediaUrlRaw));
  if (!body) return null;

  const user = data.user || {};
  const screenName = user.screen_name ? `@${String(user.screen_name).replace(/^@/, '')}` : '@user';
  const rawAvatar = typeof user.profile_image_url_https === 'string'
    ? user.profile_image_url_https.replace('_normal.', '_400x400.')
    : undefined;

  const q = data.quoted_tweet;
  const quotedPost = q?.text
    ? {
        authorName: String(q.user?.name || q.user?.screen_name || 'Quoted'),
        authorHandle: q.user?.screen_name ? `@${String(q.user.screen_name).replace(/^@/, '')}` : '@user',
        verified: mapTwitterVerified(q.user),
        body: cleanTweetBodyText(String(q.text), false),
      }
    : undefined;

  return createDefaultPostData({
    platform: 'x',
    sourceUrl,
    authorName: String(user.name || screenName.slice(1)),
    authorHandle: screenName,
    verified: mapTwitterVerified(user),
    avatarUrl: toCorsSafeMediaProxyUrl(rawAvatar),
    replyingTo: data.in_reply_to_screen_name
      ? `@${String(data.in_reply_to_screen_name).replace(/^@/, '')}`
      : undefined,
    body,
    quotedPost,
    timestamp: formatPostTimestamp(data.created_at),
    mediaUrl: toCorsSafeMediaProxyUrl(mediaUrlRaw),
    metrics: {
      replies: Number(data.conversation_count || data.reply_count || 0),
      reposts: Number(data.retweet_count || 0),
      likes: Number(data.favorite_count || 0),
      bookmarks: Number(data.bookmark_count || 0),
      views: Number(data.views?.count || 0),
    },
    fetchSource: 'syndication',
  });
}

export function parseFxTwitterPayload(fxData: any, sourceUrl: string): SocialPostData | null {
  const tweet = fxData?.tweet;
  if (!tweet || !(tweet.raw_text?.text || tweet.text)) return null;
  const mediaUrlRaw =
    tweet.media?.photos?.[0]?.url ||
    tweet.media?.videos?.[0]?.thumbnail_url ||
    tweet.media?.mosaic?.formats?.webp ||
    undefined;
  const rawBody = String(tweet.raw_text?.text || tweet.text);
  const body = cleanTweetBodyText(rawBody, Boolean(mediaUrlRaw));
  if (!body) return null;

  const author = tweet.author || {};
  const handle = author.screen_name ? `@${String(author.screen_name).replace(/^@/, '')}` : '@user';

  const q = tweet.quote;
  const quotedPost = q && (q.raw_text?.text || q.text)
    ? {
        authorName: String(q.author?.name || q.author?.screen_name || 'Quoted'),
        authorHandle: q.author?.screen_name ? `@${String(q.author.screen_name).replace(/^@/, '')}` : '@user',
        verified: mapTwitterVerified(q.author),
        body: cleanTweetBodyText(String(q.raw_text?.text || q.text), false),
      }
    : undefined;

  return createDefaultPostData({
    platform: 'x',
    sourceUrl,
    authorName: String(author.name || handle.slice(1)),
    authorHandle: handle,
    verified: mapTwitterVerified(author),
    avatarUrl: toCorsSafeMediaProxyUrl(
      typeof author.avatar_url === 'string' ? author.avatar_url.replace('_normal.', '_400x400.') : undefined
    ),
    replyingTo: tweet.replying_to ? `@${String(tweet.replying_to).replace(/^@/, '')}` : undefined,
    body,
    quotedPost,
    timestamp: formatPostTimestamp(tweet.created_timestamp ? tweet.created_timestamp * 1000 : tweet.created_at),
    mediaUrl: toCorsSafeMediaProxyUrl(mediaUrlRaw),
    metrics: {
      replies: Number(tweet.replies || 0),
      reposts: Number(tweet.retweets || 0),
      likes: Number(tweet.likes || 0),
      bookmarks: Number(tweet.bookmarks || 0),
      views: Number(tweet.views || 0),
    },
    fetchSource: 'fxtwitter',
  });
}

export function parseBlueskyPostPayload(bskyJson: any, sourceUrl: string): SocialPostData | null {
  const post = bskyJson?.thread?.post;
  if (!post?.record?.text) return null;

  const author = post.author || {};
  const embedImage =
    post.embed?.images?.[0]?.fullsize ||
    post.embed?.images?.[0]?.thumb ||
    post.embed?.media?.images?.[0]?.fullsize ||
    undefined;

  const qRec = post.embed?.record?.record || post.embed?.record;
  const quotedPost = qRec?.value?.text
    ? {
        authorName: String(qRec.author?.displayName || qRec.author?.handle || 'Bluesky'),
        authorHandle: qRec.author?.handle ? `@${String(qRec.author.handle).replace(/^@/, '')}` : '@bsky.social',
        verified: (qRec.author?.verification?.verifiedStatus === 'valid' ? 'blue' : 'none') as SocialVerifiedKind,
        body: String(qRec.value.text),
      }
    : undefined;

  return createDefaultPostData({
    platform: 'bluesky',
    sourceUrl,
    authorName: String(author.displayName || author.handle || 'Bluesky User'),
    authorHandle: author.handle ? `@${String(author.handle).replace(/^@/, '')}` : '@bsky.social',
    verified: author.verification?.verifiedStatus === 'valid' ? 'blue' : 'none',
    avatarUrl: toCorsSafeMediaProxyUrl(author.avatar),
    body: String(post.record.text),
    quotedPost,
    timestamp: formatPostTimestamp(post.record.createdAt || post.indexedAt),
    mediaUrl: toCorsSafeMediaProxyUrl(embedImage),
    metrics: {
      replies: Number(post.replyCount || 0),
      reposts: Number(post.repostCount || 0) + Number(post.quoteCount || 0),
      likes: Number(post.likeCount || 0),
      bookmarks: 0,
      views: 0,
    },
    fetchSource: 'bsky-api',
  });
}

function readMetaTag(html: string, names: string[]): string {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, 'i'),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, 'i'),
    ];
    for (const re of patterns) {
      const m = html.match(re);
      if (m?.[1]) return decodeHtmlEntities(m[1].trim());
    }
  }
  return '';
}

export function parseOpenGraphSocialHtml(html: string, sourceUrl: string, platform: SocialPostPlatform): SocialPostData | null {
  const ogTitle = readMetaTag(html, ['og:title', 'twitter:title']);
  const ogDesc = readMetaTag(html, ['og:description', 'twitter:description', 'description']);
  const ogImage = readMetaTag(html, ['og:image', 'twitter:image']);
  const authorMeta = readMetaTag(html, ['author', 'article:author']);
  const publishedTime = readMetaTag(html, ['article:published_time', 'og:updated_time']);
  const siteName = readMetaTag(html, ['og:site_name']);

  // Parse JSON-LD structured post data (helps Substack notes & articles capture exact author & date)
  let ldAuthor = '';
  let ldHeadline = '';
  let ldBody = '';
  let ldDate = '';
  const ldMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const item = Array.isArray(parsed) ? parsed[0] : parsed;
      if (!item || typeof item !== 'object') continue;
      if (item.author) {
        const aObj = Array.isArray(item.author) ? item.author[0] : item.author;
        if (typeof aObj?.name === 'string') ldAuthor = decodeHtmlEntities(aObj.name.trim());
      }
      if (typeof item.headline === 'string') ldHeadline = decodeHtmlEntities(item.headline.trim());
      if (typeof item.description === 'string' && item.description.length > ldBody.length) {
        ldBody = decodeHtmlEntities(item.description.trim());
      }
      if (typeof item.datePublished === 'string') ldDate = item.datePublished;
    } catch {}
  }

  if (!ogTitle && !ogDesc && !ldHeadline && !ldBody) return null;

  let authorName = ldAuthor || authorMeta || siteName || platform.toUpperCase();
  let authorHandle = '';
  let subtitle = '';
  let body = ogDesc || ldBody || ogTitle;

  if (platform === 'threads') {
    const m = ogTitle.match(/^(.+?)\s*\(@?([A-Za-z0-9_.]+)\)\s+on Threads/i);
    if (m) {
      authorName = m[1].trim();
      authorHandle = `@${m[2].replace(/^@/, '')}`;
    } else {
      const uHandle = sourceUrl.match(/threads\.(?:net|com)\/@([A-Za-z0-9_.]+)/i);
      if (uHandle) authorHandle = `@${uHandle[1]}`;
    }
    body = body.replace(/^[“"]|[”"]$/g, '').trim();
  } else if (platform === 'substack') {
    subtitle = (ldHeadline || ogTitle).replace(/\s*-\s*by\s+.+$/i, '').trim();
    const byMatch = ogTitle.match(/\s+by\s+(.+)$/i);
    if (!ldAuthor && !authorMeta && byMatch) authorName = byMatch[1].trim();
    const handleMatch = sourceUrl.match(/https?:\/\/([a-z0-9-]+)\.substack\.com/i);
    const noteHandle = sourceUrl.match(/substack\.com\/@([A-Za-z0-9_.-]+)/i);
    if (noteHandle) authorHandle = `@${noteHandle[1]}`;
    else if (handleMatch) authorHandle = `${handleMatch[1]}.substack.com`;
  } else if (platform === 'mastodon') {
    const m = ogTitle.match(/^(.+?)\s*\((@[^)]+)\)/);
    if (m) {
      authorName = m[1].trim();
      authorHandle = m[2].trim();
    }
  } else {
    subtitle = ldHeadline || ogTitle;
    try {
      authorHandle = new URL(sourceUrl).hostname.replace(/^www\./, '');
    } catch {}
  }

  return createDefaultPostData({
    platform,
    sourceUrl,
    authorName: authorName || 'Creator',
    authorHandle: authorHandle || '@creator',
    verified: 'none',
    subtitle,
    body,
    timestamp: formatPostTimestamp(ldDate || publishedTime || Date.now()),
    mediaUrl: toCorsSafeMediaProxyUrl(ogImage),
    metrics: { replies: 0, reposts: 0, likes: 0, bookmarks: 0, views: 0 },
    fetchSource: 'opengraph',
  });
}

async function fetchWithSafeRedirects(
  startUrl: string,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<Response> {
  let currentUrl = startUrl;
  for (let hop = 0; hop < 4; hop++) {
    await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error(`Redirect (${res.status}) missing location`);
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      return res;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }
  throw new Error('Too many upstream redirects');
}

async function readBoundedText(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_HTML_BYTES) {
        try {
          await reader.cancel();
        } catch {}
        chunks.push(value.slice(0, Math.max(0, MAX_HTML_BYTES - (total - value.byteLength))));
        break;
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

export async function fetchSocialPostByUrl(
  rawInput: string,
  signal?: AbortSignal
): Promise<SocialPostData> {
  const check = validateMediaUrl(rawInput);
  if (!check.valid) {
    throw new Error(check.error || 'Please provide a valid social post URL.');
  }
  const safeUrl = (await assertSafePublicUrl(check.normalizedUrl)).toString();
  const platform = detectSocialPostPlatform(safeUrl);

  // 1. X / Twitter — race keyless Syndicate + FxTwitter endpoints
  if (platform === 'x') {
    const tweetId = extractTweetId(safeUrl);
    if (tweetId) {
      const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
      const trySyndicate = async (): Promise<SocialPostData> => {
        const res = await fetchWithSafeRedirects(
          `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en&token=${token}`,
          { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
          signal
        );
        if (!res.ok) throw new Error(`Syndicate HTTP ${res.status}`);
        const json = await res.json();
        const parsed = parseSyndicationTweetPayload(json, safeUrl);
        if (!parsed) throw new Error('Empty Syndicate payload');
        return parsed;
      };

      const tryFxTwitter = async (): Promise<SocialPostData> => {
        const res = await fetchWithSafeRedirects(
          `https://api.fxtwitter.com/status/${tweetId}`,
          { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
          signal
        );
        if (!res.ok) throw new Error(`FxTwitter HTTP ${res.status}`);
        const json = await res.json();
        const parsed = parseFxTwitterPayload(json, safeUrl);
        if (!parsed) throw new Error('Empty FxTwitter payload');
        return parsed;
      };

      try {
        // Query FxTwitter & Syndicate in parallel so we get full views, bookmarks, quotes, and verified badge
        const [fxRes, synRes] = await Promise.allSettled([tryFxTwitter(), trySyndicate()]);
        if (fxRes.status === 'fulfilled') return fxRes.value;
        if (synRes.status === 'fulfilled') return synRes.value;
        throw new Error('Both X extractors unavailable');
      } catch {
        const handleMatch = safeUrl.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/status/i);
        return createDefaultPostData({
          platform: 'x',
          sourceUrl: safeUrl,
          authorName: handleMatch?.[1] || 'X Creator',
          authorHandle: handleMatch?.[1] ? `@${handleMatch[1]}` : '@creator',
          body: 'Paste or edit your X post copy right here. Live auto-import was temporarily rate-limited by upstream X endpoints.',
          fetchSource: 'manual',
          fetchWarning: 'Upstream X metadata was restricted; pre-filled editable template.',
        });
      }
    }
  }

  // 2. Bluesky — official public unauthenticated XRPC API
  if (platform === 'bluesky') {
    const bsky = parseBlueskyPostPath(safeUrl);
    if (bsky) {
      try {
        const atUri = `at://${bsky.actor}/app.bsky.feed.post/${bsky.rkey}`;
        const res = await fetchWithSafeRedirects(
          `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(atUri)}&depth=0`,
          { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
          signal
        );
        if (res.ok) {
          const json = await res.json();
          const parsed = parseBlueskyPostPayload(json, safeUrl);
          if (parsed) return parsed;
        }
      } catch {}
    }
  }

  // 3. Threads, Substack, Mastodon, and general Open Graph links
  try {
    const res = await fetchWithSafeRedirects(
      safeUrl,
      {
        'User-Agent': DEFAULT_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal
    );
    if (res.ok) {
      const html = await readBoundedText(res);
      const parsed = parseOpenGraphSocialHtml(html, safeUrl, platform);
      if (parsed) return parsed;
    }
  } catch {}

  // Graceful fallback with handle parsed from URL so editing works smoothly
  const handleMatch = safeUrl.match(/\/@([A-Za-z0-9_.]+)/);
  return createDefaultPostData({
    platform,
    sourceUrl: safeUrl,
    authorName: handleMatch?.[1] || 'Creator',
    authorHandle: handleMatch?.[1] ? `@${handleMatch[1]}` : '@creator',
    body: 'Could not auto-read protected text from this URL. Edit author, text, metrics, and styling below directly.',
    fetchSource: 'manual',
    fetchWarning: 'Site blocked unauthenticated scraping; loaded editable card.',
  });
}
