/* eslint-env node */
/**
 * Seed Collexionis campaign SystemPosts for the World Cup 2026 momentum window.
 *
 * Drops 4 marketing-grade global SystemPosts on the home feed authored by
 * Collexionis (avatar resolved locally from the mobile bundle, no remote
 * image fetch — zero Supabase egress for the avatar).
 *
 *   1. Panini FIFA World Cup 2026 (current, top priority)
 *   2. Paninis históricos / clásicos del mundial (1970 → 2022)
 *   3. Álbum Jet (chocolatinas, edición actual)
 *   4. Álbum Jet histórico (clásico, generaciones que lo armaron)
 *
 * Idempotent by `templateKey` — re-running will not duplicate.
 *
 * Run:
 *   node scripts/seed-collexionis-campaign-posts.mjs
 *
 * Optional env:
 *   SETTINGS_ENV_FILE — alternate .env file with DATABASE_URL_*.
 */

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

/**
 * Each post:
 *   - templateKey is unique per campaign (idempotency anchor).
 *   - targetActorId = null  → visible to every actor (global).
 *   - imageUrl = null       → the Collexionis-branded avatar is enough; the
 *                             mobile FeedStoryCard paints a theme-aware
 *                             editorial halo when no hero image is set, so
 *                             we ship zero egress for the campaign hero.
 *                             A future operator can attach an imageUrl later.
 *   - distributionBucket    → 'relevance' for the active world-cup window
 *                             (highest rank), 'adjacent' for nostalgia plays,
 *                             so the composed feed never crowds the page.
 */
const CAMPAIGNS = [
  {
    templateKey: 'campaign.panini.world-cup-2026',
    title: '⚽ Álbum Panini FIFA World Cup 2026 — vívelo desde Collexionis',
    renderedBody:
      'El álbum del Mundial 2026 ya está en juego y Collexionis es donde tu colección cobra vida. ' +
      'Cataloga cada estampita que pegas, marca las que te faltan y conecta con coleccionistas que ' +
      'están armando exactamente el mismo álbum. Sin cuadernos sueltos, sin listas en papel: tu ' +
      'progreso en tiempo real, listo para intercambiar repetidas con quien las necesita. ' +
      'Este mundial se colecciona aquí. Empieza tu álbum hoy.',
    distributionBucket: 'relevance',
    rankingSeedScore: 0.95,
  },
  {
    templateKey: 'campaign.panini.historic-world-cups',
    title: '🏆 Tus Paninis históricos también tienen casa',
    renderedBody:
      '¿Conservas el Italia 90, el USA 94, el Francia 98 o cualquier álbum Panini del mundial? ' +
      'Súbelo a Collexionis y descubre cuántos coleccionistas comparten esa misma historia. ' +
      'Registra las estampitas que tienes, identifica las que te faltan para cerrarlo, y encuentra ' +
      'a quien tiene esa última que has buscado por años. Cada álbum cuenta una década. Aquí no se ' +
      'pierden — se valoran.',
    distributionBucket: 'adjacent',
    rankingSeedScore: 0.82,
  },
  {
    templateKey: 'campaign.jet.album-actual',
    title: '🍫 Álbum Jet — la colección colombiana ya está en Collexionis',
    renderedBody:
      'El Álbum Jet vuelve a ser tema en cada esquina, y Collexionis es donde de verdad lo armas. ' +
      'Lleva control de las láminas que tienes, marca las difíciles, y conecta con otros que están ' +
      'cambiando repetidas justo ahora. Ya no necesitas grupos de WhatsApp dispersos: aquí está ' +
      'toda la comunidad organizada por colección. Empieza tu álbum, encuentra tus dobles, ' +
      'completa más rápido.',
    distributionBucket: 'relevance',
    rankingSeedScore: 0.9,
  },
  {
    templateKey: 'campaign.jet.album-historico',
    title: '✨ Los Álbumes Jet clásicos también merecen estar en Collexionis',
    renderedBody:
      'Animales del Zoológico, Profesiones, Historia Natural — los álbumes Jet de generaciones ' +
      'pasadas son parte de la memoria de un país entero. Súbelos a Collexionis, cataloga lo que ' +
      'aún conservas y descubre coleccionistas que guardan justo las láminas que te faltaron de ' +
      'niño. Aquí cada colección antigua revive, se cuida y se intercambia con respeto. ' +
      'Tu infancia merece ser coleccionada.',
    distributionBucket: 'adjacent',
    rankingSeedScore: 0.75,
  },
];

async function upsertCampaign(entry) {
  const existing = await prisma.systemPost.findFirst({
    where: { templateKey: entry.templateKey, targetActorId: null },
    select: { id: true },
  });

  if (existing) {
    await prisma.systemPost.update({
      where: { id: existing.id },
      data: {
        title: entry.title,
        renderedBody: entry.renderedBody,
        templateData: {
          distributionBucket: entry.distributionBucket,
          rankingSeedScore: entry.rankingSeedScore,
          campaign: 'world-cup-2026-momentum',
        },
      },
    });
    return { templateKey: entry.templateKey, action: 'updated', id: existing.id };
  }

  const created = await prisma.systemPost.create({
    data: {
      templateKey: entry.templateKey,
      templateData: {
        distributionBucket: entry.distributionBucket,
        rankingSeedScore: entry.rankingSeedScore,
        campaign: 'world-cup-2026-momentum',
      },
      targetActorId: null,
      title: entry.title,
      renderedBody: entry.renderedBody,
      imageUrl: null,
    },
    select: { id: true },
  });
  return { templateKey: entry.templateKey, action: 'created', id: created.id };
}

async function main() {
  console.log('Seeding Collexionis campaign SystemPosts (World Cup 2026 momentum)...');
  const results = [];
  for (const entry of CAMPAIGNS) {
    const result = await upsertCampaign(entry);
    results.push(result);
    console.log(` - ${result.action.padEnd(7)} ${result.templateKey}  (id=${result.id})`);
  }
  console.log(`Done. ${results.length} campaigns seeded.`);
}

main()
  .catch((error) => {
    console.error('seed-collexionis-campaign-posts failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
