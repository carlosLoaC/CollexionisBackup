#!/usr/bin/env node
/**
 * PIONNER backfill — grants the Economy PIONNER achievement to every existing
 * Actor that registered on/before PIONNER_WINDOW_END (defaults to "open" window).
 *
 * Idempotent: the EconomyAchievementUnlock table has a unique constraint on
 * (authUserId, code), so re-running is safe. The script reports how many new
 * rows were inserted and how many were already present.
 *
 * Usage:
 *   MIGRATION_ENV_FILE=services/domains/auth/.env.dev node scripts/backfill-pionner.mjs
 *   MIGRATION_ENV_FILE=services/domains/auth/.env.dev PIONNER_WINDOW_END=2026-08-01 node scripts/backfill-pionner.mjs
 *   DRY_RUN=1 node scripts/backfill-pionner.mjs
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
    console.warn(`[pionner-backfill] Could not load ${envFile}: ${err.message}`);
  }
}

async function main() {
  loadEnv();

  const cutoffRaw = process.env.PIONNER_WINDOW_END;
  const cutoff = cutoffRaw && !Number.isNaN(Date.parse(cutoffRaw)) ? new Date(cutoffRaw) : null;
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
    const whereActor = {
      authUserId: { not: null },
      ...(cutoff ? { createdAt: { lte: cutoff } } : {}),
    };

    const eligible = await prisma.actor.findMany({
      where: whereActor,
      select: { authUserId: true, createdAt: true },
    });

    console.log(
      `[pionner-backfill] eligible actors: ${eligible.length} (cutoff=${cutoff?.toISOString() ?? 'open'}, dryRun=${dryRun})`,
    );

    if (eligible.length === 0) return;

    const existing = await prisma.economyAchievementUnlock.findMany({
      where: { code: 'PIONNER', authUserId: { in: eligible.map((a) => a.authUserId) } },
      select: { authUserId: true },
    });
    const existingSet = new Set(existing.map((e) => e.authUserId));

    const toInsert = eligible
      .filter((a) => !existingSet.has(a.authUserId))
      .map((a) => ({
        authUserId: a.authUserId,
        code: 'PIONNER',
        points: 0,
        tokensGranted: null,
        metadata: { source: 'backfill-pionner', registeredAt: a.createdAt.toISOString() },
      }));

    console.log(
      `[pionner-backfill] already present: ${existingSet.size}, to insert: ${toInsert.length}`,
    );

    if (dryRun || toInsert.length === 0) return;

    const result = await prisma.economyAchievementUnlock.createMany({
      data: toInsert,
      skipDuplicates: true,
    });

    console.log(`[pionner-backfill] inserted: ${result.count}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[pionner-backfill] failed:', err);
  process.exit(1);
});
