import type { Metadata } from 'next';

/**
 * Muxaro Tools — Unified SEO, AEO & Structured Data (JSON-LD) Engine
 */

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return (explicit.startsWith('http') ? explicit : `https://${explicit}`).replace(/\/+$/, '');
  }
  const cfPages = process.env.CF_PAGES_URL?.trim();
  if (cfPages) {
    return (cfPages.startsWith('http') ? cfPages : `https://${cfPages}`).replace(/\/+$/, '');
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return (vercelProd.startsWith('http') ? vercelProd : `https://${vercelProd}`).replace(/\/+$/, '');
  }
  return 'https://muxaro.vercel.app';
}

export interface MetadataOptions {
  title: string;
  description: string;
  path?: string;
  noIndex?: boolean;
  ogType?: 'website' | 'article';
  ogImage?: string;
  publishedTime?: string;
  modifiedTime?: string;
  keywords?: string[];
}

export function constructMetadata({
  title,
  description,
  path = '',
  noIndex = false,
  ogType = 'website',
  ogImage = '/brand/og-image.png',
  publishedTime,
  modifiedTime,
  keywords,
}: MetadataOptions): Metadata {
  const siteUrl = getSiteUrl();
  const normalizedPath = !path || path === '/' ? '/' : path.startsWith('/') ? path : `/${path}`;
  const canonicalUrl = normalizedPath === '/' ? `${siteUrl}/` : `${siteUrl}${normalizedPath}`;
  const imageUrl = ogImage.startsWith('http') ? ogImage : `${siteUrl}${ogImage}`;

  const meta: Metadata = {
    applicationName: 'Muxaro Tools',
    title,
    description,
    keywords: keywords || [
      'muxaro',
      'muxaro tools',
      'muxaro studio',
      'free online browser tools',
      'no upload pdf tools',
      '8k video downloader',
      'image converter compress',
      'developer tools browser',
      'local ai studio',
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
    openGraph: {
      type: ogType,
      locale: 'en_US',
      url: canonicalUrl,
      siteName: 'Muxaro Tools',
      title,
      description,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
      ...(ogType === 'article' && publishedTime ? { publishedTime } : {}),
      ...(ogType === 'article' && modifiedTime ? { modifiedTime } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [imageUrl],
    },
  };

  return meta;
}

export function buildOrganizationSchema(siteUrl: string) {
  return {
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: 'Muxaro Tools',
    alternateName: ['Muxaro', 'Muxaro Studio', 'Muxaro Web Tools'],
    legalName: 'Muxaro Tools',
    url: `${siteUrl}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/brand/muxaro-brand-master.png`,
      width: '512',
      height: '512',
    },
    sameAs: [
      'https://github.com/SubhransuNayak007/muxaro',
      'https://muxaro.vercel.app',
      'https://muxaro.pages.dev',
    ],
    description:
      'Muxaro Tools is an independent, free privacy-first browser studio offering 630+ client-side tools across PDF engineering, video and audio editing, image studio, developer utilities, calculators, and offline AI workflows.',
    disambiguatingDescription:
      'Muxaro Tools (hosted at muxaro.vercel.app) is a browser-local WebAssembly utility suite covering 630+ PDF, media, image, data, and developer tools—distinct from Mux video hosting.',
    foundingDate: '2024',
    knowsAbout: [
      'Browser-Local PDF Engineering (QPDF, PDF.js, Tesseract OCR)',
      'Digital Audio & Video Processing (FFmpeg WebAssembly)',
      'Sub-7s Multi-Platform 8K Stream Resolution',
      'Zero-Upload Client-Side Image, Data, Crypto & Developer Utilities',
      'WebGPU Local AI Inference & Pyodide Python Sandbox',
    ],
    publishingPrinciples: `${siteUrl}/docs/faq`,
    securityPolicy: `${siteUrl}/privacy`,
    termsOfService: `${siteUrl}/terms`,
  };
}

export function buildRootWebAppContextJsonLd(siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildOrganizationSchema(siteUrl),
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: 'Muxaro Tools',
        alternateName: ['Muxaro', 'Muxaro Studio'],
        description:
          'Muxaro Tools: 630+ free browser-local tools for PDF editing, video & audio processing, image studio, developer utilities, calculators, and offline AI with zero uploads or ads.',
        inLanguage: 'en-US',
        publisher: {
          '@id': `${siteUrl}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/tools?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildToolSoftwareAppJsonLd({
  name,
  description,
  path,
  features,
  category = 'UtilitiesApplication',
}: {
  name: string;
  description: string;
  path: string;
  features: string[];
  category?: 'MultimediaApplication' | 'UtilitiesApplication' | 'DeveloperApplication' | 'DesignApplication';
}) {
  const siteUrl = getSiteUrl();
  const normalized = !path || path === '/' ? '/' : path.startsWith('/') ? path : `/${path}`;
  const fullUrl = `${siteUrl}${normalized}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${fullUrl}#software`,
    name,
    url: fullUrl,
    description,
    applicationCategory: category,
    operatingSystem: 'Windows, macOS, Linux, Android, iOS (Web Browser & Desktop/Mobile Apps)',
    softwareVersion: '2.0.0',
    isAccessibleForFree: true,
    inLanguage: 'en-US',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      description: 'Free browser-local tools and hybrid media processing with zero credits, zero watermarks, and zero ads.',
    },
    featureList: features,
    creator: {
      '@type': 'Organization',
      name: 'Muxaro',
      url: `${siteUrl}/`,
    },
  };
}

