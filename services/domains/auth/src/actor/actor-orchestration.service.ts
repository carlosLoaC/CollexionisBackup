import { Injectable, Logger } from '@nestjs/common';
import { ActorStatus, OrganizationType, Prisma, Theme } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

/**
 * ActorOrchestrationService
 *
 * RESPONSABILIDAD ÚNICA: Crear la cascada base atómica para Actor (INDIVIDUAL u ORGANIZATION).
 *
 * ⚠️ AUTH LEVEL ONLY — Lo que crea de forma atómica:
 * 1. Actor (INDIVIDUAL | ORGANIZATION) — pivote de todo
 * 2. Base Profile + UserSettings para INDIVIDUAL
 * 3. Bootstrap mínimo de reputación / achievement si existe semilla
 *
 * OrganizationProfile / OrganizationSettings siguen siendo responsabilidad del dominio Organization/Profile.
 */

export type ActorCascadeResult = {
  actor: {
    id: string;
    actorType: string;
    role: string;
    status: string;
    authUserId: string | null;
    organizationId?: string | null;
    profileId?: string | null;
  };
};

@Injectable()
export class ActorOrchestrationService {
  private readonly logger = new Logger(ActorOrchestrationService.name);

  constructor(private readonly prisma: PrismaService) {}

  private normalizeUsername(value?: string): string {
    const raw = (value || '').trim().toLowerCase();
    if (!raw) return '';
    return raw.replace(/[^a-z0-9._-]/g, '');
  }

  private buildUsernameCandidate(base: string, authUserId: string): string | null {
    const normalized = this.normalizeUsername(base);
    if (!normalized) return null;
    return `${normalized}-${authUserId.slice(0, 6)}`;
  }

  /**
  * Crear Actor + base profile bootstrap (INDIVIDUAL).
   *
   * TRANSACCIÓN GARANTIZADA: si fallaCrear Actor, todo revienta.
   *
  * Garantiza que un usuario verificado salga con su base mínima consistente:
  * Actor, UserProfile, UserSettings y bootstrap inicial de reputación.
   */
  async createIndividualActorCascade(
    authUserId: string,
    email: string,
    displayName?: string,
    username?: string,
  ): Promise<ActorCascadeResult> {
    this.logger.log('[actor-cascade] Creating Actor + bootstrap (INDIVIDUAL)', {
      authUserId: authUserId.substring(0, 8) + '...',
      email,
    });

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const existingProfile = await tx.profile.findUnique({
          where: { authUserId },
          include: { userSettings: true },
        });

        const usernameBase = this.normalizeUsername(username || email.split('@')[0]);
        let profile = existingProfile;

        if (!profile) {
          let candidateUsername = usernameBase || null;
          if (candidateUsername) {
            const usernameTaken = await tx.profile.findUnique({ where: { username: candidateUsername } });
            if (usernameTaken) {
              candidateUsername = this.buildUsernameCandidate(candidateUsername, authUserId);
            }
          }

          profile = await tx.profile.create({
            data: {
              authUserId,
              displayName: displayName || email.split('@')[0],
              username: candidateUsername,
              xp: BigInt(0),
              level: 1,
            },
            include: { userSettings: true },
          });
        }

        const userSettings = profile.userSettings
          ? profile.userSettings
          : await tx.userSettings.create({
              data: {
                profileId: profile.id,
                language: 'es',
                theme: Theme.DARK,
                notificationsEnabled: true,
              },
            });

        const existingActor = await tx.actor.findFirst({ where: { authUserId } });
        const actor = existingActor
          ? await tx.actor.update({
              where: { id: existingActor.id },
              data: {
                profileId: existingActor.profileId ?? profile.id,
                status: ActorStatus.ACTIVE,
              },
            })
          : await tx.actor.create({
              data: {
                actorType: 'INDIVIDUAL',
                role: 'COLLECTOR',
                status: ActorStatus.ACTIVE,
                authUserId,
                profileId: profile.id,
              },
            });

        const reputationEventCount = await tx.actorReputationEvent.count({
          where: { actorId: actor.id },
        });

        if (reputationEventCount === 0) {
          await tx.actorReputationEvent.create({
            data: {
              actorId: actor.id,
              source: 'signup_verification',
              delta: new Prisma.Decimal(0),
              reason: 'Initial reputation bootstrap',
            },
          });
        }

        const welcomeAchievement = await tx.achievement.findFirst({
          where: {
            code: {
              in: ['WELCOME', 'WELCOME_VERIFIED', 'ONBOARDING', 'FIRST_STEPS', 'FIRST_LOGIN'],
            },
          },
        });

        if (welcomeAchievement) {
          const existingUnlock = await tx.profileAchievement.findFirst({
            where: {
              profileId: profile.id,
              achievementId: welcomeAchievement.id,
            },
          });

          if (!existingUnlock) {
            await tx.profileAchievement.create({
              data: {
                profileId: profile.id,
                achievementId: welcomeAchievement.id,
              },
            });
          }
        }

        return { actor };
      });

      this.logger.log('[actor-cascade] ✅ Actor created successfully', {
        actorId: result.actor.id,
        authUserId: authUserId.substring(0, 8) + '...',
      });

      return result;
    } catch (error) {
      this.logger.error('[actor-cascade] ❌ Actor creation failed', {
        authUserId: authUserId.substring(0, 8) + '...',
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Crear Organization + Actor(ORGANIZATION) atomicamente.
   *
   * TRANSACCIÓN GARANTIZADA: si falla cualquier parte, todo revienta.
   *
   * ⚠️ IMPORTANTE: Organization aún SIN perfiles, settings, memberships.
   * Organization {
   *   - CREATED por AUTH (básico: nombre, tipo, país)
   *   - Necesita: Profile service cree OrganizationProfile + OrganizationSettings
   * }
   *
   * Profile service es AUTÓNOMO — tira de organizationId cuando quiera,
   * crea su estructura (profile + settings), y listo.
   */
  async createOrganizationActorCascade(
    companyName: string,
    publicName: string,
    organizationType: OrganizationType,
    countryCode?: string,
    ownerActorId?: string,
    website?: string,
    logoUrl?: string,
  ): Promise<ActorCascadeResult> {
    this.logger.log('[org-cascade] Creating Organization + Actor', {
      companyName,
      organizationType,
    });

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        // 1. Create Organization (BARE MINIMUM)
        const organization = await tx.organization.create({
          data: {
            legalName: companyName,
            publicName,
            organizationType,
            countryCode,
            website,
            logoUrl,
            status: 'ACTIVE',
          },
        });

        // 2. Create Actor (ORGANIZATION) — AUTH ONLY RESPONSIBILITY
        const actor = await tx.actor.create({
          data: {
            actorType: 'ORGANIZATION',
            role: undefined, // Organization actors don't have individual roles; membership roles are in ActorMembership
            status: ActorStatus.ACTIVE,
            organizationId: organization.id,
          },
        });

        // 3. Create ActorMembership for owner (if provided)
        // ⚠️ Owner must already have individual Actor created
        if (ownerActorId) {
          await tx.actorMembership.create({
            data: {
              actorId: ownerActorId,
              organizationActorId: actor.id,
              role: 'OWNER',
            },
          });
        }

        return { actor };
      });

      this.logger.log('[org-cascade] ✅ Organization + Actor created successfully', {
        actorId: result.actor.id,
        organizationId: result.actor.organizationId,
      });

      return result;
    } catch (error) {
      this.logger.error('[org-cascade] ❌ Organization creation failed', {
        companyName,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
