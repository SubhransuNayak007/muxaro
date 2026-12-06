import { redirect } from 'next/navigation';
import { getSiteUrl } from '@/lib/seo';

export const metadata = {
  title: 'Documentation — Muxaro Tools',
  description: 'Official documentation, architecture guides, and browser-local engine specifications for Muxaro Tools.',
  robots: { index: true, follow: true },
  alternates: { canonical: `${getSiteUrl()}/docs` },
};

/**
 * Direct shortcut route /doc -> redirects to canonical /docs
 */
export default function DocShortcutPage() {
  redirect('/docs');
}
