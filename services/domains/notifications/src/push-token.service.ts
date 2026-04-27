import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

const VALID_PUSH_PLATFORMS = new Set(['ios', 'android', 'web']);

@Injectable()
export class PushTokenService {
  private readonly logger = new Logger(PushTokenService.name);
  private static readonly UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  constructor(private prisma: PrismaService) {}

  private normalizeActorId(actorId: string): string {
    const resolved = String(actorId || '').trim();
    if (!resolved || !PushTokenService.UUID_V4_OR_V7_REGEX.test(resolved)) {
      throw new BadRequestException('Canonical actorId UUID is required');
    }
    return resolved;
  }

  private assertActorOwnership(actorId: string, authenticatedIdentity: string): string {
    const canonicalActorId = this.normalizeActorId(actorId);
    const canonicalAuthenticatedActorId = this.normalizeActorId(authenticatedIdentity);

    if (!canonicalAuthenticatedActorId || canonicalActorId !== canonicalAuthenticatedActorId) {
      throw new UnauthorizedException('Actor identity mismatch');
    }

    return canonicalActorId;
  }

  async register(actorId: string, token: string, platform: string, authenticatedIdentity?: string) {
    const normalizedToken = String(token || '').trim();
    const normalizedPlatform = String(platform || '').trim().toLowerCase();
    const canonicalActorId = authenticatedIdentity
      ? this.assertActorOwnership(actorId, authenticatedIdentity)
      : this.normalizeActorId(actorId);

    if (!normalizedToken) {
      throw new BadRequestException('Push token is required');
    }
    if (!VALID_PUSH_PLATFORMS.has(normalizedPlatform)) {
      throw new BadRequestException('Unsupported push platform');
    }

    const result = await this.prisma.pushToken.upsert({
      where: { token: normalizedToken },
      update: { actorId: canonicalActorId, platform: normalizedPlatform, updatedAt: new Date() },
      create: { actorId: canonicalActorId, token: normalizedToken, platform: normalizedPlatform },
    });
    this.logger.debug(`Push token registered for actor ${canonicalActorId} on ${normalizedPlatform}`);
    return result;
  }

  async deregister(token: string, actorId: string, authenticatedIdentity?: string) {
    const normalizedToken = String(token || '').trim();
    const canonicalActorId = authenticatedIdentity
      ? this.assertActorOwnership(actorId, authenticatedIdentity)
      : this.normalizeActorId(actorId);

    await this.prisma.pushToken.deleteMany({
      where: { token: normalizedToken, actorId: canonicalActorId },
    });
    this.logger.debug(`Push token deregistered for actor ${canonicalActorId}`);
  }
}
