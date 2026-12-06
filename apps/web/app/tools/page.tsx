import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Film, Grid, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import { constructMetadata, buildBreadcrumbsJsonLd } from '@/lib/seo';
import { ALL_STUDIO_TOOLS } from '@/lib/tools-catalog';
import ToolsCatalogGrid from '@/components/ToolsCatalogGrid';

export const metadata = constructMetadata({
  title: `${ALL_STUDIO_TOOLS.length} Video, PDF, Audio, Image & Utility Tools | MUXARO`,
  description: `All-in-one creator workstation featuring ${ALL_STUDIO_TOOLS.length} tools across Video, Audio, Image, Everyday Utilities, and browser-local PDF workflows with zero sign-up.`,
  path: '/tools',
  keywords: [
    'target size video compressor',
    'lossless video trimmer 60s split',
    'private browser pdf tools',
    'merge compress edit pdf locally',
    'ocr searchable pdf',
    'image compressor background remover',
  ],
});

export default function ToolsIndexPage() {
  const breadcrumbJsonLd = buildBreadcrumbsJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Tools', path: '/tools' },
  ]);

  return (
    <div className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <section className="muxaro-hero-surface muxaro-native-hide-website border-b border-line">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Studio home</span>
            </Link>

            <div className="flex items-center gap-2">
              <Link
                href="/all-tools"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-line text-xs font-medium text-brand hover:border-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <span>Full directory</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-line text-xs font-mono text-content-secondary tabular-nums">
                <Layers className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                <span>{ALL_STUDIO_TOOLS.length} tools</span>
              </span>
            </div>
          </div>

          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-display font-semibold text-content tracking-[-0.03em]">
              All Studio Tools
            </h1>
            <p className="text-sm text-content-secondary">
              Zero uploads, instant WebAssembly &amp; WebGPU.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {[
              { href: '/ai', title: 'Copilot Harness v4', tag: 'Plan · Verify', icon: Sparkles },
              { href: '/tools/design/shotreel-studio', title: '3D Shotreel Motion', tag: 'WebM Export', icon: Film },
              { href: '/tools/dev/secret-scanner', title: 'API Secret Scanner', tag: 'Security', icon: ShieldAlert },
              { href: '/tools/design/bento-builder', title: 'Bento Grid Builder', tag: 'Tailwind TSX', icon: Grid },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="ios-glass-card rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2.5 group hover:-translate-y-0.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg border border-line bg-surface-elevated flex items-center justify-center shrink-0 text-brand">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-content truncate">{item.title}</div>
                      <div className="text-[10px] font-mono text-content-tertiary">{item.tag}</div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-content-tertiary group-hover:text-brand shrink-0" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="muxaro-native-compact-tool max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <ToolsCatalogGrid />
      </section>
    </div>
  );
}
