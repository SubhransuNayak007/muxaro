#!/usr/bin/env node
/**
 * MUXARO Vercel Storage & Deployment Retention Pruner
 * Keeps the newest N deployments per project and safely removes stale preview/old builds
 * to prevent Vercel storage, build cache, and source-file quota exhaustion.
 *
 * Usage:
 *   node scripts/vercel-prune-deployments.mjs          # dry-run
 *   node scripts/vercel-prune-deployments.mjs --apply  # deletes stale deployments > KEEP_COUNT
 */
import { execSync } from 'node:child_process';

const KEEP_COUNT = Number(process.env.VERCEL_KEEP_DEPLOYMENTS || 3);
const apply = process.argv.includes('--apply');

function listDeploymentUrls() {
  const raw = execSync('vercel ls --yes', { encoding: 'utf8' });
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('https://'));
}

const urls = listDeploymentUrls();
const toKeep = urls.slice(0, KEEP_COUNT);
const toDelete = urls.slice(KEEP_COUNT);

console.log(`[vercel-prune] Found ${urls.length} deployments. Keeping newest ${toKeep.length}.`);
for (const u of toKeep) console.log(`  KEEP:   ${u}`);
for (const u of toDelete) console.log(`  PRUNE:  ${u}`);

if (!apply) {
  console.log('[vercel-prune] Dry run complete. Pass --apply to remove stale deployments.');
  process.exit(0);
}

for (const u of toDelete) {
  try {
    execSync(`vercel rm ${u} --yes`, { stdio: 'inherit' });
  } catch (err) {
    console.warn(`[vercel-prune] Skipped ${u}:`, err instanceof Error ? err.message : String(err));
  }
}
