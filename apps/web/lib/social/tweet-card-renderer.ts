import {
  formatCompactMetric,
  SOCIAL_ASPECT_PRESETS,
  SOCIAL_BACKDROP_PRESETS,
  type SocialCardStyleConfig,
  type SocialCardTheme,
  type SocialPostData,
  type SocialPostPlatform,
  type SocialVerifiedKind,
} from './post-types.ts';

export interface BodyToken {
  text: string;
  accent: boolean;
}

export function tokenizeSocialParagraph(line: string): BodyToken[] {
  const tokens: BodyToken[] = [];
  const regex = /(@[A-Za-z0-9_.]+|#[A-Za-z0-9_]+|https?:\/\/[^\s]+|[a-zA-Z0-9-]+\.[a-z]{2,}\/[^\s]*)/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(line)) !== null) {
    if (m.index > lastIdx) {
      tokens.push({ text: line.slice(lastIdx, m.index), accent: false });
    }
    tokens.push({ text: m[0], accent: true });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < line.length) {
    tokens.push({ text: line.slice(lastIdx), accent: false });
  }
  return tokens.length > 0 ? tokens : [{ text: '', accent: false }];
}

function splitWordRuns(text: string): Array<{ text: string; accent: boolean }> {
  const parts: Array<{ text: string; accent: boolean }> = [];
  for (const seg of tokenizeSocialParagraph(text)) {
    const pieces = seg.text.split(/(\s+)/).filter((p) => p.length > 0);
    for (const p of pieces) {
      parts.push({ text: p, accent: seg.accent });
    }
  }
  return parts;
}

export function wrapTokenizedLines(
  body: string,
  maxWidth: number,
  measureText: (str: string) => number
): BodyToken[][] {
  const paragraphs = String(body || '').replace(/\r\n/g, '\n').split('\n');
  const wrappedLines: BodyToken[][] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      wrappedLines.push([]);
      continue;
    }
    const runs = splitWordRuns(para);
    let currentLine: BodyToken[] = [];
    let currentWidth = 0;

    for (const run of runs) {
      const w = measureText(run.text);
      const isSpace = /^\s+$/.test(run.text);

      if (currentLine.length === 0 && isSpace) continue;

      if (currentWidth + w > maxWidth && currentLine.length > 0 && !isSpace) {
        wrappedLines.push(currentLine);
        currentLine = [{ text: run.text, accent: run.accent }];
        currentWidth = w;
      } else {
        currentLine.push({ text: run.text, accent: run.accent });
        currentWidth += w;
      }
    }
    if (currentLine.length > 0) {
      wrappedLines.push(currentLine);
    }
  }

  return wrappedLines;
}

interface ThemePalette {
  cardBgRgb: string;
  border: string;
  titleText: string;
  bodyText: string;
  mutedText: string;
  accentText: string;
  divider: string;
  pillBg: string;
}

const THEME_PALETTES: Record<SocialCardTheme, ThemePalette> = {
  light: {
    cardBgRgb: '255, 255, 255',
    border: 'rgba(15, 23, 42, 0.1)',
    titleText: '#0f172a',
    bodyText: '#1e293b',
    mutedText: '#64748b',
    accentText: '#1d9bf0',
    divider: 'rgba(15, 23, 42, 0.08)',
    pillBg: 'rgba(15, 23, 42, 0.05)',
  },
  dim: {
    cardBgRgb: '21, 32, 43',
    border: 'rgba(148, 163, 184, 0.22)',
    titleText: '#f8fafc',
    bodyText: '#e2e8f0',
    mutedText: '#8b98a5',
    accentText: '#38bdf8',
    divider: 'rgba(148, 163, 184, 0.16)',
    pillBg: 'rgba(255, 255, 255, 0.07)',
  },
  dark: {
    cardBgRgb: '10, 10, 12',
    border: 'rgba(255, 255, 255, 0.14)',
    titleText: '#fafafa',
    bodyText: '#e4e4e7',
    mutedText: '#71717a',
    accentText: '#38bdf8',
    divider: 'rgba(255, 255, 255, 0.1)',
    pillBg: 'rgba(255, 255, 255, 0.08)',
  },
  paper: {
    cardBgRgb: '251, 248, 241',
    border: 'rgba(120, 90, 58, 0.16)',
    titleText: '#231f1a',
    bodyText: '#322b23',
    mutedText: '#7a6f63',
    accentText: '#c95c2e',
    divider: 'rgba(120, 90, 58, 0.12)',
    pillBg: 'rgba(120, 90, 58, 0.07)',
  },
};

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadCorsSafeImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  const safeSrc =
    src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/')
      ? src
      : `/api/v1/media/download?url=${encodeURIComponent(src)}&filename=asset.jpg`;

  const existing = imageCache.get(safeSrc);
  if (existing) return existing;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = safeSrc;
  });
  imageCache.set(safeSrc, p);
  return p;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

function drawVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  kind: SocialVerifiedKind
) {
  if (kind === 'none') return;
  const fill = kind === 'gold' ? '#e2b719' : kind === 'gray' ? '#829aab' : '#1d9bf0';
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.42, cy + r * 0.02);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.34);
  ctx.lineTo(cx + r * 0.44, cy - r * 0.3);
  ctx.stroke();
  ctx.restore();
}

function drawPlatformBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  platform: SocialPostPlatform,
  palette: ThemePalette
) {
  ctx.save();
  if (platform === 'x') {
    ctx.fillStyle = palette.titleText;
    ctx.font = `700 ${Math.round(size * 0.92)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('𝕏', x, y);
  } else if (platform === 'substack') {
    const s = size * 0.72;
    const left = x - s;
    const top = y - s * 0.55;
    ctx.fillStyle = '#ff6719';
    ctx.fillRect(left, top, s, s * 0.16);
    ctx.fillRect(left, top + s * 0.26, s, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(left, top + s * 0.52);
    ctx.lineTo(left + s, top + s * 0.52);
    ctx.lineTo(left + s, top + s * 1.15);
    ctx.lineTo(left + s / 2, top + s * 0.88);
    ctx.lineTo(left, top + s * 1.15);
    ctx.closePath();
    ctx.fill();
  } else if (platform === 'bluesky') {
    ctx.fillStyle = '#0285ff';
    ctx.font = `700 ${Math.round(size * 0.65)}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('Bluesky', x, y);
  } else if (platform === 'threads') {
    ctx.fillStyle = palette.titleText;
    ctx.font = `700 ${Math.round(size * 0.85)}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('@', x, y);
  } else if (platform === 'mastodon') {
    ctx.fillStyle = '#6364ff';
    ctx.font = `700 ${Math.round(size * 0.65)}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('Mastodon', x, y);
  }
  ctx.restore();
}

