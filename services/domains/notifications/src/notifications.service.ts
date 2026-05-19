import {
    UpdateGovernanceNotificationStatusDto,
} from '@collexionis/lib/dtos';
import { GovernanceNotification } from '@collexionis/lib/contracts';
import {
    NotificationStatus,
    NotificationType,
} from '@collexionis/lib/enums';
import { fetchWithTimeout } from '@collexionis/lib/utils';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const PUSH_BATCH_SIZE = 100;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private static readonly UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  constructor(private prisma: PrismaService) {}

  private isUuid(value: string): boolean {
    return NotificationsService.UUID_V4_OR_V7_REGEX.test(value);
  }

  private normalizeActorId(value: string): string {
    const resolved = String(value || '').trim();
    if (!resolved || !this.isUuid(resolved)) {
      throw new BadRequestException('Invalid actorId. Canonical actor UUID is required');
    }
    return resolved;
  }

  private normalizeActorIds(values: string[]): string[] {
    const normalized = (values || []).map((value) => String(value || '').trim()).filter(Boolean);
    if (!normalized.length) return [];

    const invalid = normalized.filter((value) => !this.isUuid(value));
    if (invalid.length > 0) {
      throw new BadRequestException('recipientIds must contain canonical actor UUIDs only');
    }

    return Array.from(new Set(normalized));
  }

  private async ensureTimeout<T>(promise: Promise<T>, timeoutMs: number, context: string): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(`[${context}] Query timeout after ${timeoutMs}ms`)), timeoutMs),
      ),
    ]);
  }

  async dispatchEvent(input: {
    recipientIds: string[];
    type: NotificationType;
    title: string;
    body?: string;
    actionUrl?: string;
    suggestionId?: string;
    sendPush?: boolean;
    pushData?: Record<string, unknown>;
    referenceId?: string;
    referenceType?: string;
    metadata?: Record<string, unknown>;
  }) {
    const recipientIds = this.normalizeActorIds(input.recipientIds || []);
    if (!recipientIds.length) {
      return { delivered: 0, pushed: 0 };
    }
    if (!input.type || !input.title) {
      throw new BadRequestException('type and title are required');
    }

    await this.prisma.notification.createMany({
      data: recipientIds.map((recipientId) => ({
        recipientId,
        suggestionId: input.suggestionId || null,
        type: input.type as any,
        status: NotificationStatus.UNREAD,
        title: input.title,
        body: input.body || null,
        actionUrl: input.actionUrl || null,
        referenceId: input.referenceId || null,
        referenceType: input.referenceType || null,
        metadata: input.metadata ? (input.metadata as any) : undefined,
      })),
      skipDuplicates: false,
    });

    let pushed = 0;
    if (input.sendPush !== false) {
      pushed = await this.sendPushToActors(recipientIds, {
        title: input.title,
        body: input.body,
        data: input.pushData,
      });
    }

    return { delivered: recipientIds.length, pushed };
  }

  async listForRecipient(userId: string, options?: { status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, options?.page || 1);
    const limit = Math.max(1, Math.min(100, options?.limit || 20));
    const skip = (page - 1) * limit;
    const recipientId = this.normalizeActorId(userId);

    const where: any = { recipientId };
    if (options?.status) {
      where.status = options.status;
    }

    const orderBy = options?.status
      ? [{ createdAt: 'desc' as const }]
      : [{ status: 'asc' as const }, { createdAt: 'desc' as const }];

    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      data: items.map((item) => this.toResponseDto(item)),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  async countUnreadForRecipient(userId: string): Promise<{ unread: number }> {
    const recipientId = this.normalizeActorId(userId);

    const unread = await this.prisma.notification.count({
      where: {
        recipientId,
        status: NotificationStatus.UNREAD,
      },
    });

    return { unread };
  }

  async updateStatus(
    notificationId: string,
    recipientId: string,
    dto: UpdateGovernanceNotificationStatusDto,
  ): Promise<GovernanceNotification> {
    const statusPayload = dto as unknown as { status?: string; Status?: string };
    const targetStatus = (statusPayload.status ?? statusPayload.Status) as NotificationStatus;
    if (![NotificationStatus.READ, NotificationStatus.ARCHIVED].includes(targetStatus)) {
      throw new BadRequestException('Unsupported notification status transition');
    }

    const canonicalRecipientId = this.normalizeActorId(recipientId);

    const existing = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        recipientId: canonicalRecipientId,
      },
    });

    if (!existing) {
      throw new NotFoundException(`Notification ${notificationId} not found`);
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: targetStatus as any,
        readAt: targetStatus === NotificationStatus.READ ? new Date() : existing.readAt,
        archivedAt: targetStatus === NotificationStatus.ARCHIVED ? new Date() : existing.archivedAt,
      },
    });

    this.logger.log(`Notification ${notificationId} updated to ${targetStatus}`);
    return this.toResponseDto(updated);
  }

  private toResponseDto(item: any): GovernanceNotification {
    return {
      id: item.id,
      suggestionId: item.suggestionId || null,
      recipientId: item.recipientId,
      type: item.type,
      status: item.status,
      title: item.title,
      body: item.body,
      actionUrl: item.actionUrl,
      createdAt: item.createdAt,
      readAt: item.readAt,
      archivedAt: item.archivedAt,
    };
  }

  private async sendPushToActors(
    actorIds: string[],
    payload: { title: string; body?: string; data?: Record<string, unknown> },
  ): Promise<number> {
    const normalizedActorIds = this.normalizeActorIds(actorIds);
    if (!normalizedActorIds.length) return 0;

    const tokens = await this.prisma.pushToken.findMany({
      where: { actorId: { in: normalizedActorIds } },
      select: { token: true, actorId: true },
    });

    if (!tokens.length) return 0;

    const messages = tokens.map((tokenRow) => ({
      to: tokenRow.token,
      title: payload.title,
      body: payload.body,
      data: payload.data || {},
      sound: 'default',
    }));

    let pushed = 0;
    for (let i = 0; i < messages.length; i += PUSH_BATCH_SIZE) {
      const batch = messages.slice(i, i + PUSH_BATCH_SIZE);
      try {
        const response = await fetchWithTimeout(EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(batch),
          timeoutMs: 10000, // CRITICAL: Expo can be slow, allow up to 10s
          serviceName: 'expo-push',
        });

        if (response.ok) {
          pushed += batch.length;
          const payloadData = (await response.json().catch(() => null)) as
            | { data?: Array<{ status?: string; details?: { error?: string } }> }
            | null;

          const ticketRows = Array.isArray(payloadData?.data) ? payloadData!.data : [];
          const invalidTokens = new Set<string>();
          for (let idx = 0; idx < ticketRows.length; idx += 1) {
            const ticket = ticketRows[idx];
            const token = batch[idx]?.to;
            const ticketError = String(ticket?.details?.error || '').toLowerCase();
            if (!token) continue;
            if (ticketError === 'devicenotregistered' || ticketError === 'invalidcredentials') {
              invalidTokens.add(token);
            }
          }

          if (invalidTokens.size > 0) {
            await this.prisma.pushToken.deleteMany({
              where: {
                token: { in: Array.from(invalidTokens) },
              },
            });
            this.logger.warn(
              `Removed ${invalidTokens.size} invalid Expo push token(s) after provider response`,
            );
          }
        } else {
          this.logger.warn(`Push provider returned status ${response.status} for batch size ${batch.length}`);
        }
      } catch (err) {
        this.logger.warn('Push dispatch failed for one batch', err);
      }
    }

    return pushed;
  }
}
