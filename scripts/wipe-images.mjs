#!/usr/bin/env node
/**
 * DESTRUCTIVE: Wipe ALL images.
 *
 * 1) Empties UserItemImage / UserItemVersionImage / UserCollectionImage tables.
 * 2) NULLs catalog image URL columns on Collection / Item / ItemVersion
 *    (`imageUrl`, `thumbnailUrl` where present).
 * 3) Lists and deletes every object in the configured Supabase Storage buckets.
 *
 * Required env:
 *   DATABASE_URL              Postgres connection string (target environment).
 *   SUPABASE_URL              Supabase project URL (https://xyz.supabase.co or local).
 *   SUPABASE_SERVICE_ROLE_KEY Service role JWT.
 *
 * Optional env:
 *   WIPE_BUCKETS              CSV of buckets to wipe (default below).
 *
 * Safety:
 *   You MUST pass --confirm "WIPE-IMAGES" or the script exits without doing anything.
 *
 * Usage:
 *   node scripts/wipe-images.mjs --confirm "WIPE-IMAGES"
 */

import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';

const DEFAULT_BUCKETS = [
  'profile-images',
  'collection-images',
  'item-images',
  'item-version-images',
  'inventory-images',
  'collexionis',
];

function arg(name) {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return null;
  return process.argv[idx + 1] || null;
}

function bail(message) {
  console.error(`\u274c ${message}`);
  process.exit(1);
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) bail(`Missing env ${name}`);
  return value.trim();
}

async function listAllObjects(supabaseUrl, key, bucket) {
  // Supabase storage REST `/storage/v1/object/list/<bucket>` returns the
  // current "directory" level. We walk recursively, depth-first.
  const PAGE_SIZE = 1000;
  const allPaths = [];

  async function listLevel(prefix) {
    const folders = [];
    let offset = 0;
    while (true) {
      const res = await fetch(`${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'apikey': key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prefix,
          limit: PAGE_SIZE,
          offset,
          sortBy: { column: 'name', order: 'asc' },
        }),
      });
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`list ${bucket} prefix="${prefix}" offset=${offset} failed (${res.status}): ${body}`);
      }
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const row of rows) {
        const name = String(row?.name || '');
        if (!name) continue;
        const isFolder = row?.id == null && row?.metadata == null;
        const fullPath = prefix ? `${prefix}/${name}` : name;
        if (isFolder) {
          folders.push(fullPath);
        } else {
          allPaths.push(fullPath);
        }
      }
      if (rows.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }
    for (const folder of folders) {
      await listLevel(folder);
    }
  }

  await listLevel('');
  return allPaths;
}

async function deleteObjects(supabaseUrl, key, bucket, paths) {
  if (paths.length === 0) return 0;
  // Supabase storage supports bulk delete via DELETE /object/<bucket> with prefixes array.
  const BATCH = 100;
  let deleted = 0;
  for (let i = 0; i < paths.length; i += BATCH) {
    const slice = paths.slice(i, i + BATCH);
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${key}`,
        'apikey': key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes: slice }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`delete ${bucket} batch failed (${res.status}): ${body}`);
    }
    const out = await res.json().catch(() => []);
    deleted += Array.isArray(out) ? out.length : slice.length;
  }
  return deleted;
}

async function wipeStorage(supabaseUrl, key, buckets) {
  const results = [];
  for (const bucket of buckets) {
    process.stdout.write(`  - ${bucket}: listing ...`);
    let objects;
    try {
      objects = await listAllObjects(supabaseUrl, key, bucket);
    } catch (err) {
      console.log(` skipped (${err.message})`);
      results.push({ bucket, listed: 0, deleted: 0, skipped: true });
      continue;
    }
    process.stdout.write(` ${objects.length} found, deleting ...`);
    const deleted = await deleteObjects(supabaseUrl, key, bucket, objects);
    console.log(` deleted ${deleted}`);
    results.push({ bucket, listed: objects.length, deleted });
  }
  return results;
}

async function wipeDatabase() {
  const connectionString =
    process.env.DATABASE_URL_SESSION ||
    process.env.DATABASE_URL_TRANSACTION ||
    process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const adapter = new PrismaPg(new pg.Pool({ connectionString }));
  const prisma = new PrismaClient({ adapter });
  try {
    const stats = {};
    // Child image tables (Cascade) — delete rows directly.
    stats.userItemImage = await prisma.userItemImage.deleteMany({});
    stats.userItemVersionImage = await prisma.userItemVersionImage.deleteMany({});
    stats.userCollectionImage = await prisma.userCollectionImage.deleteMany({});

    // Catalog NULLs.
    stats.collection = await prisma.collection.updateMany({
      data: { imageUrl: null, thumbnailUrl: null },
    });
    stats.item = await prisma.item.updateMany({
      data: { imageUrl: null },
    });
    stats.itemVersion = await prisma.itemVersion.updateMany({
      data: { imageUrl: null },
    });

    return stats;
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const confirm = arg('--confirm');
  if (confirm !== 'WIPE-IMAGES') {
    console.error('Refusing to run without --confirm "WIPE-IMAGES".');
    console.error('This will delete EVERY image (DB rows + Storage objects).');
    process.exit(2);
  }

  const databaseUrl = requireEnv('DATABASE_URL');
  const supabaseUrl = requireEnv('SUPABASE_URL').replace(/\/+$/, '');
  const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

  const buckets = (process.env.WIPE_BUCKETS || DEFAULT_BUCKETS.join(','))
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);

  console.log('\u26a0\ufe0f  Destructive image wipe starting.');
  console.log(`   DATABASE_URL  : ${databaseUrl.replace(/:[^@/]+@/, ':***@')}`);
  console.log(`   SUPABASE_URL  : ${supabaseUrl}`);
  console.log(`   BUCKETS       : ${buckets.join(', ')}`);
  console.log('');

  console.log('\u2192 Wiping database image references ...');
  const dbStats = await wipeDatabase();
  console.log('  rows affected:');
  for (const [k, v] of Object.entries(dbStats)) {
    console.log(`    ${k}: ${v.count}`);
  }

  console.log('\u2192 Wiping Supabase Storage objects ...');
  const storageStats = await wipeStorage(supabaseUrl, serviceRoleKey, buckets);
  const totalListed = storageStats.reduce((s, r) => s + (r.listed || 0), 0);
  const totalDeleted = storageStats.reduce((s, r) => s + (r.deleted || 0), 0);
  console.log(`  total: listed=${totalListed} deleted=${totalDeleted}`);

  console.log('');
  console.log('\u2705 Done.');
}

main().catch((err) => {
  console.error('\u274c Wipe failed:', err);
  process.exit(1);
});
