/* eslint-env node */
/**
 * Seed the canonical "Collexionis" COMPANY actor.
 *
 * This actor is the authoring identity for every system-generated
 * publication (campaign posts, global announcements, automated wiki
 * updates, etc.) and the organization under which all internal
 * collaborators are eventually grouped.
 *
 * Idempotent: matches by Organization.legalName='Collexionis' and
 * Profile.username='collexionis'. Re-running refreshes display data
 * (avatar, banner, description) but never duplicates rows.
 *
 * Run:
 *   node scripts/seed-collexionis-system-actor.mjs
 *
 * Optional env:
 *   SETTINGS_ENV_FILE — alternate .env file with DATABASE_URL_*.
 *   COLLEXIONIS_SYSTEM_AVATAR_URL — override avatar URL.
 *   COLLEXIONIS_SYSTEM_BANNER_URL — override banner URL.
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const process = globalThis.process;
const console = globalThis.console;

const ROOT = process.cwd();
const DEFAULT_ENV_FILE = path.join(ROOT, 'services', 'domains', 'social', '.env.dev');

const SYSTEM_USERNAME = 'collexionis';
const SYSTEM_DISPLAY_NAME = 'Collexionis';
const SYSTEM_LEGAL_NAME = 'Collexionis';
const SYSTEM_NICKNAME = 'collexionis';
const SYSTEM_AVATAR_URL =
  process.env.COLLEXIONIS_SYSTEM_AVATAR_URL || 'https://www.collexionis.com/brand/logo-cx.png';
const SYSTEM_BANNER_URL =
  process.env.COLLEXIONIS_SYSTEM_BANNER_URL ||
  'https://www.collexionis.com/brand/wordmark-removebg.png';
const SYSTEM_DESCRIPTION =
  'Cuenta oficial de Collexionis. Aquí publicamos lanzamientos, novedades de catálogo, ' +
  'campañas y guías para coleccionistas.';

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
    process.env.DATABASE_URL_SESSION ||
    process.env.DATABASE_URL_TRANSACTION ||
    process.env.DATABASE_URL ||
    parseEnvValue(envFile, ['DATABASE_URL_SESSION', 'DATABASE_URL_TRANSACTION', 'DATABASE_URL']);
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }
  const adapter = new PrismaPg(new Pool({ connectionString }));
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

async function ensureOrganization() {
  const existing = await prisma.organization.findFirst({
    where: { legalName: SYSTEM_LEGAL_NAME },
    select: { id: true },
  });
  if (existing) {
    await prisma.organization.update({
      where: { id: existing.id },
      data: {
        publicName: SYSTEM_DISPLAY_NAME,
        organizationType: 'COMPANY',
        countryCode: 'CO',
        website: 'https://www.collexionis.com',
        logoUrl: SYSTEM_AVATAR_URL,
        status: 'ACTIVE',
      },
    });
    return existing.id;
  }
  const created = await prisma.organization.create({
    data: {
      legalName: SYSTEM_LEGAL_NAME,
      publicName: SYSTEM_DISPLAY_NAME,
      organizationType: 'COMPANY',
      countryCode: 'CO',
      website: 'https://www.collexionis.com',
      logoUrl: SYSTEM_AVATAR_URL,
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  return created.id;
}

async function ensureOrganizationProfile(organizationId) {
  const existing = await prisma.organizationProfile.findUnique({
    where: { organizationId },
    select: { id: true },
  });
  if (existing) {
    await prisma.organizationProfile.update({
      where: { id: existing.id },
      data: {
        description: SYSTEM_DESCRIPTION,
        bannerUrl: SYSTEM_BANNER_URL,
      },
    });
    return existing.id;
  }
  const created = await prisma.organizationProfile.create({
    data: {
      organizationId,
      description: SYSTEM_DESCRIPTION,
      bannerUrl: SYSTEM_BANNER_URL,
    },
    select: { id: true },
  });
  return created.id;
}

async function ensureProfile() {
  // Profile is the user-facing identity (display name, avatar). The schema
  // uses authUserId @unique; for the system actor we pick a deterministic
  // sentinel value so the row stays stable across re-runs without colliding
  // with any real auth user (UUIDs from Supabase auth never start with 0xff).
  const SYSTEM_AUTH_USER_ID = 'ffffffff-ffff-ffff-ffff-fffffffffff0';

  const existing = await prisma.profile.findFirst({
    where: { username: SYSTEM_USERNAME },
    select: { id: true, authUserId: true },
  });
  if (existing) {
    await prisma.profile.update({
      where: { id: existing.id },
      data: {
        displayName: SYSTEM_DISPLAY_NAME,
        avatarUrl: SYSTEM_AVATAR_URL,
        coverUrl: SYSTEM_BANNER_URL,
        bio: SYSTEM_DESCRIPTION,
        countryCode: 'CO',
        locale: 'es',
        timezone: 'America/Bogota',
      },
    });
    return existing.id;
  }
  const created = await prisma.profile.create({
    data: {
      authUserId: SYSTEM_AUTH_USER_ID,
      username: SYSTEM_USERNAME,
      displayName: SYSTEM_DISPLAY_NAME,
      avatarUrl: SYSTEM_AVATAR_URL,
      coverUrl: SYSTEM_BANNER_URL,
      bio: SYSTEM_DESCRIPTION,
      countryCode: 'CO',
      locale: 'es',
      timezone: 'America/Bogota',
    },
    select: { id: true },
  });
  return created.id;
}

async function ensureActor({ profileId, organizationId }) {
  const existing = await prisma.actor.findFirst({
    where: { profileId },
    select: { id: true },
  });
  if (existing) {
    await prisma.actor.update({
      where: { id: existing.id },
      data: {
        actorType: 'ORGANIZATION',
        role: 'COMPANY',
        organizationId,
        status: 'ACTIVE',
        nickname: SYSTEM_NICKNAME,
        trustLevel: 5,
      },
    });
    return existing.id;
  }
  const created = await prisma.actor.create({
    data: {
      actorType: 'ORGANIZATION',
      role: 'COMPANY',
      profileId,
      organizationId,
      status: 'ACTIVE',
      nickname: SYSTEM_NICKNAME,
      trustLevel: 5,
    },
    select: { id: true },
  });
  return created.id;
}

async function main() {
  console.log('[system-actor] Seeding Collexionis COMPANY actor');
  const organizationId = await ensureOrganization();
  await ensureOrganizationProfile(organizationId);
  const profileId = await ensureProfile();
  const actorId = await ensureActor({ profileId, organizationId });
  console.log(
    `[system-actor] OK organization=${organizationId} profile=${profileId} actor=${actorId}`,
  );
  console.log(`[system-actor] avatarUrl=${SYSTEM_AVATAR_URL}`);
}

main()
  .catch((err) => {
    console.error('[system-actor] failed', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
