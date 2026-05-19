/* eslint-env node */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const process = globalThis.process;
const console = globalThis.console;

const ROOT = process.cwd();
const DEFAULT_ENV_FILE = path.join(ROOT, 'services', 'trading', '.env.dev');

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
  {
    key: 'governance.vote.approval_threshold',
    value: '60',
    category: 'governance',
    description: 'Community approval threshold percentage.',
  },
  {
    key: 'governance.vote.rejection_threshold',
    value: '35',
    category: 'governance',
    description: 'Community rejection threshold percentage.',
  },
  {
    key: 'governance.vote.min_participants',
    value: '3',
    category: 'governance',
    description: 'Minimum participants required before evaluating community threshold (creator implicit vote counts separately).',
  },
  {
    key: 'governance.vote.expiry_minutes',
    value: '5',
    category: 'governance',
    description: 'Voting lifetime in minutes before escalation to system review.',
  },
  {
    key: 'governance.review.system_expiry_minutes',
    value: '10',
    category: 'governance',
    description: 'System review lifetime in minutes before escalation to expert review.',
  },
  {
    key: 'governance.review.expert_expiry_minutes',
    value: '15',
    category: 'governance',
    description: 'Expert review lifetime in minutes before automatic rejection.',
  },
  {
    key: 'automatics.jobs.governance_cycle.interval_minutes',
    value: '7',
    category: 'automatics',
    description: 'Minutes between automatics governance cycles (vote-closure + alignment).',
  },
  {
    key: 'governance.reports.community_threshold',
    value: '3',
    category: 'governance',
    description: 'AggregateCount that escalates a ContentReport to ESCALATED_COMMUNITY.',
  },
  {
    key: 'governance.reports.expert_threshold',
    value: '10',
    category: 'governance',
    description: 'AggregateCount that escalates a ContentReport to ESCALATED_EXPERT.',
  },
  {
    key: 'governance.reports.rate_limit_window_seconds',
    value: '60',
    category: 'governance',
    description: 'Rolling window (seconds) for the per-actor report rate limit.',
  },
  {
    key: 'governance.reports.rate_limit_max_per_window',
    value: '5',
    category: 'governance',
    description: 'Maximum reports a single actor can file per rate-limit window.',
  },
];

async function main() {
  const updatedBy = process.env.SETTINGS_UPDATED_BY || 'system:governance-seed';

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

  console.log('Governance system settings seeded.');
  for (const setting of SETTINGS) {
    console.log(`- ${setting.key}=${setting.value}`);
  }
}

main()
  .catch((error) => {
    console.error('Failed to seed governance system settings:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
