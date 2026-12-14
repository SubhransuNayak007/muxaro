import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend } from '@/lib/backend-proxy';

export const runtime = 'nodejs';

/**
 * Proxies to Fastify backend when API_INTERNAL_URL is set; otherwise serves lightweight session probe
 * (or requires Turnstile when CLOUDFLARE_TURNSTILE_SECRET_KEY / NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured).
 */
export async function GET(req: NextRequest) {
  const proxied = await proxyToBackend(req, 'security/challenge');
  if (proxied) return proxied;
  const turnstileEnabled = Boolean(
    process.env.TURNSTILE_SECRET_KEY?.trim() || process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim()
  );
  return NextResponse.json(
    {
      ok: true,
      success: true,
      data: {
        alreadyVerified: !turnstileEnabled,
        turnstileRequired: turnstileEnabled,
        captchaToken: turnstileEnabled ? undefined : 'local-session',
      },
    },
    { status: 200 }
  );
}
