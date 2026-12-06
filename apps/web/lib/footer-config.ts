/**
 * Editable configuration for the global MUXARO footer.
 * Update columns, links, status pill, or colophon items here without editing JSX.
 */
export interface FooterLinkItem {
  labelKey?: 'navTools' | 'navDownloads' | 'navSettings' | 'navAi' | 'navDocs';
  label?: string;
  href?: string;
  external?: boolean;
  textOnly?: boolean;
}

export interface FooterColumn {
  id: string;
  title: string;
  links: FooterLinkItem[];
}

export interface FooterConfig {
  brandName: string;
  wordmarkText: string;
  columns: FooterColumn[];
  quickActions: Array<{
    label: string;
    href: string;
  }>;
  statusText: string;
}

export const FOOTER_CONFIG: FooterConfig = {
  brandName: 'MUXARO',
  wordmarkText: 'MUXARO',
  statusText: 'Client-side engines active',
  quickActions: [
    { label: 'Open Copilot', href: '/ai' },
    { label: 'Browse Studios', href: '/tools' },
  ],
  columns: [
    {
      id: 'studios',
      title: 'Studios',
      links: [
        { label: 'Video & Streams', href: '/tools?section=video' },
        { label: 'PDF Suite', href: '/tools/pdf' },
        { label: 'Image Studio', href: '/tools/image' },
        { label: 'Audio & Speech', href: '/tools?section=audio' },
        { label: 'Utilities & Data', href: '/tools/utilities' },
      ],
    },
    {
      id: 'workspace',
      title: 'Workspace',
      links: [
        { labelKey: 'navAi', href: '/ai' },
        { labelKey: 'navTools', href: '/tools' },
        { label: 'All Tools Directory', href: '/all-tools' },
        { label: 'Recent', href: '/recent' },
        { label: 'Favorites', href: '/favorites' },
        { labelKey: 'navDownloads', href: '/downloads' },
        { labelKey: 'navSettings', href: '/settings' },
      ],
    },
    {
      id: 'trust',
      title: 'Resources',
      links: [
        { labelKey: 'navDocs', href: '/docs' },
        { label: 'Security', href: '/docs/security', external: true },
        { label: 'Privacy', href: '/privacy' },
        { label: 'Terms', href: '/terms' },
        { label: 'DMCA', href: '/dmca' },
      ],
    },
    {
      id: 'about',
      title: 'About',
      links: [
        { label: 'Subhransu Nayak', textOnly: true },
        {
          label: 'Portfolio',
          href: 'https://subhransu-nayak-portfolio.vercel.app/',
          external: true,
        },
        {
          label: 'LinkedIn',
          href: 'https://www.linkedin.com/in/subhransu-nayak-4b33383a7/',
          external: true,
        },
      ],
    },
  ],
};
