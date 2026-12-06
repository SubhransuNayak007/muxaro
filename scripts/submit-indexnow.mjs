#!/usr/bin/env node
/**
 * Muxaro Tools — IndexNow Instant Search Ingestion Script
 * Reads URLs directly from apps/web/out/sitemap.xml (or live https://<host>/sitemap.xml)
 * and submits them in batches to IndexNow (Bing, Yandex, ChatGPT Search, Seznam, Naver).
 *
 * Usage:
 *   node scripts/submit-indexnow.mjs
 *   node scripts/submit-indexnow.mjs --host=muxaro.vercel.app
 *   node scripts/submit-indexnow.mjs https://muxaro.vercel.app/all-tools
 */

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const hostArg = args.find((a) => a.startsWith('--host='));
const INDEXNOW_KEY = process.env.INDEXNOW_KEY || 'd3e24b7a95614917a1518f97a8929e01';
const HOST = (hostArg ? hostArg.slice('--host='.length) : process.env.INDEXNOW_HOST || 'muxaro.vercel.app')
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '');
const KEY_LOCATION = `https://${HOST}/${INDEXNOW_KEY}.txt`;
const customUrls = args.filter((arg) => arg.startsWith('http://') || arg.startsWith('https://'));

function extractLocsFromXml(xml) {
  const locs = [];
  const regex = /<loc>(.*?)<\/loc>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    if (match[1]) locs.push(match[1].trim());
  }
  return locs;
}

async function resolveUrls() {
  if (customUrls.length > 0) return customUrls;

  const localSitemap = path.resolve(import.meta.dirname, '..', 'apps', 'web', 'out', 'sitemap.xml');
  if (fs.existsSync(localSitemap)) {
    const xml = fs.readFileSync(localSitemap, 'utf8');
    const urls = extractLocsFromXml(xml).map((u) =>
      u.replace(/^https?:\/\/[^/]+/, `https://${HOST}`)
    );
    if (urls.length > 0) return Array.from(new Set(urls));
  }

  try {
    const res = await fetch(`https://${HOST}/sitemap.xml`, {
      headers: { 'User-Agent': 'Muxaro-IndexNow-Agent/2.0' },
    });
    if (res.ok) {
      const xml = await res.text();
      const urls = extractLocsFromXml(xml);
      if (urls.length > 0) return Array.from(new Set(urls));
    }
  } catch {
    // Fall back below
  }

  return [
    `https://${HOST}/`,
    `https://${HOST}/all-tools`,
    `https://${HOST}/tools`,
    `https://${HOST}/tools/pdf`,
    `https://${HOST}/tools/image`,
    `https://${HOST}/tools/utilities`,
    `https://${HOST}/alternatives`,
    `https://${HOST}/docs`,
    `https://${HOST}/ai`,
  ];
}

async function run() {
  const urlList = await resolveUrls();

  console.log('='.repeat(65));
  console.log('Muxaro Tools IndexNow Search Ingestion');
  console.log('='.repeat(65));
  console.log(`Host:         ${HOST}`);
  console.log(`Key Location: ${KEY_LOCATION}`);
  console.log(`Total URLs:   ${urlList.length}`);
  console.log('='.repeat(65));

  const endpoints = [
    { name: 'IndexNow Central', url: 'https://api.indexnow.org/indexnow' },
    { name: 'Microsoft Bing', url: 'https://www.bing.com/indexnow' },
  ];

  // IndexNow accepts up to 10,000 URLs per POST; batch cleanly at 500
  const chunkSize = 500;
  let successCount = 0;

  for (let i = 0; i < urlList.length; i += chunkSize) {
    const batch = urlList.slice(i, i + chunkSize);
    const payload = {
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: KEY_LOCATION,
      urlList: batch,
    };

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'User-Agent': 'Muxaro-IndexNow-Agent/2.0',
          },
          body: JSON.stringify(payload),
        });

        if (response.ok || response.status === 200 || response.status === 202) {
          console.log(`[OK] ${endpoint.name} batch ${i / chunkSize + 1} (${batch.length} URLs): HTTP ${response.status}`);
          successCount++;
        } else {
          const errorText = await response.text().catch(() => '');
          console.warn(`[WARN] ${endpoint.name}: HTTP ${response.status} ${errorText}`);
        }
      } catch (err) {
        console.error(`[ERR] ${endpoint.name}:`, err.message);
      }
    }
  }

  console.log(`Completed IndexNow dispatch (${successCount} successful responses).`);
}

run().catch((err) => {
  console.error('Fatal error running IndexNow script:', err);
  process.exit(1);
});
