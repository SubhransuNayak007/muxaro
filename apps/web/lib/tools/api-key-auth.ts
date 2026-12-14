import { createHash, timingSafeEqual } from 'node:crypto';

type ApiKeyCheck = { configured: boolean; authorized: boolean };

function configuredApiKeys(): string[] {
  return [process.env.MUXARO_API_KEY, process.env.MUXARO_API_KEYS]
    .filter((value): value is string => Boolean(value?.trim()))
    .flatMap((value) => value.split(/[\n,]/))
    .map((value) => value.trim())
    .filter(Boolean);
}

export function checkMuxaroApiKey(request: Request): ApiKeyCheck {
  const allowedKeys = configuredApiKeys();
  if (allowedKeys.length === 0) {
    const allowPublicInProd = process.env.ALLOW_PUBLIC_TOOLS_API === 'true';
    return {
      configured: false,
      authorized: process.env.NODE_ENV !== 'production' || allowPublicInProd,
    };
  }

  const authorization = request.headers.get('authorization') || '';
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim();
  const candidate = bearer || request.headers.get('x-api-key')?.trim() || '';
  if (!candidate || candidate.length > 512) return { configured: true, authorized: false };

  const candidateDigest = createHash('sha256').update(candidate).digest();
  const authorized = allowedKeys.some((key) => {
    const keyDigest = createHash('sha256').update(key).digest();
    return timingSafeEqual(candidateDigest, keyDigest);
  });
  return { configured: true, authorized };
}
