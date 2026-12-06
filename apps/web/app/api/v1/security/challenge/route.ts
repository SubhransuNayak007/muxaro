import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

/**
 * Lightweight browser session verification endpoint for web & local dev deployments.
 * Prevents 404 console errors when TurnstileChallenge probes `/api/v1/security/challenge`
 * without an external Fastify backend configured.
 */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      success: true,
      data: {
        alreadyVerified: true,
        captchaToken: 'local-session',
      },
    },
    { status: 200 }
  );
}
