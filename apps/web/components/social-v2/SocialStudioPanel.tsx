'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye, Upload } from 'lucide-react';
import { SocialExtStickerOgPanel } from '@/components/social-v2/SocialExtStickerOgPanel';
import { TweetToImageStudio } from '@/components/social-v2/TweetToImageStudio';
import {
  evaluateSocialCharacterBudgets,
  formatCamelCaseHashtags,
  formatInstagramCaption,
  splitIntoSocialThread,
  type SocialToolSpec,
} from '@/lib/social/social-tools';

export default function SocialStudioPanel({ spec }: { spec: SocialToolSpec }) {
  const [text, setText] = useState(
    'MUXARO runs PDF, Image, Data, Audio, and Dev workflows directly in your browser.\n\nZero uploads.\nZero limits.\n#PrivacyFirst'
  );
  const [threadCap, setThreadCap] = useState(280);
  const [tagsRaw, setTagsRaw] = useState('privacy tools\nbrowser local\npdf editor\ndata studio\nbrowser local');
  const [headline, setHeadline] = useState('Zero-Upload Creator Studio');
  const [subtitle, setSubtitle] = useState('Runs locally inside your browser');
  const [bgFrom, setBgFrom] = useState('#1d4ed8');
  const [bgTo, setBgTo] = useState('#0b0c0f');
  const [showSafeGuides, setShowSafeGuides] = useState(true);
  const [uploadedImg, setUploadedImg] = useState<HTMLImageElement | null>(null);
  const [copied, setCopied] = useState(false);

  const budgets = useMemo(() => evaluateSocialCharacterBudgets(text), [text]);
  const igFormatted = useMemo(() => formatInstagramCaption(text), [text]);
  const hashtags = useMemo(() => formatCamelCaseHashtags(tagsRaw), [tagsRaw]);
  const threads = useMemo(() => splitIntoSocialThread(text, threadCap), [text, threadCap]);

  const copyOut = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  if (spec.panel === 'tweet-card') {
    return <TweetToImageStudio />;
  }

  if (spec.panel === 'sticker' || spec.panel === 'og-meta') {
    return <SocialExtStickerOgPanel spec={spec} />;
  }

  if (spec.panel === 'image') {
    const preset = spec.preset ?? { width: 1200, height: 630, label: 'OG Card (1200×630)', safeMarginPct: 8 };
    const handleExport = () => {
      const c = document.createElement('canvas');
      c.width = preset.width;
      c.height = preset.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
      grad.addColorStop(0, bgFrom);
      grad.addColorStop(1, bgTo);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);

      if (uploadedImg) {
        const scale = Math.max(c.width / uploadedImg.naturalWidth, c.height / uploadedImg.naturalHeight);
        const w = uploadedImg.naturalWidth * scale;
        const h = uploadedImg.naturalHeight * scale;
        ctx.drawImage(uploadedImg, (c.width - w) / 2, (c.height - h) / 2, w, h);
        ctx.fillStyle = 'rgba(11, 12, 15, 0.42)';
        ctx.fillRect(0, 0, c.width, c.height);
      }

      if (preset.circleAvatarGuide && spec.slug === 'profile-picture-maker') {
        const minDim = Math.min(c.width, c.height);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(c.width / 2, c.height / 2, minDim * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const fontMain = Math.max(28, Math.round(c.height * 0.08));
      const fontSub = Math.max(16, Math.round(c.height * 0.042));
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${fontMain}px Georgia, serif`;
      ctx.fillText(headline, c.width / 2, c.height * 0.45);
      ctx.fillStyle = '#d1d5db';
      ctx.font = `500 ${fontSub}px system-ui, sans-serif`;
      ctx.fillText(subtitle, c.width / 2, c.height * 0.58);

      c.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${spec.slug}-${preset.width}x${preset.height}.png`;
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };

    const marginPct = preset.safeMarginPct;

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono font-semibold text-brand">{preset.label}</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSafeGuides((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                {showSafeGuides ? 'Hide Safe Zone' : 'Show Safe Zone'}
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-elevated text-content cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const u = URL.createObjectURL(f);
                    const im = new Image();
                    im.onload = () => setUploadedImg(im);
                    im.src = u;
                  }}
                />
              </label>
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand text-white font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export {preset.width}×{preset.height} PNG
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            <input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Headline text" className="px-3 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="Subtitle text" className="px-3 py-1.5 rounded-lg border border-line bg-base text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus" />
            <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line bg-base text-content-secondary">Start <input type="color" value={bgFrom} onChange={(e) => setBgFrom(e.target.value)} /></label>
            <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line bg-base text-content-secondary">End <input type="color" value={bgTo} onChange={(e) => setBgTo(e.target.value)} /></label>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 flex flex-col items-center gap-2">
          <div
            className="relative w-full max-w-2xl rounded-xl overflow-hidden flex flex-col items-center justify-center text-center p-6 border border-line"
            style={{
              aspectRatio: `${preset.width} / ${preset.height}`,
              maxHeight: 420,
              background: `linear-gradient(135deg, ${bgFrom}, ${bgTo})`,
            }}
          >
            {showSafeGuides && (
              <div
                aria-hidden="true"
                className="absolute border-2 border-dashed border-white/55 pointer-events-none rounded-lg"
                style={{ inset: `${marginPct}%` }}
              />
            )}
            <input
              type="text"
              value={headline}
              placeholder="Click to edit headline..."
              onChange={(e) => setHeadline(e.target.value)}
              className="muxaro-bare-input relative z-10 w-full max-w-lg text-center bg-transparent text-xl sm:text-2xl font-display font-bold text-white drop-shadow focus:outline-none focus:bg-black/25 rounded px-2"
            />
            <input
              type="text"
              value={subtitle}
              placeholder="Click to edit subtitle..."
              onChange={(e) => setSubtitle(e.target.value)}
              className="muxaro-bare-input relative z-10 w-full max-w-lg text-center bg-transparent text-xs sm:text-sm text-white/90 mt-1 focus:outline-none focus:bg-black/25 rounded px-2"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-content-secondary">
            <span>Click headline or subtitle directly on the canvas to edit.</span>
            {(headline || subtitle || uploadedImg) && (
              <button
                type="button"
                onClick={() => {
                  setHeadline('');
                  setSubtitle('');
                  setUploadedImg(null);
                }}
                className="text-rose-500 font-semibold hover:underline"
              >
                Clear Canvas Text &amp; Photo
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono text-content-secondary">
            {budgets.chars} characters | {budgets.words} words
          </span>
          {spec.panel === 'threads' && (
            <select
              value={threadCap}
              onChange={(e) => setThreadCap(Number(e.target.value))}
              aria-label="Platform thread character limit"
              className="px-2.5 py-1 rounded-lg border border-line bg-surface-elevated text-content"
            >
              <option value={280}>X / Twitter (280)</option>
              <option value={300}>Bluesky (300)</option>
              <option value={500}>Threads / Mastodon (500)</option>
            </select>
          )}
        </div>
        {spec.panel === 'hashtags' ? (
          <textarea
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            rows={5}
            placeholder="Enter keywords separated by lines or commas..."
            className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
        ) : (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          />
        )}
      </div>

      {spec.panel === 'counter' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {budgets.statuses.map((st) => (
            <div key={st.platform} className="rounded-2xl border border-line bg-surface p-4 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-content">{st.platform}</span>
                <span className={`font-mono ${st.withinLimit ? 'text-success' : 'text-error'}`}>
                  {st.remaining >= 0 ? `${st.remaining} left` : `${Math.abs(st.remaining)} over`}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-elevated overflow-hidden">
                <div
                  className={`h-full ${st.withinLimit ? 'bg-brand' : 'bg-error'}`}
                  style={{ width: `${Math.min(100, Math.round((budgets.chars / st.limit) * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {spec.panel === 'caption' && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold text-content">Instagram-Safe Blank-Line Caption (Ready to Paste)</span>
            <button type="button" onClick={() => copyOut(igFormatted)} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-brand text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              Copy Caption
            </button>
          </div>
          <textarea readOnly rows={6} value={igFormatted} className="w-full rounded-xl border border-line bg-base p-3 text-xs text-content" />
        </div>
      )}

      {spec.panel === 'hashtags' && (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="font-semibold text-content">{hashtags.length} Unique #CamelCase Hashtags</span>
            <button type="button" onClick={() => copyOut(hashtags.join(' '))} className="text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">Copy Tags</button>
          </div>
          <p className="p-3 rounded-xl bg-base font-mono text-xs text-brand">{hashtags.join(' ')}</p>
        </div>
      )}

      {spec.panel === 'threads' && (
        <div className="space-y-3">
          {threads.map((post, idx) => (
            <div key={idx} className="rounded-2xl border border-line bg-surface p-4 space-y-2">
              <div className="flex justify-between text-xs text-content-tertiary">
                <span>Post {idx + 1} ({post.length}/{threadCap})</span>
                <button type="button" onClick={() => copyOut(post)} className="text-brand font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded">Copy Post</button>
              </div>
              <p className="text-xs text-content whitespace-pre-wrap">{post}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