export function buildHowToJsonLd({
  name,
  description,
  path,
  totalTime = 'PT1M',
  steps,
}: {
  name: string;
  description: string;
  path: string;
  totalTime?: string;
  steps: Array<{ name: string; text: string }>;
}) {
  const siteUrl = getSiteUrl();
  const fullUrl = `${siteUrl}${path}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    '@id': `${fullUrl}#howto`,
    name,
    description,
    totalTime,
    estimatedCost: {
      '@type': 'MonetaryAmount',
      currency: 'USD',
      value: '0',
    },
    tool: [
      {
        '@type': 'HowToTool',
        name: 'Muxaro Tools Web Studio',
      },
      {
        '@type': 'HowToTool',
        name: 'Modern Web Browser (Chrome, Safari, Firefox, Edge)',
      },
    ],
    step: steps.map((s, idx) => ({
      '@type': 'HowToStep',
      url: `${fullUrl}#step${idx + 1}`,
      name: s.name,
      itemListElement: [
        {
          '@type': 'HowToDirection',
          text: s.text,
        },
      ],
    })),
  };
}

export function buildFaqJsonLd(
  faqs: Array<{ question: string; answer: string }>,
  options?: { path?: string; name?: string }
) {
  const siteUrl = getSiteUrl();
  const path = options?.path || '/docs/faq';
  const normalizedPath = path === '/' ? '' : path;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${siteUrl}${normalizedPath}#faq`,
    name: options?.name || 'Muxaro Tools Frequently Asked Questions',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

export function buildTechArticleJsonLd({
  title,
  description,
  path,
  publishedAt,
  updatedAt,
}: {
  title: string;
  description: string;
  path: string;
  publishedAt: string;
  updatedAt: string;
}) {
  const siteUrl = getSiteUrl();
  const fullUrl = `${siteUrl}${path}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    '@id': `${fullUrl}#article`,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': fullUrl,
    },
    headline: title,
    description,
    image: `${siteUrl}/brand/og-image.png`,
    author: {
      '@type': 'Organization',
      name: 'Muxaro Engineering Team',
      url: `${siteUrl}/`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Muxaro',
      url: `${siteUrl}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/brand/muxaro-mark.svg`,
      },
    },
    datePublished: publishedAt,
    dateModified: updatedAt,
    inLanguage: 'en-US',
  };
}

export function buildBreadcrumbsJsonLd(
  items: Array<{ name: string; path: string }>
) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.path === '/' ? `${siteUrl}/` : `${siteUrl}${item.path}`,
    })),
  };
}
