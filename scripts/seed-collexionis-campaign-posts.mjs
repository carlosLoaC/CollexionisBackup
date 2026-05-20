/* eslint-env node */
/**
 * Seed Collexionis campaign SystemPosts — DB-driven cohort.
 *
 * Goal:
 *   Power the Inicio (home) feed with high-impact, image-rich, emotionally
 *   anchored publications authored by Collexionis itself, so first-time
 *   visitors immediately see the breadth of the catalog and feel pulled in.
 *
 * Strategy:
 *   1. Discover real Collections in the database for the priority publishers
 *      (Panini and JET / Chocolatinas Jet). For each one, create or refresh
 *      a SystemPost using the COLLECTION'S OWN IMAGE (no extra storage egress
 *      beyond what the catalog already pays).
 *   2. Pin the active 2026 World Cup album at the top of the feed via a
 *      higher rankingSeedScore.
 *   3. Body copy is written to be psychologically engaging: nostalgia,
 *      identity, social proof, FOMO and a clear CTA. Copy lives in this file
 *      so non-engineers can iterate without DB migrations.
 *
 * Idempotent: keyed on `templateKey = campaign.collection.<collection.id>`.
 *
 * Run:
 *   node scripts/seed-collexionis-campaign-posts.mjs
 *
 * Optional env:
 *   SETTINGS_ENV_FILE — alternate .env file with DATABASE_URL_*.
 *   CAMPAIGN_DRY_RUN=1 — print plan without writing.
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
const DRY_RUN = process.env.CAMPAIGN_DRY_RUN === '1';

// Branded fallback hero used when a Collection has neither imageUrl nor
// thumbnailUrl. Persisting it on the SystemPost row makes the publication
// self-sufficient (no runtime fallback needed).
const FALLBACK_HERO_URL = 'https://www.collexionis.com/brand/wordmark-removebg.png';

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

// Publisher discovery — match by slug AND name (case-insensitive) so both
// 'jet' and 'chocolatinas-jet' / 'panini' / 'panini-colombia' / variants of
// 'agenda del mar' are covered.
const PUBLISHER_PATTERNS = {
  panini: { slugs: ['panini', 'panini-colombia'], names: ['panini'] },
  jet: { slugs: ['jet', 'chocolatinas-jet', 'jet-colombia'], names: ['jet', 'chocolatinas jet'] },
  agendaDelMar: { slugs: ['agenda-del-mar', 'agenda-del-mar-2'], names: ['agenda del mar'] },
};

async function findPublishersByPattern(pattern) {
  // Prisma 7 with adapter doesn't expose `mode: 'insensitive'` portably for
  // every connector, so we lower-case in JS after fetching candidates.
  const all = await prisma.publisher.findMany({
    select: { id: true, slug: true, name: true },
  });
  const slugs = pattern.slugs.map((s) => s.toLowerCase());
  const names = pattern.names.map((s) => s.toLowerCase());
  return all.filter((p) => {
    const slug = (p.slug || '').toLowerCase();
    const name = (p.name || '').toLowerCase();
    if (slugs.includes(slug)) return true;
    return names.some((needle) => name.includes(needle));
  });
}

async function fetchCollectionsForPublishers(publisherIds) {
  if (publisherIds.length === 0) return [];
  return prisma.collection.findMany({
    where: { publisherId: { in: publisherIds } },
    select: {
      id: true,
      name: true,
      slug: true,
      year: true,
      edition: true,
      series: true,
      thumbnailUrl: true,
      imageUrl: true,
      totalItems: true,
      totalOwners: true,
      publisher: { select: { id: true, name: true, slug: true } },
    },
    orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
  });
}

// World Cup detector — used to bump the 2026 album to the top.
function isWorldCupCollection(collection) {
  const haystack = [collection.name, collection.edition, collection.series]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return /world\s*cup|copa\s*del\s*mundo|fifa|mundial/.test(haystack);
}

// Copy templates — emotionally engaging body per (publisher, era) bucket.
// Each template returns { title, body } given a real Collection record.
function buildPaniniWorldCupCurrentCopy(c) {
  return {
    title: `⚽ ${c.name} · vívelo desde Collexionis`,
    body:
      `${c.name} no es un álbum cualquiera: es el mundial que estás coleccionando AHORA. ` +
      'En Collexionis cada estampita que pegas queda registrada, cada repetida se convierte en ' +
      'oportunidad y cada faltante encuentra dueño. Conecta con coleccionistas que están armando ' +
      'el mismo álbum y cierra los intercambios que tu cuaderno y tus chats nunca lograrán. ' +
      'Este mundial pasa una vez en la vida. Asegúrate de coleccionarlo bien.',
  };
}

function buildPaniniHistoricCopy(c) {
  const yearLabel = c.year ? ` ${c.year}` : '';
  return {
    title: `🏆 ${c.name}${yearLabel} — tu historia mundialista, registrada`,
    body:
      `${c.name} marcó una generación. Si conservas estampitas de este álbum, súbelas a ` +
      'Collexionis: descubre cuántos coleccionistas comparten exactamente esa misma memoria, ' +
      'identifica las que te faltan para cerrarlo después de tantos años y encuentra a quien ' +
      'tiene esa última que has buscado por décadas. Cada cromo viejo cuenta una década entera. ' +
      'Aquí no se pierden — se valoran.',
  };
}

function buildJetCurrentCopy(c) {
  return {
    title: `🍫 ${c.name} — la colección colombiana ya está en Collexionis`,
    body:
      `${c.name} vuelve a ser tema en cada esquina, y Collexionis es donde de verdad lo armas. ` +
      'Lleva control de las láminas que tienes, marca las difíciles y conecta con otros que están ' +
      'cambiando repetidas justo ahora. Ya no necesitas grupos de WhatsApp dispersos: aquí está ' +
      'toda la comunidad organizada por colección. Empieza tu álbum, encuentra tus dobles, ' +
      'completa más rápido.',
  };
}

function buildJetHistoricCopy(c) {
  return {
    title: `✨ ${c.name} — un clásico Jet que merece volver a vivir`,
    body:
      `${c.name} es parte de la memoria de un país entero. Súbelo a Collexionis, cataloga lo que ` +
      'aún conservas y descubre coleccionistas que guardan justo las láminas que te faltaron de ' +
      'niño. Aquí cada colección antigua revive, se cuida y se intercambia con respeto. ' +
      'Tu infancia merece ser coleccionada.',
  };
}

function buildAgendaDelMarCopy(c) {
  const yearLabel = c.year ? ` ${c.year}` : '';
  return {
    title: `🌊 ${c.name}${yearLabel} — colecciona la naturaleza de Colombia`,
    body:
      `${c.name} es más que un álbum: es un viaje por la riqueza natural y cultural de Colombia. ` +
      'En Collexionis cada lámina queda registrada, cada repetida encuentra otro coleccionista, y ' +
      'cada faltante se vuelve una misión con destino. Si lo armaste de niño o lo estás armando hoy, ' +
      'aquí te conectas con quienes lo viven igual. ' +
      'Conservar este país también se colecciona.',
  };
}

function buildGenericCopy(c) {
  const yearLabel = c.year ? ` (${c.year})` : '';
  return {
    title: `📖 ${c.name}${yearLabel} — ya tiene casa en Collexionis`,
    body:
      `${c.name} ya está en Collexionis. Cataloga lo que tienes, marca lo que te falta y ` +
      'descubre coleccionistas con la misma colección. Cada álbum aquí encuentra comunidad, ' +
      'intercambio y memoria. Empieza el tuyo hoy.',
  };
}

function pickCopy({ publisherKey, isWorldCup, isCurrent, collection }) {
  if (publisherKey === 'panini') {
    if (isWorldCup && isCurrent) return buildPaniniWorldCupCurrentCopy(collection);
    return buildPaniniHistoricCopy(collection);
  }
  if (publisherKey === 'jet') {
    if (isCurrent) return buildJetCurrentCopy(collection);
    return buildJetHistoricCopy(collection);
  }
  if (publisherKey === 'agendaDelMar') {
    return buildAgendaDelMarCopy(collection);
  }
  return buildGenericCopy(collection);
}

function pickRankingScore({ publisherKey, isWorldCup, isCurrent }) {
  if (publisherKey === 'panini' && isWorldCup && isCurrent) return 0.97; // pinned
  if (publisherKey === 'panini' && isWorldCup) return 0.84;
  if (publisherKey === 'jet' && isCurrent) return 0.9;
  if (publisherKey === 'panini' && isCurrent) return 0.88;
  if (publisherKey === 'jet') return 0.74;
  if (publisherKey === 'agendaDelMar') return isCurrent ? 0.78 : 0.7;
  return 0.65;
}

function pickBucket({ isWorldCup, isCurrent }) {
  if (isWorldCup && isCurrent) return 'relevance';
  if (isCurrent) return 'relevance';
  return 'adjacent';
}

async function upsertSystemPost({ templateKey, title, body, imageUrl, distributionBucket, rankingSeedScore, collectionId, publisherName }) {
  const templateData = {
    distributionBucket,
    rankingSeedScore,
    campaign: 'world-cup-2026-momentum',
    publisherName,
    language: 'es',
  };

  if (DRY_RUN) {
    return { templateKey, action: 'dry-run', id: null };
  }

  const existing = await prisma.systemPost.findFirst({
    where: { templateKey, targetActorId: null },
    select: { id: true },
  });

  if (existing) {
    await prisma.systemPost.update({
      where: { id: existing.id },
      data: {
        title,
        renderedBody: body,
        imageUrl: imageUrl ?? null,
        templateData,
        relatedCollectionId: collectionId ?? null,
      },
    });
    return { templateKey, action: 'updated', id: existing.id };
  }

  const created = await prisma.systemPost.create({
    data: {
      templateKey,
      templateData,
      targetActorId: null,
      title,
      renderedBody: body,
      imageUrl: imageUrl ?? null,
      relatedCollectionId: collectionId ?? null,
    },
    select: { id: true },
  });
  return { templateKey, action: 'created', id: created.id };
}

async function pruneStaleStaticCampaigns() {
  // The previous version of this seeder created 4 static campaign posts that
  // had no image and no link to a real Collection. Drop them so the feed
  // reflects the new, image-rich, collection-driven cohort.
  const stale = [
    'campaign.panini.world-cup-2026',
    'campaign.panini.historic-world-cups',
    'campaign.jet.album-actual',
    'campaign.jet.album-historico',
    // A duplicate world-cup announcement that lives in the global seeder is
    // now redundant because the real 2026 album drives the pinned post.
    'global.announce.football_cup_2026',
  ];
  if (DRY_RUN) return 0;
  const result = await prisma.systemPost.deleteMany({
    where: { templateKey: { in: stale }, targetActorId: null },
  });
  return result.count;
}

async function main() {
  console.log(`[campaigns] Seeding Collexionis campaign SystemPosts (dryRun=${DRY_RUN})`);

  const [paniniPublishers, jetPublishers, agendaPublishers] = await Promise.all([
    findPublishersByPattern(PUBLISHER_PATTERNS.panini),
    findPublishersByPattern(PUBLISHER_PATTERNS.jet),
    findPublishersByPattern(PUBLISHER_PATTERNS.agendaDelMar),
  ]);

  console.log(`[campaigns] panini publishers:        ${paniniPublishers.map((p) => p.slug).join(', ') || '(none)'}`);
  console.log(`[campaigns] jet publishers:           ${jetPublishers.map((p) => p.slug).join(', ') || '(none)'}`);
  console.log(`[campaigns] agenda del mar publishers: ${agendaPublishers.map((p) => p.slug).join(', ') || '(none)'}`);

  const paniniCollections = await fetchCollectionsForPublishers(paniniPublishers.map((p) => p.id));
  const jetCollections = await fetchCollectionsForPublishers(jetPublishers.map((p) => p.id));
  const agendaCollections = await fetchCollectionsForPublishers(agendaPublishers.map((p) => p.id));

  const currentYear = new Date().getFullYear();

  const work = [];
  for (const c of paniniCollections) {
    const isWorldCup = isWorldCupCollection(c);
    const isCurrent = (c.year ?? 0) >= currentYear - 1;
    work.push({ publisherKey: 'panini', collection: c, isWorldCup, isCurrent });
  }
  for (const c of jetCollections) {
    const isCurrent = (c.year ?? 0) >= currentYear - 1;
    work.push({ publisherKey: 'jet', collection: c, isWorldCup: false, isCurrent });
  }
  for (const c of agendaCollections) {
    const isCurrent = (c.year ?? 0) >= currentYear - 1;
    work.push({ publisherKey: 'agendaDelMar', collection: c, isWorldCup: false, isCurrent });
  }

  if (work.length === 0) {
    console.warn('[campaigns] No matching collections found in DB. Seed your wiki collections first.');
  }

  const pruned = await pruneStaleStaticCampaigns();
  console.log(`[campaigns] pruned ${pruned} stale static campaign rows`);

  const results = [];
  for (const w of work) {
    const { collection, publisherKey, isWorldCup, isCurrent } = w;
    const copy = pickCopy({ publisherKey, isWorldCup, isCurrent, collection });
    const rankingSeedScore = pickRankingScore({ publisherKey, isWorldCup, isCurrent });
    const distributionBucket = pickBucket({ isWorldCup, isCurrent });
    const imageUrl = collection.imageUrl ?? collection.thumbnailUrl ?? FALLBACK_HERO_URL;
    const templateKey = `campaign.collection.${collection.id}`;
    const result = await upsertSystemPost({
      templateKey,
      title: copy.title,
      body: copy.body,
      imageUrl,
      distributionBucket,
      rankingSeedScore,
      collectionId: collection.id,
      publisherName: collection.publisher?.name ?? null,
    });
    results.push(result);
    console.log(
      ` - ${result.action.padEnd(8)} ${publisherKey.padEnd(7)} ${collection.name}` +
      `${collection.year ? ` (${collection.year})` : ''}` +
      `${imageUrl === FALLBACK_HERO_URL ? '  [fallback hero]' : ''}`,
    );
  }

  console.log(`[campaigns] Done. processed=${results.length}`);
}

main()
  .catch((error) => {
    console.error('seed-collexionis-campaign-posts failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

