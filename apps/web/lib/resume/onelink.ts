import type {
  MuxaroResume,
  OneLinkBlock,
  OneLinkConfig,
  OneLinkSocialItem,
  OneLinkThemeId,
  ResumeLinkItem,
} from './types.ts';

export function escapeHtml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeUrlHref(raw: string): string {
  const s = (raw || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!s) return '#';
  if (/^(?:javascript|vbscript|data|file):/i.test(s.replace(/\s+/g, ''))) return '#';
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(s)) return s;
  if (s.includes('@') && !s.includes('/')) return `mailto:${s}`;
  return `https://${s}`;
}

export function appendUtmParams(
  rawUrl: string,
  utm: { source?: string; medium?: string; campaign?: string }
): string {
  const href = normalizeUrlHref(rawUrl);
  if (!href.startsWith('http')) return href;
  try {
    const u = new URL(href);
    if (utm.source?.trim()) u.searchParams.set('utm_source', utm.source.trim());
    if (utm.medium?.trim()) u.searchParams.set('utm_medium', utm.medium.trim());
    if (utm.campaign?.trim()) u.searchParams.set('utm_campaign', utm.campaign.trim());
    return u.toString();
  } catch {
    return href;
  }
}

export function extractYouTubeId(url: string): string | null {
  const s = (url || '').trim();
  const m = s.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return m ? m[1] : null;
}

export function extractSpotifyEmbedPath(url: string): string | null {
  const m = (url || '').trim().match(/open\.spotify\.com\/(track|album|playlist|episode|show)\/([a-zA-Z0-9]+)/i);
  return m ? `${m[1].toLowerCase()}/${m[2]}` : null;
}

/**
 * UTF-8 safe Base64URL encoder/decoder for serverless zero-database public links.
 */
