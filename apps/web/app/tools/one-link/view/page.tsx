'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Search, Sparkles } from 'lucide-react';
import { ONE_LINK_STORAGE_KEY, SAMPLE_RESUME_SWE, type OneLinkBlock, type OneLinkConfig } from '@/lib/resume/types';
import {
  ONE_LINK_THEME_PALETTES,
  buildOneLinkFromResume,
  buildVCardString,
  decodeOneLinkPayload,
  extractSpotifyEmbedPath,
  extractYouTubeId,
  normalizeUrlHref,
} from '@/lib/resume/onelink';

export default function OneLinkPublicViewerPage() {
  const [cfg, setCfg] = useState<OneLinkConfig | null>(null);
  const [query, setQuery] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    try {
      const hash = window.location.hash || '';
      const searchParams = new URLSearchParams(window.location.search);
      const encoded = hash.startsWith('#p=')
        ? hash.slice(3)
        : searchParams.get('p') || '';

      if (encoded) {
        const decoded = decodeOneLinkPayload(encoded);
        if (decoded) {
          setCfg(decoded);
          return;
        }
      }

      const localSaved = window.localStorage.getItem(ONE_LINK_STORAGE_KEY);
      if (localSaved) {
        setCfg(JSON.parse(localSaved) as OneLinkConfig);
        return;
      }
    } catch {}
    setCfg(buildOneLinkFromResume(SAMPLE_RESUME_SWE));
  }, []);

  const pal = useMemo(
    () => ONE_LINK_THEME_PALETTES[cfg?.theme || 'obsidian'] || ONE_LINK_THEME_PALETTES.obsidian,
    [cfg?.theme]
  );

  if (!cfg) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6 text-sm">
        Loading public profile...
      </div>
    );
  }

  const accent = /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor) ? cfg.accentColor : '#1E4ED8';
  const isBento = (cfg.layoutMode || 'bento') === 'bento';
  const radiusClass =
    cfg.buttonShape === 'pill'
      ? 'rounded-full'
      : cfg.buttonShape === 'sharp'
        ? 'rounded-md'
        : 'rounded-2xl';
  const fontClass =
    cfg.fontStyle === 'serif' ? 'font-serif' : cfg.fontStyle === 'mono' ? 'font-mono' : 'font-sans';

  const initials = (cfg.displayName || 'M')
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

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

  const filteredBlocks = query.trim()
    ? blocks.filter(
        (b) =>
          b.type === 'header' ||
          `${b.title} ${b.subtitle || ''} ${b.badge || ''}`.toLowerCase().includes(query.toLowerCase())
      )
    : blocks;

  const vcard = buildVCardString({}, cfg);
  const vcardUri = `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`;

  return (
    <div
      className={`min-h-screen py-10 px-4 sm:px-6 ${fontClass}`}
      style={{
        backgroundColor: pal.bg,
        color: pal.text,
        backgroundImage:
          cfg.bgPattern === 'dots'
            ? `radial-gradient(${pal.border} 1px, transparent 1px)`
            : cfg.bgPattern === 'grid'
              ? `linear-gradient(to right, ${pal.border}35 1px, transparent 1px), linear-gradient(to bottom, ${pal.border}35 1px, transparent 1px)`
              : undefined,
        backgroundSize: cfg.bgPattern === 'dots' ? '22px 22px' : cfg.bgPattern === 'grid' ? '34px 34px' : undefined,
      }}
    >
      <main className={`mx-auto space-y-5 ${isBento || cfg.layoutMode === 'editorial' ? 'max-w-[740px]' : 'max-w-[540px]'}`}>
        {/* Hero */}
        <header className="text-center flex flex-col items-center gap-2.5">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-extrabold shadow-xl"
            style={{ backgroundColor: accent }}
          >
            {initials}
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{cfg.displayName}</h1>
            <p className="text-xs font-mono mt-0.5" style={{ color: pal.muted }}>
              {cfg.handle}
              {cfg.location ? ` · ${cfg.location}` : ''}
            </p>
          </div>
          {cfg.showAvailabilityBadge && cfg.availabilityText && (
            <span
              className="px-3 py-1 rounded-full text-xs font-semibold border"
              style={{ backgroundColor: pal.card, borderColor: pal.border }}
            >
              {cfg.availabilityText}
            </span>
          )}
          {cfg.bio && (
            <p className="text-sm max-w-[48ch]" style={{ color: pal.muted }}>
              {cfg.bio}
            </p>
          )}
          {cfg.socials && cfg.socials.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-center pt-1">
              {cfg.socials
                .filter((s) => s.url.trim())
                .map((s) => (
                  <a
                    key={s.id}
                    href={normalizeUrlHref(s.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider hover:opacity-90"
                    style={{ backgroundColor: pal.card, borderColor: pal.border, color: pal.muted }}
                  >
                    {s.network}
                  </a>
                ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 justify-center pt-1">
            {cfg.showVcardButton && (
              <a
                href={vcardUri}
                download={`${(cfg.displayName || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`}
                className="px-4 py-2 rounded-full border text-xs font-semibold"
                style={{ backgroundColor: pal.card, borderColor: pal.border }}
              >
                Save Contact (.vcf)
              </a>
            )}
            {cfg.email && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(cfg.email || '');
                  setCopiedEmail(true);
                  setTimeout(() => setCopiedEmail(false), 1800);
                }}
                className="px-4 py-2 rounded-full border text-xs font-semibold"
                style={{ backgroundColor: pal.card, borderColor: pal.border }}
              >
                {copiedEmail ? 'Email Copied!' : 'Copy Email'}
              </button>
            )}
          </div>
        </header>

        {/* Hopp-style Search Bar */}
        {cfg.enableSearchBar && (
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3" style={{ color: pal.muted }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search links, products, resources..."
              className="w-full h-10 pl-10 pr-4 rounded-full border text-xs"
              style={{ backgroundColor: pal.card, borderColor: pal.border, color: pal.text }}
            />
          </div>
        )}

        {/* Modular Bento / Stack Blocks Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredBlocks.map((b) => {
            const spanClass = isBento && b.span === 'half' ? 'sm:col-span-1' : 'sm:col-span-2';
            const cardStyle: React.CSSProperties = {
              backgroundColor:
                b.highlighted && b.type === 'link'
                  ? accent
                  : cfg.buttonFill === 'outline'
                    ? 'transparent'
                    : pal.card,
              borderColor: b.highlighted ? accent : pal.border,
              color: b.highlighted && b.type === 'link' ? '#FFFFFF' : pal.text,
              boxShadow: cfg.buttonFill === 'brutal' ? `4px 4px 0 ${accent}` : undefined,
            };

            if (b.type === 'header') {
              return (
                <div
                  key={b.id}
                  className="sm:col-span-2 pt-2 text-[11px] font-bold uppercase tracking-widest"
                  style={{ color: pal.muted }}
                >
                  {b.title}
                </div>
              );
            }

            if (b.type === 'metric') {
              return (
                <div key={b.id} className={`p-4 border ${radiusClass} ${spanClass}`} style={cardStyle}>
                  <div className="text-2xl font-extrabold" style={{ color: accent }}>
                    {b.metricValue || '0'}
                  </div>
                  <div className="text-xs font-bold mt-0.5">{b.title}</div>
                  {b.subtitle && (
                    <div className="text-[11px] mt-0.5" style={{ color: pal.muted }}>
                      {b.subtitle}
                    </div>
                  )}
                </div>
              );
            }

            if (b.type === 'product') {
              return (
                <a
                  key={b.id}
                  href={normalizeUrlHref(b.url || '#')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`p-4 border ${radiusClass} ${spanClass} flex flex-col justify-between gap-2 transition-transform hover:-translate-y-0.5`}
                  style={cardStyle}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm">{b.title}</span>
                    {b.price && (
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white shrink-0"
                        style={{ backgroundColor: accent }}
                      >
                        {b.price}
                      </span>
                    )}
                  </div>
                  {b.subtitle && (
                    <p className="text-xs leading-snug" style={{ color: pal.muted }}>
                      {b.subtitle}
                    </p>
                  )}
                  <span className="text-xs font-bold" style={{ color: accent }}>
                    {b.ctaLabel || 'View Product / Book ->'}
                  </span>
                </a>
              );
            }

            if (b.type === 'youtube') {
              const vid = extractYouTubeId(b.url || '');
              return (
                <div key={b.id} className={`p-4 border ${radiusClass} sm:col-span-2 space-y-2.5`} style={cardStyle}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{b.title || 'Featured Video'}</span>
                    <a
                      href={normalizeUrlHref(b.url || '#')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] underline"
                      style={{ color: accent }}
                    >
                      Watch on YouTube
                    </a>
                  </div>
                  {vid && (
                    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
                      <iframe
                        src={`https://www.youtube.com/embed/${vid}`}
                        title={b.title}
                        className="absolute inset-0 w-full h-full"
                        allowFullScreen
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>
              );
            }

            if (b.type === 'spotify') {
              const spPath = extractSpotifyEmbedPath(b.url || '');
              return (
                <div key={b.id} className={`p-3 border ${radiusClass} sm:col-span-2`} style={cardStyle}>
                  {spPath ? (
                    <iframe
                      src={`https://open.spotify.com/embed/${spPath}`}
                      className="w-full h-[152px] rounded-xl"
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                      loading="lazy"
                    />
                  ) : (
                    <a href={normalizeUrlHref(b.url || '#')} target="_blank" rel="noopener noreferrer" className="font-semibold text-xs">
                      {b.title}
                    </a>
                  )}
                </div>
              );
            }

            if (b.type === 'lead-form') {
              const targetAction = b.url?.startsWith('http')
                ? b.url
                : `mailto:${cfg.email || 'hello@example.com'}`;
              return (
                <form
                  key={b.id}
                  action={targetAction}
                  method={b.url?.startsWith('http') ? 'POST' : 'GET'}
                  className={`p-4 border ${radiusClass} sm:col-span-2 space-y-2`}
                  style={cardStyle}
                >
                  <div className="font-bold text-sm">{b.title || 'Join My Newsletter'}</div>
                  {b.subtitle && (
                    <p className="text-xs" style={{ color: pal.muted }}>
                      {b.subtitle}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="email"
                      name="email"
                      required
                      placeholder="you@example.com"
                      className="flex-1 h-9 px-3 rounded-xl border text-xs"
                      style={{ backgroundColor: pal.bg, borderColor: pal.border, color: pal.text }}
                    />
                    <button
                      type="submit"
                      className="h-9 px-4 rounded-xl text-xs font-bold text-white shrink-0"
                      style={{ backgroundColor: accent }}
                    >
                      {b.ctaLabel || 'Join'}
                    </button>
                  </div>
                </form>
              );
            }

            if (b.type === 'note') {
              return (
                <div key={b.id} className={`p-4 border ${radiusClass} ${spanClass}`} style={cardStyle}>
                  <div className="font-bold text-xs">{b.title}</div>
                  {b.subtitle && (
                    <p className="text-xs mt-1 leading-relaxed" style={{ color: pal.muted }}>
                      {b.subtitle}
                    </p>
                  )}
                </div>
              );
            }

            return (
              <a
                key={b.id}
                href={normalizeUrlHref(b.url || '#')}
                target="_blank"
                rel="noopener noreferrer"
                className={`p-4 border ${radiusClass} ${spanClass} flex items-center justify-between gap-3 transition-transform hover:-translate-y-0.5`}
                style={cardStyle}
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{b.title || b.url}</div>
                  {b.subtitle && (
                    <div
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: b.highlighted ? 'rgba(255,255,255,0.85)' : pal.muted }}
                    >
                      {b.subtitle}
                    </div>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] shrink-0 font-semibold">
                  {b.badge && (
                    <span className="px-2 py-0.5 rounded-full border border-current/25">{b.badge}</span>
                  )}
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
            );
          })}
        </section>

        {/* Skills & Highlights */}
        {cfg.showTopSkills && cfg.skillsList && cfg.skillsList.length > 0 && (
          <section className={`p-4 border ${radiusClass}`} style={{ backgroundColor: pal.card, borderColor: pal.border }}>
            <div className="text-[11px] uppercase tracking-wider font-bold mb-2" style={{ color: pal.muted }}>
              Core Stack
            </div>
            <div className="flex flex-wrap gap-1.5">
              {cfg.skillsList.map((sk) => (
                <span
                  key={sk}
                  className="px-2.5 py-0.5 rounded-full border text-xs"
                  style={{ borderColor: pal.border }}
                >
                  {sk}
                </span>
              ))}
            </div>
          </section>
        )}

        {cfg.showHighlights && cfg.highlightsList && cfg.highlightsList.length > 0 && (
          <section className={`p-4 border ${radiusClass}`} style={{ backgroundColor: pal.card, borderColor: pal.border }}>
            <div className="text-[11px] uppercase tracking-wider font-bold mb-2" style={{ color: pal.muted }}>
              Verified Impact Highlights
            </div>
            <ul className="list-disc pl-4 space-y-1 text-xs" style={{ color: pal.muted }}>
              {cfg.highlightsList.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </section>
        )}

        <footer className="pt-4 text-center">
          <Link
            href="/tools/one-link"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] opacity-75 hover:opacity-100"
            style={{ borderColor: pal.border }}
          >
            <Sparkles className="w-3 h-3" style={{ color: accent }} />
            <span>Create your free zero-tracker One-Link page</span>
          </Link>
        </footer>
      </main>
    </div>
  );
}
