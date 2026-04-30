import {
    AddReputationDto,
    CreateMembershipDto,
    CreateOrganizationAuthDto,
    CreateOrganizationSettingsDto,
    UpdateMembershipDto,
    UpdateOrganizationDto,
    UpdateOrganizationProfileDto,
    UpdateOrganizationSettingsDto,
} from '@collexionis/lib/dtos';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { OrganizationStatus, OrganizationType } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

@Injectable()
export class OrganizationService {
  constructor(private prisma: PrismaService) {}

  private parseOrganizationStatus(status?: string): OrganizationStatus | undefined {
    if (!status) return undefined;
    return (Object.values(OrganizationStatus) as string[]).includes(status)
      ? (status as OrganizationStatus)
      : undefined;
  }

  private parseOrganizationType(type?: string): OrganizationType | undefined {
    if (!type) return undefined;
    return (Object.values(OrganizationType) as string[]).includes(type)
      ? (type as OrganizationType)
      : undefined;
  }

  /**
   * Create a new organization with its profile.
   * Actor lifecycle is owned by auth service.
   */
  async create(dto: CreateOrganizationAuthDto) {
    return this.prisma.$transaction(async (tx) => {
      // Create organization
      const organization = await tx.organization.create({
        data: {
          legalName: dto.legalName,
          publicName: dto.publicName,
          organizationType: dto.organizationType as OrganizationType,
          countryCode: dto.countryCode,
          website: dto.website,
          logoUrl: dto.logoUrl,
          status: 'PENDING',
        },
      });

      // Create organization profile
      const orgProfile = await tx.organizationProfile.create({
        data: {
          organizationId: organization.id,
          description: dto.description,
          bannerUrl: dto.bannerUrl,
        },
      });

      return {
        ...organization,
        profile: orgProfile,
        actor: null,
      };
    });
  }

