import {
    AddXpDto,
    CreateProfileDto,
    CreateUserSettingsDto,
    UpdateProfileDto,
    UpdateUserSettingsDto,
} from '@collexionis/lib/dtos';
import { HttpService } from '@nestjs/axios';
import { BadGatewayException, BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorStatus, Prisma, Rol } from '@collexionis/lib/prisma-client';
import { withColdStartRetry } from '@collexionis/lib/utils';
import { firstValueFrom } from 'rxjs';
import { serializeBigInt } from '../common/bigint-serializer';
import { PrismaService } from '../prisma.service';

@Injectable()
export class IndividualService {
  private readonly logger = new Logger(IndividualService.name);

  constructor(
    private prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  private getAuthServiceUrl(): string {
    const raw = (this.configService.get<string>('AUTH_SERVICE_URL') || '').trim();
    const fallback = 'http://localhost:3000';
    const value = raw || fallback;
    if (!/^https?:\/\//i.test(value)) {
      throw new Error('AUTH_SERVICE_URL must be a valid http(s) URL');
    }
    return value.replace(/\/+$/, '');
  }

  private getInternalServiceToken(): string {
    const token = (this.configService.get<string>('SYSTEM_API_KEY') || '').trim();
    if (!token) {
      throw new UnauthorizedException('SYSTEM_API_KEY is required for internal service authorization');
    }
    return token;
  }

  private getInternalAuthorizationHeader(): string {
    return `Bearer ${this.getInternalServiceToken()}`;
  }

  private parseActorRole(role?: string): Rol | undefined {
    if (!role) return undefined;
    return (Object.values(Rol) as string[]).includes(role) ? (role as Rol) : undefined;
  }

  private parseActorStatus(status?: string): ActorStatus | undefined {
    if (!status) return undefined;
    return (Object.values(ActorStatus) as string[]).includes(status) ? (status as ActorStatus) : undefined;
  }

  private async hydrateProfileById(id: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id },
      include: {
        userSettings: true,
        actor: {
          include: {
            reputationEvents: {
              orderBy: { createdAt: 'desc' },
              take: 10,
            },
          },
        },
        profileAchievements: {
          include: {
            achievement: true,
          },
          orderBy: { obtainedAt: 'desc' },
        },
      },
    });

    if (!profile) {
      return null;
    }

    if (!profile.actor) {
      this.logger.warn(`Profile ${profile.id} has no actor link; actor lifecycle is owned by auth service`);
    }

    return profile;
  }

  private async hydrateProfileByAuthUserId(authUserId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { authUserId },
      include: {
        userSettings: true,
        actor: true,
        profileAchievements: {
          include: {
            achievement: true,
          },
        },
      },
    });

    if (!profile) {
      return null;
    }

    if (!profile.actor) {
      this.logger.warn(`Profile ${profile.id} has no actor link; actor lifecycle is owned by auth service`);
    }

    return profile;
  }

  private async hydrateProfileByUsername(username: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { username },
      include: {
        userSettings: true,
        actor: true,
      },
    });

    if (!profile) {
      return null;
    }

    if (!profile.actor) {
      this.logger.warn(`Profile ${profile.id} has no actor link; actor lifecycle is owned by auth service`);
    }

    return profile;
  }

  /**
   * Create a new profile
   */
  async create(dto: CreateProfileDto) {
    // Check if profile already exists
    const existing = await this.prisma.profile.findUnique({
      where: { authUserId: dto.authUserId },
    });

    if (existing) {
      throw new ConflictException('Profile already exists for this auth user');
    }

    // Check username uniqueness if provided
    if (dto.username) {
      const usernameExists = await this.prisma.profile.findUnique({
        where: { username: dto.username },
      });
      if (usernameExists) {
        throw new ConflictException('Username already taken');
      }
    }

    const result = await this.prisma.profile.create({
      data: {
        ...dto,
        countryCode: dto.countryCode?.toUpperCase(),
        city: dto.city?.trim() || undefined,
        geoCountryCode: dto.geoCountryCode?.toUpperCase(),
        geoCity: dto.geoCity?.trim() || undefined,
      },
      include: {
        userSettings: true,
        actor: true,
      },
    });

    if (!result.actor) {
      this.logger.warn(`Created profile ${result.id} without actor link; actor lifecycle is owned by auth service`);
    }

    // Serialize BigInt to string for JSON response
    return serializeBigInt(result);
  }

  /**
   * Create profile + user settings for new user after email verification
   * Called by Auth Service after signup verification
   * Creates profile and default user settings atomically
   */
  async createProfileOnSignup(dto: {
    authUserId: string;
    email: string;
    displayName?: string;
    username?: string;
  }) {
    const existing = await this.prisma.profile.findUnique({
      where: { authUserId: dto.authUserId },
      include: { userSettings: true },
    });

    if (existing) {
      const ensuredSettings = existing.userSettings
        ? existing.userSettings
        : await this.prisma.userSettings.create({
            data: {
              profileId: existing.id,
              language: 'es',
              theme: 'DARK',
              notificationsEnabled: true,
            },
          });

      return serializeBigInt({
        profile: existing,
        userSettings: ensuredSettings,
        message: 'Profile already exists',
      });
    }

    const baseUsername = this.normalizeUsername(dto.username || dto.email.split('@')[0]);
    let attempt = 0;
    let candidate = baseUsername;

    while (attempt < 6) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const profile = await tx.profile.create({
            data: {
              authUserId: dto.authUserId,
              displayName: dto.displayName || dto.email.split('@')[0],
              username: candidate || null,
              xp: 0,
              level: 1,
            },
          });

          const userSettings = await tx.userSettings.create({
            data: {
              profileId: profile.id,
              language: 'es',
              theme: 'DARK',
              notificationsEnabled: true,
            },
          });

          return {
            profile,
            userSettings,
            message: 'Profile and settings created successfully',
          };
        });

        return serializeBigInt(result);
      } catch (err) {
        if (this.isUniqueConstraint(err, 'username')) {
          attempt += 1;
          candidate = this.withSuffix(baseUsername, dto.authUserId, attempt);
          continue;
        }

        if (this.isUniqueConstraint(err, 'authUserId')) {
          const fallback = await this.prisma.profile.findUnique({
            where: { authUserId: dto.authUserId },
            include: { userSettings: true },
          });
          if (fallback) {
            return serializeBigInt({
              profile: fallback,
              userSettings: fallback.userSettings,
              message: 'Profile already exists',
            });
          }
        }

        throw err;
      }
    }

    throw new ConflictException('Username already taken');
  }

  private normalizeUsername(value?: string): string {
    const raw = (value || '').trim().toLowerCase();
    if (!raw) return '';
    // Keep it simple and deterministic: letters, numbers, dot, dash, underscore.
    return raw.replace(/[^a-z0-9._-]/g, '');
  }

  private withSuffix(base: string, authUserId: string, attempt: number): string {
    const suffix = authUserId.replace(/-/g, '').slice(0, 6);
    const safeBase = base || 'user';
    return `${safeBase}-${suffix}-${attempt}`;
  }

  private isUniqueConstraint(err: unknown, field: string): boolean {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
    if (err.code !== 'P2002') return false;
    const target = err.meta?.target as string[] | undefined;
    return Array.isArray(target) ? target.includes(field) : false;
  }

  /**
   * Find profile by ID
   */
  async findOne(id: string) {
    const profile = await this.hydrateProfileById(id);

    if (!profile) {
      throw new NotFoundException(`Profile with ID ${id} not found`);
    }

    return serializeBigInt(profile);
  }

  /**
   * Find profile by auth user ID
   */
  async findByAuthUserId(authUserId: string) {
    const profile = await this.hydrateProfileByAuthUserId(authUserId);

    if (!profile) {
      throw new NotFoundException(`Profile not found for auth user ${authUserId}`);
    }

    return serializeBigInt(profile);
  }

  /**
   * Find profile by username
   */
  async findByUsername(username: string) {
    const profile = await this.hydrateProfileByUsername(username);

    if (!profile) {
      throw new NotFoundException(`Profile with username ${username} not found`);
    }

    return serializeBigInt(profile);
  }

  /**
   * Update profile
   */
  async update(id: string, dto: UpdateProfileDto) {
    // Check if profile exists
    await this.findOne(id);

    // Check username uniqueness if changing
    if (dto.username) {
      const usernameExists = await this.prisma.profile.findFirst({
        where: {
          username: dto.username,
          NOT: { id },
        },
      });
      if (usernameExists) {
        throw new ConflictException('Username already taken');
      }
    }

    const updated = await this.prisma.profile.update({
      where: { id },
      data: {
        ...dto,
        countryCode: dto.countryCode?.toUpperCase(),
        city: dto.city?.trim() || undefined,
        geoCountryCode: dto.geoCountryCode?.toUpperCase(),
        geoCity: dto.geoCity?.trim() || undefined,
      },
      include: {
        userSettings: true,
        actor: true,
      },
    });

    return serializeBigInt(updated);
  }

  /**
   * Add XP to profile and handle level ups
   */
  async addXp(id: string, dto: AddXpDto) {
    const profile = await this.findOne(id);

    const newXp = BigInt(profile.xp) + BigInt(dto.xp);
    const newLevel = this.calculateLevel(newXp);
    const leveledUp = newLevel > profile.level;

    const updated = await this.prisma.profile.update({
      where: { id },
      data: {
        xp: newXp,
        level: newLevel,
      },
      include: {
        userSettings: true,
        actor: true,
      },
    });

    return serializeBigInt({
      profile: updated,
      leveledUp,
      previousLevel: profile.level,
      newLevel,
      xpGained: dto.xp,
      reason: dto.reason,
    });
  }

  /**
   * Calculate level from XP (simple formula: level = floor(sqrt(xp/100)) + 1)
   */
  private calculateLevel(xp: bigint): number {
    const xpNumber = Number(xp);
    return Math.floor(Math.sqrt(xpNumber / 100)) + 1;
  }

  /**
   * Get profile leaderboard by XP
   */
  async getLeaderboard(limit: number = 100) {
    const leaderboard = await this.prisma.profile.findMany({
      orderBy: [
        { xp: 'desc' },
        { level: 'desc' },
      ],
      take: limit,
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        xp: true,
        level: true,
        createdAt: true,
      },
    });

    return serializeBigInt(leaderboard);
  }

  /**
   * Mobile-optimized single-round-trip profile summary.
   * Returns profile + actor + counts in one call, minimal payload.
   */
  async getSummary(id: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        coverUrl: true,
        bio: true,
        xp: true,
        level: true,
        countryCode: true,
        city: true,
        createdAt: true,
        actor: {
          select: {
            id: true,
            reputationScore: true,
            trustLevel: true,
            status: true,
            role: true,
            nickname: true,
          },
        },
      },
    });

    if (!profile) throw new NotFoundException(`Profile with ID ${id} not found`);

    const actorId = profile.actor?.id;

    const [achievementsCount, itemsCount, collectionsCount, followersCount, followingCount] =
      await Promise.all([
        this.prisma.profileAchievement.count({ where: { profileId: id } }),
        actorId
          ? this.prisma.userItem.count({ where: { UserId: actorId, Status: 'Active' } })
          : Promise.resolve(0),
        actorId
          ? this.prisma.userCollection.count({ where: { UserId: actorId, Status: 'Active' } })
          : Promise.resolve(0),
        actorId
          ? this.prisma.follow.count({ where: { followingActorId: actorId } })
          : Promise.resolve(0),
        actorId
          ? this.prisma.follow.count({ where: { followerActorId: actorId } })
          : Promise.resolve(0),
      ]);

    return serializeBigInt({
      ...profile,
      counts: {
        achievements: achievementsCount,
        items: itemsCount,
        collections: collectionsCount,
        followers: followersCount,
        following: followingCount,
      },
    });
  }

  /**
   * Get profile stats
   */
  async getStats(id: string) {
    const profile = await this.findOne(id);

    const achievementCount = await this.prisma.profileAchievement.count({
      where: { profileId: id },
    });

    const reputationScore = profile.actor?.reputationScore || 0;
    const trustLevel = profile.actor?.trustLevel || 1;

    return {
      profileId: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      level: profile.level,
      xp: profile.xp.toString(),
      achievementsUnlocked: achievementCount,
      reputationScore: reputationScore.toString(),
      trustLevel,
      memberSince: profile.createdAt,
    };
  }

  /**
   * Create user settings for a profile
   */
  async createSettings(dto: CreateUserSettingsDto) {
    const profile = await this.findOne(dto.profileId);

    const existing = await this.prisma.userSettings.findUnique({
      where: { profileId: dto.profileId },
    });

    if (existing) {
      throw new ConflictException('Settings already exist for this profile');
    }

    const created = await this.prisma.userSettings.create({
      data: {
        profileId: dto.profileId,
        language: dto.language,
        theme: dto.theme as any,
        notificationsEnabled: dto.notificationsEnabled,
        preferredCurrency: dto.preferredCurrency?.toUpperCase(),
        locationPrecision: dto.locationPrecision,
        lastLatitude: dto.lastLatitude,
        lastLongitude: dto.lastLongitude,
        lastLocationAccuracy: dto.lastLocationAccuracy,
        lastLocationUpdatedAt: dto.lastLocationUpdatedAt ? new Date(dto.lastLocationUpdatedAt) : undefined,
      },
    });

    return serializeBigInt(created);
  }

  /**
   * Update user settings
   */
  async updateSettings(profileId: string, dto: UpdateUserSettingsDto) {
    const settings = await this.prisma.userSettings.findUnique({
      where: { profileId },
    });

    if (!settings) {
      throw new NotFoundException('Settings not found for this profile');
    }

    const updated = await this.prisma.userSettings.update({
      where: { profileId },
      data: {
        language: dto.language,
        theme: dto.theme as any,
        notificationsEnabled: dto.notificationsEnabled,
        preferredCurrency: dto.preferredCurrency?.toUpperCase(),
        locationPrecision: dto.locationPrecision,
        lastLatitude: dto.lastLatitude,
        lastLongitude: dto.lastLongitude,
        lastLocationAccuracy: dto.lastLocationAccuracy,
        lastLocationUpdatedAt: dto.lastLocationUpdatedAt ? new Date(dto.lastLocationUpdatedAt) : undefined,
      },
    });

    return serializeBigInt(updated);
  }

  /**
   * Get user settings
   */
  async getSettings(profileId: string) {
    const settings = await this.prisma.userSettings.findUnique({
      where: { profileId },
    });

    if (!settings) {
      throw new NotFoundException('Settings not found for this profile');
    }

    return serializeBigInt(settings);
  }

  /**
   * Delete profile and linked account data via Auth service orchestration.
   */
  async remove(id: string) {
    const profile = await this.findOne(id);

    const authUserId = String(profile.authUserId || '').trim();
    if (!authUserId) {
      throw new NotFoundException('Profile has no auth user associated');
    }

    try {
      const authServiceUrl = this.getAuthServiceUrl();
      // DELETE is idempotent; retry safely on transient cold-start failures.
      // Per no-anti-sleep policy (2026-05-19) we tolerate sleep with retries,
      // we never pre-warm the auth service.
      await withColdStartRetry(
        async () => {
          await firstValueFrom(
            this.httpService.delete(`${authServiceUrl}/api/individual/auth/users/${authUserId}`, {
              timeout: 60_000,
              headers: { authorization: this.getInternalAuthorizationHeader() },
            }),
          );
        },
        {
          attempts: 3,
          baseDelayMs: 2_000,
          maxDelayMs: 8_000,
          logger: this.logger,
          label: 'profile.remove->auth.delete',
        },
      );
    } catch (error) {
      throw new BadGatewayException('Failed to delete user in auth service');
    }

    return { message: 'Profile and linked account deleted successfully' };
  }

  /**
   * [ADMIN] List all profiles with filters and pagination
   */
  async findAllAdmin(params: {
    page?: number;
    limit?: number;
    role?: string;
    status?: string;
    search?: string; // username or email (authUserId substring)
  }) {
    const page = params.page || 1;
    const limit = Math.min(params.limit || 50, 100);
    const offset = (page - 1) * limit;

    const where: Prisma.ProfileWhereInput = {};

    if (params.search) {
      where.OR = [
        { username: { contains: params.search, mode: 'insensitive' } },
        { authUserId: { contains: params.search, mode: 'insensitive' } },
        { displayName: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    if (params.role || params.status) {
      where.actor = {};
      const role = this.parseActorRole(params.role);
      if (params.role && !role) {
        throw new BadRequestException('Invalid actor role filter');
      }
      if (role) {
        where.actor.role = role;
      }
      const status = this.parseActorStatus(params.status);
      if (params.status && !status) {
        throw new BadRequestException('Invalid actor status filter');
      }
      if (status) {
        where.actor.status = status;
      }
    }

    const [total, items] = await Promise.all([
      this.prisma.profile.count({ where }),
      this.prisma.profile.findMany({
        where,
        include: {
          actor: true,
          userSettings: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
      }),
    ]);

    return serializeBigInt({
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  /**
   * [ADMIN] Activate profile (set actor status to ACTIVE)
   */
  async activateProfile(id: string) {
    const profile = await this.findOne(id);
    if (!profile.actor) {
      throw new NotFoundException('Actor not found for this profile');
    }

    await this.prisma.actor.update({
      where: { id: profile.actor.id },
      data: { status: 'ACTIVE' },
    });

    return { message: 'Profile activated successfully' };
  }

  /**
   * [ADMIN] Suspend profile (set actor status to SUSPENDED)
   */
  async suspendProfile(id: string) {
    const profile = await this.findOne(id);
    if (!profile.actor) {
      throw new NotFoundException('Actor not found for this profile');
    }

    await this.prisma.actor.update({
      where: { id: profile.actor.id },
      data: { status: 'SUSPENDED' },
    });

    return { message: 'Profile suspended successfully' };
  }

  /**
   * [ADMIN] Change profile role
   */
  async changeRole(id: string, newRole: string) {
    const profile = await this.findOne(id);
    if (!profile.actor) {
      throw new NotFoundException('Actor not found for this profile');
    }

    const role = this.parseActorRole(newRole);
    if (!role) {
      throw new BadRequestException('Invalid actor role');
    }

    await this.prisma.actor.update({
      where: { id: profile.actor.id },
      data: { role },
    });

    return { message: `Role changed to ${newRole} successfully` };
  }
}
