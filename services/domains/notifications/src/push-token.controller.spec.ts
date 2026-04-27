import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { PushTokenController } from './push-token.controller';

const ACTOR_ID = '7b8c6649-f023-4332-96c5-2849527efde7';

describe('PushTokenController', () => {
  const pushTokenService = {
    register: jest.fn(),
    deregister: jest.fn(),
  };

  const makeJwt = (payload: Record<string, unknown>) => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${header}.${body}.signature`;
  };

  let controller: PushTokenController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new PushTokenController(pushTokenService as never);
  });

  it('register requires actor header and bearer token', async () => {
    const token = makeJwt({ activeActorId: ACTOR_ID });

    await expect(controller.register('', `Bearer ${token}`, { token: 'expo-1', platform: 'ios' })).rejects.toBeInstanceOf(
      BadRequestException,
    );

    await expect(controller.register(ACTOR_ID, '', { token: 'expo-1', platform: 'ios' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('register delegates with authenticated identity from bearer payload', async () => {
    const token = makeJwt({ activeActorId: ACTOR_ID });
    pushTokenService.register.mockResolvedValue({ id: 'pt-1' });

    await expect(
      controller.register(ACTOR_ID, `Bearer ${token}`, { token: 'expo-1', platform: 'android' }),
    ).resolves.toEqual({ id: 'pt-1' });

    expect(pushTokenService.register).toHaveBeenCalledWith(ACTOR_ID, 'expo-1', 'android', ACTOR_ID);
  });

  it('deregister delegates with authenticated identity and validates body token', async () => {
    const token = makeJwt({ activeActorId: ACTOR_ID });

    await expect(controller.deregister(ACTOR_ID, `Bearer ${token}`, { token: '' })).rejects.toBeInstanceOf(
      BadRequestException,
    );

    await expect(controller.deregister(ACTOR_ID, `Bearer ${token}`, { token: 'expo-2' })).resolves.toEqual({ ok: true });
    expect(pushTokenService.deregister).toHaveBeenCalledWith('expo-2', ACTOR_ID, ACTOR_ID);
  });
});
