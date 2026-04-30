import { CreateAchievementDto, UnlockAchievementDto } from '@collexionis/lib/dtos';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Rarity } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AchievementService {
  constructor(private prisma: PrismaService) {}

  private parseRarity(rarity?: string): Rarity | undefined {
    if (!rarity) return undefined;
    const normalized = rarity.trim().toUpperCase();
    return (Object.values(Rarity) as string[]).includes(normalized) ? (normalized as Rarity) : undefined;
  }

  async create(dto: CreateAchievementDto) {
    const exists = await this.prisma.achievement.findUnique({ where: { code: dto.code } });
    if (exists) {
      throw new ConflictException('Achievement code already exists');
    }
    return this.prisma.achievement.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        iconUrl: dto.iconUrl,
        xpReward: dto.xpReward,
        rarity: this.parseRarity(dto.rarity),
      },
    });
  }

  async findAll() {
    return this.prisma.achievement.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async findByCode(code: string) {
    const achievement = await this.prisma.achievement.findUnique({ where: { code } });
    if (!achievement) {
      throw new NotFoundException(`Achievement with code ${code} not found`);
    }
    return achievement;
  }

  async listProfileAchievements(profileId: string) {
    return this.prisma.profileAchievement.findMany({
      where: { profileId },
      include: { achievement: true },
      orderBy: { obtainedAt: 'desc' },
    });
  }

  async unlock(dto: UnlockAchievementDto) {
    const achievement = await this.prisma.achievement.findUnique({ where: { code: dto.code } });
    if (!achievement) {
      throw new NotFoundException(`Achievement with code ${dto.code} not found`);
    }

    const profile = await this.prisma.profile.findUnique({ where: { id: dto.profileId } });
    if (!profile) {
      throw new NotFoundException(`Profile ${dto.profileId} not found`);
    }

    const existing = await this.prisma.profileAchievement.findFirst({
      where: { profileId: dto.profileId, achievementId: achievement.id },
    });
    if (existing) {
      throw new ConflictException('Achievement already unlocked for this profile');
    }

    return this.prisma.$transaction(async (tx) => {
      // Create profile-achievement link
      await tx.profileAchievement.create({
        data: {
          profileId: dto.profileId,
          achievementId: achievement.id,
        },
      });

      // Update XP/level
      const currentProfile = await tx.profile.findUnique({ where: { id: dto.profileId } });
      if (!currentProfile) {
        throw new NotFoundException(`Profile ${dto.profileId} not found`);
      }

      const xpReward = BigInt(achievement.xpReward ?? 0);
      const newXp = BigInt(currentProfile.xp) + xpReward;
      const newLevel = this.calculateLevel(newXp);
      const leveledUp = newLevel > currentProfile.level;

      const updatedProfile = await tx.profile.update({
        where: { id: dto.profileId },
        data: {
          xp: newXp,
          level: newLevel,
        },
      });

      return {
        achievement,
        profile: updatedProfile,
        leveledUp,
        previousLevel: currentProfile.level,
        newLevel,
        xpGained: xpReward.toString(),
      };
    });
  }

  private calculateLevel(xp: bigint): number {
    const xpNumber = Number(xp);
    return Math.floor(Math.sqrt(xpNumber / 100)) + 1;
  }
}
