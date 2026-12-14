import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyArtisticPixelEffect,
  extractSignatureFromRgba,
  removeChromaKeyRgba,
  rgbaToAsciiArt,
  encodeIndexedFramesToGifBytes,
  IMAGE_EFFECT_LIST,
} from '../image/image-effects-extra.ts';
import {
  SOCIAL_TOOL_SPECS,
  evaluateSocialCharacterBudgets,
  formatInstagramCaption,
  formatCamelCaseHashtags,
  splitIntoSocialThread,
} from '../social/social-tools.ts';
import { formatCompactMetric } from '../social/post-types.ts';
import {
  detectSocialPostPlatform,
  extractTweetId,
  parseBlueskyPostPath,
  parseBlueskyPostPayload,
  parseFxTwitterPayload,
  parseOpenGraphSocialHtml,
  parseSyndicationTweetPayload,
} from '../social/post-fetch.ts';
import { tokenizeSocialParagraph, wrapTokenizedLines } from '../social/tweet-card-renderer.ts';

test('image-effects-extra: 26+ effects, signature extraction, chroma key, ASCII art & animated GIF89a', () => {
  assert.ok(IMAGE_EFFECT_LIST.length >= 26);

  const rgba = new Uint8ClampedArray([
    255, 0, 0, 255,
    10, 220, 20, 255, // pure green pixel
    250, 250, 250, 255, // bright paper pixel
    15, 15, 15, 255, // dark ink pixel
  ]);

  const inv = applyArtisticPixelEffect(rgba, 2, 2, 'invert', 1);
  assert.equal(inv[0], 0);
  assert.equal(inv[1], 255);

  const duotone = applyArtisticPixelEffect(rgba, 2, 2, 'duotone', 0.8);
  assert.notEqual(duotone[0], rgba[0]);

  const chroma = removeChromaKeyRgba(rgba, 'green', 50);
  assert.equal(chroma[7], 0); // green pixel removed
  assert.equal(chroma[3], 255); // red foreground preserved

  const sig = extractSignatureFromRgba(rgba, 180, '#000000');
  assert.equal(sig[11], 0); // bright white becomes transparent
  assert.ok(sig[15] > 200); // dark stroke stays opaque

  const ascii = rgbaToAsciiArt(rgba, 2, 2, 2);
  assert.ok(ascii.length >= 2);

  const gif = encodeIndexedFramesToGifBytes(
    [{ rgba, delayCs: 10 }, { rgba: inv, delayCs: 10 }],
    2,
    2
  );
  assert.equal(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
  assert.equal(gif[gif.length - 1], 0x3b);
});

test('social-tools: character budgets, IG blank-line preservation, CamelCase hashtags & 1/N thread split', () => {
  assert.ok(SOCIAL_TOOL_SPECS.length >= 19);
  const budgets = evaluateSocialCharacterBudgets('Short post for testing');
  assert.equal(budgets.statuses.find((s) => s.platform.startsWith('X'))?.withinLimit, true);

  const ig = formatInstagramCaption('Hook line\n\nSecond paragraph');
  assert.ok(ig.includes('\n\u2800\n'));

  const tags = formatCamelCaseHashtags('local pdf tools\nLocal PDF Tools, zero upload');
  assert.deepEqual(tags, ['#LocalPdfTools', '#ZeroUpload']);

  const longText = Array.from({ length: 65 }, (_, i) => `word${i}`).join(' ');
  const parts = splitIntoSocialThread(longText, 120);
  assert.ok(parts.length >= 3);
  assert.ok(parts[0].endsWith(`(1/${parts.length})`));
  assert.ok(parts.every((p) => p.length <= 120));
});

test('tweet-to-image parsers & tokenizer handle X, Threads, Substack, and Bluesky cleanly', () => {
  assert.ok(SOCIAL_TOOL_SPECS.some((s) => s.slug === 'tweet-to-image' && s.panel === 'tweet-card'));
  assert.equal(detectSocialPostPlatform('https://x.com/muxaro/status/189000111222'), 'x');
  assert.equal(detectSocialPostPlatform('https://www.threads.net/@user/post/C123'), 'threads');
  assert.equal(detectSocialPostPlatform('https://notes.substack.com/p/local-first'), 'substack');
  assert.equal(detectSocialPostPlatform('https://bsky.app/profile/alice.bsky.social/post/3kabc'), 'bluesky');

  assert.equal(extractTweetId('https://x.com/muxaro/status/189000111222?s=20'), '189000111222');
  assert.deepEqual(parseBlueskyPostPath('https://bsky.app/profile/alice.bsky.social/post/3kabc'), {
    actor: 'alice.bsky.social',
    rkey: '3kabc',
  });

  const syn = parseSyndicationTweetPayload(
    {
      text: 'Hello @world #buildinpublic https://t.co/abc123',
      created_at: '2026-12-07T10:00:00Z',
      favorite_count: 1450,
      conversation_count: 38,
      mediaDetails: [{ media_url_https: 'https://pbs.twimg.com/media/demo.jpg' }],
      user: { name: 'Alice Dev', screen_name: 'alicedev', is_blue_verified: true, profile_image_url_https: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg' },
    },
    'https://x.com/alicedev/status/1'
  );
  assert.equal(syn?.authorHandle, '@alicedev');
  assert.equal(syn?.verified, 'blue');
  assert.equal(syn?.body, 'Hello @world #buildinpublic');
  assert.ok(syn?.avatarUrl?.startsWith('/api/v1/media/download?url='));
  assert.equal(formatCompactMetric(syn?.metrics.likes || 0), '1.4K');

  const fx = parseFxTwitterPayload(
    {
      tweet: {
        text: 'FxTwitter text',
        replying_to: 'jack',
        likes: 99,
        retweets: 12,
        replies: 4,
        bookmarks: 15,
        views: 25000,
        author: { name: 'Bob', screen_name: 'bob', verification: { verified: true, type: 'business' } },
        quote: {
          text: 'Original quoted insight',
          author: { name: 'Jack', screen_name: 'jack', verification: { verified: true, type: 'individual' } },
        },
      },
    },
    'https://x.com/bob/status/2'
  );
  assert.equal(fx?.verified, 'gold');
  assert.equal(fx?.replyingTo, '@jack');
  assert.equal(fx?.metrics.bookmarks, 15);
  assert.equal(fx?.metrics.views, 25000);
  assert.equal(fx?.quotedPost?.authorHandle, '@jack');
  assert.equal(fx?.quotedPost?.verified, 'blue');

  const substackHtml =
    '<meta property="og:title" content="Deep Dive"><script type="application/ld+json">{"author":{"name":"Elena Vance"},"headline":"Local-First Architecture","description":"Zero server uploads."}</script>';
  const sub = parseOpenGraphSocialHtml(substackHtml, 'https://elena.substack.com/p/local-first', 'substack');
  assert.equal(sub?.authorName, 'Elena Vance');
  assert.equal(sub?.subtitle, 'Local-First Architecture');

  const bsky = parseBlueskyPostPayload(
    {
      thread: {
        post: {
          record: { text: 'AtProto native post', createdAt: '2026-12-07T09:00:00Z' },
          author: { displayName: 'Cara', handle: 'cara.bsky.social' },
          likeCount: 50,
          repostCount: 5,
          quoteCount: 2,
        },
      },
    },
    'https://bsky.app/profile/cara.bsky.social/post/1'
  );
  assert.equal(bsky?.platform, 'bluesky');
  assert.equal(bsky?.metrics.reposts, 7);

  const threadsOg = parseOpenGraphSocialHtml(
    '<meta property="og:title" content="Dan (@dan) on Threads"><meta property="og:description" content="Zero watermark post">',
    'https://www.threads.net/@dan/post/1',
    'threads'
  );
  assert.equal(threadsOg?.authorHandle, '@dan');
  assert.equal(threadsOg?.body, 'Zero watermark post');

  const toks = tokenizeSocialParagraph('Built with @muxaro #NoWatermark');
  assert.equal(toks.filter((t) => t.accent).length, 2);
  const lines = wrapTokenizedLines('one two three four five', 12, (s) => s.length);
  assert.ok(lines.length >= 2);
});