  /**
   * Find organization by ID
   */
  async findOne(id: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        profile: true,
        actor: {
          include: {
            memberships: {
              include: {
                actor: {
                  include: {
                    profile: {
                      select: {
                        id: true,
                        username: true,
                        displayName: true,
                        avatarUrl: true,
                      },
                    },
                  },
                },
              },
            },
            reputationEvents: {
              orderBy: { createdAt: 'desc' },
              take: 10,
            },
          },
        },
      },
    });

    if (!organization) {
      throw new NotFoundException(`Organization with ID ${id} not found`);
    }

    return organization;
  }

  /**
   * Find all organizations with optional filters
   */
  async findAll(filters?: { status?: string; type?: string }) {
    const parsedStatus = this.parseOrganizationStatus(filters?.status);
    const parsedType = this.parseOrganizationType(filters?.type);

    return this.prisma.organization.findMany({
      where: {
        ...(parsedStatus && { status: parsedStatus }),
        ...(parsedType && { organizationType: parsedType }),
      },
      include: {
        profile: true,
        actor: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Update organization
   */
  async update(id: string, dto: UpdateOrganizationDto) {
    await this.findOne(id);

    return this.prisma.organization.update({
      where: { id },
      data: dto,
      include: {
        profile: true,
        actor: true,
      },
    });
  }

  /**
   * Update organization profile
   */
  async updateProfile(id: string, dto: UpdateOrganizationProfileDto) {
    const organization = await this.findOne(id);

    if (!organization.profile) {
      throw new NotFoundException('Organization profile not found');
    }

    return this.prisma.organizationProfile.update({
      where: { organizationId: id },
      data: dto,
    });
  }

  async createSettings(dto: CreateOrganizationSettingsDto) {
    await this.findOne(dto.organizationId);

    const existing = await this.prisma.organizationSettings.findUnique({
      where: { organizationId: dto.organizationId },
    });

    if (existing) {
      throw new ConflictException('Organization settings already exist');
    }

    return this.prisma.organizationSettings.create({
      data: {
        organizationId: dto.organizationId,
        language: dto.language,
        theme: dto.theme,
        notificationsEnabled: dto.notificationsEnabled,
        preferredCurrency: dto.preferredCurrency?.toUpperCase(),
      },
    });
  }

  async getSettings(organizationId: string) {
    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
    });

    if (!settings) {
      throw new NotFoundException('Organization settings not found');
    }

    return settings;
  }

  async updateSettings(organizationId: string, dto: UpdateOrganizationSettingsDto) {
    const settings = await this.prisma.organizationSettings.findUnique({
      where: { organizationId },
    });

    if (!settings) {
      throw new NotFoundException('Organization settings not found');
    }

    return this.prisma.organizationSettings.update({
      where: { organizationId },
      data: {
        language: dto.language,
        theme: dto.theme,
        notificationsEnabled: dto.notificationsEnabled,
        preferredCurrency: dto.preferredCurrency?.toUpperCase(),
      },
    });
  }

  /**
   * Add member to organization
   */
  async addMember(dto: CreateMembershipDto) {
    // Verify both actors exist
    const [member, orgActor] = await Promise.all([
      this.prisma.actor.findUnique({ where: { id: dto.actorId } }),
      this.prisma.actor.findUnique({ where: { id: dto.organizationActorId } }),
    ]);

    if (!member) {
      throw new NotFoundException('Member actor not found');
    }

    if (!orgActor || orgActor.actorType !== 'ORGANIZATION') {
      throw new BadRequestException('Invalid organization actor');
    }

    // Check if membership already exists
    const existing = await this.prisma.actorMembership.findFirst({
      where: {
        actorId: dto.actorId,
        organizationActorId: dto.organizationActorId,
      },
    });

    if (existing) {
      throw new ConflictException('Membership already exists');
    }

    return this.prisma.actorMembership.create({
      data: dto,
      include: {
        actor: {
          include: {
            profile: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Update membership
   */
  async updateMembership(membershipId: string, dto: UpdateMembershipDto) {
    const membership = await this.prisma.actorMembership.findUnique({
      where: { id: membershipId },
    });

    if (!membership) {
      throw new NotFoundException('Membership not found');
    }

    return this.prisma.actorMembership.update({
      where: { id: membershipId },
      data: dto,
      include: {
        actor: {
          include: {
            profile: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Remove member from organization
   */
  async removeMember(membershipId: string) {
    const membership = await this.prisma.actorMembership.findUnique({
      where: { id: membershipId },
    });

    if (!membership) {
      throw new NotFoundException('Membership not found');
    }

    return this.prisma.actorMembership.update({
      where: { id: membershipId },
      data: { status: 'REVOKED' },
    });
  }

  /**
   * Get organization members
   */
  async getMembers(organizationActorId: string) {
    return this.prisma.actorMembership.findMany({
      where: {
        organizationActorId,
        status: 'ACTIVE',
      },
      include: {
        actor: {
          include: {
            profile: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                level: true,
                xp: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Add reputation to organization actor
   */
  async addReputation(organizationActorId: string, dto: AddReputationDto) {
    const actor = await this.prisma.actor.findUnique({
      where: { id: organizationActorId },
    });

    if (!actor || actor.actorType !== 'ORGANIZATION') {
      throw new NotFoundException('Organization actor not found');
    }

    return this.prisma.$transaction(async (tx) => {
      // Create reputation event
      await tx.actorReputationEvent.create({
        data: {
          actorId: organizationActorId,
          source: dto.source,
          delta: dto.delta,
          reason: dto.reason,
        },
      });

      // Update actor reputation score
      const newScore = Number(actor.reputationScore) + Number(dto.delta);
      const updatedActor = await tx.actor.update({
        where: { id: organizationActorId },
        data: { reputationScore: newScore },
        include: {
          organization: true,
          reputationEvents: {
            orderBy: { createdAt: 'desc' },
            take: 10,
          },
        },
      });

      return {
        actor: updatedActor,
        previousScore: actor.reputationScore.toString(),
        newScore: newScore.toString(),
        delta: dto.delta,
      };
    });
  }

  /**
   * Get organization stats
   */
  async getStats(id: string) {
    const organization = await this.findOne(id);

    const memberCount = await this.prisma.actorMembership.count({
      where: {
        organizationActorId: organization.actor?.id,
        status: 'ACTIVE',
      },
    });

    return {
      organizationId: organization.id,
      legalName: organization.legalName,
      publicName: organization.publicName,
      type: organization.organizationType,
      status: organization.status,
      reputationScore: organization.actor?.reputationScore.toString() || '0',
      trustLevel: organization.actor?.trustLevel || 1,
      completedTransactions: organization.profile?.completedTransactions.toString() || '0',
      memberCount,
      createdAt: organization.createdAt,
    };
  }

  /**
   * Delete organization (soft delete)
   */
  async remove(id: string) {
    const organization = await this.findOne(id);

    if (organization.actor) {
      await this.prisma.actor.update({
        where: { id: organization.actor.id },
        data: { status: 'DISABLED' },
      });
    }

    await this.prisma.organization.update({
      where: { id },
      data: { status: 'SUSPENDED' },
    });

    return { message: 'Organization deactivated successfully' };
  }
}
