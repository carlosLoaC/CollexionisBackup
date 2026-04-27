import { PostController } from './post.controller';

const ACTOR_ID = '7f4f77d9-a284-47fd-bc8a-dddfa20840cc';

function makeBearerJwt(payload: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `Bearer ${header}.${body}.signature`;
}

describe('PostController', () => {
  const serviceMock: any = {
    getPublicFeed: jest.fn(),
    getClanFeed: jest.fn(),
    getComments: jest.fn(),
    createPost: jest.fn(),
    likePost: jest.fn(),
    unlikePost: jest.fn(),
    addComment: jest.fn(),
    deleteComment: jest.fn(),
    deletePost: jest.fn(),
  };

  const req = {
    headers: {
      'x-correlation-id': 'corr-1',
      'x-actor-id': ACTOR_ID,
      authorization: makeBearerJwt({ activeActorId: ACTOR_ID }),
    },
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('delegates feed and comments retrieval', async () => {
    const controller = new PostController(serviceMock);
    serviceMock.getPublicFeed.mockResolvedValueOnce({ data: [] });
    serviceMock.getClanFeed.mockResolvedValueOnce({ data: [] });
    serviceMock.getComments.mockResolvedValueOnce([{ id: 'c1' }]);

    await expect(controller.getPublicFeed('2', '3')).resolves.toEqual({ data: [] });
    await expect(controller.getClanFeed('clan1', '2', '3')).resolves.toEqual({ data: [] });
    await expect(controller.getComments('p1', '2', '3')).resolves.toEqual({ data: [{ id: 'c1' }] });

    expect(serviceMock.getPublicFeed).toHaveBeenCalledWith(2, 3);
    expect(serviceMock.getClanFeed).toHaveBeenCalledWith('clan1', 2, 3);
    expect(serviceMock.getComments).toHaveBeenCalledWith('p1', 2, 3);
  });

  it('delegates write operations', async () => {
    const controller = new PostController(serviceMock);
    serviceMock.createPost.mockResolvedValueOnce({ id: 'p1' });
    serviceMock.likePost.mockResolvedValueOnce({ liked: true });
    serviceMock.unlikePost.mockResolvedValueOnce({ liked: false });
    serviceMock.addComment.mockResolvedValueOnce({ id: 'c1' });
    serviceMock.deleteComment.mockResolvedValueOnce({ ok: true });
    serviceMock.deletePost.mockResolvedValueOnce({ ok: true });

    await expect(controller.createPost(req, { content: 'hola' } as any)).resolves.toEqual({ id: 'p1' });
    await expect(controller.likePost(req, 'p1')).resolves.toEqual({ liked: true });
    await expect(controller.unlikePost(req, 'p1')).resolves.toEqual({ liked: false });
    await expect(controller.addComment(req, 'p1', { content: 'x' } as any)).resolves.toEqual({ id: 'c1' });
    await expect(controller.deleteComment(req, 'c1')).resolves.toEqual({ ok: true });
    await expect(controller.deletePost(req, 'p1')).resolves.toEqual({ ok: true });

    expect(serviceMock.createPost).toHaveBeenCalledWith(ACTOR_ID, expect.any(Object));
    expect(serviceMock.likePost).toHaveBeenCalledWith('p1', ACTOR_ID);
    expect(serviceMock.unlikePost).toHaveBeenCalledWith('p1', ACTOR_ID);
    expect(serviceMock.addComment).toHaveBeenCalledWith('p1', ACTOR_ID, 'x');
    expect(serviceMock.deleteComment).toHaveBeenCalledWith('c1', ACTOR_ID);
    expect(serviceMock.deletePost).toHaveBeenCalledWith('p1', ACTOR_ID);
  });

  it('propagates service errors in create/like/comment try-catch branches', async () => {
    const controller = new PostController(serviceMock);
    serviceMock.createPost.mockRejectedValueOnce(new Error('boom-create'));
    serviceMock.likePost.mockRejectedValueOnce(new Error('boom-like'));
    serviceMock.addComment.mockRejectedValueOnce(new Error('boom-comment'));

    await expect(controller.createPost(req, { content: 'hola' } as any)).rejects.toThrow('boom-create');
    await expect(controller.likePost(req, 'p1')).rejects.toThrow('boom-like');
    await expect(controller.addComment(req, 'p1', { content: 'x' } as any)).rejects.toThrow('boom-comment');
  });
});
