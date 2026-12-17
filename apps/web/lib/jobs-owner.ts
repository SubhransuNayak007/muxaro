import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'muxaro_web_guest';
const g = globalThis as typeof globalThis & { __muxaroWebJobOwnerSecret?: string };

function getSigningSecret(): string {
  const configured =
    process.env.SESSION_JWT_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!g.__muxaroWebJobOwnerSecret) {
    g.__muxaroWebJobOwnerSecret = crypto.randomBytes(32).toString('hex');
  }
  return g.__muxaroWebJobOwnerSecret;
}

function signGuestId(guestId: string): string {
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(guestId).digest('base64url');
  return `${guestId}.${sig}`;
}

function verifyGuestCookie(raw: string | undefined): string | null {
  if (!raw || !raw.includes('.')) return null;
  const dotIdx = raw.lastIndexOf('.');
  const guestId = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!/^wg_[a-f0-9]{24}$/.test(guestId) || !sig) return null;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(guestId).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? guestId : null;
}

export function resolveWebJobOwner(req: NextRequest): { ownerId: string; setCookieValue?: string } {
  const existing = verifyGuestCookie(req.cookies.get(COOKIE_NAME)?.value);
  if (existing) {
    return { ownerId: existing };
  }
  const fresh = `wg_${crypto.randomBytes(12).toString('hex')}`;
  return { ownerId: fresh, setCookieValue: signGuestId(fresh) };
}

export function readVerifiedWebJobOwner(req: NextRequest): string | null {
  return verifyGuestCookie(req.cookies.get(COOKIE_NAME)?.value);
}

export function attachWebJobOwnerCookie(res: NextResponse, cookieValue?: string): NextResponse {
  if (!cookieValue) return res;
  res.cookies.set(COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1',
    maxAge: 60 * 60 * 24,
  });
  return res;
}
