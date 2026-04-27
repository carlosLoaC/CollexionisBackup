import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { PushTokenService } from './push-token.service';

describe('PushTokenService', () => {
  const prisma = {
    pushToken: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
  } as any;

  const actorId = '123e4567-e89b-42d3-a456-426614174000';
  let service: PushTokenService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PushTokenService(prisma);
  });

  it('rejects non-canonical actor id', async () => {
    await expect(service.register('bad-actor', 'tok', 'ios')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects actor ownership mismatch with authenticated identity', async () => {
    const otherActorId = '123e4567-e89b-42d3-a456-426614174001';

    await expect(service.register(actorId, 'tok', 'ios', otherActorId)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects empty token and unsupported platform', async () => {
    await expect(service.register(actorId, '', 'ios')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.register(actorId, 'tok', 'console')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('registers token with normalized values', async () => {
    prisma.pushToken.upsert.mockResolvedValue({ id: 'pt-1', actorId, token: 'tok-1', platform: 'android' });

    const result = await service.register(actorId, ' tok-1 ', 'ANDROID');

    expect(prisma.pushToken.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { token: 'tok-1' },
        update: expect.objectContaining({ actorId, platform: 'android' }),
        create: expect.objectContaining({ actorId, token: 'tok-1', platform: 'android' }),
      }),
    );
    expect(result.id).toBe('pt-1');
  });

  it('deregisters token scoped to canonical actor id', async () => {
    prisma.pushToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.deregister(' tok-2 ', actorId, actorId);

    expect(prisma.pushToken.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          token: 'tok-2',
          actorId,
        },
      }),
    );
  });
});
