#!/usr/bin/env node
/* eslint-env node */

/**
 * Global SystemPosts seeder.
 *
 * Inserts a small cohort of untargeted (targetActorId = null) global
 * announcement SystemPosts so the composed home feed always has at
 * least a baseline of content on fresh environments. Idempotent —
 * checks for an existing template key before inserting.
 *
 * Usage:
 *   node scripts/seed-global-system-posts.mjs
 *   SEED_SOCIAL_ENV_FILE=services/domains/social/.env.dev \
 *     node scripts/seed-global-system-posts.mjs
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const process = globalThis.process;
const console = globalThis.console;

const ROOT = process.cwd();
const DEFAULT_ENV_FILE = path.join(
  ROOT,
  'services',
  'domains',
  'social',
  '.env.dev',
);

function parseEnvValue(filePath, keys) {
  if (!existsSync(filePath)) return null;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const key of keys) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (!line.startsWith(`${key}=`)) continue;
      return line.slice(key.length + 1).trim();
    }
  }
  return null;
}

function createPrismaClient() {
  const envFile = process.env.SEED_SOCIAL_ENV_FILE || DEFAULT_ENV_FILE;
  const connectionString =
    process.env.DATABASE_URL_SESSION ||
    process.env.DATABASE_URL_TRANSACTION ||
    process.env.DATABASE_URL ||
    parseEnvValue(envFile, [
      'DATABASE_URL_SESSION',
      'DATABASE_URL_TRANSACTION',
      'DATABASE_URL',
    ]);

  if (!connectionString) {
    throw new Error(
      'DATABASE_URL (or DATABASE_URL_SESSION / DATABASE_URL_TRANSACTION) is required',
    );
  }

  const adapter = new PrismaPg(new Pool({ connectionString }));
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

// Global announcements — bucket = exploration so they never crowd out
// personalized content. Authored by Collexionis (the home feed renderer
// resolves the avatar + display name locally for any SYSTEM_EVENT card,
// so we don't need to attach an authorName/avatarUrl in the payload).
//
// imageUrl is intentionally null: the mobile renderer paints a branded
// editorial halo using the wordmark when no hero is provided. Operators can
// later attach a hero URL by editing the row directly without code changes.
//
// NOTE: the previous launch cohort included a `global.announce.football_cup_2026`
// post, but that announcement is now driven by the real Panini 2026 World
// Cup Collection in `seed-collexionis-campaign-posts.mjs`. It is pruned
// there so the same album is not announced twice.
const GLOBAL_POSTS = [
  {
    templateKey: 'global.announce.launch',
    title: 'Collexionis llega a tu bolsillo',
    renderedBody:
      'Tu colección, en cualquier lugar. Publica piezas, descubre comunidades y acuerda intercambios con confianza.',
    templateData: {
      distributionBucket: 'exploration',
      rankingSeedScore: 0.5,
      language: 'es',
    },
  },
  {
    templateKey: 'global.tip.showcase_public',
    title: 'Tu Vitrina pública, tu mejor carta de presentación',
    renderedBody:
      'Activa tu Vitrina para que otros coleccionistas encuentren tus piezas y te propongan intercambios reales.',
    templateData: {
      distributionBucket: 'adjacent',
      rankingSeedScore: 0.62,
      language: 'es',
    },
  },
];

async function main() {
  let created = 0;
  let skipped = 0;
  let updated = 0;

  // Drop the obsolete world-cup announcement now driven by the real
  // Collection-backed campaign seeder.
  const obsoleteKeys = ['global.announce.football_cup_2026'];
  const pruned = await prisma.systemPost.deleteMany({
    where: { templateKey: { in: obsoleteKeys }, targetActorId: null },
  });

  for (const entry of GLOBAL_POSTS) {
    const existing = await prisma.systemPost.findFirst({
      where: {
        templateKey: entry.templateKey,
        targetActorId: null,
      },
      select: { id: true },
    });
    if (existing) {
      // Re-apply the canonical templateData so older rows pick up the new
      // shape (e.g., updated ranking scores) without manual SQL.
      await prisma.systemPost.update({
        where: { id: existing.id },
        data: {
          title: entry.title,
          renderedBody: entry.renderedBody,
          templateData: entry.templateData,
          imageUrl: null,
        },
      });
      updated++;
      skipped++;
      continue;
    }

    await prisma.systemPost.create({
      data: {
        templateKey: entry.templateKey,
        templateData: entry.templateData,
        targetActorId: null,
        title: entry.title,
        renderedBody: entry.renderedBody,
        imageUrl: null,
      },
    });
    created++;
  }

  console.log(
    `[seed-global-system-posts] pruned=${pruned.count} created=${created} updated=${updated} total=${GLOBAL_POSTS.length}`,
  );
}

main()
  .catch((err) => {
    console.error('[seed-global-system-posts] failed', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
