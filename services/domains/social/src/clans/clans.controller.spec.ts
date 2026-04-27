import { ClansController } from './clans.controller';

const ACTOR_ID = '7f4f77d9-a284-47fd-bc8a-dddfa20840cc';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('ClansController', () => {
  const serviceMock: any = {
    getPublicClans: jest.fn(),
    getMyClans: jest.fn(),
    getClanBySlug: jest.fn(),
    getClanById: jest.fn(),
    getClanMembers: jest.fn(),
    createClan: jest.fn(),
    joinClan: jest.fn(),
    leaveClan: jest.fn(),
    updateClan: jest.fn(),
    disbandClan: jest.fn(),
  };

  const req = {
    headers: {
      'x-correlation-id': 'corr-1',
      'x-actor-id': ACTOR_ID,
      authorization: makeBearerJwt({ activeActorId: ACTOR_ID }),
    },
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('delegates browse and read endpoints', async () => {
    const controller = new ClansController(serviceMock);
    serviceMock.getPublicClans.mockResolvedValueOnce({ data: [] });
    serviceMock.getMyClans.mockResolvedValueOnce({ data: [] });
    serviceMock.getClanBySlug.mockResolvedValueOnce({ id: 'c1' });
    serviceMock.getClanById.mockResolvedValueOnce({ id: 'c1' });
    serviceMock.getClanMembers.mockResolvedValueOnce([{ id: 'm1' }]);

    await expect(controller.getPublicClans('2', '5')).resolves.toEqual({ data: [] });
    await expect(controller.getMyClans(req)).resolves.toEqual({ data: [] });
    await expect(controller.getClanBySlug(req, 'clan-1')).resolves.toEqual({ id: 'c1' });
    await expect(controller.getClanById(req, 'c1')).resolves.toEqual({ id: 'c1' });
    await expect(controller.getClanMembers('c1', '1', '3')).resolves.toEqual({ data: [{ id: 'm1' }] });

    expect(serviceMock.getPublicClans).toHaveBeenCalledWith(2, 5);
    expect(serviceMock.getMyClans).toHaveBeenCalledWith(ACTOR_ID);
    expect(serviceMock.getClanBySlug).toHaveBeenCalledWith('clan-1', ACTOR_ID);
    expect(serviceMock.getClanById).toHaveBeenCalledWith('c1', ACTOR_ID);
    expect(serviceMock.getClanMembers).toHaveBeenCalledWith('c1', 1, 3);
  });

  it('delegates write endpoints', async () => {
    const controller = new ClansController(serviceMock);
    serviceMock.createClan.mockResolvedValueOnce({ id: 'c1', name: 'Clan', slug: 'clan' });
    serviceMock.joinClan.mockResolvedValueOnce({ ok: true });
    serviceMock.leaveClan.mockResolvedValueOnce({ ok: true });
    serviceMock.updateClan.mockResolvedValueOnce({ id: 'c1', name: 'Updated' });
    serviceMock.disbandClan.mockResolvedValueOnce({ ok: true });

    await expect(controller.createClan(req, { name: 'Clan' } as any)).resolves.toEqual(expect.objectContaining({ id: 'c1' }));
    await expect(controller.joinClan(req, 'c1')).resolves.toEqual({ ok: true });
    await expect(controller.leaveClan(req, 'c1')).resolves.toEqual({ ok: true });
    await expect(controller.updateClan(req, 'c1', { name: 'Updated' } as any)).resolves.toEqual(
      expect.objectContaining({ name: 'Updated' }),
    );
    await expect(controller.disbandClan(req, 'c1')).resolves.toEqual({ ok: true });

    expect(serviceMock.createClan).toHaveBeenCalledWith(ACTOR_ID, expect.any(Object));
    expect(serviceMock.joinClan).toHaveBeenCalledWith('c1', ACTOR_ID);
    expect(serviceMock.leaveClan).toHaveBeenCalledWith('c1', ACTOR_ID);
    expect(serviceMock.updateClan).toHaveBeenCalledWith('c1', ACTOR_ID, expect.any(Object));
    expect(serviceMock.disbandClan).toHaveBeenCalledWith('c1', ACTOR_ID);
  });

  it('propagates service errors in create/join try-catch branches', async () => {
    const controller = new ClansController(serviceMock);
    serviceMock.createClan.mockRejectedValueOnce(new Error('boom-create'));
    serviceMock.joinClan.mockRejectedValueOnce(new Error('boom-join'));

    await expect(controller.createClan(req, { name: 'Clan' } as any)).rejects.toThrow('boom-create');
    await expect(controller.joinClan(req, 'c1')).rejects.toThrow('boom-join');
  });
});
