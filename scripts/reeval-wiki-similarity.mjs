#!/usr/bin/env node
/**
 * Re-evaluate wiki entities currently stuck in non-final, non-APPROVED
 * `suggestionStatus` using the FIXED similarity algorithm (values-only, no
 * key bias). Entities whose new decision is APPROVED are flipped to APPROVED
 * + `approvedAt = now`, and their derived rows cascade-flip.
 *
 * Background: the previous similarity engine stringified the whole record
 * (including key names like "name", "description", "year"), which polluted
 * the token set and inflated Jaccard/Dice/Levenshtein scores between
 * unrelated entities. Legacy rows created under that bias remain in
 * COMMUNITY_VOTING / PUBLISHER_REVIEW / SYSTEM_REVIEW even though under the
 * corrected algorithm they would have auto-approved.
 *
 * Idempotent. Safe to re-run.
 *
 * Usage:
 *   MIGRATION_ENV_FILE=services/domains/wiki/.env.dev node scripts/reeval-wiki-similarity.mjs
 *   DRY_RUN=1 ... (preview only)
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { Pool } from 'pg';

const DEFAULT_THRESHOLDS = {
  autoApproveMax: 0.4,
  publisherReviewMin: 0.55,
  communityVotingMin: 0.75,
};

const NON_FINAL_NON_APPROVED = [
  'PENDING',
  'SIMILARITY_CHECK',
  'PUBLISHER_REVIEW',
  'COMMUNITY_VOTING',
  'SYSTEM_REVIEW',
];

function loadEnv() {
  const envFile = process.env.MIGRATION_ENV_FILE;
  if (!envFile) return;
  const absolute = resolve(process.cwd(), envFile);
  try {
    const contents = readFileSync(absolute, 'utf8');
    for (const rawLine of contents.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch (err) {
    console.warn(`[reeval-wiki] Could not load ${envFile}: ${err.message}`);
  }
}

// ─── Similarity (mirror of services/domains/wiki/src/wiki_suggestions/suggestion-similarity.util.ts) ───

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function flattenValues(value, out = []) {
  if (value === null || value === undefined) return out;
  if (typeof value === 'string') {
    const t = value.trim();
    if (!t) return out;
    if (UUID_RE.test(t)) return out;
    out.push(t);
    return out;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    out.push(String(value));
    return out;
  }
  if (value instanceof Date) {
    out.push(value.toISOString());
    return out;
  }
  if (Array.isArray(value)) {
    for (const v of value) flattenValues(v, out);
    return out;
  }
  if (typeof value === 'object') {
    for (const v of Object.values(value)) flattenValues(v, out);
    return out;
  }
  return out;
}

function contentFromData(data) {
  return flattenValues(data).join(' ');
}

function tokenize(text) {
  return new Set(
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2),
  );
}

function jaccard(a, b) {
  const at = tokenize(a);
  const bt = tokenize(b);
  if (at.size === 0 && bt.size === 0) return 0;
  let inter = 0;
  for (const t of at) if (bt.has(t)) inter += 1;
  const union = at.size + bt.size - inter;
  return union > 0 ? inter / union : 0;
}

function ngrams(value, n) {
  const norm = value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (norm.length < n) return new Set([norm]);
  const out = new Set();
  for (let i = 0; i <= norm.length - n; i += 1) out.add(norm.slice(i, i + n));
  return out;
}

function dice(a, b, n = 2) {
  const ag = ngrams(a, n);
  const bg = ngrams(b, n);
  if (!ag.size && !bg.size) return 0;
  let inter = 0;
  for (const t of ag) if (bg.has(t)) inter += 1;
  return (2 * inter) / (ag.size + bg.size || 1);
}

function lev(a, b) {
  const aa = a.toLowerCase();
  const bb = b.toLowerCase();
  const dp = Array.from({ length: aa.length + 1 }, () => new Array(bb.length + 1).fill(0));
  for (let i = 0; i <= aa.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= bb.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= aa.length; i += 1) {
    for (let j = 1; j <= bb.length; j += 1) {
      const c = aa[i - 1] === bb[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + c);
    }
  }
  return dp[aa.length][bb.length];
}

function levSim(a, b) {
  const m = Math.max(a.length, b.length, 1);
  return 1 - lev(a, b) / m;
}

function combined(a, b) {
  return Math.max(0, Math.min(1, jaccard(a, b) * 0.35 + dice(a, b, 2) * 0.4 + levSim(a, b) * 0.25));
}

const NAME_KEYS = ['name', 'title', 'Name', 'Title'];
function extractName(data) {
  for (const k of NAME_KEYS) {
    const v = data?.[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}
function extractRest(data) {
  if (!data) return '';
  const filtered = {};
  for (const [k, v] of Object.entries(data)) {
    if (NAME_KEYS.includes(k)) continue;
    filtered[k] = v;
  }
  return contentFromData(filtered);
}
function weightedSimilarity(a, b) {
  const an = extractName(a);
  const bn = extractName(b);
  const ar = extractRest(a);
  const br = extractRest(b);
  if (!an || !bn) {
    return combined(an ? `${an} ${ar}` : ar, bn ? `${bn} ${br}` : br);
  }
  return Math.max(0, Math.min(1, combined(an, bn) * 0.7 + combined(ar, br) * 0.3));
}

function decideStatus(score, t = DEFAULT_THRESHOLDS) {
  if (score <= t.autoApproveMax) return 'APPROVED';
  if (score >= t.communityVotingMin) return 'COMMUNITY_VOTING';
  if (score >= t.publisherReviewMin) return 'PUBLISHER_REVIEW';
  return 'SYSTEM_REVIEW';
}

// ─── Re-evaluation per entity ───

async function reevaluateGroup(prisma, label, list, candidateAll, fields, options = {}) {
  const dryRun = options.dryRun;
  const onApprove = options.onApprove; // optional cascade callback
  let promoted = 0;

  for (const row of list) {
    const myData = {};
    for (const f of fields) myData[f] = row[f];

    let highest = 0;
    for (const other of candidateAll) {
      if (other.id === row.id) continue;
      const otherData = {};
      for (const f of fields) otherData[f] = other[f];
      const score = weightedSimilarity(myData, otherData);
      if (score > highest) highest = score;
    }

    const decision = decideStatus(highest);
    if (decision === 'APPROVED' && row.suggestionStatus !== 'APPROVED') {
      promoted += 1;
      console.log(`  [${label}] ${row.id} "${row.name ?? ''}" ${row.suggestionStatus} → APPROVED (score=${highest.toFixed(3)})`);
      if (!dryRun) {
        await prisma[label].update({
          where: { id: row.id },
          data: { suggestionStatus: 'APPROVED', approvedAt: new Date() },
        });
        if (onApprove) await onApprove(row);
      }
    }
  }
  return promoted;
}

async function main() {
  loadEnv();
  const dryRun = /^(1|true|yes)$/i.test(process.env.DRY_RUN ?? '');

  const connectionString =
    process.env.DATABASE_URL_SESSION ||
    process.env.DATABASE_URL_TRANSACTION ||
    process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');

  const adapter = new PrismaPg(new Pool({ connectionString }));
  const prisma = new PrismaClient({ adapter });
  console.log(`[reeval-wiki] dryRun=${dryRun}`);

  try {
    const totals = {};

    // ── Publisher ──
    {
      const all = await prisma.publisher.findMany({
        select: { id: true, name: true, description: true, websiteUrl: true, countryCode: true, foundedYear: true, suggestionStatus: true },
      });
      const stale = all.filter((r) => NON_FINAL_NON_APPROVED.includes(r.suggestionStatus));
      console.log(`\n[Publisher] candidates=${stale.length} (out of ${all.length})`);
      totals.publisher = await reevaluateGroup(prisma, 'publisher', stale, all,
        ['name', 'description', 'websiteUrl', 'countryCode', 'foundedYear'], { dryRun });
    }

    // ── CollectionType ──
    {
      const all = await prisma.collectionType.findMany({
        select: { id: true, name: true, description: true, metadataType: true, metadataSchema: true, supportsContainer: true, defaultContainerType: true, defaultNumberingType: true, suggestionStatus: true },
      });
      const stale = all.filter((r) => NON_FINAL_NON_APPROVED.includes(r.suggestionStatus));
      console.log(`\n[CollectionType] candidates=${stale.length} (out of ${all.length})`);
      totals.collectionType = await reevaluateGroup(prisma, 'collectionType', stale, all,
        ['name', 'description', 'metadataType', 'metadataSchema', 'supportsContainer', 'defaultContainerType', 'defaultNumberingType'], { dryRun });
    }

    // ── CollectionTag ──
    {
      const all = await prisma.collectionTag.findMany({
        select: { id: true, name: true, description: true, imageUrl: true, collectionTypeId: true, parentTagId: true, suggestionStatus: true },
      });
      const stale = all.filter((r) => NON_FINAL_NON_APPROVED.includes(r.suggestionStatus));
      console.log(`\n[CollectionTag] candidates=${stale.length} (out of ${all.length})`);
      totals.collectionTag = await reevaluateGroup(prisma, 'collectionTag', stale, all,
        ['name', 'description', 'imageUrl', 'collectionTypeId', 'parentTagId'], { dryRun });
    }

    // ── Collection (cascade children Items + ItemVersions) ──
    {
      const all = await prisma.collection.findMany({
        select: {
          id: true, name: true, description: true, year: true, edition: true, series: true,
          totalItems: true, numberingType: true, containerType: true, rarity: true,
          collectionTypeId: true, publisherId: true, collectionTagId: true, metadata: true,
          suggestionStatus: true,
        },
      });
      // Same publisher = same scope (wiki service scopes by publisherId).
      const byPublisher = new Map();
      for (const r of all) {
        const k = r.publisherId || '__none__';
        if (!byPublisher.has(k)) byPublisher.set(k, []);
        byPublisher.get(k).push(r);
      }
      const stale = all.filter((r) => NON_FINAL_NON_APPROVED.includes(r.suggestionStatus));
      console.log(`\n[Collection] candidates=${stale.length} (out of ${all.length})`);

      let cascaded = 0;
      for (const row of stale) {
        const scope = byPublisher.get(row.publisherId || '__none__') || [];
        const promoted = await reevaluateGroup(prisma, 'collection', [row], scope,
          ['name', 'description', 'year', 'edition', 'series', 'totalItems', 'numberingType', 'containerType', 'rarity', 'collectionTypeId', 'publisherId', 'collectionTagId', 'metadata'],
          {
            dryRun,
            onApprove: async (parent) => {
              const oldStatus = parent.suggestionStatus;
              const itemResult = await prisma.item.updateMany({
                where: { collectionId: parent.id, suggestionStatus: oldStatus },
                data: { suggestionStatus: 'APPROVED', approvedAt: new Date() },
              });
              const itemVersionResult = await prisma.itemVersion.updateMany({
                where: { item: { collectionId: parent.id }, suggestionStatus: oldStatus },
                data: { suggestionStatus: 'APPROVED', approvedAt: new Date() },
              });
              cascaded += itemResult.count + itemVersionResult.count;
              console.log(`    cascade Items=${itemResult.count} ItemVersions=${itemVersionResult.count}`);
            },
          });
        totals.collection = (totals.collection || 0) + promoted;
      }
      totals.collectionCascade = cascaded;
    }

    // ── Standalone Items (parent APPROVED but child still legacy PENDING) ──
    {
      const stale = await prisma.item.findMany({
        where: {
          suggestionStatus: { in: NON_FINAL_NON_APPROVED },
          collection: { suggestionStatus: 'APPROVED' },
        },
        select: { id: true, collectionId: true, suggestionStatus: true },
      });
      console.log(`\n[Item legacy-under-approved-collection] candidates=${stale.length}`);
      if (!dryRun && stale.length > 0) {
        const result = await prisma.item.updateMany({
          where: { id: { in: stale.map((i) => i.id) } },
          data: { suggestionStatus: 'APPROVED', approvedAt: new Date() },
        });
        console.log(`  promoted ${result.count} item(s)`);
        totals.itemsLegacy = result.count;
      } else {
        totals.itemsLegacy = stale.length;
      }
    }

    // ── Standalone ItemVersions (parent Item APPROVED) ──
    {
      const stale = await prisma.itemVersion.findMany({
        where: {
          suggestionStatus: { in: NON_FINAL_NON_APPROVED },
          item: { suggestionStatus: 'APPROVED' },
        },
        select: { id: true, itemId: true, suggestionStatus: true },
      });
      console.log(`\n[ItemVersion legacy-under-approved-item] candidates=${stale.length}`);
      if (!dryRun && stale.length > 0) {
        const result = await prisma.itemVersion.updateMany({
          where: { id: { in: stale.map((v) => v.id) } },
          data: { suggestionStatus: 'APPROVED', approvedAt: new Date() },
        });
        console.log(`  promoted ${result.count} item version(s)`);
        totals.itemVersionsLegacy = result.count;
      } else {
        totals.itemVersionsLegacy = stale.length;
      }
    }

    console.log('\n[reeval-wiki] Summary:', JSON.stringify(totals, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[reeval-wiki] failed:', err);
  process.exit(1);
});
