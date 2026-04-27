import { BadRequestException, Body, Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PushTokenService } from './push-token.service';

@ApiTags('push-tokens')
@Controller('push-tokens')
export class PushTokenController {
  constructor(private readonly pushTokenService: PushTokenService) {}
  private static readonly UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  private isUuid(value: string): boolean {
    return PushTokenController.UUID_V4_OR_V7_REGEX.test(value);
  }

  private extractAuthenticatedIdentity(authorizationHeader?: string): string {
    const raw = String(authorizationHeader || '').trim();
    const match = raw.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) {
      throw new UnauthorizedException('Authorization bearer token required');
    }

    const token = match[1].trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Invalid bearer token format');
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
    } catch {
      throw new UnauthorizedException('Invalid bearer token payload');
    }

    const identity = String(payload.activeActorId || payload.actorId || '').trim();
    if (!identity || !this.isUuid(identity)) {
      throw new UnauthorizedException('Token actor identity is missing or invalid');
    }
    return identity;
  }

  @Post()
  @ApiOperation({ summary: 'Register a push token for the authenticated actor' })
  async register(
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
    @Body() body: { token: string; platform: string },
  ) {
    const authenticatedIdentity = this.extractAuthenticatedIdentity(authorization);
    const resolved = String(actorId || '').trim();
    if (!resolved || !this.isUuid(resolved)) throw new BadRequestException('Valid x-actor-id header required');
    if (!body?.token || !body?.platform) {
      throw new BadRequestException('token and platform are required');
    }
    return this.pushTokenService.register(resolved, body.token, body.platform, authenticatedIdentity);
  }

  @Post('remove')
  @ApiOperation({ summary: 'Deregister a push token for the authenticated actor' })
  async deregister(
    @Headers('x-actor-id') actorId: string,
    @Headers('authorization') authorization: string,
    @Body() body: { token: string },
  ) {
    const authenticatedIdentity = this.extractAuthenticatedIdentity(authorization);
    const resolved = String(actorId || '').trim();
    if (!resolved || !this.isUuid(resolved)) throw new BadRequestException('Valid x-actor-id header required');
    if (!body?.token) throw new BadRequestException('token is required');
    await this.pushTokenService.deregister(body.token, resolved, authenticatedIdentity);
    return { ok: true };
  }
}
