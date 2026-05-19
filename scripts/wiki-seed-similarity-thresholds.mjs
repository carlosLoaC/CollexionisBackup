/* eslint-env node */

/**
 * Seeds wiki similarity thresholds into the SystemSetting table.
 *
 * The wiki service reads these via `getSimilarityThresholds(prisma, entityKey)`
 * (services/domains/wiki/src/algorithms/system-settings.util.ts). The lookup
 * order is:
 *   1. wiki.similarity.<entityKey>.threshold.<metric>   (per-entity override)
 *   2. wiki.similarity.threshold.<metric>               (global default)
 *   3. hardcoded fallback in code (0.4 / 0.55 / 0.75)
 *
 * Seeding the global keys makes the table the effective source of truth and
 * eliminates the silent reliance on code defaults.
 *
 * Usage:
 *   node scripts/wiki-seed-similarity-thresholds.mjs
 *   SETTINGS_ENV_FILE=services/domains/wiki/.env.dev node scripts/wiki-seed-similarity-thresholds.mjs
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const process = globalThis.process;
const console = globalThis.console;

const ROOT = process.cwd();
const DEFAULT_ENV_FILE = path.join(ROOT, 'services', 'domains', 'wiki', '.env.dev');

function parseEnvValue(filePath, keys) {
  if (!existsSync(filePath)) return null;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const key of keys) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (!line.startsWith(`${key}=`)) continue;
      let value = line.slice(key.length + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      return value;
    }
  }
  return null;
}

function createPrismaClient() {
  const envFile = process.env.SETTINGS_ENV_FILE || DEFAULT_ENV_FILE;
  const connectionString =
    process.env.DATABASE_URL_SESSION
    || process.env.DATABASE_URL_TRANSACTION
    || process.env.DATABASE_URL
    || parseEnvValue(envFile, ['DATABASE_URL_SESSION', 'DATABASE_URL_TRANSACTION', 'DATABASE_URL']);

  if (!connectionString) {
    throw new Error('DATABASE_URL (or DATABASE_URL_SESSION / DATABASE_URL_TRANSACTION) is required');
  }

  const adapter = new PrismaPg(new Pool({ connectionString }));
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

const SETTINGS = [
  // ── Global similarity thresholds (apply to every wiki entity unless overridden) ──
  {
    key: 'wiki.similarity.threshold.auto_approve_max',
    value: '0.4',
    category: 'wiki',
    description: 'Maximum combined similarity score (0..1) for which a new wiki entity is auto-approved. <= this value → APPROVED.',
  },
  {
    key: 'wiki.similarity.threshold.publisher_review_min',
    value: '0.55',
    category: 'wiki',
    description: 'Minimum combined similarity score (0..1) that routes a new wiki entity to publisher review.',
  },
  {
    key: 'wiki.similarity.threshold.community_voting_min',
    value: '0.75',
    category: 'wiki',
    description: 'Minimum combined similarity score (0..1) that routes a new wiki entity straight to community voting.',
  },

  // ── Per-entity overrides (kept at the same value as the global default to make
  //    them visible / tunable in the admin UI without changing current behaviour). ──
  ...[
    'publisher',
    'collectionType',
    'collectionTag',
    'collection',
    'item',
    'itemVersion',
  ].flatMap((entity) => [
    {
      key: `wiki.similarity.${entity}.threshold.auto_approve_max`,
      value: '0.4',
      category: 'wiki',
      description: `Per-entity override (${entity}): max similarity for auto-approve. Falls back to global if absent.`,
    },
    {
      key: `wiki.similarity.${entity}.threshold.publisher_review_min`,
      value: '0.55',
      category: 'wiki',
      description: `Per-entity override (${entity}): min similarity routing to publisher review.`,
    },
    {
      key: `wiki.similarity.${entity}.threshold.community_voting_min`,
      value: '0.75',
      category: 'wiki',
      description: `Per-entity override (${entity}): min similarity routing to community voting.`,
    },
  ]),
];

async function main() {
  const updatedBy = process.env.SETTINGS_UPDATED_BY || 'system:wiki-similarity-seed';

  for (const setting of SETTINGS) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {
        value: setting.value,
        category: setting.category,
        description: setting.description,
        updatedBy,
      },
      create: {
        key: setting.key,
        value: setting.value,
        category: setting.category,
        description: setting.description,
        updatedBy,
      },
    });
  }

  console.log(`Wiki similarity system settings seeded (${SETTINGS.length} keys).`);
  for (const setting of SETTINGS) {
    console.log(`- ${setting.key}=${setting.value}`);
  }
}

main()
  .catch((error) => {
    console.error('Failed to seed wiki similarity system settings:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
