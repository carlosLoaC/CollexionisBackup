#!/usr/bin/env node
// Reconciliation entrypoint for the wiki market-price aggregator.
// Intended for nightly cron (Render Cron Job, GitHub Actions, etc.).
//
// Required env:
//   WIKI_API_URL          base URL of wiki service (e.g. https://wiki.collexionis.com)
//   SYSTEM_API_KEY        shared internal token (must match wiki SYSTEM_API_KEY)
// Optional env:
//   RECONCILE_SINCE_HOURS default 26 (covers last day + small overlap)
//   RECONCILE_LIMIT       default 2000

const wikiUrl = (process.env.WIKI_API_URL || process.env.WIKI_INTERNAL_URL || '').replace(/\/+$/, '');
const apiKey = process.env.SYSTEM_API_KEY || process.env.SERVICE_TOKEN_INTERNAL || process.env.SERVICE_SECRET || '';

if (!wikiUrl) {
  console.error('[reconcile] missing WIKI_API_URL');
  process.exit(2);
}
if (!apiKey) {
  console.error('[reconcile] missing SYSTEM_API_KEY');
  process.exit(2);
}

const sinceHours = Number(process.env.RECONCILE_SINCE_HOURS) || 26;
const limit = Number(process.env.RECONCILE_LIMIT) || 2000;

const url = `${wikiUrl}/wiki/internal/market-price/reconcile`;

(async () => {
  const start = Date.now();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-system-key': apiKey,
      },
      body: JSON.stringify({ sinceHours, limit }),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(`[reconcile] HTTP ${res.status}: ${text.slice(0, 500)}`);
      process.exit(1);
    }
    console.log(`[reconcile] done in ${Date.now() - start}ms: ${text}`);
  } catch (err) {
    console.error(`[reconcile] error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
})();