export async function renderSocialPostCardToCanvas(
  post: SocialPostData,
  style: SocialCardStyleConfig,
  options: { targetCanvas?: HTMLCanvasElement; formatForOpaque?: boolean } = {}
): Promise<HTMLCanvasElement> {
  const palette = THEME_PALETTES[style.theme] || THEME_PALETTES.light;
  const preset =
    SOCIAL_ASPECT_PRESETS.find((p) => p.id === style.aspect) || SOCIAL_ASPECT_PRESETS[0];

  const [avatarImg, mediaImg, photoBgImg] = await Promise.all([
    loadCorsSafeImage(post.avatarUrl),
    style.showMedia && post.mediaUrl ? loadCorsSafeImage(post.mediaUrl) : Promise.resolve(null),
    style.backdropId === 'photo' && style.photoUrl ? loadCorsSafeImage(style.photoUrl) : Promise.resolve(null),
  ]);

  const outerWidth = preset.width;
  const padding = style.paddingPx;
  const availCardW = Math.max(460, Math.round((outerWidth - padding * 2) * style.cardScale));
  const cardWidth = Math.min(availCardW, 880);
  const innerPadX = Math.round(cardWidth * 0.068);
  const innerPadY = Math.round(cardWidth * 0.062);
  const contentWidth = cardWidth - innerPadX * 2;

  // Measurement context
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  const baseBodySize = Math.round(Math.max(20, Math.min(28, cardWidth * 0.032)));
  const bodyLineHeight = Math.round(baseBodySize * 1.44);
  const subtitleSize = Math.round(baseBodySize * 1.08);

  mCtx.font = `400 ${baseBodySize}px "Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif`;
  const wrappedLines = wrapTokenizedLines(post.body, contentWidth, (s) => mCtx.measureText(s).width);

  let subtitleLines: string[] = [];
  if (post.subtitle?.trim()) {
    mCtx.font = `700 ${subtitleSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
    subtitleLines = wrapTokenizedLines(post.subtitle, contentWidth, (s) => mCtx.measureText(s).width).map((toks) =>
      toks.map((t) => t.text).join('')
    );
  }

  const avatarSize = Math.round(cardWidth * 0.088);
  const headerH = avatarSize + 18;
  const replyLineSize = Math.round(baseBodySize * 0.68);
  const replyingH = post.replyingTo?.trim() ? Math.round(replyLineSize * 1.4) + 6 : 0;
  const subtitleH = subtitleLines.length > 0 ? subtitleLines.length * Math.round(subtitleSize * 1.32) + 14 : 0;
  const bodyH = Math.max(bodyLineHeight, wrappedLines.length * bodyLineHeight);

  // Quoted post measurement (optional nested quote card)
  const quoteFontSize = Math.round(baseBodySize * 0.8);
  const quoteLineH = Math.round(quoteFontSize * 1.36);
  const quotePad = 16;
  let quoteLines: BodyToken[][] = [];
  let quoteBoxH = 0;
  if (post.quotedPost?.body?.trim()) {
    mCtx.font = `400 ${quoteFontSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
    quoteLines = wrapTokenizedLines(
      post.quotedPost.body,
      contentWidth - quotePad * 2,
      (s) => mCtx.measureText(s).width
    ).slice(0, 6);
    quoteBoxH = quotePad * 2 + Math.round(quoteFontSize * 1.35) + 6 + quoteLines.length * quoteLineH;
  }
  const quotedH = quoteBoxH > 0 ? quoteBoxH + 16 : 0;

  let mediaH = 0;
  if (mediaImg && mediaImg.naturalWidth > 0 && mediaImg.naturalHeight > 0) {
    const ratio = mediaImg.naturalHeight / mediaImg.naturalWidth;
    mediaH = Math.min(Math.round(contentWidth * ratio), Math.round(cardWidth * 0.62)) + 20;
  }

  const timeH = style.showTimestamp && post.timestamp ? 42 : 10;
  const metricsH = style.showMetrics ? 54 : 0;
  const footerH = style.customFooter.trim() ? 32 : 0;

  const cardHeight = Math.round(
    innerPadY * 2 + headerH + replyingH + subtitleH + bodyH + quotedH + mediaH + timeH + metricsH + footerH
  );
  const outerHeight =
    preset.height > 0 ? preset.height : Math.max(cardHeight + padding * 2, 420);

  // If fixed aspect ratio (like LinkedIn 1200x627) is shorter than natural card height, compute fit scale
  const maxAllowedCardH = Math.max(220, outerHeight - padding * 1.4);
  const verticalFitScale = cardHeight > maxAllowedCardH ? maxAllowedCardH / cardHeight : 1;

  // Render high-res offscreen card canvas (2x crisp supersampling)
  const dpr = 2;
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = Math.round(cardWidth * dpr);
  cardCanvas.height = Math.round(cardHeight * dpr);
  const cCtx = cardCanvas.getContext('2d')!;
  cCtx.scale(dpr, dpr);

  // Card rounded surface
  cCtx.save();
  drawRoundedRectPath(cCtx, 0, 0, cardWidth, cardHeight, style.cardRadiusPx);
  cCtx.clip();
  cCtx.fillStyle = `rgba(${palette.cardBgRgb}, ${style.cardOpacity})`;
  cCtx.fillRect(0, 0, cardWidth, cardHeight);

  let cursorY = innerPadY;

  // Header: Avatar + Name + Verified + Handle + Platform Glyph
  const avatarX = innerPadX;
  const avatarY = cursorY;
  cCtx.save();
  cCtx.beginPath();
  cCtx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  cCtx.clip();
  if (avatarImg && avatarImg.naturalWidth > 0) {
    const sc = Math.max(avatarSize / avatarImg.naturalWidth, avatarSize / avatarImg.naturalHeight);
    const dw = avatarImg.naturalWidth * sc;
    const dh = avatarImg.naturalHeight * sc;
    cCtx.drawImage(
      avatarImg,
      avatarX + (avatarSize - dw) / 2,
      avatarY + (avatarSize - dh) / 2,
      dw,
      dh
    );
  } else {
    const gradAv = cCtx.createLinearGradient(avatarX, avatarY, avatarX + avatarSize, avatarY + avatarSize);
    gradAv.addColorStop(0, '#c95c2e');
    gradAv.addColorStop(1, '#1d4ed8');
    cCtx.fillStyle = gradAv;
    cCtx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
    const initials = (post.authorName || 'M')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('') || 'M';
    cCtx.fillStyle = '#ffffff';
    cCtx.font = `700 ${Math.round(avatarSize * 0.42)}px system-ui, sans-serif`;
    cCtx.textAlign = 'center';
    cCtx.textBaseline = 'middle';
    cCtx.fillText(initials, avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 1);
  }
  cCtx.restore();

  // Avatar subtle border
  cCtx.save();
  cCtx.strokeStyle = palette.border;
  cCtx.lineWidth = 1.5;
  cCtx.beginPath();
  cCtx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  cCtx.stroke();
  cCtx.restore();

  const textLeft = avatarX + avatarSize + 16;
  const nameSize = Math.round(baseBodySize * 0.88);
  const handleSize = Math.round(baseBodySize * 0.72);
  cCtx.fillStyle = palette.titleText;
  cCtx.font = `700 ${nameSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
  cCtx.textAlign = 'left';
  cCtx.textBaseline = 'top';
  const displayAuthor = post.authorName || 'Creator';
  cCtx.fillText(displayAuthor, textLeft, avatarY + 4);

  if (style.showVerified && post.verified !== 'none') {
    const nameW = cCtx.measureText(displayAuthor).width;
    const badgeR = Math.max(7, Math.round(nameSize * 0.43));
    drawVerifiedBadge(cCtx, textLeft + nameW + badgeR + 6, avatarY + 4 + nameSize * 0.52, badgeR, post.verified);
  }

  cCtx.fillStyle = palette.mutedText;
  cCtx.font = `400 ${handleSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
  cCtx.fillText(post.authorHandle || '@creator', textLeft, avatarY + nameSize + 8);

  if (style.showPlatformIcon) {
    drawPlatformBadge(
      cCtx,
      innerPadX + contentWidth,
      avatarY + avatarSize * 0.44,
      Math.round(avatarSize * 0.56),
      post.platform,
      palette
    );
  }

  cursorY += headerH;

  // Optional Replying-to tag
  if (post.replyingTo?.trim()) {
    cCtx.textBaseline = 'top';
    cCtx.font = `400 ${replyLineSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    cCtx.fillStyle = palette.mutedText;
    const prefix = 'Replying to ';
    cCtx.fillText(prefix, innerPadX, cursorY);
    const pw = cCtx.measureText(prefix).width;
    cCtx.fillStyle = palette.accentText;
    cCtx.fillText(post.replyingTo.trim(), innerPadX + pw, cursorY);
    cursorY += replyingH;
  }

  // Substack / article optional subtitle
  if (subtitleLines.length > 0) {
    cCtx.fillStyle = palette.titleText;
    cCtx.font = `700 ${subtitleSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
    cCtx.textBaseline = 'top';
    for (const sLine of subtitleLines) {
      cCtx.fillText(sLine, innerPadX, cursorY);
      cursorY += Math.round(subtitleSize * 1.32);
    }
    cursorY += 14;
  }

  // Body lines with hashtag/mention/URL highlighting
  cCtx.font = `400 ${baseBodySize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
  cCtx.textBaseline = 'top';
  for (const tokens of wrappedLines) {
    let runX = innerPadX;
    for (const tok of tokens) {
      cCtx.fillStyle = tok.accent ? palette.accentText : palette.bodyText;
      cCtx.fillText(tok.text, runX, cursorY);
      runX += cCtx.measureText(tok.text).width;
    }
    cursorY += bodyLineHeight;
  }

  // Optional nested Quoted Post container
  if (post.quotedPost && quoteBoxH > 0) {
    const qY = cursorY + 12;
    cCtx.save();
    drawRoundedRectPath(cCtx, innerPadX, qY, contentWidth, quoteBoxH, 14);
    cCtx.fillStyle = palette.pillBg;
    cCtx.fill();
    cCtx.strokeStyle = palette.border;
    cCtx.lineWidth = 1;
    cCtx.stroke();
    cCtx.restore();

    let qCurY = qY + quotePad;
    const qLeft = innerPadX + quotePad;
    cCtx.textBaseline = 'top';
    cCtx.fillStyle = palette.titleText;
    cCtx.font = `700 ${quoteFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const qName = post.quotedPost.authorName || 'Creator';
    cCtx.fillText(qName, qLeft, qCurY);
    let qMetaX = qLeft + cCtx.measureText(qName).width + 6;
    if (style.showVerified && post.quotedPost.verified !== 'none') {
      const qr = Math.max(5.5, Math.round(quoteFontSize * 0.36));
      drawVerifiedBadge(cCtx, qMetaX + qr, qCurY + quoteFontSize * 0.52, qr, post.quotedPost.verified);
      qMetaX += qr * 2 + 6;
    }
    cCtx.fillStyle = palette.mutedText;
    cCtx.font = `400 ${quoteFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    cCtx.fillText(post.quotedPost.authorHandle || '', qMetaX, qCurY);

    qCurY += Math.round(quoteFontSize * 1.35) + 6;
    for (const qTokens of quoteLines) {
      let rx = qLeft;
      for (const tok of qTokens) {
        cCtx.fillStyle = tok.accent ? palette.accentText : palette.bodyText;
        cCtx.fillText(tok.text, rx, qCurY);
        rx += cCtx.measureText(tok.text).width;
      }
      qCurY += quoteLineH;
    }
    cursorY += quotedH;
  }

  // Optional embedded image media
  if (mediaImg && mediaH > 0) {
    const boxY = cursorY + 14;
    const boxH = mediaH - 20;
    cCtx.save();
    drawRoundedRectPath(cCtx, innerPadX, boxY, contentWidth, boxH, 14);
    cCtx.clip();
    const sc = Math.max(contentWidth / mediaImg.naturalWidth, boxH / mediaImg.naturalHeight);
    const dw = mediaImg.naturalWidth * sc;
    const dh = mediaImg.naturalHeight * sc;
    cCtx.drawImage(mediaImg, innerPadX + (contentWidth - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
    cCtx.restore();

    cCtx.save();
    drawRoundedRectPath(cCtx, innerPadX, boxY, contentWidth, boxH, 14);
    cCtx.strokeStyle = palette.divider;
    cCtx.lineWidth = 1;
    cCtx.stroke();
    cCtx.restore();

    cursorY += mediaH;
  }

  // Timestamp row
  if (style.showTimestamp && post.timestamp) {
    cursorY += 12;
    cCtx.fillStyle = palette.mutedText;
    cCtx.font = `400 ${Math.round(baseBodySize * 0.68)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    cCtx.textBaseline = 'top';
    cCtx.fillText(post.timestamp, innerPadX, cursorY);
    cursorY += 30;
  } else {
    cursorY += 10;
  }

  // Divider + Metrics row
  if (style.showMetrics) {
    cCtx.fillStyle = palette.divider;
    cCtx.fillRect(innerPadX, cursorY, contentWidth, 1);
    cursorY += 16;

    const metricItems = [
      { label: 'Replies', val: post.metrics.replies },
      { label: 'Reposts', val: post.metrics.reposts },
      { label: 'Likes', val: post.metrics.likes },
      { label: 'Bookmarks', val: post.metrics.bookmarks },
      ...(post.metrics.views > 0 ? [{ label: 'Views', val: post.metrics.views }] : []),
    ];

    let mx = innerPadX;
    const metricSize = Math.round(baseBodySize * 0.68);
    cCtx.textBaseline = 'top';
    for (const item of metricItems) {
      const valText = formatCompactMetric(item.val);
      cCtx.fillStyle = palette.titleText;
      cCtx.font = `700 ${metricSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      cCtx.fillText(valText, mx, cursorY);
      mx += cCtx.measureText(valText).width + 5;

      cCtx.fillStyle = palette.mutedText;
      cCtx.font = `400 ${metricSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      cCtx.fillText(item.label, mx, cursorY);
      mx += cCtx.measureText(item.label).width + 20;
    }
    cursorY += 36;
  }

  // Optional user signature (no forced brand watermark)
  if (style.customFooter.trim()) {
    cCtx.fillStyle = palette.mutedText;
    cCtx.font = `500 ${Math.round(baseBodySize * 0.6)}px "JetBrains Mono", monospace`;
    cCtx.textBaseline = 'top';
    cCtx.fillText(style.customFooter.trim(), innerPadX, cursorY + 4);
  }
  cCtx.restore();

  // Outer card crisp border
  cCtx.save();
  drawRoundedRectPath(cCtx, 0.5, 0.5, cardWidth - 1, cardHeight - 1, style.cardRadiusPx);
  cCtx.strokeStyle = palette.border;
  cCtx.lineWidth = 1.25;
  cCtx.stroke();
  cCtx.restore();

  // Final output canvas at 2x Retina sharpness
  const outCanvas = options.targetCanvas || document.createElement('canvas');
  outCanvas.width = Math.round(outerWidth * dpr);
  outCanvas.height = Math.round(outerHeight * dpr);
  const oCtx = outCanvas.getContext('2d')!;
  oCtx.save();
  oCtx.scale(dpr, dpr);

  // Backdrop painting
  const presetBg = SOCIAL_BACKDROP_PRESETS.find((b) => b.id === style.backdropId);
  const isTransparent = style.backdropId === 'transparent' && !options.formatForOpaque;

  if (!isTransparent) {
    if (style.backdropId === 'transparent' && options.formatForOpaque) {
      oCtx.fillStyle = style.theme === 'dark' || style.theme === 'dim' ? '#0b0c10' : '#f4ece1';
      oCtx.fillRect(0, 0, outerWidth, outerHeight);
    } else if (style.backdropId === 'photo' && photoBgImg && photoBgImg.naturalWidth > 0) {
      oCtx.fillStyle = '#0f172a';
      oCtx.fillRect(0, 0, outerWidth, outerHeight);
      oCtx.save();
      oCtx.globalAlpha = style.photoOpacity;
      const sc = Math.max(outerWidth / photoBgImg.naturalWidth, outerHeight / photoBgImg.naturalHeight);
      const dw = photoBgImg.naturalWidth * sc;
      const dh = photoBgImg.naturalHeight * sc;
      oCtx.drawImage(photoBgImg, (outerWidth - dw) / 2, (outerHeight - dh) / 2, dw, dh);
      oCtx.restore();
    } else {
      const from = style.backdropId === 'custom' ? style.customFrom : presetBg?.from || '#f4ece1';
      const to = style.backdropId === 'custom' ? style.customTo : presetBg?.to || '#dfccb3';
      const grad = oCtx.createLinearGradient(0, 0, outerWidth, outerHeight);
      grad.addColorStop(0, from);
      if (style.backdropId !== 'custom' && presetBg?.via) {
        grad.addColorStop(0.5, presetBg.via);
      }
      grad.addColorStop(1, to);
      oCtx.fillStyle = grad;
      oCtx.fillRect(0, 0, outerWidth, outerHeight);

      // Soft ambient highlight
      const glow = oCtx.createRadialGradient(
        outerWidth * 0.25,
        outerHeight * 0.18,
        20,
        outerWidth * 0.5,
        outerHeight * 0.5,
        outerWidth * 0.78
      );
      glow.addColorStop(0, 'rgba(255,255,255,0.16)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      oCtx.fillStyle = glow;
      oCtx.fillRect(0, 0, outerWidth, outerHeight);
    }
  } else {
    oCtx.clearRect(0, 0, outerWidth, outerHeight);
  }

  // Place card centered with optional projective 3D tilt (BrandBird-style perspective!)
  const drawnW = cardWidth * verticalFitScale;
  const drawnH = cardHeight * verticalFitScale;
  const destX = (outerWidth - drawnW) / 2;
  const destY = (outerHeight - drawnH) / 2;

  oCtx.save();
  if (style.shadowDepth !== 'none') {
    oCtx.shadowColor = style.shadowDepth === 'floating' ? 'rgba(0, 0, 0, 0.32)' : 'rgba(0, 0, 0, 0.16)';
    oCtx.shadowBlur = style.shadowDepth === 'floating' ? 54 : 26;
    oCtx.shadowOffsetY = style.shadowDepth === 'floating' ? 24 : 10;
    oCtx.shadowOffsetX = Math.round(style.tiltYDeg * -1.2);
  }

  const has3DTilt = Math.abs(style.tiltXDeg) >= 0.5 || Math.abs(style.tiltYDeg) >= 0.5;
  if (!has3DTilt) {
    oCtx.drawImage(cardCanvas, destX, destY, drawnW, drawnH);
  } else {
    // True perspective warp via fine horizontal & vertical slice interpolation
    const slices = 72;
    const radY = (style.tiltYDeg * Math.PI) / 180;
    const radX = (style.tiltXDeg * Math.PI) / 180;
    const skewY = Math.sin(radX) * 0.18;
    const perspFactor = Math.sin(radY) * 0.22;

    // First draw shadow proxy silhouette cleanly so slices don't self-shadow each seam
    if (style.shadowDepth !== 'none') {
      oCtx.save();
      oCtx.fillStyle = `rgba(${palette.cardBgRgb}, 0.01)`;
      drawRoundedRectPath(oCtx, destX, destY, drawnW, drawnH, style.cardRadiusPx * verticalFitScale);
      oCtx.fill();
      oCtx.restore();
      oCtx.shadowColor = 'transparent';
    }

    const compW = drawnW * Math.cos(radY * 0.75);
    const leftOffset = (outerWidth - compW) / 2;
    const srcW = cardCanvas.width;
    const srcH = cardCanvas.height;

    for (let i = 0; i < slices; i++) {
      const t0 = i / slices;
      const t1 = (i + 1) / slices;
      const sx = t0 * srcW;
      const sw = (t1 - t0) * srcW;

      const midT = (t0 + t1) * 0.5 - 0.5; // -0.5 .. +0.5
      const sliceScaleH = (1 + midT * perspFactor) * (1 - Math.abs(Math.sin(radX)) * 0.12);
      const dx = leftOffset + t0 * compW;
      const dw = (t1 - t0) * compW + 0.75; // tiny subpixel overlap eliminates seam lines
      const dh = drawnH * sliceScaleH;
      const dy = destY + (drawnH - dh) / 2 + midT * drawnH * skewY;

      oCtx.drawImage(cardCanvas, sx, 0, sw, srcH, dx, dy, dw, dh);
    }
  }
  oCtx.restore();

  oCtx.restore();
  return outCanvas;
}

export async function exportSocialPostBlob(
  post: SocialPostData,
  style: SocialCardStyleConfig,
  format: 'png' | 'jpg' | 'webp' = 'png',
  quality = 0.94
): Promise<Blob> {
  const mime = format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  const canvas = await renderSocialPostCardToCanvas(post, style, {
    formatForOpaque: format === 'jpg',
  });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error(`Could not encode ${format.toUpperCase()} image.`));
        else resolve(blob);
      },
      mime,
      format === 'png' ? undefined : quality
    );
  });
}
