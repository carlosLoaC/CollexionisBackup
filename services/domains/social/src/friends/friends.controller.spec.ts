import { FriendsController } from './friends.controller';

const ACTOR_ID = '7f4f77d9-a284-47fd-bc8a-dddfa20840cc';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('FriendsController', () => {
  const serviceMock: any = {
    sendRequest: jest.fn(),
    respondToRequest: jest.fn(),
    blockUser: jest.fn(),
    removeFriend: jest.fn(),
    listFriends: jest.fn(),
    listPendingReceived: jest.fn(),
    listPendingSent: jest.fn(),
    getFriendshipStatus: jest.fn(),
    follow: jest.fn(),
    unfollow: jest.fn(),
    getFollowers: jest.fn(),
    getFollowing: jest.fn(),
  };

  const req = {
    headers: {
      'x-correlation-id': 'corr-1',
      'x-actor-id': ACTOR_ID,
      authorization: makeBearerJwt({ activeActorId: ACTOR_ID }),
    },
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('delegates friend request lifecycle and follow operations', async () => {
    const controller = new FriendsController(serviceMock);
    serviceMock.sendRequest.mockResolvedValueOnce({ Status: 'PENDING' });
    serviceMock.respondToRequest.mockResolvedValueOnce({ Status: 'ACCEPTED' });
    serviceMock.blockUser.mockResolvedValueOnce({ ok: true });
    serviceMock.removeFriend.mockResolvedValueOnce({ ok: true });
    serviceMock.follow.mockResolvedValueOnce({ ok: true });
    serviceMock.unfollow.mockResolvedValueOnce({ ok: true });

    await expect(controller.sendRequest(req, { toActorId: 'a2' } as any)).resolves.toEqual(expect.objectContaining({ Status: 'PENDING' }));
    await expect(controller.respondToRequest(req, 'fr1', { status: 'ACCEPTED' } as any)).resolves.toEqual(
      expect.objectContaining({ Status: 'ACCEPTED' }),
    );
    await expect(controller.blockUser(req, { toActorId: 'a3' } as any)).resolves.toEqual({ ok: true });
    await expect(controller.removeFriend(req, 'fr1')).resolves.toEqual({ ok: true });
    await expect(controller.follow(req, { followingActorId: 'a4' } as any)).resolves.toEqual({ ok: true });
    await expect(controller.unfollow(req, 'a4')).resolves.toEqual({ ok: true });

    expect(serviceMock.sendRequest).toHaveBeenCalledWith(ACTOR_ID, 'a2');
    expect(serviceMock.respondToRequest).toHaveBeenCalledWith('fr1', ACTOR_ID, 'ACCEPTED');
    expect(serviceMock.blockUser).toHaveBeenCalledWith(ACTOR_ID, 'a3');
    expect(serviceMock.removeFriend).toHaveBeenCalledWith('fr1', ACTOR_ID);
    expect(serviceMock.follow).toHaveBeenCalledWith(ACTOR_ID, 'a4');
    expect(serviceMock.unfollow).toHaveBeenCalledWith(ACTOR_ID, 'a4');
  });

  it('delegates list/status endpoints', async () => {
    const controller = new FriendsController(serviceMock);
    serviceMock.listFriends.mockResolvedValueOnce([{ id: 'f1' }]);
    serviceMock.listPendingReceived.mockResolvedValueOnce([{ id: 'p1' }]);
    serviceMock.listPendingSent.mockResolvedValueOnce([{ id: 'p2' }]);
    serviceMock.getFriendshipStatus.mockResolvedValueOnce({ status: 'FRIENDS' });
    serviceMock.getFollowers.mockResolvedValueOnce([{ id: 'u2' }]);
    serviceMock.getFollowing.mockResolvedValueOnce([{ id: 'u3' }]);

    await expect(controller.listFriends(req, '2', '4')).resolves.toEqual({ data: [{ id: 'f1' }] });
    await expect(controller.listPendingReceived(req)).resolves.toEqual({ data: [{ id: 'p1' }] });
    await expect(controller.listPendingSent(req)).resolves.toEqual({ data: [{ id: 'p2' }] });
    await expect(controller.getFriendshipStatus(req, 'u9')).resolves.toEqual({ status: 'FRIENDS' });
    await expect(controller.getFollowers(req, '3', '5')).resolves.toEqual({ data: [{ id: 'u2' }] });
    await expect(controller.getFollowing(req, '3', '5')).resolves.toEqual({ data: [{ id: 'u3' }] });

    expect(serviceMock.listFriends).toHaveBeenCalledWith(ACTOR_ID, 2, 4);
    expect(serviceMock.getFollowers).toHaveBeenCalledWith(ACTOR_ID, 3, 5);
    expect(serviceMock.getFollowing).toHaveBeenCalledWith(ACTOR_ID, 3, 5);
  });

  it('propagates service errors in structured-logging try/catch branches', async () => {
    const controller = new FriendsController(serviceMock);
    serviceMock.sendRequest.mockRejectedValueOnce(new Error('boom-send'));
    serviceMock.blockUser.mockRejectedValueOnce(new Error('boom-block'));
    serviceMock.follow.mockRejectedValueOnce(new Error('boom-follow'));

    await expect(controller.sendRequest(req, { toActorId: 'a2' } as any)).rejects.toThrow('boom-send');
    await expect(controller.blockUser(req, { toActorId: 'a3' } as any)).rejects.toThrow('boom-block');
    await expect(controller.follow(req, { followingActorId: 'a4' } as any)).rejects.toThrow('boom-follow');
  });
});
