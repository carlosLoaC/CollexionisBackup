import { Logger } from '@nestjs/common';
import { PushSenderService } from './push-sender.service';

describe('PushSenderService', () => {
  const prisma = {
    pushToken: {
      findMany: jest.fn(),
    },
  };

  const originalFetch = global.fetch;

  let service: PushSenderService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PushSenderService(prisma as never);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns early when no actor ids are provided', async () => {
    await expect(service.sendToActors([], { title: 'Hello' })).resolves.toBeUndefined();
    expect(prisma.pushToken.findMany).not.toHaveBeenCalled();
  });

  it('returns early when no tokens are found', async () => {
    prisma.pushToken.findMany.mockResolvedValue([]);

    await expect(service.sendToActors(['actor-1'], { title: 'Hello' })).resolves.toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('logs warning and returns when token fetch fails', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    prisma.pushToken.findMany.mockRejectedValue(new Error('db down'));

    await expect(service.sendToActors(['actor-1'], { title: 'Hello' })).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('sends push batches and includes badge/data defaults', async () => {
    const debugSpy = jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    prisma.pushToken.findMany.mockResolvedValue([{ token: 'ExponentPushToken[1]' }, { token: 'ExponentPushToken[2]' }]);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200 });

    await service.sendToActors(['actor-1'], {
      title: 'Hello',
      body: 'World',
      badge: 2,
      data: { entityId: 'x1' },
    });

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('https://exp.host/--/api/v2/push/send'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(debugSpy).toHaveBeenCalled();

    debugSpy.mockRestore();
  });

  it('warns on non-ok expo responses', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    prisma.pushToken.findMany.mockResolvedValue([{ token: 'ExponentPushToken[1]' }]);
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 500 });

    await service.sendToActors(['actor-1'], { title: 'Hello' });

    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('logs errors when fetch throws and splits large batches', async () => {
    const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    prisma.pushToken.findMany.mockResolvedValue(
      Array.from({ length: 101 }, (_, index) => ({ token: `ExponentPushToken[${index}]` })),
    );
    (global.fetch as jest.Mock)
      .mockRejectedValueOnce(new Error('network fail'))
      .mockResolvedValueOnce({ ok: true, status: 200 });

    await service.sendToActors(['actor-1'], { title: 'Batch test', sound: null });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
