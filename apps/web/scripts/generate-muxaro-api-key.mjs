import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(webRoot, '.env.local');
const key = `mux_live_${randomBytes(32).toString('base64url')}`;

const writeLocal = process.argv.includes('--write-local');
const rotateLocal = process.argv.includes('--rotate-local');

if (writeLocal || rotateLocal) {
  const current = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
  const hasKey = /^MUXARO_API_KEY\s*=/m.test(current);
  if (writeLocal && hasKey) {
    console.error('MUXARO_API_KEY already exists in apps/web/.env.local. Use --rotate-local to replace it.');
    process.exit(1);
  }
  const updated = hasKey
    ? current.replace(/^MUXARO_API_KEY\s*=.*$/m, `MUXARO_API_KEY=${key}`)
    : `${current}${current && !current.endsWith('\n') ? '\n' : ''}MUXARO_API_KEY=${key}\n`;
  writeFileSync(envPath, updated, { mode: 0o600 });
  console.log(`${rotateLocal ? 'Rotated' : 'Saved'} MUXARO_API_KEY in ${envPath}`);
} else {
  console.log(key);
}
