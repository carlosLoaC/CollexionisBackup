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

const PUBLISHER_NAME = process.env.TEST_PUBLISHER_NAME || 'Agenda del Mar';
const PUBLISHER_SLUG = process.env.TEST_PUBLISHER_SLUG || 'agenda-del-mar';
const PUBLISHER_WEBSITE = process.env.TEST_PUBLISHER_WEBSITE || 'https://agenda-del-mar.local';
const OWNER_ACTOR_ID = process.env.TEST_OWNER_ACTOR_ID || null;

function normalizeSlug(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-');
}

async function ensureOrganization() {
  const existing = await prisma.organization.findFirst({
    where: {
      OR: [
        { publicName: PUBLISHER_NAME },
        { legalName: PUBLISHER_NAME },
      ],
    },
  });

  if (existing) {
    return prisma.organization.update({
      where: { id: existing.id },
      data: {
        publicName: PUBLISHER_NAME,
        legalName: PUBLISHER_NAME,
        website: PUBLISHER_WEBSITE,
        status: 'ACTIVE',
      },
    });
  }

  return prisma.organization.create({
    data: {
      legalName: PUBLISHER_NAME,
      publicName: PUBLISHER_NAME,
      organizationType: 'COMPANY',
      website: PUBLISHER_WEBSITE,
      status: 'ACTIVE',
    },
  });
}

async function ensureOrganizationActor(organizationId) {
  const existing = await prisma.actor.findFirst({
    where: { organizationId },
  });

  if (existing) {
    return prisma.actor.update({
      where: { id: existing.id },
      data: {
        actorType: 'ORGANIZATION',
        role: 'COMPANY',
        status: 'ACTIVE',
      },
    });
  }

  return prisma.actor.create({
    data: {
      actorType: 'ORGANIZATION',
      role: 'COMPANY',
      organizationId,
      status: 'ACTIVE',
    },
  });
}

async function ensurePublisher(organizationId) {
  const baseSlug = normalizeSlug(PUBLISHER_SLUG || PUBLISHER_NAME);

  const resolveUniqueSlug = async () => {
    const existingForOrg = await prisma.publisher.findUnique({
      where: { organizationId },
      select: { slug: true },
    });
    if (existingForOrg?.slug) return existingForOrg.slug;

    for (let attempt = 0; attempt < 100; attempt += 1) {
      const candidate = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
      const existing = await prisma.publisher.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
    }

    throw new Error(`Could not find unique slug for ${baseSlug}`);
  };

  const slug = await resolveUniqueSlug();

  return prisma.publisher.upsert({
    where: { organizationId },
    update: {
      name: PUBLISHER_NAME,
      slug,
      websiteUrl: PUBLISHER_WEBSITE,
      suggestionStatus: 'APPROVED',
      approvedAt: new Date(),
    },
    create: {
      organizationId,
      name: PUBLISHER_NAME,
      slug,
      websiteUrl: PUBLISHER_WEBSITE,
      suggestionStatus: 'APPROVED',
      approvedAt: new Date(),
    },
  });
}

async function ensureOwnerMembership(ownerActorId, organizationActorId) {
  if (!ownerActorId) return null;

  const owner = await prisma.actor.findUnique({ where: { id: ownerActorId } });
  if (!owner) {
    throw new Error(`TEST_OWNER_ACTOR_ID not found: ${ownerActorId}`);
  }

  return prisma.actorMembership.upsert({
    where: {
      actorId_organizationActorId: {
        actorId: ownerActorId,
        organizationActorId,
      },
    },
    update: {
      role: 'OWNER',
      status: 'ACTIVE',
    },
    create: {
      actorId: ownerActorId,
      organizationActorId,
      role: 'OWNER',
      status: 'ACTIVE',
      profileId: owner.profileId || null,
    },
  });
}

async function main() {
  const organization = await ensureOrganization();
  const organizationActor = await ensureOrganizationActor(organization.id);
  const publisher = await ensurePublisher(organization.id);
  const membership = await ensureOwnerMembership(OWNER_ACTOR_ID, organizationActor.id);

  console.log('Agenda del Mar bootstrap complete.');
  console.log(`organizationId=${organization.id}`);
  console.log(`organizationActorId=${organizationActor.id}`);
  console.log(`publisherId=${publisher.id}`);
  if (membership) {
    console.log(`ownerMembershipId=${membership.id}`);
  }
}

main()
  .catch((error) => {
    console.error('Failed to bootstrap test publisher:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
