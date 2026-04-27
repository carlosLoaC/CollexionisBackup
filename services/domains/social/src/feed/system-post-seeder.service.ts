import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

/**
 * System-post seeder.
 *
 * Collexionis' home feed is composed of user posts + SystemPosts. When
 * a collector opens the app for the first time their feed is empty and
 * the UX gets stuck in the welcome state. This service implements the
 * event-driven auto-creation pattern that should exist for SystemPosts:
 *
 *   - event: "actor's first composed-feed request" (lazy, idempotent)
 *     → seed a welcome cohort targeted at the actor.
 *   - event: "global announcement" (offline / CLI)
 *     → seed untargeted (targetActorId = null) cards visible to all.
 *
 * Template keys follow the convention `domain.kind.subject` so the
 * rendering layer can dispatch per-key (future CTAs, analytics, etc).
 */
@Injectable()
export class SystemPostSeederService {
  private readonly logger = new Logger(SystemPostSeederService.name);
  // In-process de-dup for concurrent first-feed requests from the same
  // actor. The DB check is still authoritative; this just avoids
  // stampedes on cold start.
  private readonly seedingActors = new Set<string>();
  private readonly prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.prisma = prisma;
  }

  /**
   * Idempotently ensures the actor has the welcome cohort of
   * SystemPosts. Safe to call on every feed request — it short-circuits
   * when even one welcome post already exists for this actor.
   */
  async ensureWelcomePostsForActor(
    actorId: string,
    language: string | undefined,
  ): Promise<void> {
    if (!actorId) return;
    if (this.seedingActors.has(actorId)) return;

    try {
      this.seedingActors.add(actorId);

      const existing = await this.prisma.systemPost.count({
        where: {
          targetActorId: actorId,
          templateKey: { startsWith: 'welcome.' },
        },
      });
      if (existing > 0) return;

      const lang = normalizeLang(language);
      const cohort = buildWelcomeCohort(lang);

      // Small batched insert; createMany is fine here because the cohort
      // is tiny (4-6 rows) and we don't need per-row returning.
      await this.prisma.systemPost.createMany({
        data: cohort.map((entry) => ({
          templateKey: entry.templateKey,
          // Prisma Json input type is a structural union; cast keeps
          // the payload plain JSON-serializable without pulling the
          // full @prisma/client type surface into this file.
          templateData: entry.templateData as unknown as object,
          targetActorId: actorId,
          title: entry.title,
          renderedBody: entry.renderedBody,
        })),
        skipDuplicates: true,
      });

      this.logger.log(
        `Seeded ${cohort.length} welcome SystemPosts for actor=${actorId} lang=${lang}`,
      );
    } catch (err) {
      // Never block feed rendering because of a seed failure.
      this.logger.warn(
        `ensureWelcomePostsForActor failed actor=${actorId}: ${(err as Error)?.message}`,
      );
    } finally {
      this.seedingActors.delete(actorId);
    }
  }
}

function normalizeLang(language: string | undefined): 'es' | 'en' | 'pt' {
  const code = (language ?? 'es').toLowerCase().slice(0, 2);
  if (code === 'en' || code === 'pt') return code;
  return 'es';
}

type SeedEntry = {
  templateKey: string;
  templateData: Record<string, unknown>;
  title: string;
  renderedBody: string;
};

/**
 * Welcome cohort — deterministic set of SystemPosts seeded on the
 * actor's first feed request. The `distributionBucket` hint steers the
 * composed-feed ranker so the welcome cards land in the relevance /
 * adjacent buckets and are not treated as noise.
 */
function buildWelcomeCohort(lang: 'es' | 'en' | 'pt'): SeedEntry[] {
  const copy = WELCOME_COPY[lang];
  return [
    {
      templateKey: 'welcome.hero.intro',
      templateData: {
        distributionBucket: 'relevance',
        rankingSeedScore: 0.92,
        language: lang,
      },
      title: copy.hero.title,
      renderedBody: copy.hero.body,
    },
    {
      templateKey: 'welcome.tips.collecting',
      templateData: {
        distributionBucket: 'relevance',
        rankingSeedScore: 0.78,
        language: lang,
      },
      title: copy.collecting.title,
      renderedBody: copy.collecting.body,
    },
    {
      templateKey: 'welcome.tips.trading',
      templateData: {
        distributionBucket: 'adjacent',
        rankingSeedScore: 0.68,
        language: lang,
      },
      title: copy.trading.title,
      renderedBody: copy.trading.body,
    },
    {
      templateKey: 'welcome.announce.beta',
      templateData: {
        distributionBucket: 'exploration',
        rankingSeedScore: 0.55,
        language: lang,
      },
      title: copy.beta.title,
      renderedBody: copy.beta.body,
    },
  ];
}

const WELCOME_COPY: Record<
  'es' | 'en' | 'pt',
  {
    hero: { title: string; body: string };
    collecting: { title: string; body: string };
    trading: { title: string; body: string };
    beta: { title: string; body: string };
  }
> = {
  es: {
    hero: {
      title: 'Bienvenido a Collexionis',
      body: 'Tu colección vive aquí. Publica piezas, descubre coleccionistas y registra cada hallazgo con valor real.',
    },
    collecting: {
      title: 'Empieza por tu primera colección',
      body: 'Crea una colección en "Mis Colecciones" y añade tus primeros ítems. Tu Vitrina lo refleja automáticamente.',
    },
    trading: {
      title: 'Intercambios sin fricción',
      body: 'Marca ítems como disponibles para trueque o venta. Las ofertas llegan directo a tu bandeja.',
    },
    beta: {
      title: 'Beta cerrada activa',
      body: 'Eres parte del círculo pionero. Tu feedback se escucha y se prioriza en cada release.',
    },
  },
  en: {
    hero: {
      title: 'Welcome to Collexionis',
      body: 'Your collection lives here. Post pieces, discover fellow collectors, and log every find with real value.',
    },
    collecting: {
      title: 'Start with your first collection',
      body: 'Create a collection in "My Collections" and add your first items. Your Showcase updates automatically.',
    },
    trading: {
      title: 'Frictionless trades',
      body: 'Mark items as available for trade or sale. Offers land directly in your inbox.',
    },
    beta: {
      title: 'Closed beta live',
      body: 'You are part of the pioneer circle. Your feedback is heard and prioritized on every release.',
    },
  },
  pt: {
    hero: {
      title: 'Bem-vindo ao Collexionis',
      body: 'Sua coleção vive aqui. Publique peças, descubra colecionadores e registre cada achado com valor real.',
    },
    collecting: {
      title: 'Comece pela sua primeira coleção',
      body: 'Crie uma coleção em "Minhas Coleções" e adicione seus primeiros itens. Sua Vitrine reflete automaticamente.',
    },
    trading: {
      title: 'Trocas sem fricção',
      body: 'Marque itens como disponíveis para troca ou venda. As ofertas chegam direto na sua caixa.',
    },
    beta: {
      title: 'Beta fechada ativa',
      body: 'Você faz parte do círculo pioneiro. Seu feedback é ouvido e priorizado a cada release.',
    },
  },
};