export function encodeOneLinkPayload(cfg: OneLinkConfig): string {
  const json = JSON.stringify(cfg);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 =
    typeof btoa === 'function'
      ? btoa(bin)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeOneLinkPayload(encoded: string): OneLinkConfig | null {
  try {
    const clean = (encoded || '').replace(/^#?p=/, '').trim();
    if (!clean) return null;
    const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
    const b64 = clean.replace(/-/g, '+').replace(/_/g, '/') + pad;
    let bytes: Uint8Array;
    if (typeof atob === 'function') {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<OneLinkConfig>;
    if (!parsed || typeof parsed !== 'object' || !parsed.displayName) return null;
    return {
      handle: parsed.handle || '@creator',
      displayName: parsed.displayName,
      bio: parsed.bio || '',
      theme: parsed.theme || 'obsidian',
      accentColor: parsed.accentColor || '#1E4ED8',
      layoutMode: parsed.layoutMode || 'bento',
      fontStyle: parsed.fontStyle || 'sans',
      buttonShape: parsed.buttonShape || 'rounded',
      buttonFill: parsed.buttonFill || 'glass',
      bgPattern: parsed.bgPattern || 'dots',
      enableSearchBar: Boolean(parsed.enableSearchBar),
      showMediaKitMetrics: parsed.showMediaKitMetrics ?? true,
      showAvailabilityBadge: parsed.showAvailabilityBadge ?? true,
      availabilityText: parsed.availabilityText || '',
      showVcardButton: parsed.showVcardButton ?? true,
      showTopSkills: parsed.showTopSkills ?? true,
      showHighlights: parsed.showHighlights ?? true,
      publicSiteUrl: parsed.publicSiteUrl || '',
      location: parsed.location || '',
      email: parsed.email || '',
      phone: parsed.phone || '',
      skillsList: Array.isArray(parsed.skillsList) ? parsed.skillsList : [],
      highlightsList: Array.isArray(parsed.highlightsList) ? parsed.highlightsList : [],
      links: Array.isArray(parsed.links) ? parsed.links : [],
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      socials: Array.isArray(parsed.socials) ? parsed.socials : [],
      cardTheme: parsed.cardTheme || 'dark-glass',
    };
  } catch {
    return null;
  }
}

export function buildOneLinkFromResume(
  resume: MuxaroResume,
  existing?: Partial<OneLinkConfig>
): OneLinkConfig {
  const p = resume.profile;
  const slug =
    (p.name || 'profile')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 28) || 'profile';

  const derivedLinks: ResumeLinkItem[] = [];
  const derivedBlocks: OneLinkBlock[] = [];
  const derivedSocials: OneLinkSocialItem[] = [];
  const seen = new Set<string>();

  const pushLink = (
    id: string,
    label: string,
    url: string,
    badge?: string,
    highlighted?: boolean,
    subtitle?: string,
    span: 'half' | 'full' = 'full'
  ) => {
    const clean = (url || '').trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    derivedLinks.push({ id, label, url: clean, badge, highlighted });
    derivedBlocks.push({
      id: `blk-${id}`,
      type: 'link',
      title: label,
      subtitle,
      url: clean,
      badge,
      highlighted,
      span,
    });
  };

  if (p.url) {
    pushLink('lnk-main', 'Portfolio & Work', p.url, 'Featured', true, 'Explore projects and case studies', 'full');
    derivedSocials.push({ id: 'soc-web', network: 'website', url: p.url });
  }
  if (p.linkedin) {
    pushLink('lnk-li', 'LinkedIn Profile', p.linkedin, 'Network', false, 'Career timeline & recommendations', 'half');
    derivedSocials.push({ id: 'soc-li', network: 'linkedin', url: p.linkedin });
  }
  if (p.github) {
    pushLink('lnk-gh', 'GitHub Open Source', p.github, 'Code', false, 'Repositories & commits', 'half');
    derivedSocials.push({ id: 'soc-gh', network: 'github', url: p.github });
  }
  if (p.email) {
    pushLink('lnk-em', 'Email Me Directly', `mailto:${p.email}`, 'Direct', false, p.email, 'half');
    derivedSocials.push({ id: 'soc-em', network: 'email', url: `mailto:${p.email}` });
  }
  for (const pr of resume.projects.filter((x) => !x.disabled)) {
    if (pr.url) {
      pushLink(
        `lnk-${pr.id}`,
        pr.name || 'Project',
        pr.url,
        'Project',
        false,
        pr.techStack || pr.bullets[0]?.slice(0, 72) || '',
        'half'
      );
    }
  }
  for (const custom of p.links || []) {
    pushLink(custom.id, custom.label || 'Link', custom.url, custom.badge, custom.highlighted, undefined, 'half');
  }

  // Add Beacons-grade starter metric & booking blocks derived cleanly from real resume data
  const activeExpCount = resume.experience.filter((e) => !e.disabled).length;
  const totalSkillsCount = resume.skills.reduce((s, g) => s + g.items.length, 0);
  if (activeExpCount > 0) {
    derivedBlocks.push({
      id: 'blk-met-1',
      type: 'metric',
      title: 'Roles Delivered',
      metricValue: `${activeExpCount}+`,
      subtitle: resume.experience[0]?.company || 'Production teams',
      span: 'half',
    });
  }
  if (totalSkillsCount > 0) {
    derivedBlocks.push({
      id: 'blk-met-2',
      type: 'metric',
      title: 'Core Stack Skills',
      metricValue: `${totalSkillsCount}`,
      subtitle: resume.skills[0]?.items.slice(0, 3).join(', ') || 'Verified stack',
      span: 'half',
    });
  }

  const skillsList = resume.skills.flatMap((s) => s.items).slice(0, 12);
  const highlightsList = resume.experience
    .filter((e) => !e.disabled)
    .flatMap((e) => e.bullets.slice(0, 2))
    .filter(Boolean)
    .slice(0, 4);

  return {
    handle: existing?.handle ?? `@${slug}`,
    displayName: existing?.displayName ?? (p.name || 'Your Name'),
    bio: existing?.bio ?? (p.headline || p.summary?.slice(0, 140) || ''),
    theme: existing?.theme ?? 'obsidian',
    accentColor: existing?.accentColor ?? resume.settings.accentColor ?? '#1E4ED8',
    layoutMode: existing?.layoutMode ?? 'bento',
    fontStyle: existing?.fontStyle ?? 'sans',
    buttonShape: existing?.buttonShape ?? 'rounded',
    buttonFill: existing?.buttonFill ?? 'glass',
    bgPattern: existing?.bgPattern ?? 'dots',
    enableSearchBar: existing?.enableSearchBar ?? false,
    showMediaKitMetrics: existing?.showMediaKitMetrics ?? true,
    showAvailabilityBadge: existing?.showAvailabilityBadge ?? true,
    availabilityText: existing?.availabilityText ?? 'Open to new opportunities & collabs',
    showVcardButton: existing?.showVcardButton ?? true,
    showTopSkills: existing?.showTopSkills ?? true,
    showHighlights: existing?.showHighlights ?? true,
    publicSiteUrl:
      existing?.publicSiteUrl ??
      (p.url ? normalizeUrlHref(p.url) : 'https://muxaro.vercel.app/tools/one-link'),
    location: existing?.location ?? p.location,
    email: existing?.email ?? p.email,
    phone: existing?.phone ?? p.phone,
    skillsList: existing?.skillsList?.length ? existing.skillsList : skillsList,
    highlightsList: existing?.highlightsList?.length ? existing.highlightsList : highlightsList,
    links: existing?.links?.length ? existing.links : derivedLinks,
    blocks: existing?.blocks?.length ? existing.blocks : derivedBlocks,
    socials: existing?.socials?.length ? existing.socials : derivedSocials,
    cardTheme: existing?.cardTheme ?? 'dark-glass',
  };
}

export function buildVCardString(resume: Partial<MuxaroResume>, cfg: OneLinkConfig): string {
  const fullName = (cfg.displayName || resume.profile?.name || 'Candidate').trim();
  const parts = fullName.split(/\s+/);
  const first = parts[0] || '';
  const last = parts.slice(1).join(' ');
  const email = cfg.email || resume.profile?.email || '';
  const phone = cfg.phone || resume.profile?.phone || '';
  const location = cfg.location || resume.profile?.location || '';
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${last};${first};;;`,
    `FN:${fullName}`,
    resume.profile?.headline ? `TITLE:${resume.profile.headline.replace(/\r?\n/g, ' ')}` : '',
    email ? `EMAIL;TYPE=INTERNET:${email}` : '',
    phone ? `TEL;TYPE=CELL:${phone}` : '',
    location ? `ADR;TYPE=HOME:;;${location};;;;` : '',
    cfg.publicSiteUrl ? `URL:${cfg.publicSiteUrl}` : '',
    cfg.bio ? `NOTE:${cfg.bio.replace(/\r?\n/g, ' ')}` : '',
    'END:VCARD',
  ].filter(Boolean);
  return lines.join('\r\n');
}

export const ONE_LINK_THEME_PALETTES: Record<
  OneLinkThemeId,
  { name: string; bg: string; card: string; border: string; text: string; muted: string; bgCss?: string }
> = {
  obsidian: { name: 'Obsidian', bg: '#090b10', card: '#111521', border: '#232a3d', text: '#f8fafc', muted: '#94a3b8' },
  snow: { name: 'Crisp Snow', bg: '#f8fafc', card: '#ffffff', border: '#e2e8f0', text: '#0f172a', muted: '#475569' },
  slate: { name: 'Slate Pro', bg: '#0f172a', card: '#1e293b', border: '#334155', text: '#f1f5f9', muted: '#94a3b8' },
  blueprint: { name: 'Blueprint', bg: '#0a1628', card: '#10233f', border: '#1e3a5f', text: '#f0f7ff', muted: '#93c5fd' },
  emerald: { name: 'Emerald', bg: '#061a14', card: '#0b2920', border: '#134e3a', text: '#ecfdf5', muted: '#6ee7b7' },
  aurora: {
    name: 'Editorial Sand',
    bg: '#f5f2eb',
    card: '#fffdf8',
    border: '#ded8cc',
    text: '#1c1917',
    muted: '#57534e',
  },
};

export async function generateQrDataUrl(text: string): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toDataURL(text || 'https://muxaro.vercel.app/tools/one-link', {
    width: 240,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

/**
 * Generates a crisp 1050x600 SVG Digital Business / Visiting Card with embedded QR code.
 */
export function renderBusinessCardSvg(
  cfg: OneLinkConfig,
  qrDataUrl?: string,
  extra?: { email?: string; phone?: string; location?: string }
): string {
  const accent = /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor) ? cfg.accentColor : '#1E4ED8';
  const mode = cfg.cardTheme || 'dark-glass';
  const palette =
    mode === 'swiss-light'
      ? { bg: '#FFFFFF', surface: '#F8FAFC', ink: '#0F172A', muted: '#475569', border: '#E2E8F0' }
      : mode === 'blueprint'
        ? { bg: '#0A1628', surface: '#10233F', ink: '#F0F7FF', muted: '#93C5FD', border: '#1E3A5F' }
        : mode === 'emerald'
          ? { bg: '#061A14', surface: '#0B2920', ink: '#ECFDF5', muted: '#6EE7B7', border: '#134E3A' }
          : { bg: '#090B10', surface: '#121726', ink: '#F8FAFC', muted: '#94A3B8', border: '#263047' };

  const email = (extra?.email || cfg.email || '').trim();
  const phone = (extra?.phone || cfg.phone || '').trim();
  const location = (extra?.location || cfg.location || '').trim();
  const initials = (cfg.displayName || 'M')
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const skills = (cfg.skillsList || []).slice(0, 4);

  const chipSvg = skills
    .map((sk, idx) => {
      const x = 68 + idx * 145;
      return `<g transform="translate(${x}, 360)">
        <rect width="136" height="34" rx="17" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1.5"/>
        <text x="68" y="22" text-anchor="middle" fill="${palette.ink}" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="600">${escapeHtml(sk.slice(0, 14))}</text>
      </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="600" viewBox="0 0 1050 600">
  <rect width="1050" height="600" rx="28" fill="${palette.bg}"/>
  <rect x="2" y="2" width="1046" height="596" rx="26" fill="none" stroke="${palette.border}" stroke-width="3"/>
  <rect x="0" y="0" width="16" height="600" fill="${accent}"/>

  <circle cx="108" cy="112" r="42" fill="${accent}"/>
  <text x="108" y="123" text-anchor="middle" fill="#FFFFFF" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="800">${escapeHtml(initials)}</text>

  <text x="174" y="106" fill="${palette.ink}" font-family="Inter, Arial, sans-serif" font-size="40" font-weight="800">${escapeHtml(cfg.displayName || 'Your Name')}</text>
  <text x="174" y="142" fill="${palette.muted}" font-family="ui-monospace, monospace" font-size="20">${escapeHtml(cfg.handle || '@profile')}${location ? `  ·  ${escapeHtml(location)}` : ''}</text>

  <text x="68" y="225" fill="${palette.ink}" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="600">${escapeHtml((cfg.bio || '').slice(0, 56))}</text>
  ${cfg.bio.length > 56 ? `<text x="68" y="260" fill="${palette.muted}" font-family="Inter, Arial, sans-serif" font-size="21">${escapeHtml(cfg.bio.slice(56, 118))}</text>` : ''}

  ${chipSvg}

  <line x1="68" y1="438" x2="730" y2="438" stroke="${palette.border}" stroke-width="1.5"/>
  <text x="68" y="482" fill="${palette.muted}" font-family="Inter, Arial, sans-serif" font-size="19">${escapeHtml([email, phone].filter(Boolean).join('   |   ') || 'Tap QR to open full link hub')}</text>
  <text x="68" y="520" fill="${accent}" font-family="ui-monospace, monospace" font-size="18" font-weight="700">${escapeHtml((cfg.publicSiteUrl || '').slice(0, 62))}</text>

  <rect x="780" y="310" width="212" height="236" rx="20" fill="#FFFFFF" stroke="${palette.border}" stroke-width="1.5"/>
  ${qrDataUrl ? `<image href="${qrDataUrl}" x="798" y="324" width="176" height="176"/>` : ''}
  <text x="886" y="528" text-anchor="middle" fill="#0F172A" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="700">SCAN LINK HUB</text>
</svg>`;
}

export async function renderBusinessCardPngBlob(
  cfg: OneLinkConfig,
  qrDataUrl?: string,
  extra?: { email?: string; phone?: string; location?: string }
): Promise<Blob> {
  const svg = renderBusinessCardSvg(cfg, qrDataUrl, extra);
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.width = 1050;
    img.height = 600;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to render card SVG'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 2100;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, 2100, 1200);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Generates a full Beacons + Bento + Carrd + LittleLink single-file HTML page
 * supporting Bento 2-column grids, Digital Products, Metrics, YouTube/Spotify embeds,
 * Lead-Capture forms, Hopp-style live Search, vCard .vcf, and QR cards.
 */
export function exportOneLinkHtml(
  resume: Partial<MuxaroResume>,
  cfg: OneLinkConfig,
  qrDataUrl?: string
): string {
  const pal = ONE_LINK_THEME_PALETTES[cfg.theme] || ONE_LINK_THEME_PALETTES.obsidian;
  const accent = /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor) ? cfg.accentColor : '#1E4ED8';
  const layout = cfg.layoutMode || 'bento';
  const isBento = layout === 'bento';
  const radiusPx =
    cfg.buttonShape === 'pill' ? '999px' : cfg.buttonShape === 'sharp' ? '4px' : '16px';
  const fontStack =
    cfg.fontStyle === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : cfg.fontStyle === 'mono'
        ? '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace'
        : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif';

  const bgPatternCss =
    cfg.bgPattern === 'dots'
      ? `background-image: radial-gradient(${pal.border} 1px, transparent 1px); background-size: 22px 22px;`
      : cfg.bgPattern === 'grid'
        ? `background-image: linear-gradient(to right, ${pal.border}40 1px, transparent 1px), linear-gradient(to bottom, ${pal.border}40 1px, transparent 1px); background-size: 34px 34px;`
        : '';

  const initials = (cfg.displayName || 'M')
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const vcard = buildVCardString(resume, cfg);
  const vcardUri = `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`;
  const email = cfg.email || resume.profile?.email || '';
  const location = cfg.location || resume.profile?.location || '';
  const topSkills = (cfg.skillsList?.length ? cfg.skillsList : resume.skills?.flatMap((s) => s.items) || []).slice(0, 12);
  const highlights = (
    cfg.highlightsList?.length
      ? cfg.highlightsList
      : resume.experience?.filter((e) => !e.disabled).flatMap((e) => e.bullets.slice(0, 2)) || []
  )
    .filter(Boolean)
    .slice(0, 4);

  const blocks: OneLinkBlock[] =
    cfg.blocks && cfg.blocks.length > 0
      ? cfg.blocks
      : cfg.links.map((l) => ({
          id: l.id,
          type: 'link',
          title: l.label,
          url: l.url,
          badge: l.badge,
          highlighted: l.highlighted,
          span: 'full',
        }));

  const blocksHtml = blocks
    .map((b) => {
      const spanClass = isBento && b.span === 'half' ? 'span-1' : 'span-2';
      if (b.type === 'header') {
        return `<div class="section-hdr span-2">${escapeHtml(b.title)}</div>`;
      }
      if (b.type === 'metric') {
        return `<div class="card metric-card ${spanClass}" data-search="${escapeHtml(`${b.title} ${b.subtitle || ''}`.toLowerCase())}">
          <div class="metric-val">${escapeHtml(b.metricValue || '0')}</div>
          <div class="metric-lbl">${escapeHtml(b.title)}</div>
          ${b.subtitle ? `<div class="muted small">${escapeHtml(b.subtitle)}</div>` : ''}
        </div>`;
      }
      if (b.type === 'product') {
        const href = escapeHtml(normalizeUrlHref(b.url || '#'));
        return `<a class="card product-card ${spanClass}" href="${href}" target="_blank" rel="noopener noreferrer" data-search="${escapeHtml(`${b.title} ${b.subtitle || ''}`.toLowerCase())}">
          <div class="row-between">
            <strong>${escapeHtml(b.title)}</strong>
            ${b.price ? `<span class="price-pill">${escapeHtml(b.price)}</span>` : ''}
          </div>
          ${b.subtitle ? `<p class="muted small">${escapeHtml(b.subtitle)}</p>` : ''}
          <span class="cta-inline">${escapeHtml(b.ctaLabel || 'Get Access ->')}</span>
        </a>`;
      }
      if (b.type === 'youtube') {
        const vid = extractYouTubeId(b.url || '');
        const href = escapeHtml(normalizeUrlHref(b.url || '#'));
        if (vid) {
          return `<div class="card span-2" data-search="${escapeHtml(b.title.toLowerCase())}">
            <div class="row-between" style="margin-bottom:8px;">
              <strong>${escapeHtml(b.title || 'Featured Video')}</strong>
              <a class="badge" href="${href}" target="_blank" rel="noopener noreferrer">Open YouTube</a>
            </div>
            <div class="embed-wrap"><iframe src="https://www.youtube.com/embed/${escapeHtml(vid)}" title="${escapeHtml(b.title)}" frameborder="0" allowfullscreen loading="lazy"></iframe></div>
          </div>`;
        }
      }
      if (b.type === 'spotify') {
        const spPath = extractSpotifyEmbedPath(b.url || '');
        if (spPath) {
          return `<div class="card span-2" data-search="${escapeHtml(b.title.toLowerCase())}">
            <iframe style="border-radius:12px;width:100%;height:152px" src="https://open.spotify.com/embed/${escapeHtml(spPath)}" frameBorder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>
          </div>`;
        }
      }
      if (b.type === 'lead-form') {
        const action = b.url?.startsWith('http') ? escapeHtml(b.url) : `mailto:${escapeHtml(email || 'hello@example.com')}`;
        const method = b.url?.startsWith('http') ? 'POST' : 'GET';
        return `<form class="card span-2 lead-form" action="${action}" method="${method}">
          <strong>${escapeHtml(b.title || 'Join My Newsletter / Inquiry')}</strong>
          ${b.subtitle ? `<p class="muted small">${escapeHtml(b.subtitle)}</p>` : ''}
          <div class="lead-row">
            <input type="email" name="email" required placeholder="you@example.com" />
            <button type="submit">${escapeHtml(b.ctaLabel || 'Subscribe')}</button>
          </div>
        </form>`;
      }
      if (b.type === 'note') {
        return `<div class="card ${spanClass}" data-search="${escapeHtml(`${b.title} ${b.subtitle || ''}`.toLowerCase())}">
          <strong>${escapeHtml(b.title)}</strong>
          ${b.subtitle ? `<p class="muted small" style="margin-top:4px;">${escapeHtml(b.subtitle)}</p>` : ''}
        </div>`;
      }
      const href = escapeHtml(normalizeUrlHref(b.url || '#'));
      return `<a class="card link-card ${b.highlighted ? 'highlighted' : ''} ${spanClass}" href="${href}" target="_blank" rel="noopener noreferrer" data-search="${escapeHtml(`${b.title} ${b.subtitle || ''}`.toLowerCase())}">
        <div>
          <div class="link-title">${escapeHtml(b.title || b.url || 'Link')}</div>
          ${b.subtitle ? `<div class="muted tiny">${escapeHtml(b.subtitle)}</div>` : ''}
        </div>
        ${b.badge ? `<span class="badge">${escapeHtml(b.badge)}</span>` : '<span class="arrow">-&gt;</span>'}
      </a>`;
    })
    .join('\n      ');

  const socialsHtml = (cfg.socials || [])
    .filter((s) => s.url.trim())
    .map(
      (s) =>
        `<a class="soc-pill" href="${escapeHtml(normalizeUrlHref(s.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.network)}</a>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(cfg.displayName)} — One-Link Studio</title>
  <style>
    :root {
      --bg: ${pal.bg};
      --card: ${pal.card};
      --border: ${pal.border};
      --text: ${pal.text};
      --muted: ${pal.muted};
      --accent: ${accent};
      --radius: ${radiusPx};
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: ${fontStack};
      background-color: var(--bg);
      ${bgPatternCss}
      color: var(--text);
      line-height: 1.5;
      min-height: 100vh;
      display: flex;
      justify-content: center;
      padding: 40px 16px 72px;
    }
    .wrap { width: 100%; max-width: ${isBento || layout === 'editorial' ? '760px' : '560px'}; display: flex; flex-direction: column; gap: 18px; }
    .hero { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .avatar {
      width: 82px; height: 82px; border-radius: 50%;
      background: var(--accent); color: #fff; font-weight: 800; font-size: 28px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 12px 32px rgba(0,0,0,0.28);
    }
    h1 { font-size: 26px; font-weight: 800; letter-spacing: -0.025em; }
    .handle { font-size: 13px; color: var(--muted); font-family: ui-monospace, monospace; }
    .bio { font-size: 14.5px; color: var(--muted); max-width: 50ch; }
    .pill { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 1px solid var(--border); background: var(--card); color: var(--text); }
    .socials { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
    .soc-pill { text-transform: uppercase; font-size: 11px; letter-spacing: .04em; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--muted); text-decoration: none; font-weight: 700; }
    .soc-pill:hover { color: var(--text); border-color: var(--accent); }
    .search-box { width: 100%; padding: 11px 14px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text); font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .span-2 { grid-column: span 2 / span 2; }
    .span-1 { grid-column: span 1 / span 1; }
    @media (max-width: 560px) { .span-1 { grid-column: span 2 / span 2; } }
    .section-hdr { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); font-weight: 700; padding-top: 6px; }
    .card {
      padding: 15px 18px; border-radius: var(--radius); text-decoration: none;
      background: ${cfg.buttonFill === 'outline' ? 'transparent' : 'var(--card)'};
      color: var(--text); border: 1px solid var(--border);
      ${cfg.buttonFill === 'brutal' ? `box-shadow: 4px 4px 0 ${accent};` : ''}
      transition: transform .15s ease, border-color .15s ease;
    }
    .link-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-weight: 600; font-size: 14px; }
    .link-card:hover, .product-card:hover { transform: translateY(-2px); border-color: var(--accent); }
    .link-card.highlighted, .link-card.highlighted * { background: var(--accent); border-color: var(--accent); color: #ffffff !important; }
    .metric-val { font-size: 26px; font-weight: 800; color: var(--accent); letter-spacing: -0.02em; }
    .metric-lbl { font-size: 13px; font-weight: 700; margin-top: 2px; }
    .product-card { display: flex; flex-direction: column; gap: 8px; }
    .row-between { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .price-pill { padding: 3px 10px; border-radius: 999px; background: var(--accent); color: #fff; font-size: 12px; font-weight: 700; }
    .cta-inline { font-size: 12px; font-weight: 700; color: var(--accent); }
    .badge { font-size: 11px; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--border); color: var(--muted); font-weight: 600; shrink: 0; }
    .muted { color: var(--muted); }
    .small { font-size: 12.5px; }
    .tiny { font-size: 11.5px; font-weight: 400; margin-top: 2px; }
    .actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    .btn { padding: 9px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; border: 1px solid var(--border); background: var(--card); color: var(--text); text-decoration: none; cursor: pointer; }
    .embed-wrap { position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; border-radius: 12px; }
    .embed-wrap iframe { position: absolute; inset: 0; width: 100%; height: 100%; }
    .lead-row { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
    .lead-row input { flex: 1; min-width: 180px; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg); color: var(--text); }
    .lead-row button { padding: 9px 16px; border-radius: 10px; border: none; background: var(--accent); color: #fff; font-weight: 700; cursor: pointer; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .tag { font-size: 12px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border); }
    ul { padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--muted); margin-top: 8px; }
    .qr { display: flex; align-items: center; gap: 14px; font-size: 12px; color: var(--muted); }
    .qr img { width: 72px; height: 72px; border-radius: 8px; background: #fff; padding: 4px; }
    footer { text-align: center; font-size: 11px; color: var(--muted); margin-top: 8px; }
  </style>
</head>
<body>
  <main class="wrap">
    <header class="hero">
      <div class="avatar">${escapeHtml(initials)}</div>
      <div>
        <h1>${escapeHtml(cfg.displayName)}</h1>
        ${cfg.handle ? `<div class="handle">${escapeHtml(cfg.handle)}${location ? ` · ${escapeHtml(location)}` : ''}</div>` : ''}
      </div>
      ${cfg.showAvailabilityBadge && cfg.availabilityText ? `<span class="pill">${escapeHtml(cfg.availabilityText)}</span>` : ''}
      ${cfg.bio ? `<p class="bio">${escapeHtml(cfg.bio)}</p>` : ''}
      ${socialsHtml ? `<div class="socials">${socialsHtml}</div>` : ''}
    </header>

    <div class="actions">
      ${cfg.showVcardButton ? `<a class="btn" href="${vcardUri}" download="${escapeHtml((cfg.displayName || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-'))}.vcf">Save Contact (.vcf)</a>` : ''}
      ${email ? `<button class="btn" type="button" onclick="navigator.clipboard.writeText('${escapeHtml(email)}');this.textContent='Copied Email!';">Copy Email</button>` : ''}
    </div>

    ${cfg.enableSearchBar ? `<input class="search-box" type="search" placeholder="Search links, products, resources..." oninput="const q=this.value.toLowerCase();document.querySelectorAll('[data-search]').forEach(el=>{el.style.display=el.getAttribute('data-search').includes(q)?'':'none';});" />` : ''}

    <section class="grid">
      ${blocksHtml}
    </section>

    ${cfg.showTopSkills && topSkills.length ? `<section class="card"><strong>CORE STACK &amp; EXPERTISE</strong><div class="tags">${topSkills.map((s) => `<span class="tag">${escapeHtml(s)}</span>`).join('')}</div></section>` : ''}

    ${cfg.showHighlights && highlights.length ? `<section class="card"><strong>VERIFIED HIGHLIGHTS</strong><ul>${highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul></section>` : ''}

    ${qrDataUrl ? `<section class="card qr"><img src="${qrDataUrl}" alt="Profile QR Code" /><div><strong>Scan to share profile</strong><br/>${escapeHtml(cfg.publicSiteUrl)}</div></section>` : ''}

    <footer>Built 100% locally with zero trackers.</footer>
  </main>
</body>
</html>`;
}
