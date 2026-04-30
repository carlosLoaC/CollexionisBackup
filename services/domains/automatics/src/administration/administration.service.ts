import { Injectable, NotFoundException } from '@nestjs/common';
import {
  BulkSystemSettingEntryDto,
  ListSystemSettingsQueryDto,
  SaveSystemSettingDto,
  SystemSettingResponseDto,
  UpdateSystemSettingDto,
} from '@collexionis/lib/dtos';
import { Prisma } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AdministrationService {
  constructor(private readonly prisma: PrismaService) {}

  async listSystemSettings(query: ListSystemSettingsQueryDto) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.max(1, Math.min(200, Number(query.limit || 50)));
    const skip = (page - 1) * limit;

    const where: Prisma.SystemSettingWhereInput = {};

    if (query.category?.trim()) {
      where.category = query.category.trim();
    }

    if (query.keyPrefix?.trim()) {
      where.key = {
        startsWith: query.keyPrefix.trim(),
      };
    }

    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { key: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { value: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.systemSetting.findMany({
        where,
        orderBy: [{ category: 'asc' }, { key: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.systemSetting.count({ where }),
    ]);

    return {
      data: items.map((item) => this.toResponse(item)),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  async getSystemSetting(key: string): Promise<SystemSettingResponseDto> {
    const item = await this.prisma.systemSetting.findUnique({ where: { key } });
    if (!item) {
      throw new NotFoundException(`System setting ${key} not found`);
    }

    return this.toResponse(item);
  }

  async upsertSystemSetting(key: string, dto: SaveSystemSettingDto): Promise<SystemSettingResponseDto> {
    const item = await this.prisma.systemSetting.upsert({
      where: { key },
      update: {
        value: dto.value,
        description: dto.description ?? null,
        category: this.normalizeCategory(key, dto.category),
        updatedBy: dto.updatedBy ?? null,
      },
      create: {
        key,
        value: dto.value,
        description: dto.description ?? null,
        category: this.normalizeCategory(key, dto.category),
        updatedBy: dto.updatedBy ?? null,
      },
    });

    return this.toResponse(item);
  }

  async updateSystemSetting(key: string, dto: UpdateSystemSettingDto): Promise<SystemSettingResponseDto> {
    await this.ensureExists(key);

    const item = await this.prisma.systemSetting.update({
      where: { key },
      data: {
        ...(dto.value !== undefined ? { value: dto.value } : {}),
        ...(dto.description !== undefined ? { description: dto.description || null } : {}),
        ...(dto.category !== undefined ? { category: this.normalizeCategory(key, dto.category) } : {}),
        ...(dto.updatedBy !== undefined ? { updatedBy: dto.updatedBy || null } : {}),
      },
    });

    return this.toResponse(item);
  }

  async deleteSystemSetting(key: string) {
    await this.ensureExists(key);
    await this.prisma.systemSetting.delete({ where: { key } });
    return { deleted: true, key };
  }

  async bulkUpsertSystemSettings(settings: BulkSystemSettingEntryDto[]) {
    const results: SystemSettingResponseDto[] = [];

    for (const setting of settings) {
      results.push(await this.upsertSystemSetting(setting.key, setting));
    }

    return {
      updated: results.length,
      data: results,
    };
  }

  private async ensureExists(key: string) {
    const exists = await this.prisma.systemSetting.findUnique({
      where: { key },
      select: { id: true },
    });

    if (!exists) {
      throw new NotFoundException(`System setting ${key} not found`);
    }
  }

  private normalizeCategory(key: string, category?: string | null) {
    const raw = String(category || '').trim();
    if (raw) return raw;
    const inferred = key.split('.').filter(Boolean)[0];
    return inferred || null;
  }

  private toResponse(item: {
    id: string;
    key: string;
    value: string;
    description: string | null;
    category: string | null;
    updatedBy: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): SystemSettingResponseDto {
    return {
      id: item.id,
      key: item.key,
      value: item.value,
      description: item.description,
      category: item.category,
      updatedBy: item.updatedBy,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}
