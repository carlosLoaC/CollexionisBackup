import {
    BadRequestException,
    ConflictException,
    ForbiddenException, Injectable, NotFoundException
} from '@nestjs/common';
import { Prisma } from '@collexionis/lib/prisma-client';
import { ClanRole } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';
import { RateLimiterService } from '../rate-limiter.service';
import { CreateClanDto, UpdateClanDto } from './clans.dto';

export { CreateClanDto, UpdateClanDto };

@Injectable()
export class ClansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  private isMissingClanMemberTableError(error: unknown): boolean {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
    if (error.code !== 'P2021') return false;

    const table = String((error.meta as Record<string, unknown> | undefined)?.table ?? '');
    return table.includes('ClanMember');
  }

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  getStatus() {
    return {
      domain: 'clans',
      status: 'active',
      service: 'social',
      timestamp: new Date().toISOString(),
    };
  }

  async createClan(ownerActorId: string, dto: CreateClanDto) {
    const existing = await this.prisma.clanMember.findUnique({ where: { actorId: ownerActorId } });
    if (existing) throw new ConflictException('You are already a member of a clan');

    const baseSlug = this.slugify(dto.name);
    if (!baseSlug) throw new BadRequestException('Invalid clan name');

    const slugCount = await this.prisma.clan.count({ where: { slug: { startsWith: baseSlug } } });
    const slug = slugCount === 0 ? baseSlug : `${baseSlug}-${slugCount}`;

    const clan = await this.prisma.clan.create({
      data: {
        ownerActorId,
        name: dto.name,
        slug,
        description: dto.description,
        imageUrl: dto.imageUrl,
        bannerUrl: dto.bannerUrl,
        isPublic: dto.isPublic ?? true,
      },
    });

    await this.prisma.clanMember.create({
      data: { clanId: clan.id, actorId: ownerActorId, role: ClanRole.OWNER },
    });

    return clan;
  }

  async joinClan(clanId: string, actorId: string) {
    await this.rateLimiter.checkClanJoin(actorId);
    const clan = await this.prisma.clan.findUnique({ where: { id: clanId } });
    if (!clan) throw new NotFoundException('Clan not found');
    if (!clan.isPublic) throw new ForbiddenException('This clan is private');

    const alreadyMember = await this.prisma.clanMember.findUnique({ where: { actorId } });
    if (alreadyMember) throw new ConflictException('You are already a member of a clan');

    const [member] = await this.prisma.$transaction([
      this.prisma.clanMember.create({ data: { clanId, actorId } }),
    ]);
    return member;
  }

  async leaveClan(clanId: string, actorId: string) {
    const member = await this.prisma.clanMember.findUnique({ where: { actorId } });
    if (!member || member.clanId !== clanId) throw new NotFoundException('Not a member of this clan');
    if (member.role === ClanRole.OWNER) throw new BadRequestException('Owner must disband or transfer before leaving');

    await this.prisma.$transaction([
      this.prisma.clanMember.delete({ where: { actorId } }),
    ]);
    return { success: true };
  }

  async disbandClan(clanId: string, actorId: string) {
    const clan = await this.prisma.clan.findUnique({ where: { id: clanId } });
    if (!clan) throw new NotFoundException('Clan not found');
    if (clan.ownerActorId !== actorId) throw new ForbiddenException('Only the owner can disband the clan');
    await this.prisma.clan.delete({ where: { id: clanId } });
    return { success: true };
  }

  async updateClan(clanId: string, actorId: string, dto: UpdateClanDto) {
    const clan = await this.prisma.clan.findUnique({ where: { id: clanId } });
    if (!clan) throw new NotFoundException('Clan not found');
    if (clan.ownerActorId !== actorId) throw new ForbiddenException('Only the owner can update the clan');
    return this.prisma.clan.update({ where: { id: clanId }, data: dto });
  }

  async getPublicClans(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.clan.findMany({
        where: { isPublic: true },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          imageUrl: true,
          createdAt: true,
        },
      }),
      this.prisma.clan.count({ where: { isPublic: true } }),
    ]);
    return { data, total, page, limit };
  }

  async getClanById(clanId: string, actorId?: string) {
    const clan = await this.prisma.clan.findUnique({
      where: { id: clanId },
      include: { members: { take: 10, orderBy: { joinedAt: 'asc' } } },
    });
    if (!clan) throw new NotFoundException('Clan not found');
    if (!clan.isPublic) {
      const isMember = actorId
        ? await this.prisma.clanMember.findFirst({ where: { clanId, actorId } })
        : null;
      if (!isMember) throw new ForbiddenException('This clan is private');
    }
    return clan;
  }

  async getClanBySlug(slug: string, actorId?: string) {
    const clan = await this.prisma.clan.findUnique({
      where: { slug },
      include: { members: { take: 10, orderBy: { joinedAt: 'asc' } } },
    });
    if (!clan) throw new NotFoundException('Clan not found');
    if (!clan.isPublic) {
      const isMember = actorId
        ? await this.prisma.clanMember.findFirst({ where: { clanId: clan.id, actorId } })
        : null;
      if (!isMember) throw new ForbiddenException('This clan is private');
    }
    return clan;
  }

  async getClanMembers(clanId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const members = await this.prisma.clanMember.findMany({
      where: { clanId },
      skip,
      take: limit,
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    });
    if (members.length === 0) return [];
    const actorIds = members.map((m) => m.actorId);
    const actors = await this.prisma.actor.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, nickname: true, profile: { select: { displayName: true, avatarUrl: true } } },
    });
    const byId = new Map(actors.map((a) => [a.id, a]));
    return members.map((m) => {
      const a = byId.get(m.actorId);
      return {
        id: m.id,
        clanId: m.clanId,
        actorId: m.actorId,
        role: m.role,
        joinedAt: m.joinedAt,
        nickname: a?.nickname ?? null,
        displayName: a?.profile?.displayName ?? a?.nickname ?? null,
        avatarUrl: a?.profile?.avatarUrl ?? null,
      };
    });
  }

  async getMyClans(actorId: string) {
    try {
      const member = await this.prisma.clanMember.findUnique({
        where: { actorId },
        include: { clan: true },
      });
      return member ?? null;
    } catch (error) {
      if (this.isMissingClanMemberTableError(error)) {
        // Degrade to "no clan membership" while DB migration is pending.
        return null;
      }
      throw error;
    }
  }
}
