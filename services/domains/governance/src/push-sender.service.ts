import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_SIZE = 100; // Expo max per request

export interface PushPayload {
  title: string;
  body?: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  badge?: number;
}

@Injectable()
export class PushSenderService {
  private readonly logger = new Logger(PushSenderService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Send an Expo push notification to all registered devices of each actorId.
   * Fire-and-forget: logs errors but never throws, so callers don't need
   * to worry about push delivery failures breaking business logic.
   */
  async sendToActors(actorIds: string[], payload: PushPayload): Promise<void> {
    if (!actorIds.length) return;

    let tokens: { token: string }[];
    try {
      tokens = await this.prisma.pushToken.findMany({
        where: { actorId: { in: actorIds } },
        select: { token: true },
      });
    } catch (err) {
      this.logger.warn('Failed to fetch push tokens from DB', err);
      return;
    }

    if (!tokens.length) return;

    const messages = tokens.map(({ token }) => ({
      to: token,
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
      sound: payload.sound ?? 'default',
      ...(payload.badge !== undefined ? { badge: payload.badge } : {}),
    }));

    for (let i = 0; i < messages.length; i += BATCH_SIZE) {
      const batch = messages.slice(i, i + BATCH_SIZE);
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(batch),
          // External API (Expo) — does not hibernate; 10s is safe.
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          this.logger.warn(`Expo push API returned ${res.status} for batch of ${batch.length}`);
        } else {
          this.logger.debug(`Push sent to ${batch.length} token(s) for actors: ${actorIds.join(',')}`);
        }
      } catch (err) {
        this.logger.error(`Failed to deliver push batch [${i}..${i + batch.length - 1}]`, err);
      }
    }
  }
}
