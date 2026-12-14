'use client';

import Link from 'next/link';
import { ArrowRight, FileText, Film, Image as ImageIcon, Music2, Sparkles, Table2 } from 'lucide-react';

const INTENTS = [
  { href: '/tools/video-compressor', label: 'Compress a video', detail: 'Hit a 10 MB or 16 MB sharing limit.', icon: Film, tone: 'bg-blue-500/10 text-blue-700 dark:text-blue-300' },
  { href: '/tools/pdf/compress', label: 'Fix a PDF', detail: 'Merge, compress, sign, redact, or convert.', icon: FileText, tone: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  { href: '/tools/image/compress', label: 'Optimize an image', detail: 'Shrink, convert, resize, or remove metadata.', icon: ImageIcon, tone: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  { href: '/tools/audio-editor', label: 'Clean up audio', detail: 'Trim, normalize, shape, and export a track.', icon: Music2, tone: 'bg-sky-500/10 text-sky-700 dark:text-sky-300' },
  { href: '/tools/data/csv-studio', label: 'Work with data', detail: 'Inspect CSV or JSON without sending it away.', icon: Table2, tone: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  { href: '/ai', label: 'Ask Copilot', detail: 'Plan a multi-step workflow and review each step.', icon: Sparkles, tone: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300' },
] as const;

export default function HomeIntentRail() {
  return (
    <section aria-labelledby="home-intent-heading" className="home-intent-section max-w-[1320px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
        <div>
          <h2 id="home-intent-heading" className="text-xl sm:text-2xl font-display font-semibold tracking-[-0.025em] text-content">
            What are you trying to finish?
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-content-secondary max-w-sm sm:text-right">
          Choose a clear starting point, or drop a file above and MUXARO will route it for you.
        </p>
      </div>

      <div className="home-intent-list grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
        {INTENTS.map((intent) => {
          const Icon = intent.icon;
          return (
            <Link key={intent.href} href={intent.href} className="home-intent-row group flex items-start gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <span className={`home-intent-icon w-9 h-9 rounded-lg inline-grid place-items-center shrink-0 ${intent.tone}`}>
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-content group-hover:text-brand transition-colors">{intent.label}</span>
                  <ArrowRight className="w-4 h-4 text-content-tertiary group-hover:text-brand group-hover:translate-x-0.5 transition-[color,transform] shrink-0" aria-hidden="true" />
                </span>
                <span className="block mt-1 text-xs leading-relaxed text-content-secondary">{intent.detail}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
