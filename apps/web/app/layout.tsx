import React, { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { Aleo, Geist, Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import '@fontsource/merriweather/latin-400.css';
import '@fontsource/merriweather/latin-400-italic.css';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import './motion.css';
import '../styles/tokens.css';
import { WebWorkbenchShell } from '@/components/LayoutChrome';
import { AuthProvider } from '@/lib/auth-context';
import { OpenedArtifactProvider } from '@/lib/opened-artifact';
import { LocaleProvider } from '@/components/LocaleContext';
import { AnalyticsProvider } from '@/components/AnalyticsProvider';
import PwaRegistrar from '@/components/PwaRegistrar';
import { ConsentBanner } from '@/components/ConsentBanner';
import GlobalSmartCommandLazy from '@/components/GlobalSmartCommandLazy';
import NavigationProgress from '@/components/NavigationProgress';
import NativeBackHandler from '@/components/native/NativeBackHandler';
import { buildRootWebAppContextJsonLd, getSiteUrl } from '@/lib/seo';
import {
  ALL_STUDIO_TOOLS,
  AUDIO_SIGNALS_CATALOG,
  AUDIO_TOOLS_CATALOG,
  CALC_TOOLS_CATALOG,
  CREATOR_TOOLS_CATALOG,
  DATA_TOOLS_CATALOG,
  DESIGN_TOOLS_CATALOG,
  DEV_TOOLS_CATALOG,
  IMAGE_EXTRA_CATALOG,
  IMAGE_TOOLS_CATALOG,
  PDF_EXTRA_CATALOG,
  PDF_TOOLS_CATALOG,
  SOCIAL_TOOLS_CATALOG,
  TEXT_TOOLS_CATALOG,
  UTILITIES_TOOLS_CATALOG,
  UTILITY_EXTRA_CATALOG,
} from '@/lib/tools-catalog';

const SERVER_CATEGORY_COUNTS: Record<string, number> = {
  video: CREATOR_TOOLS_CATALOG.length,
  pdf: PDF_TOOLS_CATALOG.length + PDF_EXTRA_CATALOG.length,
  audio: AUDIO_TOOLS_CATALOG.length + AUDIO_SIGNALS_CATALOG.length,
  image: IMAGE_TOOLS_CATALOG.length + IMAGE_EXTRA_CATALOG.length,
  resume: 2,
  dev: DEV_TOOLS_CATALOG.length,
  data: DATA_TOOLS_CATALOG.length,
  design: DESIGN_TOOLS_CATALOG.length,
  text: TEXT_TOOLS_CATALOG.length,
  calc: CALC_TOOLS_CATALOG.length,
  social: SOCIAL_TOOLS_CATALOG.length,
  utilities: Math.max(1, UTILITIES_TOOLS_CATALOG.length + UTILITY_EXTRA_CATALOG.length - 2),
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const aleoSerif = Aleo({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-aleo',
});

const geistSans = Geist({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'optional',
  variable: '--font-sans',
});

const jakartaDisplay = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-jakarta',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'optional',
  variable: '--font-mono',
});

const SITE_URL = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'Muxaro Tools',
  alternates: {
    canonical: `${SITE_URL}/`,
  },
  title: {
    default: `Muxaro Tools — ${ALL_STUDIO_TOOLS.length} Free Browser PDF, Video, Image & Dev Tools`,
    template: '%s',
  },
  description:
    `Muxaro Tools offers ${ALL_STUDIO_TOOLS.length} free browser-local tools for PDF editing, video compression, audio DAW, image cutouts, developer utilities, and offline AI with zero ads.`,
  keywords: [
    'muxaro',
    'muxaro tools',
    'muxaro studio',
    'local-first browser tools',
    'private browser pdf tools',
    'webassembly pdf editor',
    'discord 10mb video compressor',
    'lossless video trimmer browser',
    'ocr searchable pdf',
    'offline copilot webgpu',
  ],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: `${SITE_URL}/`,
    siteName: 'Muxaro Tools',
    title: `Muxaro Tools — ${ALL_STUDIO_TOOLS.length} Local-First PDF, Media & Copilot Studios`,
    description:
      `${ALL_STUDIO_TOOLS.length} local-first browser engines for PDF editing, audio DAW, image optimization, developer utilities, and Copilot with zero sign-up and zero ads.`,
    images: [
      {
        url: '/brand/og-image.png',
        width: 1200,
        height: 630,
        alt: `Muxaro Tools — ${ALL_STUDIO_TOOLS.length} Local-First PDF, Media & Copilot Studios`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Muxaro Tools — ${ALL_STUDIO_TOOLS.length} Local-First PDF, Media & Copilot Studios`,
    description:
      `${ALL_STUDIO_TOOLS.length} local-first browser engines for PDF editing, audio DAW, image optimization, developer utilities, and Copilot.`,
    images: ['/brand/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/brand/icon-48.png', type: 'image/png', sizes: '48x48' },
      { url: '/brand/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/brand/favicon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/brand/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${aleoSerif.variable} ${jakartaDisplay.variable}`}
    >
      <head>
        <meta name="application-name" content="Muxaro Tools" />
        <meta name="apple-mobile-web-app-title" content="Muxaro Tools" />
        <meta name="google-site-verification" content="UopwkTEAXWAjZ4O61ObWf8rRIFg-BrIFfqEWWO6WqNw" />
        <meta name="google-site-verification" content="N7tgaagEBX979K9lidLlzH8P9pyUcq2YsR686w6LoRc" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildRootWebAppContextJsonLd(SITE_URL)),
          }}
        />
      </head>
      <body className="min-h-[100dvh] w-full max-w-full min-w-0 flex flex-col justify-between font-sans bg-base text-primary">
        <Script id="muxaro-theme-init" src="/theme-init.js" strategy="beforeInteractive" />
        <Suspense fallback={null}>
          <NavigationProgress />
          <NativeBackHandler />
        </Suspense>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-surface focus:text-content focus:border focus:border-line focus:shadow-md text-sm font-medium"
        >
          Skip to main content
        </a>
        <AuthProvider>
          <LocaleProvider>
            <OpenedArtifactProvider>
              <AnalyticsProvider>
                <PwaRegistrar />
                <WebWorkbenchShell toolCount={ALL_STUDIO_TOOLS.length} categoryCounts={SERVER_CATEGORY_COUNTS}>{children}</WebWorkbenchShell>
                <ConsentBanner />
                <GlobalSmartCommandLazy />
                {(process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL) ? <Analytics /> : null}
              </AnalyticsProvider>
            </OpenedArtifactProvider>
          </LocaleProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
