#!/usr/bin/env node
/**
 * Item suggestionStatus backfill — promotes Items (and their ItemVersions) to
 * the same `suggestionStatus` as their parent Collection when the parent has
 * already been APPROVED.
 *
 * Background:
 * Historically, items derived from a Collection were always created with
 * `suggestionStatus = PENDING`, even when the Collection itself was
 * auto-approved (AUTO_APPROVED_FROM_NONE). This blocked downstream flows that
 * assume an approved item under an approved collection. The wiki service was
 * fixed to inherit the parent state forward; this script repairs legacy rows.
 *
 * Idempotent: only updates rows whose `suggestionStatus` does not yet match
 * the parent. Re-running is safe and fast.
 *
 * Usage:
 *   MIGRATION_ENV_FILE=services/domains/wiki/.env.dev node scripts/backfill-item-suggestion-status.mjs
 *   DRY_RUN=1 node scripts/backfill-item-suggestion-status.mjs
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { Pool } from 'pg';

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
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch (err) {
    console.warn(`[item-status-backfill] Could not load ${envFile}: ${err.message}`);
  }
}

async function main() {
  loadEnv();

  const dryRun = /^(1|true|yes)$/i.test(process.env.DRY_RUN ?? '');

  const connectionString =
    process.env.DATABASE_URL_SESSION ||
    process.env.DATABASE_URL_TRANSACTION ||
    process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL (or DATABASE_URL_SESSION / DATABASE_URL_TRANSACTION) is required',
    );
  }
  const adapter = new PrismaPg(new Pool({ connectionString }));
  const prisma = new PrismaClient({ adapter });
  try {
    // Step 1: Items whose parent Collection is APPROVED but they are not.
    const staleItems = await prisma.item.findMany({
      where: {
        suggestionStatus: { not: 'APPROVED' },
        collection: { suggestionStatus: 'APPROVED' },
      },
      select: { id: true, collectionId: true },
    });

    console.log(
      `[item-status-backfill] stale items: ${staleItems.length} (dryRun=${dryRun})`,
    );

    if (!dryRun && staleItems.length > 0) {
      const now = new Date();
      const itemUpdate = await prisma.item.updateMany({
        where: { id: { in: staleItems.map((i) => i.id) } },
        data: {
          suggestionStatus: 'APPROVED',
          approvedAt: now,
        },
      });
      console.log(`[item-status-backfill] items updated: ${itemUpdate.count}`);
    }

    // Step 2: ItemVersions whose parent Item is APPROVED but they are not.
    const staleVersions = await prisma.itemVersion.findMany({
      where: {
        suggestionStatus: { not: 'APPROVED' },
        item: { suggestionStatus: 'APPROVED' },
      },
      select: { id: true, itemId: true },
    });

    console.log(
      `[item-status-backfill] stale item versions: ${staleVersions.length}`,
    );

    if (!dryRun && staleVersions.length > 0) {
      const now = new Date();
      const versionUpdate = await prisma.itemVersion.updateMany({
        where: { id: { in: staleVersions.map((v) => v.id) } },
        data: {
          suggestionStatus: 'APPROVED',
          approvedAt: now,
        },
      });
      console.log(`[item-status-backfill] item versions updated: ${versionUpdate.count}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[item-status-backfill] failed:', err);
  process.exit(1);
});
