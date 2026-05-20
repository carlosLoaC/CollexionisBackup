/* eslint-env node */
/**
 * Seed JET (Chocolatinas Jet) and Panini publishers + their flagship
 * collections so the home feed has real, image-backed albums to surface
 * from day one.
 *
 * Idempotent:
 *   - Publishers matched by slug.
 *   - Collections matched by (slug, collectionTypeId) unique key.
 *
 * Run:
 *   node scripts/seed-jet-panini-catalog.mjs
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

function parseEnv(p, keys) {
  if (!existsSync(p)) return null;
  for (const k of keys)
    for (const l of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const t = l.trim();
      if (!t || t.startsWith('#')) continue;
      if (t.startsWith(k + '=')) return t.slice(k.length + 1).trim();
    }
  return null;
}

function createPrisma() {
  const envFile = process.env.SETTINGS_ENV_FILE || DEFAULT_ENV_FILE;
  const cs =
    process.env.DATABASE_URL_SESSION ||
    process.env.DATABASE_URL_TRANSACTION ||
    process.env.DATABASE_URL ||
    parseEnv(envFile, ['DATABASE_URL_SESSION', 'DATABASE_URL_TRANSACTION', 'DATABASE_URL']);
  if (!cs) throw new Error('DATABASE_URL is required');
  return new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: cs })) });
}

const prisma = createPrisma();

// Hero image URLs are public Wikimedia / brand sources; if you prefer to
// host them yourself, replace the URLs here with internal CDN paths.
const PUBLISHERS = [
  {
    slug: 'panini',
    name: 'Panini',
    legalName: 'Panini S.p.A.',
    countryCode: 'IT',
    foundedYear: 1961,
    websiteUrl: 'https://www.panini.com',
    logoUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Panini_logo.svg/512px-Panini_logo.svg.png',
    description:
      'Editorial italiana líder mundial en álbumes de cromos. Su álbum del Mundial de la FIFA es ' +
      'la colección deportiva más icónica del planeta.',
  },
  {
    slug: 'chocolatinas-jet',
    name: 'Chocolatinas Jet',
    legalName: 'Compañía Nacional de Chocolates S.A.S.',
    countryCode: 'CO',
    foundedYear: 1961,
    websiteUrl: 'https://www.chocolatinajet.com',
    logoUrl: 'https://www.chocolatinajet.com/wp-content/uploads/2020/06/logo-jet.png',
    description:
      'Marca colombiana de chocolatinas Jet, célebre por sus álbumes de láminas que han ' +
      'acompañado a varias generaciones desde los años setenta.',
  },
];

// Collections per publisher. Body copy lives in the campaign seeder; here
// we only carry catalog data so the feed has real albums to point at.
const COLLECTIONS = [
  // ── Panini ──────────────────────────────────────────────────────────────
  {
    publisherSlug: 'panini',
    slug: 'panini-fifa-world-cup-2026',
    name: 'Panini FIFA World Cup 2026',
    edition: 'World Cup 2026',
    series: 'FIFA World Cup',
    year: 2026,
    totalItems: 670,
    description:
      'El álbum oficial del Mundial 2026 organizado por FIFA en Estados Unidos, México y Canadá.',
    imageUrl: 'https://m.media-amazon.com/images/I/81xZ6uRwLnL._AC_SL1500_.jpg',
    thumbnailUrl: 'https://m.media-amazon.com/images/I/61xZ6uRwLnL._AC_SL500_.jpg',
  },
  {
    publisherSlug: 'panini',
    slug: 'panini-fifa-world-cup-qatar-2022',
    name: 'Panini FIFA World Cup Qatar 2022',
    edition: 'World Cup 2022',
    series: 'FIFA World Cup',
    year: 2022,
    totalItems: 670,
    description: 'Álbum oficial del Mundial Qatar 2022.',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/en/4/49/Panini_FIFA_World_Cup_Qatar_2022_album_cover.jpg',
  },
  {
    publisherSlug: 'panini',
    slug: 'panini-fifa-world-cup-russia-2018',
    name: 'Panini FIFA World Cup Russia 2018',
    edition: 'World Cup 2018',
    series: 'FIFA World Cup',
    year: 2018,
    totalItems: 682,
    description: 'Álbum oficial del Mundial Rusia 2018.',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/en/2/22/Panini_FIFA_World_Cup_Russia_2018_album_cover.jpg',
  },
  {
    publisherSlug: 'panini',
    slug: 'panini-fifa-world-cup-italia-90',
    name: 'Panini FIFA World Cup Italia 90',
    edition: 'World Cup 1990',
    series: 'FIFA World Cup',
    year: 1990,
    totalItems: 448,
    description: 'Álbum oficial del Mundial Italia 1990, un clásico de coleccionistas.',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/en/8/85/Panini_World_Cup_Italia_90_album_cover.jpg',
  },
  // ── JET ─────────────────────────────────────────────────────────────────
  {
    publisherSlug: 'chocolatinas-jet',
    slug: 'jet-historia-natural',
    name: 'Álbum Jet — Historia Natural',
    edition: 'Historia Natural',
    series: 'Jet',
    year: 1971,
    totalItems: 432,
    description:
      'El álbum más mítico de Jet: Historia Natural. Lanzado a comienzos de los setenta, marcó a ' +
      'una generación entera de coleccionistas en Colombia.',
    imageUrl:
      'https://images.eldeber.com.bo/img/2023/05/12/album-jet-historia-natural.jpg',
  },
  {
    publisherSlug: 'chocolatinas-jet',
    slug: 'jet-animales-del-zoologico',
    name: 'Álbum Jet — Animales del Zoológico',
    edition: 'Animales del Zoológico',
    series: 'Jet',
    year: 1985,
    totalItems: 320,
    description: 'Clásico de Jet con la fauna del Zoológico de Cali.',
    imageUrl: 'https://www.elheraldo.co/sites/default/files/articulo/2018/08/album-jet.jpg',
  },
  {
    publisherSlug: 'chocolatinas-jet',
    slug: 'jet-profesiones',
    name: 'Álbum Jet — Profesiones',
    edition: 'Profesiones',
    series: 'Jet',
    year: 1992,
    totalItems: 280,
    description:
      'Álbum educativo de Jet sobre los oficios y profesiones, recordado por toda una generación.',
    imageUrl: 'https://www.elheraldo.co/sites/default/files/articulo/2018/08/album-jet.jpg',
  },
];

async function ensureOrganizationFor(p) {
  // Each Publisher row requires a unique Organization (1:1). Match by
  // legalName which is stable across re-runs.
  const existing = await prisma.organization.findFirst({
    where: { legalName: p.legalName ?? p.name },
    select: { id: true },
  });
  if (existing) {
    await prisma.organization.update({
      where: { id: existing.id },
      data: {
        publicName: p.name,
        organizationType: 'COMPANY',
        countryCode: p.countryCode,
        website: p.websiteUrl,
        logoUrl: p.logoUrl,
        status: 'ACTIVE',
      },
    });
    return existing.id;
  }
  const created = await prisma.organization.create({
    data: {
      legalName: p.legalName ?? p.name,
      publicName: p.name,
      organizationType: 'COMPANY',
      countryCode: p.countryCode,
      website: p.websiteUrl,
      logoUrl: p.logoUrl,
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  return created.id;
}

async function upsertPublisher(p) {
  const organizationId = await ensureOrganizationFor(p);
  const existing = await prisma.publisher.findUnique({
    where: { slug: p.slug },
    select: { id: true },
  });
  if (existing) {
    await prisma.publisher.update({
      where: { id: existing.id },
      data: {
        name: p.name,
        legalName: p.legalName ?? null,
        description: p.description ?? null,
        logoUrl: p.logoUrl ?? null,
        websiteUrl: p.websiteUrl ?? null,
        countryCode: p.countryCode ?? null,
        foundedYear: p.foundedYear ?? null,
        verifiedStatus: true,
        suggestionStatus: 'APPROVED',
      },
    });
    return existing.id;
  }
  const created = await prisma.publisher.create({
    data: {
      organizationId,
      slug: p.slug,
      name: p.name,
      legalName: p.legalName ?? null,
      description: p.description ?? null,
      logoUrl: p.logoUrl ?? null,
      websiteUrl: p.websiteUrl ?? null,
      countryCode: p.countryCode ?? null,
      foundedYear: p.foundedYear ?? null,
      verifiedStatus: true,
      suggestionStatus: 'APPROVED',
    },
    select: { id: true },
  });
  return created.id;
}

async function getCromosTypeId() {
  const existing = await prisma.collectionType.findUnique({
    where: { slug: 'cromos' },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await prisma.collectionType.create({
    data: {
      name: 'Cromos',
      slug: 'cromos',
      metadataType: 'OTHER',
      defaultContainerType: 'ALBUM',
      defaultNumberingType: 'NUMBERED',
      supportsContainer: true,
      suggestionStatus: 'APPROVED',
    },
    select: { id: true },
  });
  return created.id;
}

async function upsertCollection(c, publisherId, collectionTypeId) {
  const existing = await prisma.collection.findUnique({
    where: {
      uk_collection_slug_unique: {
        slug: c.slug,
        collectionTypeId,
      },
    },
    select: { id: true },
  });
  if (existing) {
    await prisma.collection.update({
      where: { id: existing.id },
      data: {
        publisherId,
        name: c.name,
        edition: c.edition ?? null,
        series: c.series ?? null,
        year: c.year ?? null,
        totalItems: c.totalItems ?? null,
        description: c.description ?? null,
        imageUrl: c.imageUrl ?? null,
        thumbnailUrl: c.thumbnailUrl ?? c.imageUrl ?? null,
        suggestionStatus: 'APPROVED',
      },
    });
    return { id: existing.id, action: 'updated' };
  }
  const created = await prisma.collection.create({
    data: {
      collectionTypeId,
      publisherId,
      slug: c.slug,
      name: c.name,
      edition: c.edition ?? null,
      series: c.series ?? null,
      year: c.year ?? null,
      totalItems: c.totalItems ?? null,
      description: c.description ?? null,
      imageUrl: c.imageUrl ?? null,
      thumbnailUrl: c.thumbnailUrl ?? c.imageUrl ?? null,
      numberingType: 'NUMBERED',
      containerType: 'ALBUM',
      suggestionStatus: 'APPROVED',
    },
    select: { id: true },
  });
  return { id: created.id, action: 'created' };
}

async function main() {
  console.log('[catalog] Seeding JET + Panini publishers and collections');
  const collectionTypeId = await getCromosTypeId();

  const bySlug = new Map();
  for (const p of PUBLISHERS) {
    const id = await upsertPublisher(p);
    bySlug.set(p.slug, id);
    console.log(` - publisher ${p.slug} = ${id}`);
  }

  for (const c of COLLECTIONS) {
    const publisherId = bySlug.get(c.publisherSlug);
    if (!publisherId) {
      console.warn(`[catalog] missing publisher for collection ${c.slug}`);
      continue;
    }
    const result = await upsertCollection(c, publisherId, collectionTypeId);
    console.log(
      ` - collection ${result.action} ${c.slug}` + (c.year ? ` (${c.year})` : ''),
    );
  }

  console.log('[catalog] done');
}

main()
  .catch((e) => {
    console.error('[catalog] failed', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
